import {
  findGoogleMapsUrl,
  parseCoordinates,
  parseGoogleMapsUrl,
} from "@road-safety-map/shared";

export interface MapCoordinates {
  lat: number;
  lng: number;
}

/** Position in a pasted Google Maps link or "lat, lng" text, if it has one. */
export function parseGoogleMapsCoordinates(
  value: string,
): MapCoordinates | null {
  const url = findGoogleMapsUrl(value);
  if (!url) return parseCoordinates(value);
  return parseGoogleMapsUrl(url)?.coordinates ?? null;
}
