import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { ReportDto, RouteOptionDto } from "@road-safety-map/shared";
import { fetchReports } from "../api/reports";
import {
  USELESS_ACCURACY_METERS,
  type UserLocation,
} from "../hooks/useUserLocation";
import { useWakeLock } from "../hooks/useWakeLock";
import type { Language, Translation } from "../i18n";
import {
  boundsAhead,
  buildPath,
  type DrivePath,
  type RouteHazardAhead,
  currentWarning,
  hazardsAhead,
  locateOnPath,
  matchHazards,
  roundDistance,
} from "../utils/drive";
import type { DriveSound } from "../utils/driveSound";

const WEB_BASE_URL = import.meta.env.BASE_URL;

const REFRESH_MS = 45_000;
const REFRESH_AHEAD_METERS = 6_000;
// The API returns at most this many reports for an area.
const REPORT_LIMIT = 100;
const OFF_ROUTE_METERS = 60;
const OFF_ROUTE_FIXES = 3;
const REROUTE_INTERVAL_MS = 20_000;
const GPS_LOST_MS = 15_000;
// Phones stop sending positions when parked, which is not a lost signal.
const MOVING_SPEED = 3;
const ARRIVAL_METERS = 50;
const NOTICE_MS = 9_000;

interface DriveModeProps {
  route: RouteOptionDto;
  destinationName: string;
  location: UserLocation | null;
  /** Why there is no position, when the reason is known. */
  locationMessage: string | null;
  lastFixAtRef: RefObject<number>;
  language: Language;
  copy: Translation;
  sound: DriveSound;
  onReroute: () => void;
  onStop: () => void;
}

// Only a hazard fills the panel with colour, so colour always means "look".
const warningStyle: Record<ReportDto["severity"], string> = {
  safe: "border-2 border-white bg-[#0F283C] text-white",
  caution: "border-2 border-white bg-[#FBB615] text-[#0F283C]",
  dangerous: "border-2 border-white bg-[#DC2626] text-white",
  // Near-black is quiet on its own; the thick frame makes it the loudest.
  blocked:
    "border-[6px] border-white bg-[#111827] text-white outline outline-[3px] outline-[#111827]",
};

const COUNTDOWN_DASHES = 10;
const displayFont = { fontFamily: "var(--font-display)" };
// Tunisia writes Arabic with Latin digits.
const numberLocale: Record<Language, string> = {
  ar: "ar-TN",
  fr: "fr",
  en: "en",
};

function signUrl({ severity, type }: ReportDto) {
  return `${WEB_BASE_URL}assets/markers/${severity}-${type}.svg`;
}

function formatAge(report: ReportDto, language: Language, copy: Translation) {
  const minutes = Math.floor(
    (Date.now() -
      new Date(report.lastConfirmedAt ?? report.createdAt).getTime()) /
      60_000,
  );
  if (!Number.isFinite(minutes)) return null;
  const elapsed = Math.max(0, minutes);
  const age = new Intl.RelativeTimeFormat(numberLocale[language], {
    numeric: "auto",
    style: "short",
  }).format(
    elapsed < 60 ? -elapsed : -Math.floor(elapsed / 60),
    elapsed < 60 ? "minute" : "hour",
  );
  return (
    report.lastConfirmedAt ? copy.driveConfirmedAgo : copy.driveReportedAgo
  ).replace("{age}", age);
}

export default function DriveMode({
  route,
  destinationName,
  location,
  locationMessage,
  lastFixAtRef,
  language,
  copy,
  sound,
  onReroute,
  onStop,
}: DriveModeProps) {
  useWakeLock();
  const path = useMemo(() => buildPath(route.geometry), [route]);
  // Kept with its route: a distance means nothing on a recalculated one.
  const [progress, setProgress] = useState<{
    path: DrivePath;
    along: number;
  } | null>(null);
  const along = progress?.path === path ? progress.along : null;
  const [isOffRoute, setIsOffRoute] = useState(false);
  const [isSignalOld, setIsSignalOld] = useState(false);
  const isGpsLost = isSignalOld || location === null;
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState<string | null>(copy.driveSafety);
  const [reports, setReports] = useState<ReportDto[]>(() =>
    route.hazards.map((hazard) => hazard.report),
  );
  const alongRef = useRef<number | null>(null);
  const offRouteFixesRef = useRef(0);
  const lastRerouteRef = useRef(0);
  const announcedRef = useRef(new Set<string>());
  const aheadRef = useRef<RouteHazardAhead[]>([]);
  const callbacksRef = useRef({ onReroute });
  callbacksRef.current = { onReroute };

  // A recalculated route starts over. Hazards announced but not reached yet
  // stay announced; those already passed count again if it leads back to them.
  useEffect(() => {
    announcedRef.current = new Set(
      aheadRef.current
        .filter(({ key }) => announcedRef.current.has(key))
        .map(({ report }) => `${report.id}:0`),
    );
    alongRef.current = null;
    offRouteFixesRef.current = 0;
    setIsOffRoute(false);
    setReports((current) => {
      const known = new Set(current.map((report) => report.id));
      const added = route.hazards
        .map((hazard) => hazard.report)
        .filter((report) => !known.has(report.id));
      return added.length > 0 ? [...current, ...added] : current;
    });
  }, [route]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  // Browsers stop the GPS of a hidden page, so say that alerts were missed.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        setNotice(copy.drivePaused);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, [copy]);

  // Follow the position along the route.
  useEffect(() => {
    if (!location) return;
    const accuracy = location.accuracy ?? 0;
    if (accuracy > USELESS_ACCURACY_METERS) return;
    const found = locateOnPath(path, location, alongRef.current);
    if (!found) return;

    if (found.offset > OFF_ROUTE_METERS + accuracy) {
      offRouteFixesRef.current += 1;
      if (offRouteFixesRef.current < OFF_ROUTE_FIXES) return;
      setIsOffRoute(true);
      if (Date.now() - lastRerouteRef.current > REROUTE_INTERVAL_MS) {
        lastRerouteRef.current = Date.now();
        callbacksRef.current.onReroute();
      }
      return;
    }
    offRouteFixesRef.current = 0;
    alongRef.current = found.along;
    setIsOffRoute(false);
    setProgress({ path, along: found.along });
  }, [location, path]);

  useEffect(() => {
    const speed = location?.speed ?? 0;
    const check = () =>
      setIsSignalOld(
        speed > MOVING_SPEED &&
          Date.now() - (lastFixAtRef.current ?? 0) > GPS_LOST_MS,
      );
    check();
    const interval = window.setInterval(check, 2_000);
    return () => window.clearInterval(interval);
  }, [location, lastFixAtRef]);

  // Pick up reports made, confirmed or cleared since the trip started.
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const bounds = boundsAhead(
        path,
        alongRef.current ?? 0,
        REFRESH_AHEAD_METERS,
      );
      try {
        const latest = await fetchReports(bounds);
        if (cancelled) return;
        const isComplete = latest.length < REPORT_LIMIT;
        const latestIds = new Set(latest.map((report) => report.id));
        setReports((current) => [
          ...latest,
          ...current.filter((report) => {
            if (latestIds.has(report.id)) return false;
            const isInside =
              report.lat >= bounds.south &&
              report.lat <= bounds.north &&
              report.lng >= bounds.west &&
              report.lng <= bounds.east;
            // Missing from a complete answer means it was cleared.
            return !(isInside && isComplete);
          }),
        ]);
      } catch {
        // No network: keep warning about the hazards already known.
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [path]);

  const hazards = useMemo(() => matchHazards(path, reports), [path, reports]);
  const isTracking = along !== null && !isOffRoute && !isGpsLost;
  const ahead = along === null ? [] : hazardsAhead(hazards, along);
  // Runs after the route effect above, which needs the previous list.
  useEffect(() => {
    if (along !== null) aheadRef.current = ahead;
  });
  const remaining = along === null ? path.length : path.length - along;
  const hasArrived = along !== null && remaining <= ARRIVAL_METERS;
  const warning =
    isTracking && !hasArrived
      ? currentWarning(ahead, along, location?.speed ?? null)
      : null;

  const warningKey = warning?.keys.join() ?? "";
  useEffect(() => {
    if (!warning) return;
    const isNew = warning.keys.some((key) => !announcedRef.current.has(key));
    if (!isNew) return;
    for (const key of warning.keys) announcedRef.current.add(key);
    sound.warn(warning.hazard.report.severity);
    // Runs once per group of hazards, not at every metre.
  }, [warningKey]);

  // Where the countdown began. It starts over for the next hazard.
  const countdownKey = warning?.hazard.key;
  const countdownStart = useMemo(
    () => warning?.hazardDistance ?? 0,
    [countdownKey],
  );
  const dashesLeft = warning
    ? Math.min(
        COUNTDOWN_DASHES,
        Math.ceil(
          (COUNTDOWN_DASHES * warning.hazardDistance) /
            Math.max(1, countdownStart),
        ),
      )
    : 0;

  function formatDistance(meters: number) {
    const rounded = roundDistance(meters);
    if (rounded < 1_000) return `${rounded} ${copy.driveMetersUnit}`;
    const kilometers = new Intl.NumberFormat(numberLocale[language], {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(meters / 1_000);
    return `${kilometers} ${copy.routeKmUnit}`;
  }

  function hazardName({ type }: ReportDto) {
    return type === "other" ? copy.driveOtherHazard : copy.type[type];
  }

  const next = ahead[0];
  const problem = isGpsLost
    ? (location === null && locationMessage) || copy.driveGpsLost
    : isOffRoute
      ? copy.driveOffRoute
      : null;
  const nextHazard =
    !problem && !hasArrived && next && along !== null
      ? { report: next.report, distance: next.along - along }
      : null;
  const nextAge = nextHazard && formatAge(nextHazard.report, language, copy);
  const statusText =
    problem ??
    (along === null
      ? copy.driveWaitingGps
      : hasArrived
        ? copy.driveArrived
        : copy.driveNothingAhead);
  const minutesLeft = Math.max(
    1,
    Math.round(
      ((route.durationSeconds / 60) * remaining) / Math.max(1, path.length),
    ),
  );
  const timeLeft =
    minutesLeft < 60
      ? `${minutesLeft} ${copy.routeMinutesShort}`
      : `${Math.floor(minutesLeft / 60)} ${copy.routeHoursShort} ${minutesLeft % 60} ${copy.routeMinutesShort}`;

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[1600] mx-auto max-w-[36rem] px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
        {warning ? (
          <div
            className={`rounded-[22px] p-3.5 shadow-[0_6px_24px_rgb(15_40_60/45%)] ${warningStyle[warning.hazard.report.severity]}`}
          >
            {/* Spoken once per hazard, not at every change of distance. */}
            <p role="alert" className="sr-only">
              {`${copy.severityLabel[warning.hazard.report.severity]}. ${hazardName(warning.hazard.report)}.`}
            </p>
            <div className="flex items-center gap-3.5">
              <div className="flex shrink-0 flex-col items-center gap-1.5">
                <img
                  src={signUrl(warning.hazard.report)}
                  alt=""
                  className="h-[clamp(88px,29vw,112px)] w-[clamp(88px,29vw,112px)]"
                />
                <p
                  style={displayFont}
                  className="whitespace-nowrap rounded-[8px] bg-[#FFFFFF] px-2.5 pb-2 pt-1.5 text-[40px] font-extrabold leading-none text-[#0F283C] ring-2 ring-[#0F283C]"
                >
                  {formatDistance(warning.hazardDistance)}
                </p>
              </div>
              <div className="min-w-0 flex-1">
                <p
                  style={displayFont}
                  className="text-[clamp(24px,7.5vw,28px)] font-extrabold leading-tight"
                >
                  {copy.severityLabel[warning.hazard.report.severity]}
                </p>
                <p className="text-[22px] font-bold leading-tight">
                  {hazardName(warning.hazard.report)}
                </p>
                {warning.others[0] && (
                  <div className="mt-3 flex items-center gap-2 text-[18px] font-semibold leading-tight">
                    <img
                      src={signUrl(warning.others[0].hazard.report)}
                      alt=""
                      className="h-9 w-9 shrink-0"
                    />
                    <p className="min-w-0">
                      {hazardName(warning.others[0].hazard.report)}{" "}
                      <span className="whitespace-nowrap">
                        {formatDistance(warning.others[0].distance)}
                      </span>
                    </p>
                  </div>
                )}
                {warning.others.length > 1 && (
                  <p className="mt-1 text-[18px] font-semibold leading-tight">
                    {copy.driveMoreHazards.replace(
                      "{count}",
                      String(warning.others.length - 1),
                    )}
                  </p>
                )}
              </div>
            </div>
            {/* The road left before the hazard, used up from the far end. */}
            <div aria-hidden="true" className="mt-3.5 flex gap-2">
              {Array.from({ length: COUNTDOWN_DASHES }, (_, index) => (
                <span
                  key={index}
                  className={`h-2 flex-1 rounded-full bg-current transition-opacity duration-300 motion-reduce:transition-none ${
                    index < dashesLeft ? "" : "opacity-25"
                  }`}
                />
              ))}
            </div>
          </div>
        ) : nextHazard ? (
          <div className="flex items-center gap-3 rounded-[18px] bg-[#F8F8F6] px-3.5 py-2.5 text-[#0F283C] shadow-[0_4px_20px_rgb(15_40_60/35%)]">
            <img
              src={signUrl(nextHazard.report)}
              alt=""
              className="h-11 w-11 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[18px] font-bold leading-tight">
                {hazardName(nextHazard.report)}
              </p>
              {nextAge && (
                <p className="text-[16px] leading-snug text-[#4B5B68]">
                  {nextAge}
                </p>
              )}
            </div>
            <p
              style={displayFont}
              className="shrink-0 whitespace-nowrap text-[26px] font-extrabold leading-none"
            >
              {formatDistance(nextHazard.distance)}
            </p>
          </div>
        ) : (
          <div
            role="status"
            className={`flex items-center justify-center gap-3 rounded-[18px] px-4 py-3.5 text-[18px] font-bold leading-snug text-[#0F283C] shadow-[0_4px_20px_rgb(15_40_60/35%)] ${
              problem ? "bg-[#FFF4D6]" : "bg-[#F8F8F6]"
            }`}
          >
            {problem && (
              <svg
                aria-hidden="true"
                className="shrink-0"
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {isGpsLost ? (
                  // A position marker, crossed out.
                  <path d="M12 21s7-6 7-11a7 7 0 0 0-11-5.700M5.300 8A7 7 0 0 0 5 10c0 5 7 11 7 11M3 3l18 18" />
                ) : (
                  // A road that bends back.
                  <path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v4.500h-4.500" />
                )}
              </svg>
            )}
            <span>{statusText}</span>
          </div>
        )}
        {notice && (
          <p className="mt-2 rounded-[14px] bg-[#FFF4D6] px-4 py-3 text-center text-[16px] font-semibold leading-snug text-[#0F283C] shadow-[0_2px_10px_rgb(15_40_60/18%)]">
            {notice}
          </p>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[1600] mx-auto flex max-w-[36rem] items-center gap-3 rounded-t-[22px] bg-[#F8F8F6] px-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] pt-4 shadow-[0_-4px_20px_rgb(15_40_60/18%)]">
        <div className="min-w-0 flex-1">
          <p
            style={displayFont}
            className="text-[28px] font-extrabold leading-tight text-[#0F283C]"
          >
            {timeLeft}
          </p>
          <p className="flex gap-2 text-[16px] text-[#4B5B68]">
            <span className="shrink-0 font-bold">
              {formatDistance(remaining)}
            </span>
            {/* Its own direction, so a long name is cut at its end. */}
            <span dir="auto" className="min-w-0 truncate">
              {destinationName}
            </span>
          </p>
        </div>
        <button
          type="button"
          aria-pressed={muted}
          aria-label={muted ? copy.driveUnmute : copy.driveMute}
          onClick={() => {
            sound.setMuted(!muted);
            setMuted(!muted);
          }}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-[#C9D1D6] bg-white text-[#0F283C] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
        >
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 9v6h4l5 4V5L8 9H4Z" />
            {muted ? (
              <path d="m17 9 5 6M22 9l-5 6" />
            ) : (
              <path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12" />
            )}
          </svg>
        </button>
        <button
          type="button"
          onClick={onStop}
          className="min-h-14 shrink-0 rounded-[14px] border-[1.5px] border-[#8795A0] bg-[#FFFFFF] px-4 text-[17px] font-bold text-[#0F283C] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
        >
          {copy.driveStop}
        </button>
      </div>
    </>
  );
}
