import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  findGoogleMapsUrl,
  parseCoordinates,
  type RouteOptionDto,
  type RouteRiskRequest,
} from "@road-safety-map/shared";
import {
  placeFromCoordinates,
  resolveMapsLink,
  searchPlaces,
  type Place,
} from "../api/search";
import type { Language, Translation } from "../i18n";
import { useIsMobile } from "../hooks/useIsMobile";
import { readRecentPlaces, saveRecentPlace } from "../utils/recentPlaces";

export interface RouteSelection {
  request: RouteRiskRequest;
  routes: RouteOptionDto[];
  selectedIndex: number;
  /** Null when the trip starts at the user's own position. */
  originName: string | null;
  destinationName: string;
}

interface SearchRouteBarProps {
  language: Language;
  copy: Translation;
  searchBias: { lat: number; lng: number } | null;
  /** The place shown on the map, whether searched for or tapped. */
  place: Place | null;
  routeActive: boolean;
  routeLoading: boolean;
  routeError: string | null;
  onPlaceSelect: (place: Place, withRoute: boolean) => void;
  onClear: () => void;
  onRouteRequest: (place: Place) => void;
  onRouteClose: () => void;
  /** Lets the page hide what would cover the list of places. */
  onPanelChange: (open: boolean) => void;
  filtersOpen?: boolean;
  onFiltersToggle?: () => void;
  filterCount?: number;
}

const SUGGESTION_DELAY_MS = 300;

export default function SearchRouteBar({
  language,
  copy,
  searchBias,
  place,
  routeActive,
  routeLoading,
  routeError,
  onPlaceSelect,
  onClear,
  onRouteRequest,
  onRouteClose,
  onPanelChange,
  filtersOpen = false,
  onFiltersToggle,
  filterCount = 0,
}: SearchRouteBarProps) {
  const [query, setQuery] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<Place[]>(readRecentPlaces);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchStatus, setSearchStatus] = useState<
    "idle" | "loading" | "empty" | "failed" | "bad-link"
  >("idle");
  const [routeMode, setRouteMode] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  const trimmed = query.trim();
  const isPlaceQuery = place !== null && trimmed === place.name;
  // Rounded to about 1 km: small moves must not restart the search.
  const biasLat = searchBias ? Number(searchBias.lat.toFixed(2)) : null;
  const biasLng = searchBias ? Number(searchBias.lng.toFixed(2)) : null;
  const bias = useMemo(
    () =>
      biasLat !== null && biasLng !== null
        ? { lat: biasLat, lng: biasLng }
        : null,
    [biasLat, biasLng],
  );

  // Show the name of the place chosen on the map or in the list.
  const placeName = place?.name ?? "";
  useEffect(() => setQuery(placeName), [placeName]);

  // Close the list on a tap elsewhere. On phones the list is rendered outside
  // the form, so it has to be checked separately.
  useEffect(() => {
    if (!panelOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        formRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setPanelOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [panelOpen]);

  function selectPlace(next: Place) {
    if (!next.placeId.startsWith("point:")) {
      saveRecentPlace(next);
      setRecentPlaces(readRecentPlaces());
    }
    setQuery(next.name);
    setPanelOpen(false);
    setSuggestions([]);
    setSearchStatus("idle");
    setActiveIndex(-1);
    inputRef.current?.blur();
    onPlaceSelect(next, routeMode);
    setRouteMode(false);
  }
  const selectPlaceRef = useRef(selectPlace);
  selectPlaceRef.current = selectPlace;

  useEffect(() => {
    setActiveIndex(-1);
    if (!panelOpen || trimmed.length < 2 || isPlaceQuery) {
      setSuggestions([]);
      setSearchStatus("idle");
      return;
    }

    const point = parseCoordinates(trimmed);
    if (point) {
      setSuggestions([placeFromCoordinates(point)]);
      setSearchStatus("idle");
      return;
    }

    const isLink = findGoogleMapsUrl(trimmed) !== null;
    const controller = new AbortController();
    setSearchStatus("loading");
    const timeout = window.setTimeout(
      async () => {
        try {
          if (isLink) {
            const linked = await resolveMapsLink(
              trimmed,
              language,
              controller.signal,
            );
            if (controller.signal.aborted) return;
            selectPlaceRef.current(
              linked.name ? linked : placeFromCoordinates(linked),
            );
            return;
          }
          const results = await searchPlaces(
            trimmed,
            bias,
            language,
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setSuggestions(results);
          setSearchStatus(results.length === 0 ? "empty" : "idle");
        } catch {
          if (controller.signal.aborted) return;
          setSuggestions([]);
          setSearchStatus(isLink ? "bad-link" : "failed");
        }
      },
      isLink ? 0 : SUGGESTION_DELAY_MS,
    );

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [trimmed, panelOpen, isPlaceQuery, language, bias]);

  const showRecent = trimmed.length < 2 || isPlaceQuery;
  const items = showRecent ? recentPlaces : suggestions;
  const statusMessage = {
    idle: null,
    loading: copy.searching,
    empty: copy.searchError,
    failed: copy.searchUnavailable,
    "bad-link": copy.linkError,
  }[searchStatus];
  const showPanel =
    panelOpen && (isMobile || items.length > 0 || statusMessage !== null);
  useEffect(() => onPanelChange(showPanel), [onPanelChange, showPanel]);

  function handleRouteToggle() {
    if (routeActive) {
      onRouteClose();
      return;
    }
    if (place) {
      onRouteRequest(place);
      return;
    }
    setRouteMode((current) => !current);
    if (!routeMode) inputRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const choice = items[Math.max(activeIndex, 0)];
    if (!showRecent && choice && searchStatus !== "loading") {
      selectPlace(choice);
    } else {
      setPanelOpen(true);
    }
  }

  function formatSuggestionDistance(distanceKm: number) {
    if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
    const digits = distanceKm < 10 ? 1 : 0;
    return `${distanceKm.toFixed(digits)} ${copy.routeKmUnit}`;
  }

  const isRouteModeOn = routeMode || routeActive;
  const routeToggleLabel = routeActive
    ? copy.routeToggleActive
    : copy.routeToggle;
  const showBackButton = isMobile && panelOpen;

  const panelContent = (
    <>
      {statusMessage && (
        <p
          role="status"
          className="border-b border-[#E9EEF0] px-4 py-3 text-[14px] text-[#4B5B68]"
        >
          {statusMessage}
        </p>
      )}
      {showRecent && items.length > 0 && (
        <p className="px-4 pb-1 pt-3 text-[13px] font-semibold text-[#4B5B68]">
          {copy.recentSearches}
        </p>
      )}
      <div id="map-search-suggestions" role="listbox" aria-label={copy.search}>
        {items.map((item, index) => (
          <button
            key={item.placeId}
            id={`map-search-suggestion-${index}`}
            type="button"
            role="option"
            aria-selected={activeIndex === index}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => selectPlace(item)}
            className={`flex min-h-[56px] w-full items-center gap-3 border-b border-[#E9EEF0] px-4 py-2 text-start transition-colors last:border-b-0 hover:bg-[#FFF4D6] ${
              activeIndex === index ? "bg-[#FFF4D6]" : ""
            }`}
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
                {showRecent ? (
                  <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z" />
                ) : item.kind === "street" ? (
                  <path d="M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v3" />
                ) : item.kind === "city" ? (
                  <path d="M4 21V8l6-4v17M10 9h10v12M3 21h18M14 13h2M14 17h2" />
                ) : (
                  <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7ZM12 6.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z" />
                )}
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span
                dir="auto"
                className="block truncate text-left text-[15px] rtl:text-right font-semibold text-[#0F283C]"
              >
                {item.name}
              </span>
              {item.detail && (
                <span
                  dir="auto"
                  className="block truncate text-left text-[13px] rtl:text-right text-[#4B5B68]"
                >
                  {item.detail}
                </span>
              )}
            </span>
            {item.distanceKm !== null && (
              <span className="shrink-0 text-[13px] text-[#4B5B68]">
                {formatSuggestionDistance(item.distanceKm)}
              </span>
            )}
          </button>
        ))}
      </div>
    </>
  );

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
            type={showBackButton ? "button" : "submit"}
            onClick={showBackButton ? () => setPanelOpen(false) : undefined}
            aria-label={showBackButton ? copy.close : copy.searchSubmit}
            className="search-submit-btn shrink-0"
          >
            <svg
              aria-hidden="true"
              className={`h-[1.375rem] w-[1.375rem] ${showBackButton ? "rtl:-scale-x-100" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {showBackButton ? (
                <path d="M19 12H5M11 6l-6 6 6 6" />
              ) : (
                <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5" />
              )}
            </svg>
          </button>

          <input
            ref={inputRef}
            id="map-search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPanelOpen(true);
            }}
            onFocus={() => setPanelOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" && items.length > 0) {
                event.preventDefault();
                setActiveIndex((index) =>
                  Math.min(index + 1, items.length - 1),
                );
              } else if (event.key === "ArrowUp" && items.length > 0) {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === "Enter" && activeIndex >= 0) {
                event.preventDefault();
                const item = items[activeIndex];
                if (item) selectPlace(item);
              } else if (event.key === "Escape") {
                setPanelOpen(false);
              }
            }}
            autoComplete="off"
            enterKeyHint="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showPanel}
            aria-controls="map-search-suggestions"
            aria-activedescendant={
              activeIndex >= 0
                ? `map-search-suggestion-${activeIndex}`
                : undefined
            }
            aria-busy={searchStatus === "loading"}
            placeholder={
              isRouteModeOn
                ? copy.routeSearchPlaceholder
                : copy.searchPlaceholder
            }
            // Its own direction, so a long name shows its start. The placeholder
            // follows the page.
            dir={query ? "auto" : undefined}
            className="search-input text-left rtl:text-right"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onClear();
                inputRef.current?.focus();
              }}
              aria-label={copy.clearSearch}
              className="grid h-11 w-11 shrink-0 place-items-center text-[#4B5B68]"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}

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
          ) : routeActive ? (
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

        {showPanel && !isMobile && (
          <div
            ref={panelRef}
            className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30 max-h-[min(60vh,26rem)] overflow-y-auto rounded-[14px] bg-white shadow-[0_4px_20px_rgb(15_40_60/20%)]"
          >
            {panelContent}
          </div>
        )}

        {showPanel &&
          isMobile &&
          createPortal(
            <div
              ref={panelRef}
              // Covers the map only for search results. Before typing, the map
              // stays in view so a place can be tapped on it.
              className={`fixed left-0 right-0 z-[1350] flex flex-col bg-[#F8F8F6] ${
                trimmed && !isPlaceQuery
                  ? "bottom-0"
                  : "max-h-[calc(100dvh-4rem)] rounded-b-[18px] shadow-[0_4px_20px_rgb(15_40_60/20%)]"
              }`}
              style={{ top: "4rem", paddingTop: "4.5rem" }}
            >
              <div className="flex-1 overflow-y-auto overscroll-contain">
                {panelContent}
                <p className="mx-4 my-3 rounded-[14px] bg-[#F1F4F5] px-3 py-2.5 text-[13px] text-[#4B5B68]">
                  {copy.pasteLinkHint}
                </p>
              </div>
            </div>,
            document.body,
          )}
      </form>

      {(routeLoading || routeError) && !panelOpen && (
        <div
          role="status"
          className={`rounded-[14px] px-3 py-2.5 text-[14px] font-semibold shadow-[0_2px_10px_rgb(15_40_60/18%)] ${
            routeError ? "bg-red-50 text-red-800" : "bg-white text-[#0F283C]"
          }`}
        >
          {routeError ?? copy.routeLoading}
        </div>
      )}
    </>
  );
}
