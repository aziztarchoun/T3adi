import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type {
  FlaggedReportDto,
  ReportDto,
  RouteRiskDto,
} from "@road-safety-map/shared";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { pool } from "../db/client.js";
import { createApp } from "../index.js";

const MODERATOR = { Authorization: "Bearer flags-test-token" };

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  // Every request here comes from one address; the limit has its own test.
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1000");
  vi.stubEnv("MODERATOR_TOKEN", "flags-test-token");
  server = createApp().listen(0) as Server;
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise((resolve) => server.close(resolve));
});

// New people in every test: three hidden reports would block "reporter".
let test: string;
beforeEach(() => {
  test = randomUUID();
});

function post(path: string, body: unknown, device: string) {
  return fetch(`${baseUrl}/api/reports${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Device-Token": `${device}-${test}`,
    },
    body: JSON.stringify(body),
  });
}

const places = new Map<string, { lat: number; lng: number }>();

async function report(device: string, extra: Record<string, unknown> = {}) {
  const response = await post(
    "",
    {
      // A spot of its own, so that other reports don't merge with it.
      lat: 35 + Math.random() * 2,
      lng: 9 + Math.random(),
      type: "flooding",
      severity: "blocked",
      ...extra,
    },
    device,
  );
  expect(response.status).toBe(201);
  const created = (await response.json()) as ReportDto;
  places.set(created.id, { lat: created.lat, lng: created.lng });
  return created;
}

/** Answers from the place of the report. */
async function vote(id: string, answer: string, device: string) {
  const body = { vote: answer, ...places.get(id) };
  const response = await post(`/${id}/confirmations`, body, device);
  expect(response.status).toBe(200);
  return (await response.json()) as ReportDto;
}

async function flag(id: string, device: string, reason = "inaccurate") {
  const response = await post(`/${id}/flags`, { reason }, device);
  expect(response.status).toBe(202);
  // The same answer every time, so nobody can tell how many flags there are.
  expect(await response.json()).toEqual({ status: "received" });
}

async function flagByThree(id: string, group = "person") {
  for (const number of [1, 2, 3]) await flag(id, `${group}-${number}`);
}

/** The report as the map gets it, or undefined when it isn't on the map. */
async function onMap({ lat, lng, id }: ReportDto) {
  const response = await fetch(
    `${baseUrl}/api/reports?south=${lat - 0.01}&north=${lat + 0.01}&west=${lng - 0.01}&east=${lng + 0.01}`,
  );
  const reports = (await response.json()) as ReportDto[];
  return reports.find((other) => other.id === id);
}

async function moderationList() {
  const response = await fetch(`${baseUrl}/api/moderation/flags`, {
    headers: MODERATOR,
  });
  expect(response.status).toBe(200);
  return (await response.json()) as FlaggedReportDto[];
}

const inModeration = async (id: string) =>
  (await moderationList()).filter(({ reportId }) => reportId === id);

async function moderate(id: string, action: "hide" | "unhide" | "dismiss") {
  const response = await fetch(
    `${baseUrl}/api/moderation/reports/${id}/${action}`,
    { method: "POST", headers: MODERATOR },
  );
  expect(response.status).toBe(200);
}

// The only way to test time passing without waiting for it.
const letPass = (id: string, minutes: number) =>
  pool.query(
    `UPDATE reports SET
       created_at = created_at - make_interval(mins => $2),
       last_confirmed_at = last_confirmed_at - make_interval(mins => $2),
       resolved_at = resolved_at - make_interval(mins => $2),
       auto_hidden_at = auto_hidden_at - make_interval(mins => $2)
     WHERE id = $1`,
    [id, minutes],
  );

/** The hazards of a trip that drives straight over a report. */
async function hazardsAt({ lat, lng }: ReportDto) {
  const half = 0.0005;
  const provider = createServer((_req, res) => {
    const coordinates = [
      [lng - half, lat],
      [lng + half, lat],
    ];
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        routes: [{ distance: 100, duration: 10, geometry: { coordinates } }],
      }),
    );
  });
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const { port } = provider.address() as AddressInfo;
  vi.stubEnv("ROUTING_PROVIDER", "osrm");
  vi.stubEnv("ROUTING_PROVIDER_URL", `http://127.0.0.1:${port}`);
  try {
    const response = await fetch(
      `${baseUrl}/api/routes/risk?originLat=${lat}&originLng=${lng - half}&destinationLat=${lat}&destinationLng=${lng + half}`,
    );
    expect(response.status).toBe(200);
    return ((await response.json()) as RouteRiskDto).routes[0]?.hazards ?? [];
  } finally {
    provider.closeAllConnections();
    await new Promise((done) => provider.close(done));
  }
}

describe("flags", () => {
  it("hide a report from the map and routes at the third person", async () => {
    const created = await report("reporter");
    await flag(created.id, "person-1");
    await flag(created.id, "person-2", "spam");
    expect(await onMap(created)).toBeDefined();
    expect(await hazardsAt(created)).toHaveLength(1);

    await flag(created.id, "person-3", "offensive");

    expect(await onMap(created)).toBeUndefined();
    expect(await hazardsAt(created)).toEqual([]);
  });

  it("from one person count once, whatever the reasons", async () => {
    const created = await report("reporter");
    for (const reason of ["inaccurate", "spam", "offensive", "spam"]) {
      await flag(created.id, "person-1", reason);
    }
    await flag(created.id, "person-2");

    expect(await onMap(created)).toBeDefined();
    expect(await inModeration(created.id)).toMatchObject([
      { flaggedBy: 2, reasons: ["inaccurate", "offensive", "spam"] },
    ]);
  });

  it("count each other when three people send them at once", async () => {
    for (let round = 0; round < 5; round += 1) {
      const created = await report(`reporter-${round}`);
      await Promise.all(
        [1, 2, 3].map((number) => flag(created.id, `person-${number}`)),
      );
      expect(await onMap(created)).toBeUndefined();
    }
  });

  it("hide a cleared report too", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "reporter");
    expect((await onMap(created))?.status).toBe("resolved");

    await flagByThree(created.id);

    expect(await onMap(created)).toBeUndefined();
  });
});

describe("hidden reports", () => {
  it("don't come back with an answer", async () => {
    const created = await report("reporter");
    await flagByThree(created.id);

    for (const answer of ["still_there", "passage", "cleared"]) {
      expect((await vote(created.id, answer, "reporter")).status).toBe(
        "hidden",
      );
      expect(await onMap(created)).toBeUndefined();
    }
  });

  it("don't swallow a new report at the same place", async () => {
    const created = await report("reporter");
    await flagByThree(created.id);

    const { lat, lng } = created;
    const again = await report("driver", { lat, lng });

    expect(again).toMatchObject({ status: "active", confirmationCount: 1 });
    expect(again.id).not.toBe(created.id);
    expect(await onMap(again)).toBeDefined();
    expect(await onMap(created)).toBeUndefined();
  });

  it("don't swallow one when they were cleared before", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "reporter");
    await flagByThree(created.id);

    const { lat, lng } = created;
    const again = await report("driver", { lat, lng });

    expect(again.id).not.toBe(created.id);
    expect(await onMap(again)).toBeDefined();
  });
});

describe("restoring", () => {
  it("brings a report back, and hiding it again takes three new people", async () => {
    const created = await report("reporter");
    await flagByThree(created.id);
    await moderate(created.id, "unhide");
    expect((await onMap(created))?.status).toBe("active");

    // The same people, with the same reason or another one.
    await flagByThree(created.id);
    for (const number of [1, 2, 3]) {
      await flag(created.id, `person-${number}`, "spam");
    }
    await flag(created.id, "new-1");
    await flag(created.id, "new-2");
    expect(await onMap(created)).toBeDefined();

    await flag(created.id, "new-3");
    expect(await onMap(created)).toBeUndefined();
  });

  it("does not make an expired report current", async () => {
    const created = await report("reporter");
    await flagByThree(created.id);
    await letPass(created.id, 9 * 60);

    await moderate(created.id, "unhide");

    expect(await onMap(created)).toBeUndefined();
    expect(await hazardsAt(created)).toEqual([]);
  });

  it("keeps a cleared report cleared, since the same time", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "reporter");
    await letPass(created.id, 30);
    await flagByThree(created.id);

    await moderate(created.id, "unhide");

    const restored = await onMap(created);
    expect(restored?.status).toBe("resolved");
    const age = Date.now() - new Date(restored?.clearedAt ?? 0).getTime();
    expect(Math.round(age / 60_000)).toBe(30);

    await letPass(created.id, 31);
    expect(await onMap(created)).toBeUndefined();
  });

  it("takes into account the answers given while it was hidden", async () => {
    const cleared = await report("reporter");
    await flagByThree(cleared.id);
    await vote(cleared.id, "cleared", "reporter");
    await moderate(cleared.id, "unhide");
    expect((await onMap(cleared))?.status).toBe("resolved");

    const back = await report("reporter");
    await vote(back.id, "cleared", "reporter");
    await flagByThree(back.id);
    await vote(back.id, "still_there", "driver");
    await moderate(back.id, "unhide");
    expect((await onMap(back))?.status).toBe("active");
  });

  it("works for a report a moderator hid", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "reporter");
    await moderate(created.id, "hide");
    expect(await onMap(created)).toBeUndefined();

    await moderate(created.id, "unhide");
    expect((await onMap(created))?.status).toBe("resolved");
  });
});

describe("moderation list", () => {
  it("shows each report once, those hidden automatically first", async () => {
    const hidden = await report("reporter");
    await flag(hidden.id, "person-1");
    await flag(hidden.id, "person-2", "spam");
    await flag(hidden.id, "person-3");
    const flagged = await report("reporter");
    await flag(flagged.id, "person-1");

    const list = await moderationList();
    const position = (id: string) =>
      list.findIndex(({ reportId }) => reportId === id);
    expect(position(hidden.id)).toBeLessThan(position(flagged.id));

    const [card, ...others] = await inModeration(hidden.id);
    expect(others).toEqual([]);
    expect(card).toMatchObject({
      reportType: "flooding",
      reportSeverity: "blocked",
      reportStatus: "hidden",
      flaggedBy: 3,
      reasons: ["inaccurate", "spam"],
    });
    const age = Date.now() - new Date(card?.autoHiddenAt ?? 0).getTime();
    expect(age).toBeLessThan(60_000);
    expect(await inModeration(flagged.id)).toMatchObject([
      { reportStatus: "active", flaggedBy: 1, autoHiddenAt: null },
    ]);
  });

  it("drops a report once it is restored", async () => {
    const created = await report("reporter");
    await flagByThree(created.id);
    await moderate(created.id, "unhide");
    expect(await inModeration(created.id)).toEqual([]);

    // Nothing is left of the automatic hiding when it is flagged later.
    await flag(created.id, "new-1");
    expect(await inModeration(created.id)).toMatchObject([
      { flaggedBy: 1, autoHiddenAt: null },
    ]);
  });

  it("does not call a report hidden by a moderator automatic", async () => {
    const created = await report("reporter");
    await moderate(created.id, "hide");
    await flagByThree(created.id);

    expect(await inModeration(created.id)).toEqual([]);
  });

  it("does not count people whose flags were dismissed", async () => {
    const created = await report("reporter");
    await flag(created.id, "person-1");
    await flag(created.id, "person-2");
    await moderate(created.id, "dismiss");

    await flagByThree(created.id);

    expect(await onMap(created)).toBeDefined();
    expect(await inModeration(created.id)).toMatchObject([{ flaggedBy: 1 }]);
  });
});
