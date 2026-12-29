import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { RouteOptionDto, RouteRiskRequest } from "@road-safety-map/shared";
import { calculateRouteRisk } from "../api/reports";
import { searchPlaces, type SearchSuggestion } from "../api/search";
import type { Language, Translation } from "../i18n";
import { useIsMobile } from "../hooks/useIsMobile";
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
  onNeedLocation?: () => void;
  filtersOpen?: boolean;
  onFiltersToggle?: () => void;
  filterCount?: number;
}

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
  onNeedLocation,
  filtersOpen = false,
  onFiltersToggle,
  filterCount = 0,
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
  const [routeMode, setRouteMode] = useState(false);
  const skipSuggestionFetchRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();

  const bias = searchBias ?? userLocation;
  const biasLat = bias?.lat ?? null;
  const biasLng = bias?.lng ?? null;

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

  function selectPlace(suggestion: SearchSuggestion, autoRoute = false) {
    skipSuggestionFetchRef.current = true;
    setQuery(suggestion.name);
    setSelectedDestination(suggestion);
    setSuggestions([]);
    setActiveSuggestionIndex(-1);
    setSearchError(false);
    setRouteError(false);
    if (routeState) onRouteStateChange(null);
    onPlaceSelect({ lat: suggestion.lat, lng: suggestion.lng });
    if (autoRoute || routeMode) {
      void runRoute(suggestion);
    }
  }

  function handleRouteToggle() {
    if (routeState) {
      onRouteStateChange(null);
      setRouteMode(false);
      return;
    }
    if (routeMode) {
      setRouteMode(false);
      return;
    }
    setRouteMode(true);
    if (selectedDestination) {
      void runRoute(selectedDestination);
      return;
    }
    inputRef.current?.focus();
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

    if (selectedDestination && trimmed === selectedDestination.name) {
      if (routeMode && !routeState) void runRoute(selectedDestination);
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

  const isRouteModeOn = routeMode || Boolean(routeState);
  const routeToggleLabel = routeState
    ? copy.routeToggleActive
    : copy.routeToggle;

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="search-shell flex items-stretch gap-2"
        role="search"
      >
        <label className="sr-only" htmlFor="map-search">
          {copy.search}
        </label>

        <div className="search-pill">
          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            aria-label={copy.searchSubmit}
            className="search-submit-btn shrink-0"
          >
            {isSearching ? (
              <svg
                aria-hidden="true"
                className="h-5 w-5 animate-spin"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83" />
              </svg>
            ) : (
              <svg
                aria-hidden="true"
                className="h-[1.375rem] w-[1.375rem]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5" />
              </svg>
            )}
          </button>

          <input
            ref={inputRef}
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
            placeholder={
              isRouteModeOn
                ? copy.routeSearchPlaceholder
                : copy.searchPlaceholder
            }
            className="search-input"
          />

          <button
            type="button"
            onClick={onFiltersToggle}
            aria-label={copy.filters}
            aria-expanded={filtersOpen}
            className="search-filter-btn"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M4 7h16M7 12h10M10 17h4" />
            </svg>
            {filterCount > 0 && (
              <span className="filter-toggle-badge">{filterCount}</span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={handleRouteToggle}
          aria-label={routeToggleLabel}
          aria-pressed={isRouteModeOn}
          disabled={routeLoading}
          className={`route-mode-toggle shrink-0 ${isRouteModeOn ? "is-active" : ""}`}
        >
          {routeLoading ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5 animate-spin"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83" />
            </svg>
          ) : routeState ? (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM18 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM8 19h7a4 4 0 0 0 0-8H9a4 4 0 0 1 0-8h7" />
            </svg>
          )}
        </button>

        {!isMobile && (isSuggesting || suggestions.length > 0) && (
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

        {isMobile &&
          (isSuggesting || suggestions.length > 0) &&
          createPortal(
            <div
              id="map-search-suggestions"
              role="listbox"
              className="fixed left-0 right-0 bottom-0 z-[1800] flex flex-col overflow-hidden bg-white"
              style={{ top: "calc(4rem + 0.75rem + 3.25rem + 0.25rem)" }}
            >
              <div className="flex-1 overflow-y-auto overscroll-contain">
                {isSuggesting && (
                  <p
                    aria-live="polite"
                    className="border-b border-[#E9EEF0] px-4 py-3 text-[13px] text-[#4B5B68]"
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
                    className={`search-suggestion-item ${
                      activeSuggestionIndex === index ? "is-active" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectPlace(suggestion)}
                      className="search-suggestion-name flex min-h-[56px] w-full items-center gap-3 border-b border-[#E9EEF0] px-4 py-2 text-start"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F1F4F5] text-[#4B5B68]">
                        <svg
                          aria-hidden="true"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7Z" />
                          <circle cx="12" cy="9" r="2.5" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[#0F283C]">
                        {suggestion.name}
                      </span>
                      {suggestion.distanceKm !== null && (
                        <span className="shrink-0 text-[13px] text-[#4B5B68]">
                          {formatSuggestionDistance(suggestion.distanceKm)}
                        </span>
                      )}
                    </button>
                  </div>
                ))}
              </div>
              <div className="shrink-0 mx-4 my-3 rounded-[14px] bg-[#F1F4F5] px-3 py-2.5 text-[13px] text-[#4B5B68]">
                {copy.pasteLinkHint}
              </div>
            </div>,
            document.body,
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
    </>
  );
}
