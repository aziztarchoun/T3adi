import type { ReportDto } from "@road-safety-map/shared";

type LatLng = { lat: number; lng: number };

export interface DrivePath {
  points: Array<[number, number]>;
  /** Metres from the start of the route to each point. */
  distances: number[];
  length: number;
}

export interface PathPosition {
  /** Metres from the start of the route. */
  along: number;
  /** Metres between the position and the road. */
  offset: number;
}

export interface RouteHazardAhead {
  report: ReportDto;
  along: number;
  /** Report and pass: a route can use the same road twice. */
  key: string;
}

// Reports are placed where the reporter stood, so allow for GPS error, but
// not so much that a hazard on a parallel road sets off an alert.
const HAZARD_CORRIDOR_METERS = 60;
const PASSED_METERS = 15;
const WARNING_SECONDS = 25;
const MIN_WARNING_METERS = 250;
const MAX_WARNING_METERS = 900;
// Hazards this close together are announced once, as a group.
const GROUP_METERS = 200;
// How far the position may move along the route between two GPS fixes.
const SEARCH_BEHIND_METERS = 200;
const SEARCH_AHEAD_METERS = 2_000;
const ON_ROAD_METERS = 60;
// Moving 50 m along the route counts as much as being 1 m off the road. It
// keeps the car in its lane where the route returns on the other side.
const JUMP_PENALTY = 0.02;

export function buildPath(points: Array<[number, number]>): DrivePath {
  const distances: number[] = [];
  let length = 0;
  points.forEach((point, index) => {
    const previous = points[index - 1];
    if (previous) {
      const dy = (point[0] - previous[0]) * 110_540;
      const dx =
        (point[1] - previous[1]) *
        111_320 *
        Math.cos((point[0] * Math.PI) / 180);
      length += Math.hypot(dx, dy);
    }
    distances.push(length);
  });
  return { points, distances, length };
}

/** The nearest point of each segment between two distances. */
function pointsBetween(
  path: DrivePath,
  position: LatLng,
  from: number,
  to: number,
): PathPosition[] {
  const metersPerLng = 111_320 * Math.cos((position.lat * Math.PI) / 180);
  const found: PathPosition[] = [];
  for (let index = 1; index < path.points.length; index += 1) {
    const start = path.points[index - 1];
    const end = path.points[index];
    const startAlong = path.distances[index - 1] ?? 0;
    const endAlong = path.distances[index] ?? 0;
    if (!start || !end || endAlong < from || startAlong > to) continue;
    const ax = (start[1] - position.lng) * metersPerLng;
    const ay = (start[0] - position.lat) * 110_540;
    const dx = (end[1] - start[1]) * metersPerLng;
    const dy = (end[0] - start[0]) * 110_540;
    const lengthSquared = dx * dx + dy * dy;
    const t =
      lengthSquared === 0
        ? 0
        : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
    const offset = Math.hypot(ax + t * dx, ay + t * dy);
    found.push({ along: startAlong + t * (endAlong - startAlong), offset });
  }
  return found;
}

function lowest(
  positions: PathPosition[],
  score: (position: PathPosition) => number,
): PathPosition | null {
  return positions.reduce<PathPosition | null>(
    (best, position) =>
      !best || score(position) < score(best) ? position : best,
    null,
  );
}

/**
 * Finds the position on the route. `previousAlong` keeps it from jumping
 * where a route crosses itself or comes back along the same road.
 */
export function locateOnPath(
  path: DrivePath,
  position: LatLng,
  previousAlong: number | null,
): PathPosition | null {
  if (previousAlong !== null) {
    const nearby = lowest(
      pointsBetween(
        path,
        position,
        previousAlong - SEARCH_BEHIND_METERS,
        previousAlong + SEARCH_AHEAD_METERS,
      ).filter(({ offset }) => offset <= ON_ROAD_METERS),
      ({ along, offset }) =>
        offset + Math.abs(along - previousAlong) * JUMP_PENALTY,
    );
    if (nearby) return nearby;
  }
  return lowest(
    pointsBetween(path, position, 0, path.length),
    ({ offset }) => offset,
  );
}

/** Hazards on the route, in driving order, once for each time it is passed. */
export function matchHazards(
  path: DrivePath,
  reports: ReportDto[],
): RouteHazardAhead[] {
  return reports
    .filter(
      ({ severity, status, confidence }) =>
        severity !== "safe" && status === "active" && confidence > 0,
    )
    .flatMap((report) => {
      const passes: PathPosition[] = [];
      for (const point of pointsBetween(path, report, 0, path.length)) {
        if (point.offset > HAZARD_CORRIDOR_METERS) continue;
        const last = passes.at(-1);
        if (!last || point.along - last.along > GROUP_METERS) {
          passes.push(point);
        } else if (point.offset < last.offset) {
          passes[passes.length - 1] = point;
        }
      }
      return passes.map(({ along }, pass) => ({
        report,
        along,
        key: `${report.id}:${pass}`,
      }));
    })
    .sort((first, second) => first.along - second.along);
}

export function hazardsAhead(hazards: RouteHazardAhead[], along: number) {
  return hazards.filter((hazard) => hazard.along > along - PASSED_METERS);
}

/** Distance at which to warn, so the driver always has time to slow down. */
export function warningDistance(speedMetersPerSecond: number | null): number {
  return Math.max(
    MIN_WARNING_METERS,
    Math.min(MAX_WARNING_METERS, (speedMetersPerSecond ?? 0) * WARNING_SECONDS),
  );
}

const SEVERITY_ORDER: ReportDto["severity"][] = [
  "safe",
  "caution",
  "dangerous",
  "blocked",
];

export interface HazardWarning {
  /** The most serious hazard of the group. */
  hazard: RouteHazardAhead;
  /** Every hazard covered by this warning. */
  keys: string[];
  /** Metres to the first hazard of the group. */
  distance: number;
  /** Metres to `hazard`, which can be further than the first one. */
  hazardDistance: number;
  /** The rest of the group in driving order, each with its own distance. */
  others: Array<{ hazard: RouteHazardAhead; distance: number }>;
}

/** The warning to show now, or null when nothing is close enough. */
export function currentWarning(
  ahead: RouteHazardAhead[],
  along: number,
  speed: number | null,
): HazardWarning | null {
  const first = ahead[0];
  if (!first || first.along - along > warningDistance(speed)) return null;
  const group = ahead.filter(
    (hazard) => hazard.along - first.along <= GROUP_METERS,
  );
  const worst = group.reduce((current, hazard) =>
    SEVERITY_ORDER.indexOf(hazard.report.severity) >
    SEVERITY_ORDER.indexOf(current.report.severity)
      ? hazard
      : current,
  );
  const distanceTo = (hazard: RouteHazardAhead) =>
    Math.max(0, hazard.along - along);
  return {
    hazard: worst,
    keys: group.map((hazard) => hazard.key),
    distance: distanceTo(first),
    hazardDistance: distanceTo(worst),
    others: group
      .filter((hazard) => hazard !== worst)
      .map((hazard) => ({ hazard, distance: distanceTo(hazard) })),
  };
}

/** 430 → 450: a driver needs the scale, not the exact number. */
export function roundDistance(meters: number) {
  return Math.max(50, Math.round(meters / 50) * 50);
}

/** Map area around the next stretch of road. */
export function boundsAhead(path: DrivePath, along: number, meters: number) {
  const padding = 0.003;
  const stretch = path.points.filter((_, index) => {
    const from = path.distances[Math.max(0, index - 1)] ?? 0;
    const to = path.distances[index + 1] ?? path.length;
    return to >= along && from <= along + meters;
  });
  const lats = stretch.map(([lat]) => lat);
  const lngs = stretch.map(([, lng]) => lng);
  return {
    south: Math.min(...lats) - padding,
    north: Math.max(...lats) + padding,
    west: Math.min(...lngs) - padding,
    east: Math.max(...lngs) + padding,
  };
}
