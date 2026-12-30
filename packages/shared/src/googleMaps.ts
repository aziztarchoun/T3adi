export interface MapLinkTarget {
  /** Exact position, when the link contains one. */
  coordinates: { lat: number; lng: number } | null;
  /** Place name or address, when the link contains one. */
  name: string | null;
  /** Google's "0x…:0x…" place reference. */
  featureId: string | null;
}

const NUMBER = String.raw`-?\d{1,3}(?:\.\d+)?`;
const COORDINATES_ONLY = new RegExp(
  String.raw`^(?:loc:)?\s*(${NUMBER})\s*,\s*(${NUMBER})\s*$`,
);
// Spelled out because anyone can register names such as google.com.xyz, and
// the API opens these links.
const GOOGLE_COUNTRIES = {
  "": "ad ae al am as at az ba be bf bg bi bj bs bt by ca cat cd cf cg ch ci cl cm cn cv cz de dj dk dm dz ee es fi fm fr ga ge gg gl gm gr gy hn hr ht hu ie im iq is it je jo kg ki kz la li lk lt lu lv md me mg mk ml mn mu mv mw ne nl no nr nu pl pn ps pt ro rs ru rw sc se sh si sk sm sn so sr st td tg tl tm tn to tt vu ws",
  "co.":
    "ao bw ck cr id il in jp ke kr ls ma mz nz th tz ug uk uz ve vi za zm zw",
  "com.":
    "af ag ar au bd bh bn bo br bz cn co cu cy do ec eg et fj gh gi gt hk jm kh kw lb ly mm mt mx my na ng ni np om pa pe pg ph pk pr py qa sa sb sg sl sv tj tn tr tw ua uy vc vn",
};
const GOOGLE_DOMAINS = new Set([
  "google.com",
  ...Object.entries(GOOGLE_COUNTRIES).flatMap(([prefix, countries]) =>
    countries.split(" ").map((country) => `google.${prefix}${country}`),
  ),
]);

function toCoordinates(lat: unknown, lng: unknown) {
  const point = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  if (Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return null;
  return point;
}

function lastMatch(value: string, pattern: RegExp) {
  return [...value.matchAll(pattern)].at(-1) ?? null;
}

function decode(value: string) {
  try {
    return decodeURIComponent(value.replace(/\+/g, " ")).trim();
  } catch {
    return value.trim();
  }
}

export function isGoogleMapsUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (url.port || !GOOGLE_DOMAINS.has(host.replace(/^(?:www|maps)\./, ""))) {
    return false;
  }
  return host.startsWith("maps.") || url.pathname.startsWith("/maps");
}

export function isGoogleMapsShortUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return (
    !url.port &&
    (host === "maps.app.goo.gl" ||
      (host === "goo.gl" && url.pathname.startsWith("/maps")))
  );
}

/** Finds a Google Maps link in pasted text such as "Name https://maps.app…". */
export function findGoogleMapsUrl(text: string): URL | null {
  for (const [candidate] of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    try {
      const url = new URL(candidate);
      if (isGoogleMapsUrl(url) || isGoogleMapsShortUrl(url)) return url;
    } catch {
      // not a valid URL; try the next one
    }
  }
  return null;
}

/** Parses "36.80, 10.18", the format Google Maps copies for a dropped pin. */
export function parseCoordinates(text: string) {
  const match = text.trim().match(COORDINATES_ONLY);
  return match ? toCoordinates(match[1], match[2]) : null;
}

/** Reads the target of a full (not shortened) Google Maps URL. */
export function parseGoogleMapsUrl(url: URL): MapLinkTarget | null {
  if (!isGoogleMapsUrl(url)) return null;

  const path = decode(url.pathname);
  const isDirections = path.startsWith("/maps/dir");
  const featureId =
    url.searchParams.get("ftid") ??
    lastMatch(path, /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/gi)?.[1] ??
    null;
  const found = (
    coordinates: MapLinkTarget["coordinates"],
    name: string | null = null,
  ): MapLinkTarget => ({ coordinates, name, featureId });

  const segments = path
    .split("/")
    .slice(3)
    .filter((part) => part && !part.startsWith("@") && !/^data=/.test(part));
  // For directions the destination is the last stop.
  const label = (isDirections ? segments.at(-1) : segments[0]) ?? null;
  const labelIsPlace = isDirections || /^\/maps\/(place|search)\//.test(path);
  const name =
    label && labelIsPlace && !COORDINATES_ONLY.test(label) ? label : null;

  // The pin itself (!3d lat !4d lng) is more exact than the "@" map centre.
  const pin = lastMatch(path, new RegExp(`!3d(${NUMBER})!4d(${NUMBER})`, "g"));
  if (pin && !isDirections) {
    const point = toCoordinates(pin[1], pin[2]);
    if (point) return found(point, name);
  }
  // Directions store each stop as !1d lng !2d lat.
  const stop = lastMatch(path, new RegExp(`!1d(${NUMBER})!2d(${NUMBER})`, "g"));
  if (stop && isDirections) {
    const point = toCoordinates(stop[2], stop[1]);
    if (point) return found(point, name);
  }

  let queryName: string | null = null;
  for (const key of ["destination", "daddr", "q", "query", "ll"]) {
    const value = url.searchParams.get(key)?.trim();
    if (!value) continue;
    const point = parseCoordinates(value);
    if (point) return found(point, queryName);
    if (!COORDINATES_ONLY.test(value)) queryName ??= value;
  }

  const labelPoint = label ? parseCoordinates(label) : null;
  if (labelPoint) return found(labelPoint);

  // On a directions link "@" is the middle of the trip, not the destination.
  const centre = path.match(new RegExp(`@(${NUMBER}),\\s*(${NUMBER})`));
  if (centre && !isDirections) {
    const point = toCoordinates(centre[1], centre[2]);
    if (point) return found(point, name ?? queryName);
  }

  const placeName = name ?? queryName;
  return placeName ? found(null, placeName) : null;
}
