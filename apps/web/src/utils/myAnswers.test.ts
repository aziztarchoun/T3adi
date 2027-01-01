import type { ReportDto } from "@road-safety-map/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { currentAnswer, rememberAnswer } from "./myAnswers";

const MINUTE = 60_000;
const NOW = Date.parse("2027-01-15T10:00:00Z");

const report = (extra: Partial<ReportDto> = {}) =>
  ({
    id: "report",
    status: "active",
    confidence: "unconfirmed",
    lastConfirmedAt: "2027-01-15T09:30:00Z",
    ...extra,
  }) as ReportDto;

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

describe("my answer", () => {
  it("is remembered for an hour", () => {
    rememberAnswer(report(), { vote: "passage", vehicle: "car" }, NOW);

    const shown = currentAnswer(report(), NOW + 59 * MINUTE);
    expect(shown).toMatchObject({ vote: "passage", vehicle: "car" });
    expect(currentAnswer(report(), NOW + 60 * MINUTE)).toBeNull();
    expect(currentAnswer(report({ id: "another" }), NOW)).toBeNull();
  });

  it("is replaced by a new one", () => {
    rememberAnswer(report(), { vote: "passage", vehicle: "car" }, NOW);
    rememberAnswer(report(), { vote: "cleared" }, NOW + MINUTE);

    const shown = currentAnswer(report(), NOW + MINUTE);
    expect(shown).toMatchObject({ vote: "cleared", at: NOW + MINUTE });
    expect(shown?.vehicle).toBeUndefined();
  });

  it("keeps its time when it is repeated, as on the server", () => {
    rememberAnswer(report(), { vote: "passage" }, NOW);
    const later = NOW + 30 * MINUTE;
    rememberAnswer(report(), { vote: "passage", vehicle: "car" }, later);
    rememberAnswer(report(), { vote: "passage" }, later);

    expect(currentAnswer(report(), later)).toMatchObject({
      vehicle: "car",
      at: NOW,
    });
  });

  it("can be given again once someone says the opposite", () => {
    rememberAnswer(report(), { vote: "cleared" }, NOW);
    const vouched = report({ lastConfirmedAt: "2027-01-15T10:01:00Z" });
    expect(currentAnswer(vouched, NOW + MINUTE)).toBeNull();

    rememberAnswer(vouched, { vote: "still_there" }, NOW);
    expect(currentAnswer(vouched, NOW)).not.toBeNull();
    expect(currentAnswer(report({ confidence: "contested" }), NOW)).toBeNull();
  });

  it("is forgotten, not broken, when the saved data is damaged", () => {
    localStorage.setItem("t3adi-my-answers", "{oops");
    expect(currentAnswer(report(), NOW)).toBeNull();
  });
});
