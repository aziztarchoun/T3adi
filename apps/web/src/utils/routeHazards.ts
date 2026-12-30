import type { ReportDto, RouteOptionDto } from "@road-safety-map/shared";
import type { Translation } from "../i18n";
import { buildPath, locateOnPath } from "./drive";

export interface PlacedHazard {
  report: ReportDto;
  /** Metres from the start of the trip. */
  along: number;
  /** The same position as a share of the trip, from 0 to 1. */
  share: number;
}

/** Hazards of a route in driving order. "Passable" reports are not hazards. */
export function placeHazards(
  route: Pick<RouteOptionDto, "geometry" | "hazards">,
): PlacedHazard[] {
  const path = buildPath(route.geometry);
  return route.hazards
    .filter(({ report }) => report.severity !== "safe")
    .map(({ report }) => {
      const along = locateOnPath(path, report, null)?.along ?? 0;
      return { report, along, share: path.length ? along / path.length : 0 };
    })
    .sort((first, second) => first.along - second.along);
}

/** What is on the route, such as "3 dangers signalés, dont un impassable". */
export function summarizeHazards(hazards: PlacedHazard[], copy: Translation) {
  const total = hazards.length;
  if (total === 0) return copy.routeNoHazards;
  const blocked = hazards.filter(
    ({ report }) => report.severity === "blocked",
  ).length;
  if (total === 1) {
    return blocked ? copy.routeOneBlocked : copy.routeOneHazard;
  }
  const count = copy.routeHazardCount.replace("{count}", String(total));
  if (blocked === 0) return count;
  return `${count}${
    blocked === 1
      ? copy.routeWithOneBlocked
      : copy.routeWithBlocked.replace("{count}", String(blocked))
  }`;
}
