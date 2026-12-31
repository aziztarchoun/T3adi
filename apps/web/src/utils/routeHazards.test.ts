import type { ReportDto } from "@road-safety-map/shared";
import { describe, expect, it } from "vitest";
import { translations } from "../i18n";
import { placeHazards, summarizeHazards } from "./routeHazards";

const hazard = (id: string, lat: number, severity: ReportDto["severity"]) => ({
  report: { id, lat, lng: 10, type: "pothole", severity } as ReportDto,
  distanceMeters: 12,
  riskContribution: 1,
});
const place = (...hazards: ReturnType<typeof hazard>[]) =>
  placeHazards({
    geometry: [
      [36.0, 10.0],
      [36.1, 10.0],
    ],
    hazards,
  });

describe("hazards on a route", () => {
  it("places them in driving order, measured from the start", () => {
    const placed = place(
      hazard("far", 36.075, "blocked"),
      hazard("near", 36.025, "caution"),
      hazard("passable", 36.05, "safe"),
    );
    expect(placed.map(({ report }) => report.id)).toEqual(["near", "far"]);
    expect(placed[0]?.share).toBeCloseTo(0.25, 2);
    expect(placed[0]?.along).toBeCloseTo(2764, -1);
    expect(placed[1]?.share).toBeCloseTo(0.75, 2);
  });

  it("says how many there are and whether the road is impassable", () => {
    const say = (...severities: ReportDto["severity"][]) =>
      summarizeHazards(
        place(...severities.map((s, i) => hazard(String(i), 36.05, s))),
        translations.fr,
      );
    expect(say("safe")).toBe("Aucun danger signalé sur ce trajet.");
    expect(say("caution")).toBe("1 danger signalé");
    expect(say("blocked")).toBe("1 danger signalé, impassable");
    expect(say("caution", "dangerous")).toBe("2 dangers signalés");
    expect(say("caution", "caution", "blocked")).toBe(
      "3 dangers signalés, dont un impassable",
    );
    expect(say("caution", "blocked", "blocked")).toBe(
      "3 dangers signalés, dont 2 impassables",
    );
  });
});
