import type { RouteOptionDto, RouteRiskRequest } from "@road-safety-map/shared";

type LatLng = [number, number];

// Google Maps ignores more than three waypoints in mobile browsers.
const MAX_WAYPOINTS = 3;
const SHORT_TRIP_METERS = 2_000;
// Farther apart than this, two routes are on different roads.
const SAME_ROAD_METERS = 150;

function toMeters([lat, lng]: LatLng, originLat: number): LatLng {
  return [lat * 110_540, lng * 111_320 * Math.cos((originLat * Math.PI) / 180)];
}

function distanceToSegment(point: LatLng, start: LatLng, end: LatLng) {
  const [py, px] = toMeters(point, point[0]);
  const [ay, ax] = toMeters(start, point[0]);
  const [by, bx] = toMeters(end, point[0]);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared),
        );
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function isOnRoute(point: LatLng, route: LatLng[]) {
  return route.some((start, index) => {
    const end = route[index + 1];
    return end && distanceToSegment(point, start, end) <= SAME_ROAD_METERS;
  });
}

/**
 * Points that make Google Maps follow `route` instead of choosing its own.
 * They sit on the part that differs from the other options, in the middle of
 * long straight segments, where Google cannot mistake a side road for it.
 */
export function pickWaypoints(route: LatLng[], others: LatLng[][]): LatLng[] {
  const segments = route.slice(1).map((end, index) => {
    const start = route[index] as LatLng;
    const middle: LatLng = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
    const [ay, ax] = toMeters(start, start[0]);
    const [by, bx] = toMeters(end, start[0]);
    return { middle, length: Math.hypot(bx - ax, by - ay) };
  });
  const distinct = segments.filter(
    ({ middle }) =>
      others.length > 0 && !others.some((other) => isOnRoute(middle, other)),
  );
  const candidates = distinct.length > 0 ? distinct : segments;
  const tripLength = segments.reduce((sum, { length }) => sum + length, 0);
  const total = candidates.reduce((sum, { length }) => sum + length, 0);
  if (total === 0) return [];

  const count = tripLength < SHORT_TRIP_METERS ? 1 : MAX_WAYPOINTS;
  const longest: Array<{ middle: LatLng; length: number } | null> =
    Array(count).fill(null);
  // One waypoint per equal share of the route, away from the share's edges.
  let travelled = 0;
  for (const segment of candidates) {
    const position = ((travelled + segment.length / 2) / total) * count;
    travelled += segment.length;
    const share = Math.min(count - 1, Math.floor(position));
    const isCentral = Math.abs(position - share - 0.5) <= 0.35;
    const current = longest[share];
    if (isCentral && (!current || segment.length > current.length)) {
      longest[share] = segment;
    }
  }
  return longest.flatMap((segment) => (segment ? [segment.middle] : []));
}

export function googleMapsDirectionsUrl(
  request: RouteRiskRequest,
  routes: RouteOptionDto[],
  selectedIndex: number,
): string {
  const params = new URLSearchParams({
    api: "1",
    origin: `${request.originLat},${request.originLng}`,
    destination: `${request.destinationLat},${request.destinationLng}`,
    travelmode: "driving",
  });
  const selected = routes[selectedIndex];
  const waypoints = selected
    ? pickWaypoints(
        selected.geometry,
        routes
          .filter((route) => route !== selected)
          .map((route) => route.geometry),
      )
    : [];
  if (waypoints.length > 0) {
    params.set(
      "waypoints",
      waypoints
        .map(([lat, lng]) => `${lat.toFixed(5)},${lng.toFixed(5)}`)
        .join("|"),
    );
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
