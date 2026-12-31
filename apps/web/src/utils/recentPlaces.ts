import type { Place } from "../api/search";

const RECENT_PLACES_KEY = "t3adi-recent-places";
const MAX_RECENT_PLACES = 6;

/** Places chosen before, newest first. Kept on this device only. */
export function readRecentPlaces(): Place[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(RECENT_PLACES_KEY) ?? "[]",
    );
    return Array.isArray(saved) ? (saved as Place[]) : [];
  } catch {
    return [];
  }
}

export function saveRecentPlace(place: Place) {
  const others = readRecentPlaces().filter(
    (other) => other.placeId !== place.placeId,
  );
  try {
    localStorage.setItem(
      RECENT_PLACES_KEY,
      JSON.stringify(
        [{ ...place, distanceKm: null }, ...others].slice(0, MAX_RECENT_PLACES),
      ),
    );
  } catch {
    // ignore storage errors
  }
}
