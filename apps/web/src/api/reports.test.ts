import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calculateRouteRisk,
  castReportVote,
  createReport,
  DeviceBlockedError,
  flagReport,
  NoRouteError,
  ReportEndedError,
  ServiceUnavailableError,
  TooFarError,
} from "./reports";

const trip = {
  originLat: 36.8,
  originLng: 10.18,
  destinationLat: 36.86,
  destinationLng: 10.19,
};

function answerWith(status: number) {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("{}", { status })));
}

describe("a blocked device", () => {
  afterEach(() => vi.unstubAllGlobals());

  const writes = [
    () =>
      createReport({ lat: 36, lng: 10, type: "other", severity: "caution" }),
    () => castReportVote("id", { vote: "cleared", lat: 36, lng: 10 }),
    () => flagReport("id", { reason: "spam" }),
  ];

  it("is told apart from other refusals, for every write", async () => {
    const until = "2027-01-30T10:00:00.000Z";
    for (const write of writes) {
      vi.stubGlobal("fetch", () =>
        Promise.resolve(
          Response.json({ code: "device_blocked", until }, { status: 403 }),
        ),
      );
      await expect(write()).rejects.toMatchObject({ until });
      await expect(write()).rejects.toBeInstanceOf(DeviceBlockedError);

      // Such as one from a proxy.
      answerWith(403);
      await expect(write()).rejects.not.toBeInstanceOf(DeviceBlockedError);
    }
  });
});

describe("a refused answer", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["too_far", 403, TooFarError],
    ["report_ended", 409, ReportEndedError],
  ])("says why: %s", async (code, status, expected) => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(Response.json({ code }, { status })),
    );
    const answer = { vote: "cleared", lat: 36, lng: 10 } as const;
    await expect(castReportVote("id", answer)).rejects.toBeInstanceOf(expected);
  });
});

describe("route errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("tells a server failure from a place no road reaches", async () => {
    for (const status of [500, 502, 503]) {
      answerWith(status);
      await expect(calculateRouteRisk(trip)).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
    }
    answerWith(404);
    await expect(calculateRouteRisk(trip)).rejects.toBeInstanceOf(NoRouteError);
  });

  it("does not blame the server when the request is refused or never arrives", async () => {
    answerWith(400);
    await expect(calculateRouteRisk(trip)).rejects.not.toBeInstanceOf(
      ServiceUnavailableError,
    );
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    await expect(calculateRouteRisk(trip)).rejects.toBeInstanceOf(TypeError);
  });
});
