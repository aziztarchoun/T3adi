import { useMemo, useRef, useState, type TouchEvent } from "react";
import type { ReportDto, RouteOptionDto } from "@road-safety-map/shared";
import { useIsMobile } from "../hooks/useIsMobile";
import type { Language, Translation } from "../i18n";
import { formatConfidence, formatKilometers } from "../utils/format";
import { googleMapsDirectionsUrl } from "../utils/googleMapsDirections";
import { placeHazards, summarizeHazards } from "../utils/routeHazards";
import { signUrl } from "../utils/signs";
import RoadStrip from "./RoadStrip";
import type { RouteSelection } from "./SearchRouteBar";

const SWIPE_PIXELS = 30;

interface RouteSheetProps {
  routeState: RouteSelection;
  language: Language;
  copy: Translation;
  /** On phones the card stays small until the driver asks for details. */
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onStart: () => void;
  onClose: () => void;
  onHazardSelect: (report: ReportDto) => void;
  onRouteIndexChange: (index: number) => void;
}

function formatDuration(seconds: number, copy: Translation): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} ${copy.routeMinutesShort}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0
    ? `${hours} ${copy.routeHoursShort} ${rest} ${copy.routeMinutesShort}`
    : `${hours} ${copy.routeHoursShort}`;
}

export default function RouteSheet({
  routeState,
  language,
  copy,
  expanded,
  onExpandedChange,
  onStart,
  onClose,
  onHazardSelect,
  onRouteIndexChange,
}: RouteSheetProps) {
  const [explanationOpen, setExplanationOpen] = useState(false);
  const isMobile = useIsMobile();
  const swipeStartRef = useRef<number | null>(null);
  const directionsUrl = useMemo(
    () =>
      googleMapsDirectionsUrl(
        routeState.request,
        routeState.routes,
        routeState.selectedIndex,
      ),
    [routeState],
  );

  const placedHazards = useMemo(
    () => routeState.routes.map(placeHazards),
    [routeState.routes],
  );

  const selectedRoute =
    routeState.routes[routeState.selectedIndex] ?? routeState.routes[0];
  if (!selectedRoute) return null;

  const riskLabels = {
    low: copy.routeRiskLow,
    moderate: copy.routeRiskModerate,
    high: copy.routeRiskHigh,
  };

  const recommendedRoute = routeState.routes[0];
  const fastestRoute = routeState.routes.reduce<RouteOptionDto | null>(
    (fastest, route) =>
      !fastest || route.durationSeconds < fastest.durationSeconds
        ? route
        : fastest,
    null,
  );

  function getRecommendationReason(): string | null {
    if (routeState.routes.length <= 1 || !recommendedRoute || !fastestRoute) {
      return null;
    }
    if (recommendedRoute.durationSeconds <= fastestRoute.durationSeconds) {
      return copy.routeRecommendFastest;
    }
    const fastestHazards =
      placedHazards[routeState.routes.indexOf(fastestRoute)] ?? [];
    const recommendedHazardIds = new Set(
      placedHazards[0]?.map(({ report }) => report.id),
    );
    const avoidedCount = fastestHazards.filter(
      ({ report }) => !recommendedHazardIds.has(report.id),
    ).length;
    const extraSeconds =
      recommendedRoute.durationSeconds - fastestRoute.durationSeconds;
    const extraTime =
      extraSeconds <= 0
        ? copy.routeRecommendSameTime
        : `+${formatDuration(extraSeconds, copy)}`;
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

  // French puts a space before a colon.
  const colon = language === "fr" ? " : " : ": ";
  const recommendationReason = getRecommendationReason();
  const hazards = placedHazards[routeState.routes.indexOf(selectedRoute)] ?? [];
  // Desktop has room beside the map, so the details are always shown there.
  const showDetails = expanded || !isMobile;

  function handleSwipeEnd(event: TouchEvent) {
    const endY = event.changedTouches[0]?.clientY;
    const startY = swipeStartRef.current;
    swipeStartRef.current = null;
    if (startY === null || endY === undefined) return;
    if (startY - endY > SWIPE_PIXELS) onExpandedChange(true);
    if (endY - startY > SWIPE_PIXELS) onExpandedChange(false);
  }

  return (
    <section className="route-sheet" aria-label={copy.directions}>
      <div
        className="sticky top-0 z-10 touch-none bg-inherit pt-2.5"
        onTouchStart={(event) => {
          swipeStartRef.current = event.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={handleSwipeEnd}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-1 h-1 w-10 rounded-full bg-[#C9D1D6] md:hidden"
        />
        <div className="flex items-start gap-1 pe-2 ps-[18px]">
          <div className="min-w-0 flex-1 pt-1">
            <h2
              style={{ fontFamily: "var(--font-display)" }}
              className="text-[19px] font-extrabold leading-tight text-[#0F283C]"
            >
              {summarizeHazards(hazards, copy)}
            </h2>
            {hazards.length === 0 && (
              <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[#0F283C]">
                {copy.noReportsNotClear}
              </p>
            )}
            <p
              dir="auto"
              className="mt-[3px] truncate text-start text-[14px] leading-snug text-[#4B5B68]"
            >
              {routeState.originName ?? copy.yourLocation} →{" "}
              {routeState.destinationName}
            </p>
            {recommendationReason && (
              <p className="mt-1 text-[14px] font-semibold leading-snug text-[#0F283C]">
                {selectedRoute !== recommendedRoute &&
                  `${copy.routeRecommended}${colon}`}
                {recommendationReason}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.routeToggleActive}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0F283C] transition-colors hover:bg-[#0F283C]/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 px-[18px] pb-[max(1rem,env(safe-area-inset-bottom,0px))] pt-2.5">
        <div
          role="radiogroup"
          aria-label={copy.routeAlternatives}
          className="flex flex-col gap-2"
        >
          {routeState.routes.map((route, index) => {
            const selected = route === selectedRoute;
            const name =
              index === 0
                ? copy.routeRecommended
                : `${copy.routeAlternative} ${index}`;
            return (
              <button
                key={index}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={[
                  routeState.routes.length > 1 ? name : null,
                  formatDuration(route.durationSeconds, copy),
                  formatKilometers(route.distanceMeters, language, copy),
                  summarizeHazards(placedHazards[index] ?? [], copy),
                ]
                  .filter(Boolean)
                  .join(", ")}
                onClick={() => onRouteIndexChange(index)}
                className={`flex items-center gap-4 rounded-[14px] border-2 px-3 py-2 text-start transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2 ${
                  selected
                    ? "border-[#0F283C] bg-[#FFF4D6]"
                    : "border-[#C9D1D6] bg-white hover:border-[#8795A0]"
                }`}
              >
                <RoadStrip hazards={placedHazards[index] ?? []} />
                {/* Same width on every row, so the roads line up. */}
                <span className="min-w-[5.25rem] shrink-0 text-end">
                  <strong className="block whitespace-nowrap text-[17px] leading-snug text-[#0F283C]">
                    {formatDuration(route.durationSeconds, copy)}
                  </strong>
                  <span className="block whitespace-nowrap text-[14px] leading-snug text-[#4B5B68]">
                    {formatKilometers(route.distanceMeters, language, copy)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onStart}
            className="flex min-h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[14px] bg-[#FBB615] px-1.5 text-[clamp(13px,4vw,15px)] font-bold text-[#0F283C] transition-colors hover:bg-[#E5A20A] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M12 2 21 21l-9-4.500L3 21 12 2Z" />
            </svg>
            {/* Stacked, so the row still fits at 320 px. */}
            <span className="flex flex-col items-center leading-tight">
              <span>{copy.driveStart}</span>
              <span className="text-[12px] font-semibold">
                {copy.driveBeta}
              </span>
            </span>
          </button>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-[14px] border-[1.5px] border-[#8795A0] bg-white px-1.5 text-[clamp(13px,4vw,15px)] font-bold text-[#0F283C] no-underline transition-colors hover:bg-[#F1F4F5] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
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
              strokeLinejoin="round"
            >
              <path d="M9 6h9v9M18 6L6 18" />
            </svg>
            Google Maps
          </a>
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? copy.showMap : copy.routeDetails}
            onClick={() => onExpandedChange(!expanded)}
            className="flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1 rounded-[14px] border border-[#C9D1D6] bg-white px-2 text-[15px] font-bold text-[#0F283C] transition-colors hover:bg-[#F1F4F5] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] md:hidden"
          >
            {hazards.length > 0 && <span>{hazards.length}</span>}
            <svg
              aria-hidden="true"
              className={expanded ? "rotate-180" : ""}
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 15 6-6 6 6" />
            </svg>
          </button>
        </div>

        {showDetails && (
          <>
            {hazards.length > 0 && (
              <div>
                {hazards.map(({ report, along }) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => onHazardSelect(report)}
                    className="flex min-h-14 w-full items-center gap-3 border-t border-[#C9D1D6] py-1.5 text-start focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
                  >
                    <img
                      src={signUrl(report)}
                      alt=""
                      className="h-10 w-10 shrink-0"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <strong className="text-[15px] leading-snug text-[#0F283C]">
                        {copy.type[report.type]},{" "}
                        {copy.severityLabel[report.severity]}
                      </strong>
                      <span className="text-[14px] leading-snug text-[#4B5B68]">
                        {[
                          copy.routeFromStart.replace(
                            "{distance}",
                            formatKilometers(along, language, copy),
                          ),
                          formatConfidence(report, language, copy),
                        ].join(" · ")}
                      </span>
                    </span>
                    <svg
                      aria-hidden="true"
                      className="shrink-0 text-[#0F283C] rtl:rotate-180"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                ))}
              </div>
            )}

            {/* "Low risk" on an empty route would read as a clear road. */}
            {hazards.length > 0 && (
              <>
                <p className="text-[14px] text-[#0F283C]">
                  {copy.routeRisk}
                  {colon}
                  <strong>{riskLabels[selectedRoute.riskLabel]}</strong>
                </p>
                {/* score help */}
                <button
                  type="button"
                  aria-expanded={explanationOpen}
                  onClick={() => setExplanationOpen((v) => !v)}
                  className="min-h-8 self-start border-0 bg-transparent text-[13.5px] text-[#4B5B68] underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
                >
                  {copy.routeScoreHelp}
                </button>
                {explanationOpen && (
                  <p className="text-[13px] leading-relaxed text-[#4B5B68]">
                    {copy.routeScoreHelpText}
                  </p>
                )}
              </>
            )}
            <p className="text-[13px] leading-relaxed text-[#4B5B68]">
              {copy.driveHint}
            </p>
            <p className="text-[13px] leading-relaxed text-[#4B5B68]">
              {copy.googleMapsStopsHint}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
