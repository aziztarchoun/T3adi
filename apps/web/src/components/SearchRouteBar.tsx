import { useEffect, useRef, useState, type FormEvent } from "react";
import type {
  ReportDto,
  RouteOptionDto,
  RouteRiskRequest,
} from "@road-safety-map/shared";
import { calculateRouteRisk, googleMapsDirectionsUrl } from "../api/reports";
import { searchPlaces, type SearchSuggestion } from "../api/search";
import type { Language, Translation } from "../i18n";
import { parseGoogleMapsCoordinates } from "../utils/googleMaps";

export interface RouteSelection {
  request: RouteRiskRequest;
  routes: RouteOptionDto[];
  selectedIndex: number;
}

interface SearchRouteBarProps {
  language: Language;
  copy: Translation;
  userLocation: { lat: number; lng: number } | null;
  searchBias?: { lat: number; lng: number } | null;
  routeState: RouteSelection | null;
  onRouteStateChange: (state: RouteSelection | null) => void;
  onPlaceSelect: (location: { lat: number; lng: number }) => void;
  onHazardSelect: (report: ReportDto) => void;
  onNeedLocation?: () => void;
}

const riskBadgeClass: Record<RouteOptionDto["riskLabel"], string> = {
  low: "bg-emerald-100 text-emerald-800",
  moderate: "bg-amber-100 text-amber-900",
  high: "bg-red-100 text-red-800",
};

const verdictClass: Record<RouteOptionDto["riskLabel"], string> = {
  low: "border-emerald-200 bg-emerald-50 text-emerald-950",
  moderate: "border-amber-200 bg-amber-50 text-amber-950",
  high: "border-red-200 bg-red-50 text-red-950",
};

function dedupeAndSortByDistance(results: SearchSuggestion[]) {
  const seen = new Set<string>();
  return results
    .filter((item) => {
      const key = `${item.name.toLowerCase()}|${item.lat.toFixed(4)}|${item.lng.toFixed(4)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((first, second) =>
      first.distanceKm !== null && second.distanceKm !== null
        ? first.distanceKm - second.distanceKm
        : 0,
    );
}

export default function SearchRouteBar({
  language,
  copy,
  userLocation,
  searchBias,
  routeState,
  onRouteStateChange,
  onPlaceSelect,
  onHazardSelect,
  onNeedLocation,
}: SearchRouteBarProps) {
  const [query, setQuery] = useState("");
  const [selectedDestination, setSelectedDestination] =
    useState<SearchSuggestion | null>(null);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestionRefreshToken, setSuggestionRefreshToken] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState(false);
  const [explanationOpen, setExplanationOpen] = useState(false);
  const skipSuggestionFetchRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const bias = searchBias ?? userLocation;
  const biasLat = bias?.lat ?? null;
  const biasLng = bias?.lng ?? null;

  const riskLabels = {
    low: copy.routeRiskLow,
    moderate: copy.routeRiskModerate,
    high: copy.routeRiskHigh,
  };
  const verdictLabels = {
    low: copy.routeVerdictClear,
    moderate: copy.routeVerdictCaution,
    high: copy.routeVerdictHigh,
  };

  function formatDuration(seconds: number) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    if (minutes < 60) return `${minutes} ${copy.routeMinutesShort}`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest > 0
      ? `${hours} ${copy.routeHoursShort} ${rest} ${copy.routeMinutesShort}`
      : `${hours} ${copy.routeHoursShort}`;
  }

  function formatDistance(meters: number) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} ${copy.routeKmUnit}`;
  }

  function formatSuggestionDistance(distanceKm: number) {
    if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
    return `${distanceKm.toFixed(1)} ${copy.routeKmUnit}`;
  }

  // Close the suggestion list when the user clicks or taps the map.
  useEffect(() => {
    if (suggestions.length === 0 && !isSuggesting) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!formRef.current?.contains(event.target as Node)) {
        setSuggestions([]);
        setActiveSuggestionIndex(-1);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [suggestions.length, isSuggesting]);

  useEffect(() => {
    if (skipSuggestionFetchRef.current) {
      skipSuggestionFetchRef.current = false;
      setSuggestions([]);
      setIsSuggesting(false);
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsSuggesting(false);
      return;
    }
    if (parseGoogleMapsCoordinates(trimmed)) {
      setSuggestions([]);
      setIsSuggesting(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setIsSuggesting(true);
      try {
        const results = await searchPlaces(
          trimmed,
          biasLat !== null && biasLng !== null
            ? { lat: biasLat, lng: biasLng }
            : null,
          language,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSuggestions(dedupeAndSortByDistance(results));
        }
      } catch (error) {
        if ((error as DOMException).name !== "AbortError") {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) setIsSuggesting(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [language, query, suggestionRefreshToken, biasLat, biasLng]);

  function selectPlace(suggestion: SearchSuggestion) {
    skipSuggestionFetchRef.current = true;
    setQuery(suggestion.name);
    setSelectedDestination(suggestion);
    setSuggestions([]);
    setActiveSuggestionIndex(-1);
    setSearchError(false);
    setRouteError(false);
    if (routeState) onRouteStateChange(null);
    onPlaceSelect({ lat: suggestion.lat, lng: suggestion.lng });
  }

  async function runRoute(destination: SearchSuggestion) {
    setRouteError(false);
    if (!userLocation) {
      setRouteError(true);
      onNeedLocation?.();
      return;
    }
    const request: RouteRiskRequest = {
      originLat: userLocation.lat,
      originLng: userLocation.lng,
      destinationLat: destination.lat,
      destinationLng: destination.lng,
    };
    setRouteLoading(true);
    try {
      const response = await calculateRouteRisk(request);
      if (response.routes.length === 0) {
        setRouteError(true);
        onRouteStateChange(null);
        return;
      }
      setExplanationOpen(false);
      onRouteStateChange({
        request,
        routes: response.routes,
        selectedIndex: 0,
      });
    } catch {
      setRouteError(true);
      onRouteStateChange(null);
    } finally {
      setRouteLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    // The destination is already selected: go straight to directions.
    if (selectedDestination && trimmed === selectedDestination.name) {
      void runRoute(selectedDestination);
      return;
    }

    setSuggestions([]);
    setActiveSuggestionIndex(-1);
    setIsSearching(true);
    setSearchError(false);
    setSelectedDestination(null);

    const googleMapsLocation = parseGoogleMapsCoordinates(trimmed);
    if (googleMapsLocation) {
      const name = `${googleMapsLocation.lat}, ${googleMapsLocation.lng}`;
      setQuery(name);
      selectPlace({
        placeId: `coords:${name}`,
        name,
        ...googleMapsLocation,
        distanceKm: null,
      });
      setIsSearching(false);
      return;
    }

    try {
      const results = await searchPlaces(
        trimmed,
        biasLat !== null && biasLng !== null
          ? { lat: biasLat, lng: biasLng }
          : null,
        language,
      );
      const result = results[0];
      if (!result) {
        setSearchError(true);
        return;
      }
      selectPlace(result);
    } catch {
      setSearchError(true);
    } finally {
      setIsSearching(false);
    }
  }

  function getRecommendationReason(): string | null {
    if (
      !routeState ||
      routeState.routes.length <= 1 ||
      !recommendedRoute ||
      !fastestRoute
    ) {
      return null;
    }
    if (recommendedRoute.durationSeconds <= fastestRoute.durationSeconds) {
      return copy.routeRecommendFastest;
    }
    const recommendedHazardIds = new Set(
      recommendedRoute.hazards.map((hazard) => hazard.report.id),
    );
    const avoidedCount = fastestRoute.hazards.filter(
      (hazard) => !recommendedHazardIds.has(hazard.report.id),
    ).length;
    const extraSeconds =
      recommendedRoute.durationSeconds - fastestRoute.durationSeconds;
    const extraTime =
      extraSeconds <= 0
        ? copy.routeRecommendSameTime
        : `+${formatDuration(extraSeconds)}`;
    if (avoidedCount <= 0) {
      return copy.routeRecommendSaferGeneric.replace("{time}", extraTime);
    }
    if (avoidedCount === 1) {
      return copy.routeRecommendSaferOne.replace("{time}", extraTime);
    }
    return copy.routeRecommendSaferMany
      .replace("{count}", String(avoidedCount))
      .replace("{time}", extraTime);
  }

  const selectedRoute = routeState
    ? (routeState.routes[routeState.selectedIndex] ?? routeState.routes[0])
    : null;
  const recommendedRoute = routeState?.routes[0] ?? null;
  const fastestRoute = routeState?.routes.reduce<RouteOptionDto | null>(
    (fastest, route) =>
      !fastest || route.durationSeconds < fastest.durationSeconds
        ? route
        : fastest,
    null,
  );
  const recommendationReason = getRecommendationReason();
  const submitLabel =
    routeLoading || isSearching
      ? copy.searching
      : selectedDestination
        ? copy.directions
        : copy.searchSubmit;

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="search-shell flex gap-2"
        role="search"
      >
        <label className="sr-only" htmlFor="map-search">
          {copy.search}
        </label>
        <input
          id="map-search"
          value={query}
          onChange={(event) => {
            const nextValue = event.target.value;
            setQuery(nextValue);
            if (
              selectedDestination &&
              nextValue.trim() !== selectedDestination.name
            ) {
              setSelectedDestination(null);
            }
          }}
          onFocus={() => {
            if (query.trim().length >= 2) {
              setSearchError(false);
              setSuggestionRefreshToken((current) => current + 1);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length > 0) {
              event.preventDefault();
              setActiveSuggestionIndex((index) =>
                Math.min(index + 1, suggestions.length - 1),
              );
            } else if (event.key === "ArrowUp" && suggestions.length > 0) {
              event.preventDefault();
              setActiveSuggestionIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && activeSuggestionIndex >= 0) {
              event.preventDefault();
              const suggestion = suggestions[activeSuggestionIndex];
              if (suggestion) selectPlace(suggestion);
            } else if (event.key === "Escape") {
              setSuggestions([]);
              setActiveSuggestionIndex(-1);
            }
          }}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0 || isSuggesting}
          aria-controls="map-search-suggestions"
          aria-activedescendant={
            activeSuggestionIndex >= 0
              ? `map-search-suggestion-${activeSuggestionIndex}`
              : undefined
          }
          aria-busy={isSuggesting}
          placeholder={copy.searchPlaceholder}
          className="min-h-12 min-w-0 flex-1 rounded-2xl border border-white/70 bg-white px-4 text-base text-slate-900 shadow-[0_10px_30px_rgba(15,40,60,0.16)] outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-[#03AB82]"
        />
        <button
          type="submit"
          disabled={isSearching || routeLoading || !query.trim()}
          className="min-h-12 shrink-0 rounded-2xl bg-[#0F283C] px-4 text-sm font-bold text-white shadow-[0_10px_30px_rgba(15,40,60,0.2)] transition-all hover:-translate-y-0.5 hover:bg-[#173B55] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03AB82] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitLabel}
        </button>

        {(isSuggesting || suggestions.length > 0) && (
          <div
            id="map-search-suggestions"
            role="listbox"
            className="search-suggestions absolute left-0 right-0 top-[calc(100%+0.5rem)] max-h-[min(60vh,24rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            {isSuggesting && (
              <p
                aria-live="polite"
                className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500"
              >
                {copy.searching}
              </p>
            )}
            {suggestions.map((suggestion, index) => (
              <div
                key={suggestion.placeId}
                id={`map-search-suggestion-${index}`}
                role="option"
                aria-selected={activeSuggestionIndex === index}
                className={`search-suggestion-item border-b border-slate-100 last:border-b-0 ${
                  activeSuggestionIndex === index ? "is-active" : ""
                }`}
              >
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectPlace(suggestion)}
                  className="search-suggestion-name flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {suggestion.name}
                  </span>
                  {suggestion.distanceKm !== null && (
                    <span className="shrink-0 text-xs text-slate-500">
                      {formatSuggestionDistance(suggestion.distanceKm)}
                    </span>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {searchError && (
        <p
          role="status"
          className="mx-auto w-fit rounded-lg bg-red-700 px-3 py-2 text-center text-sm text-white shadow-lg"
        >
          {copy.searchError}
        </p>
      )}

      {(routeLoading || routeError) && (
        <div
          role="status"
          className={`rounded-xl px-3 py-2 text-sm font-semibold shadow ${
            routeError
              ? "bg-red-50 text-red-800 ring-1 ring-red-200"
              : "bg-white/95 text-slate-700 ring-1 ring-slate-200"
          }`}
        >
          {routeError ? copy.routeError : copy.routeLoading}
        </div>
      )}

      {routeState && selectedRoute && (
        <div className="route-result-panel rounded-[24px] bg-white/95 p-3 shadow-xl ring-1 ring-slate-200">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div
              className={`flex-1 rounded-xl border px-3 py-2 text-sm font-bold ${verdictClass[selectedRoute.riskLabel]}`}
              role="status"
            >
              {verdictLabels[selectedRoute.riskLabel]}
              <span className="mt-0.5 block text-xs font-medium opacity-80">
                {formatDuration(selectedRoute.durationSeconds)} ·{" "}
                {formatDistance(selectedRoute.distanceMeters)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRouteStateChange(null)}
              aria-label={copy.close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82]"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          {recommendationReason && (
            <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
              {recommendationReason}
            </p>
          )}

          {routeState.routes.length > 1 && (
            <div
              className="grid gap-1.5"
              role="radiogroup"
              aria-label={copy.routeAlternatives}
            >
              {routeState.routes.map((routeOption, index) => {
                const selected = index === routeState.selectedIndex;
                return (
                  <button
                    key={index}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() =>
                      onRouteStateChange({
                        ...routeState,
                        selectedIndex: index,
                      })
                    }
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82] ${
                      selected
                        ? "border-[#03ab82] bg-[#eef8f5] shadow-sm ring-1 ring-[#03ab82]"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block font-bold text-slate-900">
                        {index === 0
                          ? copy.routeRecommended
                          : `${copy.routeAlternative} ${index}`}
                      </span>
                      <span className="text-slate-600">
                        {formatDuration(routeOption.durationSeconds)} ·{" "}
                        {formatDistance(routeOption.distanceMeters)}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${riskBadgeClass[routeOption.riskLabel]}`}
                    >
                      {riskLabels[routeOption.riskLabel]} ·{" "}
                      {routeOption.riskScore}/100
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm">
            {selectedRoute.hazards.length > 0 ? (
              <>
                <p className="text-xs text-slate-600">
                  {selectedRoute.riskLabel === "low"
                    ? copy.routeAdvisoryLow
                    : copy.routeAdvisoryHazards}
                </p>
                <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto">
                  {selectedRoute.hazards.map((hazard) => (
                    <li key={hazard.report.id}>
                      <button
                        type="button"
                        onClick={() => onHazardSelect(hazard.report)}
                        className="w-full rounded-lg border border-slate-200 bg-white p-2 text-start transition hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                      >
                        <span className="font-semibold text-slate-900">
                          {copy.type[hazard.report.type]} ·{" "}
                          {copy.severityLabel[hazard.report.severity]}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-600">
                          {copy.routeHazardDistance}:{" "}
                          {Math.round(hazard.distanceMeters)} m ·{" "}
                          {copy.routeHazardAge}:{" "}
                          {new Intl.DateTimeFormat(language, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }).format(new Date(hazard.report.createdAt))}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="font-semibold text-emerald-700">
                {copy.routeNoHazards}
              </p>
            )}
            <button
              type="button"
              aria-expanded={explanationOpen}
              onClick={() => setExplanationOpen((value) => !value)}
              className="mt-2 text-start text-xs font-semibold text-slate-700 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              {copy.routeScoreHelp}
            </button>
            {explanationOpen && (
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {copy.routeScoreHelpText}
              </p>
            )}
            <a
              className="mt-2 inline-block font-bold text-slate-900 underline"
              href={googleMapsDirectionsUrl(routeState.request)}
              target="_blank"
              rel="noreferrer"
            >
              {copy.openGoogleMaps}
            </a>
          </div>
        </div>
      )}
    </>
  );
}
