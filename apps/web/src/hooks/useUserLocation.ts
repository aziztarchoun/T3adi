import { useCallback, useEffect, useRef, useState } from "react";

export interface LatLng {
  lat: number;
  lng: number;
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

function metersBetween(first: LatLng, second: LatLng) {
  const y = (first.lat - second.lat) * 111_000;
  const x =
    (first.lng - second.lng) * 111_000 * Math.cos((first.lat * Math.PI) / 180);
  return Math.hypot(x, y);
}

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
  const [location, setLocation] = useState<LatLng | null>(null);
  const [status, setStatus] = useState<LocationStatus>("idle");
  const watchIdRef = useRef<number | null>(null);
  const lastFixRef = useRef<(LatLng & { accuracy: number; at: number }) | null>(
    null,
  );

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
        stop();
        setLocation(null);
        setStatus("outside");
        return;
      }
      const last = lastFixRef.current;
      if (last) {
        const isCoarser = fix.accuracy > last.accuracy * 3;
        if (isCoarser && fix.at - last.at < PRECISE_FIX_KEPT_MS) return;
        if (metersBetween(last, fix) < MIN_MOVE_METERS) {
          lastFixRef.current = { ...fix, lat: last.lat, lng: last.lng };
          return;
        }
      }
      lastFixRef.current = fix;
      setLocation({ lat: fix.lat, lng: fix.lng });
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

  return { location, status, request, setManualLocation };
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
