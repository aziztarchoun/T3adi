import {
  findGoogleMapsUrl,
  isGoogleMapsShortUrl,
  isGoogleMapsUrl,
  parseGoogleMapsUrl,
} from "@road-safety-map/shared";
import { z } from "zod";
import { logError } from "./logError.js";

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const SEARCH_TIMEOUT_MS = 3_500;
// Normally answers in 0.3 s. Someone is typing, so switch over quickly.
const PRIMARY_TIMEOUT_MS = 1_500;
const MAX_RESULTS = 8;
// Tunisia bounding box: minLon, minLat, maxLon, maxLat
const TUNISIA_BBOX = [7.5, 30.0, 11.6, 37.6] as const;

export type SearchLanguage = "ar" | "fr" | "en";
export type PlaceKind = "city" | "area" | "street" | "poi";

export interface SearchResult {
  placeId: string;
  name: string;
  detail: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  distanceKm: number | null;
}

interface Point {
  lat: number;
  lng: number;
}

const photonResponseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.object({
        osm_id: z.union([z.number(), z.string()]).optional(),
        osm_type: z.string().optional(),
        osm_key: z.string().optional(),
        osm_value: z.string().optional(),
        name: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        district: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        countrycode: z.string().optional(),
      }),
    }),
  ),
});

type PhotonFeature = z.infer<typeof photonResponseSchema>["features"][number];

export class SearchProviderError extends Error {}

function normalizeQuery(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function toWords(value: string) {
  return normalizeQuery(value)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function cleanSearchName(value: string) {
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const administrativeStart = parts.findIndex(
    (part, index) =>
      index > 0 &&
      (/^(معتمدية|ولاية|délégation|delegation|gouvernorat|governorate)(?:\s|$)/i.test(
        part,
      ) ||
        /^\d{4,5}$/.test(part) ||
        /^(تونس|tunisie|tunisia)$/i.test(part)),
  );

  return parts
    .slice(0, administrativeStart > 0 ? administrativeStart : parts.length)
    .join(", ");
}

function distanceKm(first: Point, second: Point) {
  const latDistance = (first.lat - second.lat) * 111;
  const lngDistance =
    (first.lng - second.lng) * 111 * Math.cos((first.lat * Math.PI) / 180);
  return Math.sqrt(latDistance ** 2 + lngDistance ** 2);
}

function placeKind(key = "", value = ""): PlaceKind {
  if (key === "place") {
    return value === "city" || value === "town" ? "city" : "area";
  }
  if (key === "boundary") return "area";
  if (key === "highway" && !/^(bus_stop|services|rest_area)$/.test(value)) {
    return "street";
  }
  return "poi";
}

function toResult(
  feature: PhotonFeature,
  origin: Point | null,
): SearchResult | null {
  const { properties } = feature;
  const [lng, lat] = feature.geometry.coordinates;
  const streetLine = [properties.housenumber, properties.street]
    .filter(Boolean)
    .join(" ");
  const name = cleanSearchName(properties.name || streetLine);
  if (!name) return null;

  const region = properties.state?.replace(
    /^(gouvernorat|ولاية)\s+(de\s+|d')?/i,
    "",
  );
  const detail = [
    ...new Set(
      [streetLine, properties.city ?? properties.district, region].filter(
        (part): part is string => Boolean(part) && part !== name,
      ),
    ),
  ].join(", ");

  return {
    placeId:
      properties.osm_type && properties.osm_id !== undefined
        ? `${properties.osm_type}${properties.osm_id}`
        : `${lat.toFixed(5)}:${lng.toFixed(5)}`,
    name,
    detail,
    kind: placeKind(properties.osm_key, properties.osm_value),
    lat,
    lng,
    distanceKm: origin ? distanceKm({ lat, lng }, origin) : null,
  };
}

const KIND_SCORE: Record<PlaceKind, number> = {
  city: 45,
  area: 20,
  poi: 10,
  street: 0,
};

function textScore(queryWords: string[], result: SearchResult) {
  const query = queryWords.join(" ");
  const nameWords = toWords(result.name);
  const name = nameWords.join(" ");
  // A shop named just "Pharmacie" is no better a match than "Pharmacie X".
  if (name === query) return result.kind === "poi" ? 85 : 100;
  if (name.startsWith(`${query} `)) return 80;
  if (name.startsWith(query)) return 70;
  const allWords = [...nameWords, ...toWords(result.detail)];
  const startsAWord = (words: string[]) =>
    queryWords.every((word) => words.some((other) => other.startsWith(word)));
  if (startsAWord(nameWords)) return 50;
  if (startsAWord(allWords)) return 40;
  return 15;
}

// Two results this close with the same name are the same place to a driver:
// a city and its municipality, or two segments of one road.
const DUPLICATE_RADIUS_KM: Record<PlaceKind, number> = {
  city: 20,
  area: 20,
  street: 3,
  poi: 0.15,
};

/**
 * Orders results by how well the name matches, then how important the place
 * is, then how near it is. Distance alone would put a shop named after a city
 * above the city itself.
 */
export function rankPlaces(
  query: string,
  features: PhotonFeature[],
  origin: Point | null,
): SearchResult[] {
  const queryWords = toWords(query);
  const ranked = features
    // Some border places fall inside the box but outside Tunisia.
    .filter(({ properties: { countrycode } }) => {
      return !countrycode || countrycode.toUpperCase() === "TN";
    })
    .flatMap((feature, index) => {
      const result = toResult(feature, origin);
      if (!result) return [];
      const { osm_value: value } = feature.properties;
      const adjustment =
        value === "bus_stop" ? -25 : value === "aerodrome" ? 20 : 0;
      const score =
        textScore(queryWords, result) +
        KIND_SCORE[result.kind] +
        adjustment -
        12 * Math.log10(1 + (result.distanceKm ?? 0)) -
        index * 0.5;
      return [{ result, score }];
    })
    .sort((first, second) => second.score - first.score);

  const kept: SearchResult[] = [];
  for (const { result } of ranked) {
    const name = toWords(result.name).join(" ");
    const isDuplicate = kept.some(
      (other) =>
        toWords(other.name).join(" ") === name &&
        distanceKm(other, result) <=
          Math.min(
            DUPLICATE_RADIUS_KM[other.kind],
            DUPLICATE_RADIUS_KM[result.kind],
          ),
    );
    if (!isDuplicate) kept.push(result);
    if (kept.length === MAX_RESULTS) break;
  }
  return kept;
}

const cache = new Map<string, { expiresAt: number; value: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const entry = cache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.value as T;
  const value = await load();
  cache.delete(key);
  while (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
  return value;
}

async function fetchJson(
  url: string,
  timeoutMs: number,
  headers: Record<string, string> = {},
) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "t3adi-search/0.1",
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new SearchProviderError(
      `Search provider returned ${response.status}`,
    );
  }
  return response.json() as Promise<unknown>;
}

async function fetchPhoton(path: string, params: URLSearchParams) {
  const baseUrl = (
    process.env.SEARCH_PROVIDER_URL ?? "https://photon.komoot.io"
  ).replace(/\/$/, "");
  const body = await fetchJson(
    `${baseUrl}${path}?${params.toString()}`,
    process.env.ORS_API_KEY ? PRIMARY_TIMEOUT_MS : SEARCH_TIMEOUT_MS,
  );
  return photonResponseSchema.parse(body).features;
}

const peliasResponseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.object({
        gid: z.string().optional(),
        name: z.string().optional(),
        layer: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        neighbourhood: z.string().optional(),
        locality: z.string().optional(),
        region: z.string().optional(),
      }),
    }),
  ),
});

const PELIAS_LAYER_TAGS: Record<string, [string, string]> = {
  locality: ["place", "city"],
  neighbourhood: ["place", "suburb"],
  borough: ["place", "suburb"],
  localadmin: ["boundary", "municipality"],
  county: ["boundary", "administrative"],
  region: ["boundary", "administrative"],
  street: ["highway", "residential"],
};

/** The place search of the routing provider, in Photon's result shape. */
async function fetchPelias(
  path: string,
  params: URLSearchParams,
  apiKey: string,
): Promise<PhotonFeature[]> {
  const baseUrl = (
    process.env.SEARCH_FALLBACK_URL ?? "https://api.heigit.org/pelias/v1"
  ).replace(/\/$/, "");
  params.set("boundary.country", "TN");
  const body = await fetchJson(
    `${baseUrl}${path}?${params.toString()}`,
    SEARCH_TIMEOUT_MS,
    { Authorization: apiKey },
  );
  return (
    peliasResponseSchema
      .parse(body)
      // A governorate shares its main city's name but is not a destination.
      .features.filter(({ properties }) => properties.layer !== "region")
      .map(({ geometry, properties }) => {
        const [osm_key, osm_value] = PELIAS_LAYER_TAGS[
          properties.layer ?? ""
        ] ?? ["amenity", "venue"];
        return {
          geometry,
          properties: {
            osm_type: properties.gid,
            osm_id: "",
            osm_key,
            osm_value,
            name: properties.name,
            street: properties.street,
            housenumber: properties.housenumber,
            district: properties.neighbourhood,
            city: properties.locality,
            state: properties.region,
          },
        };
      })
  );
}

// The public Photon server drops connections from an address that searches a
// lot. After a failure, go straight to the fallback for a while instead of
// making every search wait for a timeout.
const PRIMARY_PAUSE_MS = 5 * 60_000;
let primaryPausedUntil = 0;

async function withFallback(
  primary: () => Promise<PhotonFeature[]>,
  fallback: (apiKey: string) => Promise<PhotonFeature[]>,
): Promise<PhotonFeature[]> {
  const apiKey = process.env.ORS_API_KEY;
  if (!apiKey || Date.now() >= primaryPausedUntil) {
    try {
      return await primary();
    } catch (error) {
      if (!apiKey) throw error;
      primaryPausedUntil = Date.now() + PRIMARY_PAUSE_MS;
      logError("Search provider failed; using the fallback.", error);
    }
  }
  return fallback(apiKey);
}

// Photon supports a fixed set of languages. Without one it returns the local
// OSM names, which suits Arabic.
function setLanguage(params: URLSearchParams, lang: SearchLanguage) {
  if (lang === "fr" || lang === "en") params.set("lang", lang);
}

/** Answers in the alphabet of the query, so that names can match it. */
function queryLanguage(query: string, lang: SearchLanguage): SearchLanguage {
  if (/\p{Script=Arabic}/u.test(query)) return "ar";
  return lang === "ar" && /\p{Script=Latin}/u.test(query) ? "fr" : lang;
}

/**
 * The provider only finds names spelled with their hamza, which people often
 * leave out: "اريانة" for "أريانة". Others, like "ابن", never had one.
 */
function spellings(query: string) {
  const withHamza = query.replace(/(^|\s)ا(?!ل)/g, "$1أ");
  return withHamza === query ? [query] : [query, withHamza];
}

export async function searchPlaces(
  text: string,
  origin: Point | null,
  uiLanguage: SearchLanguage,
): Promise<SearchResult[]> {
  const query = text.normalize("NFC").replace(/\s+/g, " ").trim();
  const lang = queryLanguage(query, uiLanguage);
  const originKey = origin
    ? `${origin.lat.toFixed(2)},${origin.lng.toFixed(2)}`
    : "none";
  const key = `search|${query.toLowerCase()}|${originKey}|${lang}`;
  return cached(key, async () => {
    const params = new URLSearchParams({
      limit: "40",
      bbox: TUNISIA_BBOX.join(","),
    });
    if (origin) {
      params.set("lat", String(origin.lat));
      params.set("lon", String(origin.lng));
    }
    setLanguage(params, lang);
    const features = await withFallback(
      async () => {
        const found = await Promise.all(
          spellings(query).map((q) =>
            fetchPhoton("/api/", new URLSearchParams([...params, ["q", q]])),
          ),
        );
        return found.flat();
      },
      (apiKey) => {
        const fallbackParams = new URLSearchParams({
          text: query,
          size: "40",
        });
        if (origin) {
          fallbackParams.set("focus.point.lat", String(origin.lat));
          fallbackParams.set("focus.point.lon", String(origin.lng));
        }
        return fetchPelias("/autocomplete", fallbackParams, apiKey);
      },
    );
    return rankPlaces(query, features, origin);
  });
}

/** Names the point a user tapped on the map. */
export async function reverseGeocode(
  point: Point,
  lang: SearchLanguage,
): Promise<SearchResult | null> {
  const key = `reverse|${point.lat.toFixed(4)},${point.lng.toFixed(4)}|${lang}`;
  return cached(key, async () => {
    const params = new URLSearchParams({
      lat: String(point.lat),
      lon: String(point.lng),
      limit: "1",
    });
    setLanguage(params, lang);
    const [feature] = await withFallback(
      () => fetchPhoton("/reverse", params),
      (apiKey) =>
        fetchPelias(
          "/reverse",
          new URLSearchParams({
            "point.lat": String(point.lat),
            "point.lon": String(point.lng),
            size: "1",
          }),
          apiKey,
        ),
    );
    return feature ? toResult(feature, point) : null;
  });
}

/**
 * Approximate position (within a few km) of a Google place reference. Its
 * first half is an S2 cell id. Too rough to use as the destination, but
 * enough to tell two places with the same name apart.
 */
export function approximatePosition(featureId: string | null): Point | null {
  const hex = featureId?.match(/^(0x[0-9a-f]{1,16}):/i)?.[1];
  if (!hex) return null;
  const id = BigInt(hex);
  // Tunisia lies entirely on face 0 of the S2 cube.
  if (id >> 61n !== 0n) return null;

  const positionToIj = [
    [0, 1, 3, 2],
    [0, 2, 3, 1],
    [3, 2, 0, 1],
    [3, 1, 0, 2],
  ];
  const orientationChange = [1, 0, 0, 3];
  let i = 0;
  let j = 0;
  let orientation = 0;
  for (let level = 0; level < 30; level += 1) {
    const position = Number((id >> BigInt(59 - 2 * level)) & 3n);
    const ij = positionToIj[orientation]?.[position] ?? 0;
    i = i * 2 + (ij >> 1);
    j = j * 2 + (ij & 1);
    orientation ^= orientationChange[position] ?? 0;
  }
  const toUv = (value: number) => {
    const s = (value + 0.5) / 2 ** 30;
    return s >= 0.5 ? (4 * s * s - 1) / 3 : (1 - 4 * (1 - s) ** 2) / 3;
  };
  const u = toUv(i);
  const v = toUv(j);
  return {
    lat: (Math.atan2(v, Math.hypot(1, u)) * 180) / Math.PI,
    lng: (Math.atan2(u, 1) * 180) / Math.PI,
  };
}

const MAX_LINK_REDIRECTS = 5;
const LINK_MATCH_RADIUS_KM = 15;

function nextLinkUrl(location: string, current: URL): URL | null {
  const next = new URL(location, current);
  // Google may insert a cookie consent page; the real link is inside it.
  const target =
    next.hostname === "consent.google.com"
      ? new URL(next.searchParams.get("continue") ?? "", next)
      : next;
  // Only ever request Google Maps addresses, whatever the redirect says.
  return isGoogleMapsUrl(target) || isGoogleMapsShortUrl(target)
    ? target
    : null;
}

/** Turns a pasted Google Maps link, short or full, into a place. */
export async function resolveGoogleMapsLink(
  text: string,
  lang: SearchLanguage,
  fetchLink: typeof fetch = fetch,
): Promise<SearchResult | null> {
  let url = findGoogleMapsUrl(text);
  for (let hop = 0; url && hop <= MAX_LINK_REDIRECTS; hop += 1) {
    const target = parseGoogleMapsUrl(url);
    if (target?.coordinates) {
      return {
        placeId: `link:${target.coordinates.lat},${target.coordinates.lng}`,
        name: target.name ?? "",
        detail: "",
        kind: "poi",
        ...target.coordinates,
        distanceKm: null,
      };
    }
    if (target?.name) {
      return findLinkedPlace(target.name, target.featureId, lang);
    }

    url.protocol = "https:";
    const response = await fetchLink(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    await response.body?.cancel();
    const location = response.headers.get("location");
    url = location ? nextLinkUrl(location, url) : null;
  }
  return null;
}

async function findLinkedPlace(
  label: string,
  featureId: string | null,
  lang: SearchLanguage,
): Promise<SearchResult | null> {
  const near = approximatePosition(featureId);
  const [name = label, ...address] = label
    .split(",")
    .map((part) => part.trim());
  const town = address
    .map((part) => part.replace(/\b\d{4}\b/g, "").trim())
    .filter((part) => part && !/^(تونس|tunisie|tunisia)$/i.test(part))
    .at(-1);
  // From most to least specific: the map data rarely has the full address.
  const queries = new Set([
    label.slice(0, 120),
    [name, town].filter(Boolean).join(" "),
    ...(near ? [name] : []),
  ]);
  for (const query of queries) {
    const results = await searchPlaces(query, near, lang);
    // A wrong destination is worse than none, so the words must agree.
    const queryWords = toWords(query);
    const match = results.find(
      (result) =>
        textScore(queryWords, result) >= 40 &&
        (!near || distanceKm(result, near) <= LINK_MATCH_RADIUS_KM),
    );
    if (match) return { ...match, distanceKm: null };
  }
  return null;
}
