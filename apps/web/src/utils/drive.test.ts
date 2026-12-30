import type { ReportDto } from "@road-safety-map/shared";
import { describe, expect, it } from "vitest";
import {
  boundsAhead,
  buildPath,
  currentWarning,
  hazardsAhead,
  locateOnPath,
  matchHazards,
  roundDistance,
  warningDistance,
} from "./drive";

// Due north for about 11 km.
const straight = buildPath([
  [36.0, 10.0],
  [36.05, 10.0],
  [36.1, 10.0],
]);
const report = (id: string, lat: number, extra: Partial<ReportDto> = {}) =>
  ({
    id,
    lat,
    lng: 10.0,
    type: "pothole",
    severity: "caution",
    status: "active",
    confidence: 50,
    ...extra,
  }) as ReportDto;

describe("position on the route", () => {
  it("measures the distance travelled and the distance from the road", () => {
    const position = locateOnPath(straight, { lat: 36.05, lng: 10.001 }, null);
    expect(position?.along).toBeCloseTo(5527, -1);
    expect(position?.offset).toBeCloseTo(90, -1);
  });

  it("does not jump ahead when the route returns on the same road", () => {
    const outAndBack = buildPath([
      [36.0, 10.0],
      [36.05, 10.0],
      [36.0, 10.0],
    ]);
    const spot = { lat: 36.01, lng: 10.0 };
    expect(locateOnPath(outAndBack, spot, 1_000)?.along).toBeCloseTo(1105, -1);
    expect(locateOnPath(outAndBack, spot, 9_800)?.along).toBeCloseTo(9949, -1);
  });
});

describe("hazards ahead", () => {
  it("keeps only real hazards on this road, in driving order", () => {
    const hazards = matchHazards(straight, [
      report("far", 36.08),
      report("near", 36.02),
      report("parallel-road", 36.03, { lng: 10.002 }),
      report("passable", 36.04, { severity: "safe" }),
      report("resolved", 36.04, { status: "resolved" }),
      report("disputed", 36.04, { confidence: 0 }),
    ]);
    expect(hazards.map((hazard) => hazard.report.id)).toEqual(["near", "far"]);
    expect(hazardsAhead(hazards, 3_000).map((h) => h.report.id)).toEqual([
      "far",
    ]);
  });

  it("finds a hazard again when the route comes back past it", () => {
    // North, then back on the other side of a divided road, 25 m away.
    const divided = buildPath([
      [36.0, 10.0],
      [36.02, 10.0],
      [36.02, 9.99972],
      [36.0, 9.99972],
    ]);
    const hazards = matchHazards(divided, [report("a", 36.01)]);
    expect(hazards.map((hazard) => hazard.key)).toEqual(["a:0", "a:1"]);
    expect(hazardsAhead(hazards, 2_000).map((h) => h.key)).toEqual(["a:1"]);
    // GPS drifting towards the return side must not skip the first pass.
    const drift = { lat: 36.012, lng: 9.99983 };
    expect(locateOnPath(divided, drift, 1_300)?.along).toBeCloseTo(1326, -1);
    expect(locateOnPath(divided, drift, 3_050)?.along).toBeCloseTo(3121, -1);
  });

  it("warns earlier at speed, within limits", () => {
    expect(warningDistance(null)).toBe(250);
    expect(warningDistance(50 / 3.6)).toBeCloseTo(347, 0);
    expect(warningDistance(110 / 3.6)).toBeCloseTo(764, 0);
    expect(warningDistance(300 / 3.6)).toBe(900);
  });

  it("announces a cluster once, led by the most serious hazard", () => {
    const hazards = matchHazards(straight, [
      report("a", 36.02),
      report("b", 36.021, { severity: "blocked" }),
      report("later", 36.04),
    ]);
    expect(currentWarning(hazards, 1_000, 14)).toBeNull();
    const warning = currentWarning(hazards, 2_000, 14);
    expect(warning?.hazard.report.id).toBe("b");
    expect(warning?.keys).toEqual(["a:0", "b:0"]);
    // The distance is to the first hazard, not to the most serious one.
    expect(warning?.distance).toBeCloseTo(211, -1);
    // Each sign shows the distance to its own hazard.
    expect(warning?.hazardDistance).toBeCloseTo(321, -1);
    expect(warning?.others.map(({ hazard }) => hazard.key)).toEqual(["a:0"]);
    expect(warning?.others[0]?.distance).toBeCloseTo(211, -1);
  });

  it("rounds distances to steps a driver can read", () => {
    expect(roundDistance(0)).toBe(50);
    expect(roundDistance(430)).toBe(450);
    expect(roundDistance(999)).toBe(1_000);
  });

  it("covers the road ahead even between distant points", () => {
    const bounds = boundsAhead(straight, 1_000, 3_000);
    expect(bounds.south).toBeLessThan(36.01);
    expect(bounds.north).toBeGreaterThan(36.036);
  });
});
