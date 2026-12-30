import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calculateRouteRisk,
  NoRouteError,
  ServiceUnavailableError,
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
