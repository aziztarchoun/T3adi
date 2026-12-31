import { describe, expect, it } from "vitest";
import { parseGoogleMapsCoordinates } from "./googleMaps";

describe("parseGoogleMapsCoordinates", () => {
  it("parses an at-coordinate Google Maps URL", () => {
    expect(
      parseGoogleMapsCoordinates(
        "https://www.google.com/maps/@36.8065,10.1815,17z",
      ),
    ).toEqual({ lat: 36.8065, lng: 10.1815 });
  });

  it("parses a query-coordinate Google Maps URL", () => {
    expect(
      parseGoogleMapsCoordinates("https://maps.google.com/?q=36.8065,10.1815"),
    ).toEqual({ lat: 36.8065, lng: 10.1815 });
  });

  it("rejects unsupported or invalid links", () => {
    expect(
      parseGoogleMapsCoordinates("https://example.com/maps/@1,2,12z"),
    ).toBeNull();
    expect(
      parseGoogleMapsCoordinates("https://www.google.com/maps?q=95,10"),
    ).toBeNull();
    expect(parseGoogleMapsCoordinates("Tunis")).toBeNull();
  });

  it("only trusts addresses that belong to Google", () => {
    const target = "/maps/@36.8065,10.1815,17z";
    for (const host of ["maps.google.com", "www.google.tn", "google.co.uk"]) {
      expect(parseGoogleMapsCoordinates(`https://${host}${target}`)).toEqual({
        lat: 36.8065,
        lng: 10.1815,
      });
    }
    for (const host of [
      "google.com.xyz",
      "maps.google.co.xyz",
      "google.xyz",
      "www.google.com:8080",
    ]) {
      expect(parseGoogleMapsCoordinates(`https://${host}${target}`)).toBeNull();
    }
  });

  it("prefers the pin over the map centre", () => {
    expect(
      parseGoogleMapsCoordinates(
        "https://www.google.com/maps/place/X/@36.1,10.1,12z/data=!4m6!3m5!1s0x1:0x2!8m2!3d36.8709!4d10.3415",
      ),
    ).toEqual({ lat: 36.8709, lng: 10.3415 });
  });

  it("uses the destination of a directions link", () => {
    expect(
      parseGoogleMapsCoordinates(
        "https://www.google.com/maps/dir/Tunis/Sousse/@36.3,10.3,9z/data=!4m9!4m8!1m2!1d10.18!2d36.80!1m2!1d10.64!2d35.83",
      ),
    ).toEqual({ lat: 35.83, lng: 10.64 });
  });

  it("parses copied coordinates and links inside shared text", () => {
    expect(parseGoogleMapsCoordinates("36.80650, 10.18150")).toEqual({
      lat: 36.8065,
      lng: 10.1815,
    });
    expect(
      parseGoogleMapsCoordinates(
        "On se voit là https://maps.google.com/?q=36.8,10.18",
      ),
    ).toEqual({ lat: 36.8, lng: 10.18 });
  });
});
