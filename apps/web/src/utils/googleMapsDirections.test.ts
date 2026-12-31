import type { RouteOptionDto } from "@road-safety-map/shared";
import { describe, expect, it } from "vitest";
import { googleMapsDirectionsUrl, pickWaypoints } from "./googleMapsDirections";

// Two routes that share both ends and split in the middle.
const north: Array<[number, number]> = [
  [36.8, 10.1],
  [36.8, 10.12],
  [36.85, 10.15],
  [36.85, 10.2],
  [36.8, 10.23],
  [36.8, 10.25],
];
const south: Array<[number, number]> = [
  [36.8, 10.1],
  [36.8, 10.12],
  [36.75, 10.15],
  [36.75, 10.2],
  [36.8, 10.23],
  [36.8, 10.25],
];

describe("Google Maps directions", () => {
  it("places waypoints only where the chosen route differs", () => {
    const waypoints = pickWaypoints(north, [south]);
    expect(waypoints.length).toBeGreaterThan(0);
    expect(waypoints.length).toBeLessThanOrEqual(3);
    for (const [lat] of waypoints) expect(lat).toBeGreaterThan(36.81);
  });

  it("still guides Google when there is a single route", () => {
    expect(pickWaypoints(north, [])).toHaveLength(3);
  });

  it("handles an empty or motionless route", () => {
    expect(pickWaypoints([], [])).toEqual([]);
    expect(
      pickWaypoints(
        [
          [36.8, 10.1],
          [36.8, 10.1],
        ],
        [],
      ),
    ).toEqual([]);
  });

  it("builds a different link for each option", () => {
    const request = {
      originLat: 36.8,
      originLng: 10.1,
      destinationLat: 36.8,
      destinationLng: 10.25,
    };
    const routes = [north, south].map(
      (geometry) => ({ geometry }) as RouteOptionDto,
    );
    const links = [0, 1].map((index) =>
      googleMapsDirectionsUrl(request, routes, index),
    );
    expect(links[0]).toContain("waypoints=");
    expect(links[0]).not.toBe(links[1]);
  });
});
