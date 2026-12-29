import { useState } from "react";
import type {
  ReportDto,
  RouteHazard,
  RouteOptionDto,
} from "@road-safety-map/shared";
import { googleMapsDirectionsUrl } from "../api/reports";
import type { Language, Translation } from "../i18n";
import type { RouteSelection } from "./SearchRouteBar";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

const riskBadgeStyle: Record<RouteOptionDto["riskLabel"], string> = {
  low: "bg-[#D9F2E1] text-[#14532D]",
  moderate: "bg-[#FDDD8A] text-[#0F283C]",
  high: "bg-red-100 text-red-800",
};

interface RouteSheetProps {
  routeState: RouteSelection;
  language: Language;
  copy: Translation;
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

function formatDistance(meters: number, copy: Translation): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} ${copy.routeKmUnit}`;
}

function formatRelativeAge(
  createdAt: string,
  lastConfirmedAt: string | null,
  language: Language,
): string {
  const timestamp = lastConfirmedAt ?? createdAt;
  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000),
  );
  if (!Number.isFinite(elapsedMinutes)) return "";
  const unit =
    elapsedMinutes < 60
      ? { value: -elapsedMinutes, unit: "minute" as const }
      : { value: -Math.floor(elapsedMinutes / 60), unit: "hour" as const };
  return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
    unit.value,
    unit.unit,
  );
}

export default function RouteSheet({
  routeState,
  language,
  copy,
  onClose,
  onHazardSelect,
  onRouteIndexChange,
}: RouteSheetProps) {
  const [explanationOpen, setExplanationOpen] = useState(false);

  const selectedRoute =
    routeState.routes[routeState.selectedIndex] ?? routeState.routes[0];
  if (!selectedRoute) return null;

  const verdictLevel: RouteOptionDto["riskLabel"] =
    selectedRoute.riskLabel === "low" &&
    selectedRoute.hazards.some(
      ({ report }: RouteHazard) =>
        report.severity === "dangerous" || report.severity === "blocked",
    )
      ? "moderate"
      : selectedRoute.riskLabel;

  const verdictLabels = {
    low: copy.routeVerdictClear,
    moderate: copy.routeVerdictCaution,
    high: copy.routeVerdictHigh,
  };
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
    const recommendedHazardIds = new Set(
      recommendedRoute.hazards.map((h: RouteHazard) => h.report.id),
    );
    const avoidedCount = fastestRoute.hazards.filter(
      (h: RouteHazard) => !recommendedHazardIds.has(h.report.id),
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

  const recommendationReason = getRecommendationReason();
  const headerSubtitle =
    routeState.routes.length === 1
      ? `${formatDuration(selectedRoute.durationSeconds, copy)} · ${formatDistance(selectedRoute.distanceMeters, copy)}`
      : (recommendationReason ?? null);

  return (
    <div className="route-sheet">
      {/* drag handle — mobile only */}
      <div
        aria-hidden="true"
        className="mx-auto mb-1 mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#C9D1D6] md:hidden"
      />

      <div className="flex flex-col gap-[14px] px-[18px] pb-[22px] pt-2">
        {/* header */}
        <div className="flex items-start -me-2.5">
          <div className="flex-1">
            <h2
              style={{ fontFamily: "var(--font-display)" }}
              className="text-[22px] font-extrabold leading-tight text-[#0F283C]"
            >
              {verdictLabels[verdictLevel]}
            </h2>
            {headerSubtitle && (
              <p className="mt-[3px] text-[14.5px] leading-snug text-[#4B5B68]">
                {headerSubtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-full text-[#0F283C] transition-colors hover:bg-[#0F283C]/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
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

        {/* route alternatives */}
        {routeState.routes.length > 1 && (
          <div
            role="radiogroup"
            aria-label={copy.routeAlternatives}
            className="flex flex-col gap-2"
          >
            {routeState.routes.map((route, index) => {
              const selected = index === routeState.selectedIndex;
              return (
                <button
                  key={index}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onRouteIndexChange(index)}
                  className={`flex min-h-[60px] w-full items-center justify-between gap-2 rounded-[14px] px-3 py-2 text-start transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2 ${
                    selected
                      ? "border-2 border-[#0F283C] bg-[#FFF4D6]"
                      : "border border-[#C9D1D6] bg-white hover:border-[#8795A0]"
                  }`}
                >
                  <span className="flex flex-col gap-[2px]">
                    <strong className="text-[15px] leading-snug text-[#0F283C]">
                      {index === 0
                        ? copy.routeRecommended
                        : `${copy.routeAlternative} ${index}`}
                    </strong>
                    <span className="text-[14px] leading-snug text-[#4B5B68]">
                      {formatDuration(route.durationSeconds, copy)} ·{" "}
                      {formatDistance(route.distanceMeters, copy)}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-[10px] py-[5px] text-[13px] font-bold leading-tight ${riskBadgeStyle[route.riskLabel]}`}
                  >
                    {riskLabels[route.riskLabel]} · {route.riskScore}/100
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* hazard rows */}
        {selectedRoute.hazards.length > 0 && (
          <div>
            {selectedRoute.hazards.map((hazard) => (
              <button
                key={hazard.report.id}
                type="button"
                onClick={() => onHazardSelect(hazard.report)}
                className="flex w-full items-center gap-3 border-t border-[#E3E7E9] py-1 text-start focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
                style={{ minHeight: "52px" }}
              >
                <img
                  src={`${WEB_BASE_URL}assets/markers/${hazard.report.severity}-${hazard.report.type}.png`}
                  alt=""
                  aria-hidden="true"
                  className="h-[34px] w-[34px] shrink-0 object-contain"
                />
                <span className="flex flex-1 flex-col gap-[1px]">
                  <strong className="text-[15px] leading-snug text-[#0F283C]">
                    {copy.type[hazard.report.type]} ·{" "}
                    {copy.severityLabel[hazard.report.severity]}
                  </strong>
                  <span className="text-[13.5px] leading-snug text-[#4B5B68]">
                    {Math.round(hazard.distanceMeters)} m ·{" "}
                    {formatRelativeAge(
                      hazard.report.createdAt,
                      hazard.report.lastConfirmedAt,
                      language,
                    )}
                  </span>
                </span>
                <svg
                  aria-hidden="true"
                  className="shrink-0 text-[#0F283C]"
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

        {selectedRoute.hazards.length === 0 && (
          <p className="text-[15px] font-semibold text-[#15803D]">
            {copy.routeNoHazards}
          </p>
        )}

        {/* Google Maps */}
        <a
          href={googleMapsDirectionsUrl(routeState.request)}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] bg-[#0F283C] px-3 py-1.5 text-[16px] font-bold text-white no-underline transition-colors hover:bg-[#1a3a52] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#FBB615] focus-visible:ring-offset-2"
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
            strokeLinejoin="round"
          >
            <path d="M9 6h9v9M18 6L6 18" />
          </svg>
          {copy.openGoogleMaps}
        </a>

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
      </div>
    </div>
  );
}
