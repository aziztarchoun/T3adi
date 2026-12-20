import { Router } from "express";
import { z } from "zod";

const router = Router();
const cache = new Map<string, { expiresAt: number; results: SearchResult[] }>();
const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const SEARCH_TIMEOUT_MS = 8_000;
// Tunisia bounding box: minLon, minLat, maxLon, maxLat
const TUNISIA_BBOX = [7.5, 30.0, 11.6, 37.6] as const;

const photonResponseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.object({
        osm_id: z.union([z.number(), z.string()]).optional(),
        osm_type: z.string().optional(),
        name: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        postcode: z.string().optional(),
        countrycode: z.string().optional(),
      }),
    }),
  ),
});

const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(120),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  lang: z.enum(["ar", "fr", "en"]).default("fr"),
});

interface SearchResult {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
}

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

function buildPhotonName(properties: {
  name?: string;
  street?: string;
  housenumber?: string;
  city?: string;
}): string {
  const streetLine = properties.street
    ? [properties.housenumber, properties.street].filter(Boolean).join(" ")
    : undefined;
  const parts: string[] = [];
  for (const part of [properties.name, streetLine, properties.city]) {
    if (!part) continue;
    if (parts.includes(part)) continue;
    parts.push(part);
  }
  return cleanSearchName(parts.join(", "));
}

function distanceKm(
  first: { lat: number; lng: number },
  second: { lat: number; lng: number },
) {
  const latDistance = (first.lat - second.lat) * 111;
  const lngDistance =
    (first.lng - second.lng) * 111 * Math.cos((first.lat * Math.PI) / 180);
  return Math.sqrt(latDistance ** 2 + lngDistance ** 2);
}

router.get("/", async (req, res) => {
  const parsed = searchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "A search query of at least 2 characters is required" });
  }

  const { q, lat, lng, lang } = parsed.data;
  const normalizedQuery = normalizeQuery(q);
  const locationKey =
    lat !== undefined && lng !== undefined
      ? `${lat.toFixed(2)},${lng.toFixed(2)}`
      : "none";
  const cacheKey = `${normalizedQuery.toLowerCase()}|${locationKey}|${lang}`;
  const cached = cache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return res.json({ results: cached.results });
  }
  if (cached) cache.delete(cacheKey);

  try {
    const baseUrl = (
      process.env.SEARCH_PROVIDER_URL ?? "https://photon.komoot.io"
    ).replace(/\/$/, "");
    const params = new URLSearchParams({
      q: normalizedQuery,
      limit: "15",
      bbox: TUNISIA_BBOX.join(","),
    });
    if (lat !== undefined && lng !== undefined) {
      params.set("lat", String(lat));
      params.set("lon", String(lng));
    }
    // Photon supports a fixed set of languages; fall back to the default
    // index for Arabic and keep OSM names as-is.
    if (lang === "fr" || lang === "en") params.set("lang", lang);

    const response = await fetch(`${baseUrl}/api/?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "t3adi-search/0.1",
      },
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      return res.status(502).json({ error: "Search provider unavailable" });
    }

    const providerResults = photonResponseSchema.safeParse(
      await response.json(),
    );
    if (!providerResults.success) {
      return res.status(502).json({ error: "Search provider unavailable" });
    }
    const origin = lat !== undefined && lng !== undefined ? { lat, lng } : null;
    const seen = new Set<string>();
    const results = providerResults.data.features
      // Some border places fall inside the box but outside Tunisia.
      .filter((feature) => {
        const country = feature.properties.countrycode;
        return !country || country.toUpperCase() === "TN";
      })
      .map((feature, index) => {
        const [resultLng, resultLat] = feature.geometry.coordinates;
        const properties = feature.properties;
        const point = { lat: resultLat, lng: resultLng };
        const label = buildPhotonName(properties);
        return {
          placeId:
            properties.osm_type && properties.osm_id !== undefined
              ? `${properties.osm_type}${properties.osm_id}`
              : `${resultLat.toFixed(5)}:${resultLng.toFixed(5)}:${index}`,
          name: label || `${resultLat.toFixed(4)}, ${resultLng.toFixed(4)}`,
          ...point,
          distanceKm: origin ? distanceKm(point, origin) : null,
        };
      })
      .filter(
        (result) =>
          result.name.length > 0 &&
          Number.isFinite(result.lat) &&
          Number.isFinite(result.lng),
      )
      .filter((result) => {
        const key = `${result.name.toLowerCase()}|${result.lat.toFixed(4)}|${result.lng.toFixed(4)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((first, second) =>
        first.distanceKm !== null && second.distanceKm !== null
          ? first.distanceKm - second.distanceKm
          : 0,
      )
      .slice(0, 8);

    for (const [key, entry] of cache) {
      if (entry.expiresAt <= Date.now()) cache.delete(key);
    }
    while (cache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
    cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, results });
    return res.json({ results });
  } catch {
    return res.status(502).json({ error: "Search provider unavailable" });
  }
});

export default router;
