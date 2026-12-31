import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ReportDto,
  REPORT_SEVERITIES,
  type ReportSeverity,
  type ReportType,
} from "@road-safety-map/shared";
import {
  calculateRouteRisk,
  createReport,
  DeviceBlockedError,
  NoRouteError,
  ServiceUnavailableError,
} from "../api/reports";
import {
  placeFromCoordinates,
  reverseGeocode,
  type Place,
} from "../api/search";
import DriveMode from "../components/DriveMode";
import PlaceCard from "../components/PlaceCard";
import {
  isLocationAlreadyAllowed,
  isWithinTunisia,
  readSavedLocation,
  USELESS_ACCURACY_METERS,
  useUserLocation,
} from "../hooks/useUserLocation";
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
import { createDriveSound, type DriveSound } from "../utils/driveSound";
import { formatDate } from "../utils/format";
import { enqueueReport, registerOnlineFlush } from "../utils/offlineQueue";
import ModerationPage from "./ModerationPage";

const DEFAULT_LOCATION = { lat: 36.8065, lng: 10.1815 };
const PLACE_ZOOM: Record<Place["kind"], number> = {
  city: 12,
  area: 14,
  street: 16,
  poi: 16,
};

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";
// The daily summary links to it (apps/api/src/services/dailySummary.ts).
const MODERATION_HASH = "#moderation";

interface MapPageProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
}

export default function MapPage({ language, onLanguageChange }: MapPageProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [reportFormOpen, setReportFormOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ReportDto | null>(null);
  const [actionMessage, setActionMessage] = useState<
    "success" | "vote-success" | "error" | "flag-success" | null
  >(null);
  const [searchLocation, setSearchLocation] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(null);
  const [savedLocation] = useState(readSavedLocation);
  const {
    location: userLocation,
    status: locationStatus,
    request: requestLocation,
    setManualLocation,
    lastFixAtRef,
  } = useUserLocation();
  // Set while driving with alerts on.
  const [driveSound, setDriveSound] = useState<DriveSound | null>(null);
  const driving = driveSound !== null;
  const [place, setPlace] = useState<Place | null>(null);
  // A start other than the user's position, chosen with "Start from here".
  const [routeStart, setRouteStart] = useState<Place | null>(null);
  // Destination of a trip that still has no starting point.
  const [pendingDestination, setPendingDestination] = useState<Place | null>(
    null,
  );
  const [routeDetailsOpen, setRouteDetailsOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const routeRequestIdRef = useRef(0);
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
  const [searchPanelOpen, setSearchPanelOpen] = useState(false);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [offlineToast, setOfflineToast] = useState<"queued" | "flushed" | null>(
    null,
  );
  // Set when something was refused because this device is blocked.
  const [blockedNotice, setBlockedNotice] = useState<{
    until: string;
    offlineReports: boolean;
  } | null>(null);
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
    const openFromLink = () => {
      if (window.location.hash === MODERATION_HASH) setModerationOpen(true);
    };
    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, []);

  function closeModeration() {
    setModerationOpen(false);
    // So that reloading doesn't open it again, and the link works again.
    if (window.location.hash === MODERATION_HASH) {
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", pathname + search);
    }
  }

  useEffect(() => {
    if (!actionMessage) return;
    const timeout = window.setTimeout(
      () => setActionMessage(null),
      actionMessage === "error" ? 4000 : 3000,
    );
    return () => window.clearTimeout(timeout);
  }, [actionMessage]);

  useEffect(() => {
    const cleanup = registerOnlineFlush(({ blocked }) => {
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      if (blocked) {
        setBlockedNotice({ until: blocked.until, offlineReports: true });
        return;
      }
      setOfflineToast("flushed");
      setTimeout(() => setOfflineToast(null), 4000);
    }, createReport);
    return cleanup;
  }, [queryClient]);

  useEffect(() => {
    if (!reportFormOpen && !selectedReport && !filtersOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setReportFormOpen(false);
      setSelectedReport(null);
      setFiltersOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [reportFormOpen, selectedReport, filtersOpen]);

  // Ask for the position without a prompt when the driver already agreed.
  useEffect(() => {
    let cancelled = false;
    void isLocationAlreadyAllowed().then((allowed) => {
      if (cancelled) return;
      if (allowed || savedLocation) requestLocation();
      else setLocationPromptOpen(true);
    });
    return () => {
      cancelled = true;
    };
  }, [requestLocation, savedLocation]);

  const locationMessages = useMemo(
    () => ({
      active: null,
      denied: copy.locationDenied,
      unavailable: copy.locationUnavailable,
      outside: copy.locationOutside,
      insecure: copy.locationInsecure,
    }),
    [copy],
  );

  useEffect(() => {
    if (locationStatus === "idle" || locationStatus === "requesting") return;
    setLocationPromptOpen(false);
    setLocationNotice(locationMessages[locationStatus]);
  }, [locationStatus, locationMessages]);

  // Asking again changes nothing visible when the answer is already final, so
  // show the reason at once.
  function handleLocationAllow() {
    requestLocation();
    if (locationStatus === "idle" || locationStatus === "requesting") return;
    setLocationPromptOpen(false);
    setLocationNotice(locationMessages[locationStatus]);
  }

  function handleWriteError(error: Error) {
    if (error instanceof DeviceBlockedError) {
      setBlockedNotice({ until: error.until, offlineReports: false });
    } else {
      setActionMessage("error");
    }
  }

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
    onError: (error) => {
      // Trying again would be refused too.
      if (error instanceof DeviceBlockedError) setReportFormOpen(false);
      handleWriteError(error);
    },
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
    setManualLocation(loc);
    setSearchLocation({ ...loc, zoom: 14 });
    setLocationNotice(null);
    setLocationPromptOpen(false);
  }

  const planRoute = useCallback(
    async (destination: Place, start: Place | null) => {
      const origin = start ?? userLocation;
      if (!origin) {
        setPendingDestination(destination);
        setRouteError(null);
        if (locationStatus === "idle") setLocationPromptOpen(true);
        else if (locationStatus !== "requesting") requestLocation();
        return;
      }

      // Only the latest request may change the map.
      const requestId = ++routeRequestIdRef.current;
      setPendingDestination(null);
      setRouteError(null);
      setRouteLoading(true);
      const request = {
        originLat: origin.lat,
        originLng: origin.lng,
        destinationLat: destination.lat,
        destinationLng: destination.lng,
      };
      try {
        const { routes } = await calculateRouteRisk(request);
        if (requestId !== routeRequestIdRef.current) return;
        if (routes.length === 0) throw new NoRouteError("No road found");
        setRouteDetailsOpen(false);
        setRouteState({
          request,
          routes,
          selectedIndex: 0,
          originName: start?.name ?? null,
          destinationName: destination.name,
        });
      } catch (error) {
        if (requestId !== routeRequestIdRef.current) return;
        setRouteState(null);
        setRouteError(
          error instanceof NoRouteError
            ? copy.routeNoRoad
            : error instanceof ServiceUnavailableError
              ? copy.routeServiceDown
              : copy.routeError,
        );
      } finally {
        if (requestId === routeRequestIdRef.current) setRouteLoading(false);
      }
    },
    [userLocation, locationStatus, requestLocation, copy],
  );

  // Continue a trip as soon as its starting point is known.
  useEffect(() => {
    if (pendingDestination && userLocation) {
      void planRoute(pendingDestination, null);
    }
  }, [pendingDestination, userLocation, planRoute]);

  const cancelRoute = useCallback(() => {
    routeRequestIdRef.current += 1;
    setRouteLoading(false);
    setRouteError(null);
    setRouteState(null);
  }, []);

  function handleDriveStart() {
    if (!userLocation) {
      requestLocation();
      if (locationStatus === "idle") setLocationPromptOpen(true);
      else if (locationStatus !== "requesting") {
        setLocationNotice(locationMessages[locationStatus]);
      }
      return;
    }
    // A late answer to an earlier route request must not end the trip.
    routeRequestIdRef.current += 1;
    setRouteLoading(false);
    const sound = createDriveSound();
    sound.unlock();
    setRouteDetailsOpen(false);
    setFiltersOpen(false);
    setSelectedReport(null);
    setDriveSound(sound);
  }

  function handleDriveStop() {
    driveSound?.stop();
    setDriveSound(null);
  }

  // Without a route there is nothing to drive, nor a stop button.
  useEffect(() => {
    if (!driveSound || routeState) return;
    driveSound.stop();
    setDriveSound(null);
  }, [driveSound, routeState]);

  // Unlike planRoute, a failure keeps the current route on screen: losing the
  // network in the middle of a trip must not end the alerts.
  async function handleReroute() {
    if (!userLocation || !routeState) return;
    const requestId = ++routeRequestIdRef.current;
    const request = {
      ...routeState.request,
      originLat: userLocation.lat,
      originLng: userLocation.lng,
    };
    try {
      const { routes } = await calculateRouteRisk(request);
      if (requestId !== routeRequestIdRef.current || routes.length === 0) {
        return;
      }
      setRouteStart(null);
      setRouteState({
        request,
        routes,
        selectedIndex: 0,
        originName: null,
        destinationName: routeState.destinationName,
      });
    } catch {
      // DriveMode asks again while the car stays off the route.
    }
  }

  const visibleRoutes = useMemo(() => {
    if (!routeState) return undefined;
    const selected = routeState.routes[routeState.selectedIndex];
    return driving && selected ? [selected] : routeState.routes;
  }, [routeState, driving]);
  const driveRoute = driving ? visibleRoutes?.[0] : undefined;

  function handleStartHere(start: Place) {
    setRouteStart(start);
    if (pendingDestination) {
      setPlace(pendingDestination);
      void planRoute(pendingDestination, start);
    } else {
      setPlace(null);
    }
  }

  const handleReportSelect = useCallback(
    (report: ReportDto) => {
      // Its sheet would cover the alerts.
      if (!driving) setSelectedReport(report);
    },
    [driving],
  );

  const mapLabels = useMemo(
    () => ({
      mapControls: copy.mapControls,
      zoomIn: copy.zoomIn,
      zoomOut: copy.zoomOut,
      centerLocation: copy.centerLocation,
    }),
    [copy],
  );

  // Rank suggestions near the user. If GPS is off, use the map centre.
  const searchBias = useMemo(() => {
    if (userLocation) return userLocation;
    if (reportBounds) {
      return {
        lat: (reportBounds.north + reportBounds.south) / 2,
        lng: (reportBounds.east + reportBounds.west) / 2,
      };
    }
    return savedLocation ?? DEFAULT_LOCATION;
  }, [userLocation, reportBounds, savedLocation]);

  const handleMapDrag = useCallback(() => setRouteDetailsOpen(false), []);
  const handleRouteSelect = useCallback((selectedIndex: number) => {
    setRouteState((current) => current && { ...current, selectedIndex });
  }, []);

  // Forget a trip that waits for the GPS once the user moves on, or it would
  // open by itself later. When the user has to choose a start, it is kept.
  const dropWaitingTrip = useCallback(() => {
    if (locationStatus === "requesting") {
      setPendingDestination(null);
    }
  }, [locationStatus]);

  const reverseLookupRef = useRef<AbortController | null>(null);

  const handleMapClick = useCallback(
    (location: { lat: number; lng: number }) => {
      if (selectedReport) {
        setSelectedReport(null);
        return;
      }
      if (routeState) {
        setRouteDetailsOpen(false);
        return;
      }

      cancelRoute();
      dropWaitingTrip();
      const point = placeFromCoordinates(location);
      setPlace({ ...point, name: copy.droppedPin, detail: point.name });
      reverseLookupRef.current?.abort();
      const controller = new AbortController();
      reverseLookupRef.current = controller;
      reverseGeocode(location, language, controller.signal)
        .then((nearest) => {
          if (!nearest || controller.signal.aborted) return;
          // Keep the exact point tapped; only the name comes from the lookup.
          setPlace({ ...point, name: nearest.name, detail: nearest.detail });
        })
        .catch(() => undefined);
    },
    [selectedReport, routeState, cancelRoute, dropWaitingTrip, copy, language],
  );

  function handlePlaceSelect(next: Place, withRoute: boolean) {
    reverseLookupRef.current?.abort();
    cancelRoute();
    dropWaitingTrip();
    setSelectedReport(null);
    if (!isWithinTunisia(next)) {
      setPlace(null);
      setRouteError(copy.outsideTunisia);
      return;
    }
    setPlace(next);
    setSearchLocation({
      lat: next.lat,
      lng: next.lng,
      zoom: PLACE_ZOOM[next.kind],
    });
    if (withRoute) void planRoute(next, routeStart);
  }

  function handlePlaceClose() {
    reverseLookupRef.current?.abort();
    cancelRoute();
    dropWaitingTrip();
    setPlace(null);
  }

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
        {!driving && (
          <MapHeader
            language={language}
            onLanguageChange={onLanguageChange}
            onMenuOpen={() => setSidebarOpen(true)}
            logoSrc={`${WEB_BASE_URL}assets/brand/logo-${language === "ar" ? "arabic" : "latin"}-on-dark.svg`}
            disclaimer={copy.disclaimer}
            menuLabel={copy.menu}
            languageLabel={copy.chooseLanguage}
            appName={copy.appName}
          />
        )}

        <MapView
          reports={reports}
          userLocation={userLocation}
          initialCenter={savedLocation}
          onLocateRequest={requestLocation}
          placePin={routeState ? null : place}
          searchLocation={searchLocation}
          onMapClick={handleMapClick}
          onMapDrag={handleMapDrag}
          onRouteSelect={handleRouteSelect}
          onReportSelect={handleReportSelect}
          onBoundsChange={setReportBounds}
          driving={driving}
          routes={visibleRoutes}
          selectedRouteIndex={driving ? 0 : (routeState?.selectedIndex ?? 0)}
          highlightedPosition={highlightedPosition}
          mapLabels={mapLabels}
        />

        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          language={language}
          onLanguageChange={onLanguageChange}
          onSelectTestLocation={handleSelectTestLocation}
          onOpenModeration={() => setModerationOpen(true)}
        />

        {locationPromptOpen && (
          <LocationPrompt
            copy={copy}
            requesting={locationStatus === "requesting"}
            onAllow={handleLocationAllow}
            onClose={() => setLocationPromptOpen(false)}
          />
        )}

        <div className={driving ? "hidden" : "map-top-stack"}>
          <SearchRouteBar
            language={language}
            copy={copy}
            searchBias={searchBias}
            place={place}
            routeActive={routeState !== null}
            routeLoading={routeLoading}
            routeError={routeError}
            onPlaceSelect={handlePlaceSelect}
            onClear={handlePlaceClose}
            onRouteRequest={(destination) =>
              void planRoute(destination, routeStart)
            }
            onRouteClose={cancelRoute}
            onPanelChange={setSearchPanelOpen}
            filtersOpen={filtersOpen}
            onFiltersToggle={() => setFiltersOpen((v) => !v)}
            filterCount={
              (reportTypeFilter !== "all" ? 1 : 0) +
              (reportSeverityFilter !== "all" ? 1 : 0)
            }
          />

          {routeStart && !routeState && !searchPanelOpen && (
            <div className="flex items-center gap-2 rounded-[14px] bg-white py-1 pe-1 ps-3 text-[14px] text-[#0F283C] shadow-[0_2px_10px_rgb(15_40_60/18%)]">
              <span className="min-w-0 flex-1 truncate">
                {copy.routeStart} : <strong>{routeStart.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setRouteStart(null)}
                aria-label={copy.clearStart}
                title={copy.clearStart}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-[#4B5B68]"
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {pendingDestination &&
            locationStatus !== "requesting" &&
            !locationPromptOpen &&
            !searchPanelOpen && (
              <p
                role="status"
                className="rounded-[14px] bg-[#FFF4D6] px-3 py-2.5 text-[14px] font-semibold text-[#0F283C] shadow-[0_2px_10px_rgb(15_40_60/18%)]"
              >
                {copy.chooseStart}
              </p>
            )}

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
          <div className={routeState || place ? "hidden" : "contents"}>
            <InstallPrompt copy={copy} />
          </div>
          {!reportFormOpen && !selectedReport && !routeState && !place && (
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
          {!routeState && !place && (
            <div
              className="pointer-events-auto rounded-[14px] bg-white p-2.5 shadow-[0_2px_10px_rgb(15_40_60/18%)]"
              aria-label={copy.severity}
            >
              <div className="map-legend-items">
                {REPORT_SEVERITIES.map((severity) => (
                  <span key={severity}>
                    <img
                      src={`${WEB_BASE_URL}assets/markers/${severity}-other.png`}
                      alt=""
                      aria-hidden="true"
                      className="map-legend-marker"
                    />
                    {copy.severityLabel[severity]}
                  </span>
                ))}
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

        {place && !routeState && !selectedReport && (
          <PlaceCard
            place={place}
            copy={copy}
            routeLoading={routeLoading}
            waitingForStart={
              pendingDestination !== null &&
              pendingDestination.placeId !== place.placeId
            }
            onDirections={() => void planRoute(place, routeStart)}
            onStartHere={() => handleStartHere(place)}
            onClose={() => {
              setPendingDestination(null);
              handlePlaceClose();
            }}
          />
        )}

        {driveSound && driveRoute && routeState && (
          <DriveMode
            route={driveRoute}
            destinationName={routeState.destinationName}
            location={userLocation}
            locationMessage={
              locationStatus === "idle" || locationStatus === "requesting"
                ? null
                : locationMessages[locationStatus]
            }
            lastFixAtRef={lastFixAtRef}
            language={language}
            copy={copy}
            sound={driveSound}
            onReroute={() => void handleReroute()}
            onStop={handleDriveStop}
          />
        )}

        {routeState && !driving && (
          <RouteSheet
            onStart={handleDriveStart}
            routeState={routeState}
            language={language}
            copy={copy}
            onClose={cancelRoute}
            onHazardSelect={handleHazardSelect}
            onRouteIndexChange={handleRouteSelect}
            expanded={routeDetailsOpen}
            onExpandedChange={setRouteDetailsOpen}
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

        {locationNotice && !driving && (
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
              positionUncertain={
                !userLocation ||
                (userLocation.accuracy ?? 0) > USELESS_ACCURACY_METERS
              }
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
            onUpdated={(updated) => {
              setSelectedReport(updated);
              // Clearing a hazard, or bringing it back, changes the trip.
              const changed = updated.status !== selectedReport.status;
              if (changed && routeState && place) {
                void planRoute(place, routeStart);
              }
            }}
            onFlagged={() => {
              setSelectedReport(null);
              const isOnTrip = routeState?.routes.some((route) =>
                route.hazards.some(
                  ({ report }) => report.id === selectedReport.id,
                ),
              );
              if (isOnTrip && place) void planRoute(place, routeStart);
            }}
            onToast={setActionMessage}
            onError={handleWriteError}
          />
        )}

        {/* At the top, so that it covers neither a sheet's buttons nor drive
            mode's alerts. */}
        {blockedNotice && !driving && (
          <div
            role="status"
            className="fixed left-4 right-4 top-4 z-[1900] mx-auto flex max-w-md items-start gap-2 rounded-[14px] bg-[#FFF4D6] py-1.5 pe-1.5 ps-[14px] text-[15px] font-semibold leading-snug text-[#0F283C] shadow-xl"
          >
            <p className="flex-1 py-2">
              {blockedNotice.offlineReports && `${copy.offlineRefused} `}
              {copy.deviceBlocked.replace(
                "{date}",
                formatDate(blockedNotice.until, language),
              )}
            </p>
            <button
              type="button"
              onClick={() => setBlockedNotice(null)}
              aria-label={copy.close}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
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

        {!isLoading &&
          !isError &&
          reports.length === 0 &&
          !routeState &&
          !routeLoading &&
          !place && (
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
              onClick={closeModeration}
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
