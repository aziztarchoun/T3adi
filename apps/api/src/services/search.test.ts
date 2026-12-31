import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import {
  approximatePosition,
  rankPlaces,
  resolveGoogleMapsLink,
  searchPlaces,
} from "./search.js";

const TUNIS = { lat: 36.8065, lng: 10.1815 };

function feature(
  name: string,
  tag: [string, string],
  [lat, lng]: [number, number],
  extra: Record<string, string> = {},
) {
  return {
    geometry: { coordinates: [lng, lat] as [number, number] },
    properties: { name, osm_key: tag[0], osm_value: tag[1], ...extra },
  };
}

describe("rankPlaces", () => {
  it("puts a city above a nearby shop or road with the same name", () => {
    const results = rankPlaces(
      "sousse",
      [
        feature("Rue de Sousse", ["highway", "residential"], [36.81, 10.18]),
        feature("Sousse", ["amenity", "car_rental"], [36.75, 10.24]),
        feature("Sousse", ["place", "city"], [35.8288, 10.6405]),
      ],
      TUNIS,
    );
    expect(results[0]).toMatchObject({ name: "Sousse", kind: "city" });
  });

  it("puts the nearest branch first when the names match equally", () => {
    const results = rankPlaces(
      "carrefour",
      [
        feature("Carrefour", ["shop", "supermarket"], [34.41, 8.79]),
        feature("Carrefour", ["shop", "supermarket"], [36.84, 10.2]),
      ],
      TUNIS,
    );
    expect(results.map((result) => result.lat)).toEqual([36.84, 34.41]);
  });

  it("merges road segments and drops places outside Tunisia", () => {
    const road: [string, string] = ["highway", "primary"];
    const results = rankPlaces(
      "avenue bourguiba",
      [
        feature("Avenue Bourguiba", road, [36.8, 10.18]),
        feature("Avenue Bourguiba", road, [36.801, 10.185]),
        feature("Avenue Bourguiba", road, [36.9, 7.76], { countrycode: "DZ" }),
      ],
      TUNIS,
    );
    expect(results).toHaveLength(1);
  });

  it("matches Arabic names whatever the hamza or final letter", () => {
    const results = rankPlaces(
      "اريانه",
      [
        feature("نهج أريانة", ["highway", "residential"], [36.8, 10.18]),
        feature("أريانة", ["place", "city"], [36.86, 10.19]),
      ],
      TUNIS,
    );
    expect(results[0]?.kind).toBe("city");
  });
});

describe("resolveGoogleMapsLink", () => {
  const redirectTo = (...locations: string[]) => {
    const requested: string[] = [];
    const fetchLink = (async (url: URL) => {
      requested.push(url.toString());
      const location = locations[requested.length - 1];
      return new Response(null, {
        status: location ? 302 : 200,
        headers: location ? { location } : {},
      });
    }) as unknown as typeof fetch;
    return { fetchLink, requested };
  };

  it("follows a short link to the exact pin", async () => {
    const { fetchLink } = redirectTo(
      "https://www.google.com/maps/place/Caf%C3%A9+des+Nattes/@36.87,10.34,17z/data=!3m1!4b1!4m6!3m5!1s0x12e2b4:0x1!8m2!3d36.8709!4d10.3415",
    );
    const place = await resolveGoogleMapsLink(
      "Café des Nattes https://maps.app.goo.gl/abc123",
      "fr",
      fetchLink,
    );
    expect(place).toMatchObject({
      name: "Café des Nattes",
      lat: 36.8709,
      lng: 10.3415,
    });
  });

  it("sees through the cookie consent page", async () => {
    const { fetchLink } = redirectTo(
      `https://consent.google.com/m?continue=${encodeURIComponent("https://maps.google.com/?q=36.8,10.18")}`,
    );
    const place = await resolveGoogleMapsLink(
      "https://maps.app.goo.gl/abc123",
      "fr",
      fetchLink,
    );
    expect(place).toMatchObject({ lat: 36.8, lng: 10.18 });
  });

  it("never requests an address outside Google Maps", async () => {
    const { fetchLink, requested } = redirectTo("http://127.0.0.1:4000/admin");
    const link = "https://maps.app.goo.gl/abc123";
    expect(await resolveGoogleMapsLink(link, "fr", fetchLink)).toBeNull();
    expect(
      await resolveGoogleMapsLink("http://127.0.0.1/maps", "fr", fetchLink),
    ).toBeNull();
    expect(requested).toEqual([link]);
  });
});

describe("approximatePosition", () => {
  it("places a Google reference within a few kilometres", () => {
    const point = approximatePosition("0x12fd337f5e7ef543:0xd671924e714a0275");
    expect(point?.lat).toBeCloseTo(36.8, 0);
    expect(point?.lng).toBeCloseTo(10.2, 0);
    expect(approximatePosition("not a reference")).toBeNull();
  });
});

describe("search query", () => {
  const saved = process.env.SEARCH_PROVIDER_URL;
  afterEach(() => {
    if (saved === undefined) delete process.env.SEARCH_PROVIDER_URL;
    else process.env.SEARCH_PROVIDER_URL = saved;
  });

  /** What the provider is asked for. */
  async function askedFor(query: string, lang: "ar" | "fr" | "en") {
    const asked: string[] = [];
    const stub = createServer((req, res) => {
      const params = new URL(req.url ?? "", "http://stub").searchParams;
      asked.push(`${params.get("q")} (${params.get("lang") ?? "local"})`);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ features: [] }));
    });
    await new Promise<void>((resolve) => stub.listen(0, "127.0.0.1", resolve));
    const address = stub.address();
    if (!address || typeof address === "string") throw new Error("No port");
    process.env.SEARCH_PROVIDER_URL = `http://127.0.0.1:${address.port}`;
    try {
      await searchPlaces(query, null, lang);
    } finally {
      stub.closeAllConnections();
      stub.close();
    }
    return asked.sort();
  }

  it("keeps the Arabic spelling, which the provider needs", async () => {
    expect(await askedFor("أريانة", "ar")).toEqual(["أريانة (local)"]);
  });

  it("also tries the hamza that people leave out", async () => {
    expect(await askedFor("اريانة", "ar")).toEqual(
      ["اريانة (local)", "أريانة (local)"].sort(),
    );
    expect(await askedFor("المنزه", "ar")).toEqual(["المنزه (local)"]);
  });

  it("asks for names in the alphabet that was typed", async () => {
    expect(await askedFor("Sousse", "ar")).toEqual(["Sousse (fr)"]);
    expect(await askedFor("سوسة", "fr")).toEqual(["سوسة (local)"]);
    expect(await askedFor("Sousse", "en")).toEqual(["Sousse (en)"]);
  });
});

describe("search fallback", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const key of [
      "SEARCH_PROVIDER_URL",
      "SEARCH_FALLBACK_URL",
      "ORS_API_KEY",
    ]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it("uses the second provider when the first one fails", async () => {
    const stub = createServer((req, res) => {
      const isFallback = req.url?.startsWith("/fallback/autocomplete");
      res.statusCode = isFallback ? 200 : 503;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          features: [
            {
              geometry: { coordinates: [10.64, 35.83] },
              properties: { name: "Sousse", layer: "locality", gid: "a:1" },
            },
          ],
        }),
      );
    });
    await new Promise<void>((resolve) => stub.listen(0, "127.0.0.1", resolve));
    const address = stub.address();
    if (!address || typeof address === "string") throw new Error("No port");
    const url = `http://127.0.0.1:${address.port}`;
    process.env.SEARCH_PROVIDER_URL = `${url}/primary`;
    process.env.SEARCH_FALLBACK_URL = `${url}/fallback`;
    process.env.ORS_API_KEY = "test-key";
    try {
      expect(await searchPlaces("fallback sousse", null, "fr")).toMatchObject([
        { name: "Sousse", kind: "city" },
      ]);
    } finally {
      stub.closeAllConnections();
      stub.close();
    }
  });
});
