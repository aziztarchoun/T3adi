import type { Language } from "../i18n";

const API_BASE_URL = import.meta.env.DEV
  ? ""
  : (import.meta.env.VITE_API_BASE_URL ?? "");

export interface Place {
  placeId: string;
  name: string;
  /** Street, town or region, to tell places with the same name apart. */
  detail: string;
  kind: "city" | "area" | "street" | "poi";
  lat: number;
  lng: number;
  distanceKm: number | null;
}

async function getJson<T>(
  path: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(
    `${API_BASE_URL}${path}?${new URLSearchParams(params).toString()}`,
    { signal },
  );
  if (!response.ok) throw new Error(`Search failed: ${response.status}`);
  return response.json() as Promise<T>;
}

export async function searchPlaces(
  query: string,
  location: { lat: number; lng: number } | null,
  language: Language,
  signal?: AbortSignal,
): Promise<Place[]> {
  const { results } = await getJson<{ results: Place[] }>(
    "/api/search",
    {
      q: query,
      lang: language,
      ...(location
        ? { lat: String(location.lat), lng: String(location.lng) }
        : {}),
    },
    signal,
  );
  return results;
}

/** Name of the nearest known place to a point on the map. */
export async function reverseGeocode(
  { lat, lng }: { lat: number; lng: number },
  language: Language,
  signal?: AbortSignal,
): Promise<Place | null> {
  const { place } = await getJson<{ place: Place | null }>(
    "/api/search/reverse",
    { lat: String(lat), lng: String(lng), lang: language },
    signal,
  );
  return place;
}

/** Opens a Google Maps link, including short links, on the server. */
export async function resolveMapsLink(
  link: string,
  language: Language,
  signal?: AbortSignal,
): Promise<Place> {
  const { place } = await getJson<{ place: Place }>(
    "/api/search/link",
    { url: link, lang: language },
    signal,
  );
  return place;
}

export function formatCoordinates({ lat, lng }: { lat: number; lng: number }) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function placeFromCoordinates(
  point: { lat: number; lng: number },
  name = formatCoordinates(point),
): Place {
  return {
    placeId: `point:${formatCoordinates(point)}`,
    name,
    detail: "",
    kind: "poi",
    lat: point.lat,
    lng: point.lng,
    distanceKm: null,
  };
}
