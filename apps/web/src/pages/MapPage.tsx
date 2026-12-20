import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  REPORT_SEVERITIES,
  REPORT_TYPES,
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
import BottomSheet from "../components/BottomSheet";
import LocationPrompt from "../components/LocationPrompt";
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
  const [selectionPulse, setSelectionPulse] = useState(0);
  const [reportButtonJumping, setReportButtonJumping] = useState(false);
  const [draftLocation, setDraftLocation] = useState(DEFAULT_LOCATION);
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [routeState, setRouteState] = useState<RouteSelection | null>(null);
  const [reportBounds, setReportBounds] = useState<ReportBounds | null>(null);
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
      setDraftLocation(location);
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
    },
    onError: () => setActionMessage("error"),
  });

  const handleReportButtonClick = () => {
    setSelectedReport(null);
    setActionMessage(null);
    setReportFormOpen(true);
  };

  function handleSelectTestLocation(loc: { lat: number; lng: number }) {
    setUserLocation(loc);
    setDraftLocation(loc);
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
        setDraftLocation(nextLocation);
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
        setDraftLocation(DEFAULT_LOCATION);
        setLocationNotice(copy.locationOutsideTunisia);
      }
      setLocationRequesting(false);
      setLocationPromptOpen(false);
    };

    const onLocationFailure = (error: GeolocationPositionError) => {
      setLocationRequesting(false);
      setLocationPromptOpen(false);
      setUserLocation(DEFAULT_LOCATION);
      setDraftLocation(DEFAULT_LOCATION);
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

  const handleMapSelection = useCallback(
    (location: { lat: number; lng: number }) => {
      if (selectedReport) {
        setSelectedReport(null);
        return;
      }
      setDraftLocation(location);
      setSelectionPulse((current) => current + 1);
      setReportButtonJumping(true);
      window.setTimeout(() => setReportButtonJumping(false), 520);
    },
    [selectedReport],
  );

  const handlePlaceSelect = useCallback(
    (location: { lat: number; lng: number }) => {
      setSelectedReport(null);
      setDraftLocation(location);
      setSearchLocation(location);
      setSelectionPulse((current) => current + 1);
      setReportButtonJumping(true);
      window.setTimeout(() => setReportButtonJumping(false), 520);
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
          logoSrc={`${WEB_BASE_URL}assets/logo%20white.svg`}
          disclaimer={copy.disclaimer}
          menuLabel={copy.menu}
          languageLabel={copy.chooseLanguage}
          appName={copy.appName}
        />

        <MapView
          reports={reports}
          userLocation={userLocation}
          draftLocation={draftLocation}
          searchLocation={searchLocation}
          selectionPulse={selectionPulse}
          onDraftLocationChange={setDraftLocation}
          onMapClick={handleMapSelection}
          onReportSelect={handleReportSelect}
          onBoundsChange={setReportBounds}
          routes={routeState?.routes}
          selectedRouteIndex={routeState?.selectedIndex ?? 0}
          mapLabels={mapLabels}
        />

        {!routeState && (
          <div className="map-legend" aria-label={copy.severity}>
            <div className="map-legend-title">{copy.severity}</div>
            <div className="map-legend-items">
              <span>
                <i
                  className="map-legend-dot map-legend-caution"
                  aria-hidden="true"
                />
                {copy.severityLabel.caution}
              </span>
              <span>
                <i
                  className="map-legend-dot map-legend-safe"
                  aria-hidden="true"
                />
                {copy.severityLabel.safe}
              </span>
              <span>
                <i
                  className="map-legend-dot map-legend-dangerous"
                  aria-hidden="true"
                />
                {copy.severityLabel.dangerous}
              </span>
              <span>
                <i
                  className="map-legend-dot map-legend-blocked"
                  aria-hidden="true"
                />
                {copy.severityLabel.blocked}
              </span>
            </div>
          </div>
        )}

        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          language={language}
          onSelectTestLocation={handleSelectTestLocation}
          onOpenModeration={() => setModerationOpen(true)}
        />

        {locationPromptOpen && (
          <LocationPrompt
            copy={copy}
            requesting={locationRequesting}
            onAllow={handleAllowLocation}
            onUseTunis={() => handleSelectTestLocation(DEFAULT_LOCATION)}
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
            onHazardSelect={handleHazardSelect}
            onNeedLocation={() => setLocationPromptOpen(true)}
          />

          <div className="map-toolbar">
            <div className="filter-bar">
              <button
                type="button"
                className="filter-toggle"
                aria-expanded={filtersOpen}
                aria-controls="map-filters"
                aria-label={copy.filters}
                onClick={() => setFiltersOpen((value) => !value)}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 6h16M7 12h10m-7 6h4" />
                </svg>
                {(reportTypeFilter !== "all" ||
                  reportSeverityFilter !== "all") && (
                  <span className="filter-toggle-badge">
                    {(reportTypeFilter !== "all" ? 1 : 0) +
                      (reportSeverityFilter !== "all" ? 1 : 0)}
                  </span>
                )}
              </button>
              {filtersOpen && (
                <div id="map-filters" className="filter-popover">
                  <label className="filter-control">
                    <span>{copy.hazardType}</span>
                    <select
                      value={reportTypeFilter}
                      onChange={(event) =>
                        setReportTypeFilter(
                          event.target.value as ReportType | "all",
                        )
                      }
                    >
                      <option value="all">{copy.allTypes}</option>
                      {REPORT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {copy.type[type]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="filter-control">
                    <span>{copy.severity}</span>
                    <select
                      value={reportSeverityFilter}
                      onChange={(event) =>
                        setReportSeverityFilter(
                          event.target.value as ReportSeverity | "all",
                        )
                      }
                    >
                      <option value="all">{copy.allSeverities}</option>
                      {REPORT_SEVERITIES.map((severity) => (
                        <option key={severity} value={severity}>
                          {copy.severityLabel[severity]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(reportTypeFilter !== "all" ||
                    reportSeverityFilter !== "all") && (
                    <div className="filter-actions">
                      <span className="filter-count">
                        {copy.filters} (
                        {(reportTypeFilter !== "all" ? 1 : 0) +
                          (reportSeverityFilter !== "all" ? 1 : 0)}
                        )
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReportTypeFilter("all");
                          setReportSeverityFilter("all");
                        }}
                        className="filter-reset"
                      >
                        {copy.resetFilters}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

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

        {!reportFormOpen && !selectedReport && (
          <button
            type="button"
            onClick={handleReportButtonClick}
            aria-label={copy.report}
            title={copy.report}
            className={`mobile-report-cta fixed z-[1600] flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82] md:h-[4.5rem] md:w-[4.5rem] ${reportButtonJumping ? "report-cta-jump" : ""}`}
          >
            <svg
              aria-hidden="true"
              className="h-6 w-6 md:h-7 md:w-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3 21 20H3L12 3Z" />
              <path d="M12 9v5m0 3h.01" />
            </svg>
          </button>
        )}

        {reportFormOpen && (
          <BottomSheet
            onClose={() => setReportFormOpen(false)}
            label={copy.reportTitle}
          >
            <ReportForm
              defaultLat={draftLocation.lat}
              defaultLng={draftLocation.lng}
              language={language}
              onAdjustLocation={() => setReportFormOpen(false)}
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
            className={`fixed bottom-24 left-4 right-4 z-[1100] mx-auto max-w-md rounded-lg px-4 py-3 text-sm shadow-lg ${
              actionMessage === "success" ||
              actionMessage === "vote-success" ||
              actionMessage === "flag-success"
                ? "bg-emerald-700 text-white"
                : "bg-red-700 text-white"
            }`}
          >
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
          <div className="absolute left-1/2 top-[12.5rem] z-[1200] -translate-x-1/2 rounded bg-white/95 px-3 py-2 text-center text-sm text-slate-700 shadow-lg ring-1 ring-slate-200 md:top-[13rem]">
            {copy.loading}
          </div>
        )}

        {isError && (
          <div className="absolute left-1/2 top-[12.5rem] z-[1200] -translate-x-1/2 rounded bg-red-100 px-3 py-2 text-center text-sm text-red-800 shadow-lg ring-1 ring-red-200 md:top-[13rem]">
            {copy.loadError}
          </div>
        )}

        {!isLoading && !isError && reports.length === 0 && (
          <div className="absolute left-4 right-4 top-20 z-[1000] mx-auto max-w-sm rounded-2xl bg-white/95 p-4 text-center shadow-lg ring-1 ring-slate-200">
            <p className="text-sm text-slate-700">{copy.emptyReports}</p>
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
        <div className="fixed bottom-24 left-1/2 z-[1900] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xl">
          {offlineToast === "queued" ? copy.offlineQueued : copy.offlineFlushed}
        </div>
      )}
    </>
  );
}
