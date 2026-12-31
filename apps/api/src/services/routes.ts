import type {
  ConfidenceLevel,
  ReportDto,
  RouteHazard,
  RouteOptionDto,
  RouteRiskDto,
  RouteRiskRequest,
} from "@road-safety-map/shared";
import { getReportFreshness, listReports } from "./reports.js";

type OsrmResponse = {
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: Array<[number, number]> };
  }>;
};

type OrsResponse = {
  features?: Array<{
    geometry?: { coordinates?: Array<[number, number]> };
    properties?: {
      summary?: { distance?: number; duration?: number };
    };
  }>;
};

type RawRoute = {
  geometry: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
};

// HeiGIT replaced api.openrouteservice.org with this URL (November 2026).
const DEFAULT_ORS_URL = "https://api.heigit.org/openrouteservice";
const DEFAULT_OSRM_URL = "https://router.project-osrm.org";
const ROUTE_TIMEOUT_MS = 10_000;

const severityWeight: Record<ReportDto["severity"], number> = {
  caution: 1,
  dangerous: 2,
  blocked: 3,
};

const confidenceWeight: Record<ConfidenceLevel, number> = {
  confirmed: 1,
  unconfirmed: 0.7,
  contested: 0.4,
};

function recency(report: ReportDto) {
  return getReportFreshness(
    report.type,
    report.lastConfirmedAt ? new Date(report.lastConfirmedAt) : null,
    new Date(report.createdAt),
  ).recencyFactor;
}

// Equirectangular projection around a fixed latitude, good enough for
// short distances (route proximity checks in the 0-150 m range).
function projectMeters(
  point: [number, number],
  latitude: number,
): [number, number] {
  const metersPerDegreeLng = 111_320 * Math.cos((latitude * Math.PI) / 180);
  return [point[0] * metersPerDegreeLng, point[1] * 110_540];
}

function pointToSegmentDistanceMeters(
  point: [number, number],
  start: [number, number],
  end: [number, number],
): number {
  const originLat = (point[1] + start[1] + end[1]) / 3;
  const [px, py] = projectMeters(point, originLat);
  const [ax, ay] = projectMeters(start, originLat);
  const [bx, by] = projectMeters(end, originLat);
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared),
  );
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function nearestRouteDistance(
  point: [number, number],
  geometry: Array<[number, number]>,
): number {
  let nearest = Number.POSITIVE_INFINITY;
  for (let index = 0; index < geometry.length - 1; index += 1) {
    const start = geometry[index];
    const end = geometry[index + 1];
    if (!start || !end) continue;
    nearest = Math.min(
      nearest,
      pointToSegmentDistanceMeters(point, start, end),
    );
  }
  return nearest;
}

function geometryBounds(geometries: Array<Array<[number, number]>>) {
  let south = Number.POSITIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  let west = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  for (const geometry of geometries) {
    for (const [lng, lat] of geometry) {
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      west = Math.min(west, lng);
      east = Math.max(east, lng);
    }
  }
  const padding = 0.02;
  return {
    south: Math.max(-90, south - padding),
    west: Math.max(-180, west - padding),
    north: Math.min(90, north + padding),
    east: Math.min(180, east + padding),
  };
}

function resolveProvider(): {
  provider: "ors" | "osrm";
  apiKey?: string;
  baseUrl: string;
} {
  const provider = process.env.ROUTING_PROVIDER;
  const apiKey = process.env.ORS_API_KEY ?? process.env.ROUTING_API_KEY;
  if (provider === "osrm") {
    return {
      provider: "osrm",
      apiKey,
      baseUrl: process.env.ROUTING_PROVIDER_URL ?? DEFAULT_OSRM_URL,
    };
  }
  if (provider === "ors" || apiKey) {
    return {
      provider: "ors",
      apiKey,
      baseUrl:
        process.env.ROUTING_PROVIDER_URL ??
        process.env.ORS_URL ??
        DEFAULT_ORS_URL,
    };
  }
  // No key configured yet (local development without an ORS key): keep a
  // demo fallback so the map still works, but make it obvious in logs.
  if (process.env.NODE_ENV !== "test") {
    console.warn(
      "ORS_API_KEY is not set; falling back to the OSRM demo server. Do not use this in production.",
    );
  }
  return {
    provider: "osrm",
    apiKey: undefined,
    baseUrl: process.env.ROUTING_PROVIDER_URL ?? DEFAULT_OSRM_URL,
  };
}

/** No drivable road connects the two points, or none is near one of them. */
export class NoRouteError extends Error {}

// ORS only looks 350 m around a point by default, so a tap on a beach or a
// large field found no road.
const MAX_ROAD_SNAP_METERS = 5_000;
// ORS refuses to compute alternatives for trips over 100 km by road.
const MAX_ALTERNATIVES_KM = 90;
// "Route not found" and "no routable point near the coordinate".
const ORS_NO_ROUTE_CODES = [2009, 2010];
const OSRM_NO_ROUTE_CODES = ["NoRoute", "NoSegment"];

async function fetchOrsRoutes(
  request: RouteRiskRequest,
  baseUrl: string,
  apiKey: string,
): Promise<RawRoute[]> {
  const [originX, originY] = projectMeters(
    [request.originLng, request.originLat],
    request.originLat,
  );
  const [destinationX, destinationY] = projectMeters(
    [request.destinationLng, request.destinationLat],
    request.originLat,
  );
  const straightLineKm =
    Math.hypot(destinationX - originX, destinationY - originY) / 1000;

  if (straightLineKm <= MAX_ALTERNATIVES_KM) {
    try {
      return await requestOrsRoutes(request, baseUrl, apiKey, true);
    } catch (error) {
      // The road can still be over the limit. One route is better than none.
      if (!(error instanceof OrsRequestError)) throw error;
    }
  }
  return requestOrsRoutes(request, baseUrl, apiKey, false);
}

/** ORS rejected the request itself (400), as opposed to being unavailable. */
class OrsRequestError extends Error {}

async function requestOrsRoutes(
  request: RouteRiskRequest,
  baseUrl: string,
  apiKey: string,
  withAlternatives: boolean,
): Promise<RawRoute[]> {
  const response = await fetch(
    `${baseUrl.replace(/\/$/, "")}/v2/directions/driving-car/geojson`,
    {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
        Accept: "application/geo+json",
      },
      body: JSON.stringify({
        coordinates: [
          [request.originLng, request.originLat],
          [request.destinationLng, request.destinationLat],
        ],
        radiuses: [MAX_ROAD_SNAP_METERS, MAX_ROAD_SNAP_METERS],
        ...(withAlternatives
          ? {
              alternative_routes: {
                target_count: 2,
                weight_factor: 1.4,
                share_factor: 0.6,
              },
            }
          : {}),
        instructions: false,
      }),
      signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS),
    },
  );
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as {
      error?: { code?: number };
    } | null;
    const code = failure?.error?.code;
    const message = `Routing provider returned ${response.status} (code ${code ?? "none"})`;
    if (code && ORS_NO_ROUTE_CODES.includes(code)) {
      throw new NoRouteError(message);
    }
    if (response.status === 400) throw new OrsRequestError(message);
    throw new Error(message);
  }
  const body = (await response.json()) as OrsResponse;
  const routes = (body.features ?? [])
    .map((feature): RawRoute | null => {
      const coordinates = feature.geometry?.coordinates;
      if (!coordinates || coordinates.length < 2) return null;
      const summary = feature.properties?.summary;
      return {
        geometry: coordinates,
        distanceMeters: Math.round(summary?.distance ?? 0),
        durationSeconds: Math.round(summary?.duration ?? 0),
      };
    })
    .filter((route): route is RawRoute => route !== null);
  if (routes.length === 0)
    throw new Error("Routing provider returned no usable route");
  return routes;
}

async function fetchOsrmRoutes(
  request: RouteRiskRequest,
  baseUrl: string,
): Promise<RawRoute[]> {
  const coordinates = `${request.originLng},${request.originLat};${request.destinationLng},${request.destinationLat}`;
  const response = await fetch(
    `${baseUrl.replace(/\/$/, "")}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&alternatives=false`,
    { signal: AbortSignal.timeout(ROUTE_TIMEOUT_MS) },
  );
  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as {
      code?: string;
    } | null;
    const message = `Routing provider returned ${response.status}`;
    if (failure?.code && OSRM_NO_ROUTE_CODES.includes(failure.code)) {
      throw new NoRouteError(message);
    }
    throw new Error(message);
  }
  const body = (await response.json()) as OsrmResponse;
  const routes = (body.routes ?? [])
    .map((route): RawRoute | null => {
      const coordinates = route.geometry?.coordinates;
      if (!coordinates || coordinates.length < 2) return null;
      return {
        geometry: coordinates,
        distanceMeters: Math.round(route.distance ?? 0),
        durationSeconds: Math.round(route.duration ?? 0),
      };
    })
    .filter((route): route is RawRoute => route !== null);
  if (routes.length === 0)
    throw new Error("Routing provider returned no usable route");
  return routes;
}

function evaluateRoute(
  geometry: Array<[number, number]>,
  reports: ReportDto[],
): {
  riskScore: number;
  riskLabel: RouteOptionDto["riskLabel"];
  hazards: RouteHazard[];
} {
  const hazards = reports
    .map((report) => {
      const distance = nearestRouteDistance([report.lng, report.lat], geometry);
      const proximityFactor = Math.max(0, 1 - distance / 150);
      const riskContribution =
        Math.round(
          severityWeight[report.severity] *
            recency(report) *
            confidenceWeight[report.confidence] *
            proximityFactor *
            100,
        ) / 100;
      return { report, distanceMeters: Math.round(distance), riskContribution };
    })
    .filter(
      (hazard) => hazard.distanceMeters <= 150 && hazard.riskContribution > 0,
    )
    .sort((a, b) => b.riskContribution - a.riskContribution);

  const riskScore = Math.min(
    100,
    Math.round(
      hazards.reduce(
        (total, hazard) => total + hazard.riskContribution * 20,
        0,
      ),
    ),
  );
  const riskLabel: RouteOptionDto["riskLabel"] =
    riskScore >= 60 ? "high" : riskScore >= 25 ? "moderate" : "low";
  return { riskScore, riskLabel, hazards };
}

// An alternative route replaces the fastest route as the recommendation when
// its risk score is clearly lower and its travel time is similar.
const RECOMMENDATION_MIN_RISK_GAIN = 10;
const RECOMMENDATION_MAX_EXTRA_TIME_RATIO = 0.15;
const RECOMMENDATION_MAX_EXTRA_TIME_SECONDS = 60;

export function pickRecommendedRouteIndex(routes: RouteOptionDto[]): number {
  if (routes.length <= 1) return 0;

  let fastestIndex = 0;
  for (let index = 1; index < routes.length; index += 1) {
    const route = routes[index];
    const fastest = routes[fastestIndex];
    if (route && fastest && route.durationSeconds < fastest.durationSeconds) {
      fastestIndex = index;
    }
  }

  const fastest = routes[fastestIndex];
  if (!fastest) return 0;
  const maxDurationSeconds =
    fastest.durationSeconds * (1 + RECOMMENDATION_MAX_EXTRA_TIME_RATIO) +
    RECOMMENDATION_MAX_EXTRA_TIME_SECONDS;
  const maxRiskScore = fastest.riskScore - RECOMMENDATION_MIN_RISK_GAIN;

  let bestIndex = fastestIndex;
  for (let index = 0; index < routes.length; index += 1) {
    const candidate = routes[index];
    const best = routes[bestIndex];
    if (!candidate || !best) continue;
    if (candidate.durationSeconds > maxDurationSeconds) continue;
    if (candidate.riskScore > maxRiskScore) continue;
    if (
      candidate.riskScore < best.riskScore ||
      (candidate.riskScore === best.riskScore &&
        candidate.durationSeconds < best.durationSeconds)
    ) {
      bestIndex = index;
    }
  }

  return bestIndex;
}

export async function calculateRouteRisk(
  request: RouteRiskRequest,
): Promise<RouteRiskDto> {
  const { provider, apiKey, baseUrl } = resolveProvider();
  const rawRoutes =
    provider === "ors"
      ? await fetchOrsRoutes(request, baseUrl, apiKey ?? "")
      : await fetchOsrmRoutes(request, baseUrl);

  const reports = await listReports(
    geometryBounds(rawRoutes.map((route) => route.geometry)),
    { limit: 500 },
  );

  const routes: RouteOptionDto[] = rawRoutes.map((rawRoute) => {
    const evaluation = evaluateRoute(rawRoute.geometry, reports);
    return {
      geometry: rawRoute.geometry.map(
        ([lng, lat]) => [lat, lng] as [number, number],
      ),
      distanceMeters: rawRoute.distanceMeters,
      durationSeconds: rawRoute.durationSeconds,
      riskScore: evaluation.riskScore,
      riskLabel: evaluation.riskLabel,
      hazards: evaluation.hazards,
      advisory:
        evaluation.riskLabel === "low"
          ? "Few current community hazards were found near this route."
          : "This route has community-reported hazards. Check each warning and use your judgement.",
    };
  });

  // The recommended route is always first. The UI labels index 0 as the
  // recommended route and the other routes as alternatives.
  const recommendedIndex = pickRecommendedRouteIndex(routes);
  if (recommendedIndex > 0) {
    const [recommended] = routes.splice(recommendedIndex, 1);
    if (recommended) routes.unshift(recommended);
  }

  return { routes };
}
