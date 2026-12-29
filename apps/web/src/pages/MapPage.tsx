import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type ReportDto,
  type ReportSeverity,
  type ReportType,
} from "@road-safety-map/shared";
import { createReport } from "../api/reports";
import type { ReportBounds } from "../api/reports";
import MapView from "../components/MapView";
import MapHeader from "../components/MapHeader";
import ReportForm from "../components/ReportForm";
import ReportDetailsSheet from "../components/ReportDetailsSheet";
import Sidebar from "../components/Sidebar";
import SearchRouteBar, {
  type RouteSelection,
} from "../components/SearchRouteBar";
import RouteSheet from "../components/RouteSheet";
import BottomSheet from "../components/BottomSheet";
import LocationPrompt from "../components/LocationPrompt";
import FiltersSheet, { FilterChipsContent } from "../components/FiltersSheet";
import InstallPrompt from "../components/InstallPrompt";
import { useIsMobile } from "../hooks/useIsMobile";
import { useReports } from "../hooks/useReports";
import { translations, type Language } from "../i18n";
import { enqueueReport, registerOnlineFlush } from "../utils/offlineQueue";
import ModerationPage from "./ModerationPage";

const DEFAULT_LOCATION = { lat: 36.8065, lng: 10.1815 };
const TUNISIA_BOUNDS = {
  minLat: 30.0,
  maxLat: 37.6,
  minLng: 7.5,
  maxLng: 11.6,
};

function isWithinTunisia(lat: number, lng: number): boolean {
  return (
    lat >= TUNISIA_BOUNDS.minLat &&
    lat <= TUNISIA_BOUNDS.maxLat &&
    lng >= TUNISIA_BOUNDS.minLng &&
    lng <= TUNISIA_BOUNDS.maxLng
  );
}

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";
const IS_DEVELOPMENT = Boolean(
  (
    import.meta as ImportMeta & {
      env?: { DEV?: boolean };
    }
  ).env?.DEV,
);
const SAVED_LOCATION_KEY = "t3adi-user-location";
const LANGUAGE_KEY = "t3adi-language";

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === "ar" || saved === "fr" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  return "fr";
}

function hasSavedLocation() {
  if (IS_DEVELOPMENT) return false;

  try {
    const savedLocation = localStorage.getItem(SAVED_LOCATION_KEY);
    if (!savedLocation) return false;
    const parsed = JSON.parse(savedLocation) as {
      lat?: unknown;
      lng?: unknown;
    };
    return typeof parsed.lat === "number" && typeof parsed.lng === "number";
  } catch {
    return false;
  }
}

export default function MapPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [locationPromptOpen, setLocationPromptOpen] = useState(
    () => !hasSavedLocation(),
  );
  const [locationRequesting, setLocationRequesting] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [reportFormOpen, setReportFormOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ReportDto | null>(null);
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [actionMessage, setActionMessage] = useState<
    "success" | "vote-success" | "error" | "flag-success" | null
  >(null);
  const [searchLocation, setSearchLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [routeState, setRouteState] = useState<RouteSelection | null>(null);
  const [reportBounds, setReportBounds] = useState<ReportBounds | null>(null);
  const [highlightedPosition, setHighlightedPosition] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [reportTypeFilter, setReportTypeFilter] = useState<ReportType | "all">(
    "all",
  );
  const [reportSeverityFilter, setReportSeverityFilter] = useState<
    ReportSeverity | "all"
  >("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [offlineToast, setOfflineToast] = useState<"queued" | "flushed" | null>(
    null,
  );
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const {
    data: reports = [],
    isLoading,
    isError,
  } = useReports(reportBounds, {
    ...(reportTypeFilter === "all" ? {} : { type: reportTypeFilter }),
    ...(reportSeverityFilter === "all"
      ? {}
      : { severity: reportSeverityFilter }),
  });
  const copy = translations[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    if (!actionMessage) return;
    const timeout = window.setTimeout(
      () => setActionMessage(null),
      actionMessage === "error" ? 4000 : 3000,
    );
    return () => window.clearTimeout(timeout);
  }, [actionMessage]);

  useEffect(() => {
    const cleanup = registerOnlineFlush(() => {
      setOfflineToast("flushed");
      setTimeout(() => setOfflineToast(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    }, createReport);
    return cleanup;
  }, [queryClient]);

  useEffect(() => {
    if (!reportFormOpen && !selectedReport) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setReportFormOpen(false);
      setSelectedReport(null);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [reportFormOpen, selectedReport]);

  useEffect(() => {
    if (IS_DEVELOPMENT) return;

    try {
      const savedLocation = localStorage.getItem(SAVED_LOCATION_KEY);
      if (!savedLocation) return;
      const parsed = JSON.parse(savedLocation) as {
        lat?: unknown;
        lng?: unknown;
      };
      if (typeof parsed.lat !== "number" || typeof parsed.lng !== "number") {
        return;
      }
      const location = { lat: parsed.lat, lng: parsed.lng };
      setUserLocation(location);
      setLocationPromptOpen(false);
    } catch {
      localStorage.removeItem(SAVED_LOCATION_KEY);
    }
  }, []);

  const createReportMutation = useMutation({
    mutationFn: async (input: Parameters<typeof createReport>[0]) => {
      if (!navigator.onLine) {
        enqueueReport(input);
        setOfflineToast("queued");
        setTimeout(() => setOfflineToast(null), 4000);
        return null;
      }
      return createReport(input);
    },
    onSuccess: (result) => {
      if (result === null) {
        setReportFormOpen(false);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      setReportFormOpen(false);
      setActionMessage("success");
      setHighlightedPosition({ lat: result.lat, lng: result.lng });
      window.setTimeout(() => setHighlightedPosition(null), 4000);
    },
    onError: () => setActionMessage("error"),
  });

  const handleReportButtonClick = () => {
    if (!userLocation) {
      setLocationPromptOpen(true);
      return;
    }
    setSelectedReport(null);
    setActionMessage(null);
    setReportFormOpen(true);
  };

  function handleSelectTestLocation(loc: { lat: number; lng: number }) {
    setUserLocation(loc);
    setLocationNotice(null);
    setLocationPromptOpen(false);
  }

  function handleAllowLocation() {
    if (!navigator.geolocation) {
      setLocationPromptOpen(false);
      setLocationNotice(copy.loadError);
      return;
    }

    if (
      window.isSecureContext === false &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      setLocationPromptOpen(false);
      setLocationNotice(copy.safariLocationHint);
      handleSelectTestLocation(DEFAULT_LOCATION);
      return;
    }

    setLocationRequesting(true);

    const onLocationSuccess = (position: GeolocationPosition) => {
      const { latitude, longitude } = position.coords;
      if (isWithinTunisia(latitude, longitude)) {
        const nextLocation = { lat: latitude, lng: longitude };
        setUserLocation(nextLocation);
        setLocationNotice(null);
        if (!IS_DEVELOPMENT) {
          try {
            localStorage.setItem(
              SAVED_LOCATION_KEY,
              JSON.stringify(nextLocation),
            );
          } catch {
            // ignore
          }
        }
      } else {
        setUserLocation(DEFAULT_LOCATION);
        setLocationNotice(copy.locationOutsideTunisia);
      }
      setLocationRequesting(false);
      setLocationPromptOpen(false);
    };

    const onLocationFailure = (error: GeolocationPositionError) => {
      setLocationRequesting(false);
      setLocationPromptOpen(false);
      setUserLocation(DEFAULT_LOCATION);
      if (error.code === error.PERMISSION_DENIED) {
        setLocationNotice(copy.safariLocationHint);
      } else {
        setLocationNotice(copy.loadError);
      }
    };

    navigator.geolocation.getCurrentPosition(
      onLocationSuccess,
      (firstError) => {
        if (
          firstError.code === firstError.TIMEOUT ||
          firstError.code === firstError.POSITION_UNAVAILABLE
        ) {
          navigator.geolocation.getCurrentPosition(
            onLocationSuccess,
            onLocationFailure,
            { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
          );
        } else {
          onLocationFailure(firstError);
        }
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60_000 },
    );
  }

  const handleReportSelect = useCallback((report: ReportDto) => {
    setSelectedReport(report);
  }, []);

  const mapLabels = useMemo(
    () => ({
      mapControls: copy.mapControls,
      zoomIn: copy.zoomIn,
      zoomOut: copy.zoomOut,
      centerLocation: copy.centerLocation,
    }),
    [copy],
  );

  // Sort search suggestions near the user. If GPS is off, use the map centre.
  const searchBias = useMemo(() => {
    if (userLocation) return userLocation;
    if (reportBounds) {
      return {
        lat: (reportBounds.north + reportBounds.south) / 2,
        lng: (reportBounds.east + reportBounds.west) / 2,
      };
    }
    return DEFAULT_LOCATION;
  }, [userLocation, reportBounds]);

  const handleMapClick = useCallback(() => {
    setSelectedReport(null);
  }, []);

  const handlePlaceSelect = useCallback(
    (location: { lat: number; lng: number }) => {
      setSelectedReport(null);
      setSearchLocation(location);
    },
    [],
  );

  const handleHazardSelect = useCallback((report: ReportDto) => {
    setSelectedReport(report);
    setSearchLocation({ lat: report.lat, lng: report.lng });
  }, []);

  return (
    <>
      <div
        dir={language === "ar" ? "rtl" : "ltr"}
        className="app-shell relative w-screen overflow-hidden bg-slate-100"
      >
        <MapHeader
          language={language}
          onLanguageChange={setLanguage}
          onMenuOpen={() => setSidebarOpen(true)}
          logoSrc={`${WEB_BASE_URL}assets/brand/logo-${language === "ar" ? "arabic" : "latin"}-on-dark.svg`}
          disclaimer={copy.disclaimer}
          menuLabel={copy.menu}
          languageLabel={copy.chooseLanguage}
          appName={copy.appName}
        />

        <MapView
          reports={reports}
          userLocation={userLocation}
          searchLocation={searchLocation}
          onMapClick={handleMapClick}
          onReportSelect={handleReportSelect}
          onBoundsChange={setReportBounds}
          routes={routeState?.routes}
          selectedRouteIndex={routeState?.selectedIndex ?? 0}
          highlightedPosition={highlightedPosition}
          mapLabels={mapLabels}
        />

        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          language={language}
          onLanguageChange={setLanguage}
          onSelectTestLocation={handleSelectTestLocation}
          onOpenModeration={() => setModerationOpen(true)}
        />

        {locationPromptOpen && (
          <LocationPrompt
            copy={copy}
            requesting={locationRequesting}
            onAllow={handleAllowLocation}
            onClose={() => setLocationPromptOpen(false)}
          />
        )}

        <div className="map-top-stack">
          <SearchRouteBar
            language={language}
            copy={copy}
            userLocation={userLocation}
            searchBias={searchBias}
            routeState={routeState}
            onRouteStateChange={setRouteState}
            onPlaceSelect={handlePlaceSelect}
            onNeedLocation={() => setLocationPromptOpen(true)}
            filtersOpen={filtersOpen}
            onFiltersToggle={() => setFiltersOpen((v) => !v)}
            filterCount={
              (reportTypeFilter !== "all" ? 1 : 0) +
              (reportSeverityFilter !== "all" ? 1 : 0)
            }
          />

          {filtersOpen && !isMobile && (
            <div id="map-filters" className="filter-popover">
              <FilterChipsContent
                typeFilter={reportTypeFilter}
                severityFilter={reportSeverityFilter}
                onTypeChange={setReportTypeFilter}
                onSeverityChange={setReportSeverityFilter}
                copy={copy}
                onReset={() => {
                  setReportTypeFilter("all");
                  setReportSeverityFilter("all");
                }}
              />
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] left-3 right-3 z-[1200] flex flex-col gap-2.5">
          {/* Stays mounted while hidden so it keeps the browser's install event. */}
          <div className={routeState ? "hidden" : "contents"}>
            <InstallPrompt copy={copy} />
          </div>
          {!reportFormOpen && !selectedReport && !routeState && (
            <button
              type="button"
              onClick={handleReportButtonClick}
              aria-label={copy.report}
              style={{ fontFamily: "var(--font-display)" }}
              className="pointer-events-auto self-end flex h-14 items-center gap-2 rounded-full bg-[#FBB615] px-5 text-[1.125rem] font-bold text-[#0F283C] shadow-[0_4px_14px_rgba(15,40,60,0.28)] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              {copy.reportShort}
            </button>
          )}
          {!routeState && (
            <div
              className="pointer-events-auto rounded-[14px] bg-white p-2.5 shadow-[0_2px_10px_rgb(15_40_60/18%)]"
              aria-label={copy.severity}
            >
              <div className="map-legend-items">
                <span>
                  <img
                    src={`${WEB_BASE_URL}assets/markers/safe-other.png`}
                    alt=""
                    aria-hidden="true"
                    className="map-legend-marker"
                  />
                  {copy.severityLabel.safe}
                </span>
                <span>
                  <img
                    src={`${WEB_BASE_URL}assets/markers/caution-other.png`}
                    alt=""
                    aria-hidden="true"
                    className="map-legend-marker"
                  />
                  {copy.severityLabel.caution}
                </span>
                <span>
                  <img
                    src={`${WEB_BASE_URL}assets/markers/dangerous-other.png`}
                    alt=""
                    aria-hidden="true"
                    className="map-legend-marker"
                  />
                  {copy.severityLabel.dangerous}
                </span>
                <span>
                  <img
                    src={`${WEB_BASE_URL}assets/markers/blocked-other.png`}
                    alt=""
                    aria-hidden="true"
                    className="map-legend-marker"
                  />
                  {copy.severityLabel.blocked}
                </span>
              </div>
              <p className="mt-1.5 text-center text-xs leading-tight text-[#4B5B68]">
                {copy.disclaimer}
              </p>
            </div>
          )}
          <span
            dir="ltr"
            className="pointer-events-none text-center text-[10.5px] leading-none text-[#4B5B68]"
          >
            © OpenMapTiles © OpenStreetMap
          </span>
        </div>

        {routeState && (
          <RouteSheet
            routeState={routeState}
            language={language}
            copy={copy}
            onClose={() => setRouteState(null)}
            onHazardSelect={handleHazardSelect}
            onRouteIndexChange={(index) =>
              setRouteState({ ...routeState, selectedIndex: index })
            }
          />
        )}

        {isMobile && (
          <FiltersSheet
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            typeFilter={reportTypeFilter}
            severityFilter={reportSeverityFilter}
            onTypeChange={setReportTypeFilter}
            onSeverityChange={setReportSeverityFilter}
            copy={copy}
            onReset={() => {
              setReportTypeFilter("all");
              setReportSeverityFilter("all");
            }}
          />
        )}

        {locationNotice && (
          <div
            role="status"
            className="fixed left-4 right-4 top-4 z-[1700] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-3.5 text-sm text-amber-950 shadow-2xl"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xl">📍</span>
              <p className="text-xs font-medium leading-5">{locationNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setLocationNotice(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-amber-900 hover:bg-amber-200"
            >
              ✕
            </button>
          </div>
        )}

        {reportFormOpen && (
          <BottomSheet
            onClose={() => setReportFormOpen(false)}
            label={copy.reportTitle}
          >
            <ReportForm
              defaultLat={userLocation?.lat ?? DEFAULT_LOCATION.lat}
              defaultLng={userLocation?.lng ?? DEFAULT_LOCATION.lng}
              language={language}
              onSubmit={async (input) => {
                await createReportMutation.mutateAsync(input);
              }}
              onCancel={() => setReportFormOpen(false)}
            />
          </BottomSheet>
        )}

        {selectedReport && (
          <ReportDetailsSheet
            key={selectedReport.id}
            report={selectedReport}
            language={language}
            copy={copy}
            onClose={() => setSelectedReport(null)}
            onUpdated={setSelectedReport}
            onToast={setActionMessage}
          />
        )}

        {actionMessage && (
          <div
            role="status"
            className={`fixed bottom-24 left-4 right-4 z-[1900] mx-auto flex max-w-md items-center gap-[10px] rounded-[14px] px-[14px] py-3 text-[15px] font-semibold shadow-lg ${
              actionMessage === "error"
                ? "bg-[#B91C1C] text-white"
                : "bg-[#15803D] text-white"
            }`}
          >
            {actionMessage === "error" ? (
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="shrink-0"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            )}
            {actionMessage === "success"
              ? copy.reportSuccess
              : actionMessage === "vote-success"
                ? copy.voteSuccess
                : actionMessage === "flag-success"
                  ? copy.flagSent
                  : copy.reportError}
          </div>
        )}

        {isLoading && (
          <div className="absolute left-1/2 top-[12.5rem] z-[1200] -translate-x-1/2 whitespace-nowrap rounded-[18px] bg-white px-5 py-4 text-center text-[15px] text-[#4B5B68] shadow-[0_4px_20px_rgb(15_40_60/20%)] md:top-[13rem]">
            {copy.loading}
          </div>
        )}

        {isError && (
          <div className="absolute left-1/2 top-[12.5rem] z-[1200] -translate-x-1/2 whitespace-nowrap rounded-[18px] bg-white px-5 py-4 text-center text-[15px] text-[#4B5B68] shadow-[0_4px_20px_rgb(15_40_60/20%)] md:top-[13rem]">
            {copy.loadError}
          </div>
        )}

        {!isLoading && !isError && reports.length === 0 && (
          <div className="pointer-events-none absolute left-4 right-4 top-[18.5rem] z-[1000] mx-auto max-w-sm rounded-[18px] bg-white p-4 text-center shadow-[0_4px_20px_rgb(15_40_60/20%)] md:top-[13rem]">
            <p className="text-[15px] text-[#4B5B68]">{copy.emptyReports}</p>
          </div>
        )}
      </div>

      {moderationOpen && (
        <div className="fixed inset-0 z-[2000] overflow-y-auto">
          <div className="sticky top-0 z-10 flex justify-end bg-transparent p-3">
            <button
              type="button"
              onClick={() => setModerationOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white shadow-lg hover:bg-slate-700"
              aria-label={copy.close}
            >
              ✕
            </button>
          </div>
          <div className="-mt-14">
            <ModerationPage language={language} />
          </div>
        </div>
      )}

      {offlineToast && (
        <div className="fixed bottom-24 left-4 right-4 z-[1900] mx-auto flex max-w-md items-center gap-[10px] rounded-[14px] bg-[#0F283C] px-[14px] py-3 text-[15px] font-semibold text-white shadow-xl">
          {offlineToast === "flushed" ? (
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
            >
              <path d="M10.3 3.5L2 20h20L13.7 3.5a2 2 0 0 0-3.4 0Z" />
              <path d="M12 10v4M12 17h.01" />
            </svg>
          )}
          {offlineToast === "queued" ? copy.offlineQueued : copy.offlineFlushed}
        </div>
      )}
    </>
  );
}
