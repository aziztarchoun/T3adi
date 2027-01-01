import { useCallback, useEffect, useRef, useState } from "react";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface UserLocation extends LatLng {
  accuracy?: number;
  /** Metres per second. */
  speed?: number | null;
  /** Degrees clockwise from north, when moving. */
  heading?: number | null;
}

export type LocationStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "unavailable"
  | "outside"
  | "insecure";

const SAVED_LOCATION_KEY = "t3adi-user-location";
const TUNISIA_BOUNDS = { south: 30.0, north: 37.6, west: 7.5, east: 11.6 };
// Ignore GPS jitter so a parked phone does not redraw the page every second.
const MIN_MOVE_METERS = 8;
/** Beyond this error, a position cannot tell which road the user is on. */
export const USELESS_ACCURACY_METERS = 100;
// Good enough to follow a car, however precise the fix before it was.
const USABLE_ACCURACY_METERS = 50;
// A coarse network fix must not replace a recent precise one.
const PRECISE_FIX_KEPT_MS = 20_000;

export function isWithinTunisia({ lat, lng }: LatLng): boolean {
  return (
    lat >= TUNISIA_BOUNDS.south &&
    lat <= TUNISIA_BOUNDS.north &&
    lng >= TUNISIA_BOUNDS.west &&
    lng <= TUNISIA_BOUNDS.east
  );
}

export function metersBetween(first: LatLng, second: LatLng) {
  const y = (first.lat - second.lat) * 111_000;
  const x =
    (first.lng - second.lng) * 111_000 * Math.cos((first.lat * Math.PI) / 180);
  return Math.hypot(x, y);
}

function bearingBetween(from: LatLng, to: LatLng) {
  const x = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  const degrees = (Math.atan2(x, to.lat - from.lat) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

// 200 km/h. Faster than this is a GPS jump, not a car.
const MAX_SPEED = 56;

/** Last known position. Only good for choosing where the map opens. */
export function readSavedLocation(): LatLng | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(SAVED_LOCATION_KEY) ?? "null",
    ) as Partial<LatLng> | null;
    return typeof saved?.lat === "number" && typeof saved.lng === "number"
      ? { lat: saved.lat, lng: saved.lng }
      : null;
  } catch {
    return null;
  }
}

/**
 * Follows the device position. `location` stays null until there is a real
 * fix: a made-up position would start routes and reports in the wrong place.
 */
export function useUserLocation() {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>("idle");
  const watchIdRef = useRef<number | null>(null);
  const lastFixRef = useRef<(LatLng & { accuracy: number; at: number }) | null>(
    null,
  );

  // Time of the last usable position, including those too close to redraw for.
  const lastFixAtRef = useRef(0);

  const stop = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const request = useCallback(() => {
    if (!window.isSecureContext) {
      setStatus("insecure");
      return;
    }
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    stop();
    lastFixRef.current = null;
    setStatus("requesting");

    const onFix = ({ coords }: GeolocationPosition) => {
      const fix = {
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
        at: Date.now(),
      };
      if (!isWithinTunisia(fix)) {
        // The watch keeps running: this may be one bad fix during a trip.
        lastFixRef.current = null;
        setLocation(null);
        setStatus("outside");
        return;
      }
      const last = lastFixRef.current;
      if (last) {
        const isCoarser =
          fix.accuracy > USABLE_ACCURACY_METERS &&
          fix.accuracy > last.accuracy * 3;
        if (isCoarser && fix.at - last.at < PRECISE_FIX_KEPT_MS) return;
      }
      if (fix.accuracy <= USELESS_ACCURACY_METERS) {
        lastFixAtRef.current = fix.at;
      }
      const isStill = last && metersBetween(last, fix) < MIN_MOVE_METERS;
      // A clearly better fix is passed on even when the position is the same.
      if (isStill && fix.accuracy * 2 > last.accuracy) {
        last.at = fix.at;
        return;
      }
      lastFixRef.current = fix;
      // Some phones leave out speed and heading, so derive them.
      const moved = last ? metersBetween(last, fix) : 0;
      const seconds = last ? Math.max(0.5, (fix.at - last.at) / 1000) : 0;
      setLocation({
        lat: fix.lat,
        lng: fix.lng,
        accuracy: fix.accuracy,
        speed:
          coords.speed ?? (last ? Math.min(MAX_SPEED, moved / seconds) : null),
        heading: Number.isFinite(coords.heading)
          ? coords.heading
          : last && !isStill
            ? bearingBetween(last, fix)
            : null,
      });
      setStatus("active");
      try {
        localStorage.setItem(
          SAVED_LOCATION_KEY,
          JSON.stringify({ lat: fix.lat, lng: fix.lng }),
        );
      } catch {
        // ignore storage errors
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      onFix,
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          stop();
          setLocation(null);
          setStatus("denied");
        } else if (!lastFixRef.current) {
          // The watch keeps running, so a later fix still recovers.
          setStatus("unavailable");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
    watchIdRef.current = watchId;
    // GPS can take a while indoors. A network fix gives a first position fast.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (watchIdRef.current === watchId) onFix(position);
      },
      () => undefined,
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
    );
  }, [stop]);

  const setManualLocation = useCallback(
    (next: LatLng) => {
      stop();
      setLocation(next);
      setStatus("active");
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { location, status, request, setManualLocation, lastFixAtRef };
}

/** True when the browser already allows location, so no prompt is needed. */
export async function isLocationAlreadyAllowed(): Promise<boolean> {
  try {
    const permission = await navigator.permissions.query({
      name: "geolocation",
    });
    return permission.state === "granted";
  } catch {
    return false;
  }
}
