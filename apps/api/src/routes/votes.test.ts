import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ReportDto, RouteRiskDto } from "@road-safety-map/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "../db/client.js";
import { createApp } from "../index.js";

// Earlier runs may have got devices blocked in the same database.
const RUN = Date.now();

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  // Every request here comes from one address; the limit has its own test.
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1000");
  server = createApp().listen(0) as Server;
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise((resolve) => server.close(resolve));
});

function post(path: string, body: unknown, device?: string) {
  return fetch(`${baseUrl}/api/reports${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(device === undefined
        ? {}
        : { "X-Device-Token": device && `${device}-${RUN}` }),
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
      lat: 31 + Math.random() * 2,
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
async function vote(
  id: string,
  answer: string,
  device: string,
  vehicle?: string,
) {
  const response = await post(
    `/${id}/confirmations`,
    { vote: answer, vehicle, ...places.get(id) },
    device,
  );
  expect(response.status).toBe(200);
  return (await response.json()) as ReportDto;
}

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

describe("votes", () => {
  it("keeps one current answer per person, and the latest replaces it", async () => {
    const { id } = await report("reporter");

    const cleared = await vote(id, "cleared", "neighbour");
    expect(cleared).toMatchObject({ confirmationCount: 1, clearedCount: 1 });

    const stillThere = await vote(id, "still_there", "neighbour");
    expect(stillThere).toMatchObject({ confirmationCount: 2, clearedCount: 0 });
  });

  it("refreshes the age when the same person answers again, without counting twice", async () => {
    const created = await report("reporter", { ageSeconds: 3_600 });
    const age = (dto: ReportDto) =>
      Date.now() - new Date(dto.lastConfirmedAt ?? 0).getTime();
    expect(age(created)).toBeGreaterThan(3_500_000);

    const updated = await vote(created.id, "still_there", "reporter");

    expect(age(updated)).toBeLessThan(60_000);
    expect(updated.confirmationCount).toBe(1);
  });

  it("refreshes the age when the same person reports the hazard again", async () => {
    const place = { lat: 30.5 + Math.random() * 0.4, lng: 9.5 };
    const first = await report("reporter", { ...place, ageSeconds: 4_000 });
    const second = await report("reporter", place);

    expect(second.id).toBe(first.id);
    expect(second.confirmationCount).toBe(1);
    expect(new Date(second.lastConfirmedAt ?? 0).getTime()).toBeGreaterThan(
      new Date(first.lastConfirmedAt ?? 0).getTime(),
    );
  });

  it("lets the reporter clear their own report", async () => {
    const { id } = await report("reporter");

    expect((await vote(id, "cleared", "reporter")).status).toBe("resolved");
  });

  it("needs two other people to clear a report", async () => {
    const { id } = await report("reporter");

    expect((await vote(id, "cleared", "first")).status).toBe("active");
    expect((await vote(id, "cleared", "first")).status).toBe("active");
    expect((await vote(id, "cleared", "second")).status).toBe("resolved");
  });

  it("counts both people when they clear a report at the same moment", async () => {
    for (let round = 0; round < 5; round += 1) {
      const { id } = await report("reporter");
      const answers = await Promise.all([
        vote(id, "cleared", "first"),
        vote(id, "cleared", "second"),
      ]);
      expect(answers.map(({ status }) => status)).toContain("resolved");
    }
  });

  it.each(["confirm", "dispute", "resolved"])(
    "no longer accepts the old vote %s",
    async (answer) => {
      const { id } = await report("reporter");
      const response = await post(
        `/${id}/confirmations`,
        { vote: answer, ...places.get(id) },
        "neighbour",
      );
      expect(response.status).toBe(400);
    },
  );
});

describe("passages", () => {
  it("shows how many got through, and the time and vehicle of the latest", async () => {
    const created = await report("reporter");
    expect(created).toMatchObject({ passageCount: 0, lastPassage: null });

    await vote(created.id, "passage", "first", "high_vehicle");
    const updated = await vote(created.id, "passage", "second", "car");

    expect(updated.passageCount).toBe(2);
    expect(updated.lastPassage?.vehicle).toBe("car");
    const age = Date.now() - new Date(updated.lastPassage?.at ?? 0).getTime();
    expect(age).toBeLessThan(60_000);
  });

  it("can be recorded without a vehicle, which can be added after", async () => {
    const { id } = await report("reporter");

    const oneTap = await vote(id, "passage", "driver");
    expect(oneTap).toMatchObject({
      passageCount: 1,
      lastPassage: { vehicle: null },
    });

    const withVehicle = await vote(id, "passage", "driver", "car");
    expect(withVehicle).toMatchObject({
      passageCount: 1,
      lastPassage: { vehicle: "car" },
    });
  });

  it("replaces the person's earlier answer, and is replaced by a later one", async () => {
    const { id } = await report("reporter");
    await vote(id, "cleared", "driver");

    expect(await vote(id, "passage", "driver", "car")).toMatchObject({
      clearedCount: 0,
      passageCount: 1,
    });
    expect(await vote(id, "still_there", "driver")).toMatchObject({
      confirmationCount: 2,
      passageCount: 0,
      lastPassage: null,
    });
  });

  it("is replaced when the person reports the hazard again", async () => {
    const place = { lat: 30.1 + Math.random() * 0.3, lng: 9.7 };
    const { id } = await report("reporter", place);
    await vote(id, "passage", "driver", "car");

    expect(await report("driver", place)).toMatchObject({
      id,
      confirmationCount: 2,
      passageCount: 0,
    });
  });

  it("never removes the report or its warning", async () => {
    const created = await report("reporter");
    for (let driver = 0; driver < 8; driver += 1) {
      await vote(created.id, "passage", `driver-${driver}`);
    }
    const last = await vote(created.id, "passage", "reporter");

    expect(last).toMatchObject({ status: "active", passageCount: 9 });
    expect((await hazardsAt(created))[0]?.report.id).toBe(created.id);
    const { lat, lng } = created;
    const listed = await fetch(
      `${baseUrl}/api/reports?south=${lat - 0.01}&north=${lat + 0.01}&west=${lng - 0.01}&east=${lng + 0.01}`,
    );
    const ids = ((await listed.json()) as ReportDto[]).map(({ id }) => id);
    expect(ids).toContain(created.id);
  });

  it("does not make a report look newer", async () => {
    const created = await report("reporter", { ageSeconds: 3_600 });
    const updated = await vote(created.id, "passage", "driver");

    expect(updated.lastConfirmedAt).toBe(created.lastConfirmedAt);
  });

  it.each([
    { vote: "passage", vehicle: "bicycle" },
    { vote: "still_there", vehicle: "car" },
    { vote: "cleared", vehicle: "car" },
  ])("refuses $vote with $vehicle", async (answer) => {
    const { id } = await report("reporter");
    const body = { ...answer, ...places.get(id) };
    const response = await post(`/${id}/confirmations`, body, "driver");
    expect(response.status).toBe(400);
  });
});

describe("confidence", () => {
  it("is confirmed once a second person vouches for the report", async () => {
    const created = await report("reporter");
    expect(created.confidence).toBe("unconfirmed");

    // The same person again is still one person.
    const again = await vote(created.id, "still_there", "reporter");
    expect(again.confidence).toBe("unconfirmed");

    const second = await vote(created.id, "still_there", "neighbour");
    expect(second.confidence).toBe("confirmed");
  });

  it.each(["passage", "cleared"])(
    "is contested after a %s, until someone vouches again",
    async (answer) => {
      const { id } = await report("reporter");
      await vote(id, "still_there", "neighbour");

      const contested = await vote(id, answer, "driver");
      expect(contested.confidence).toBe("contested");

      const vouched = await vote(id, "still_there", "neighbour");
      expect(vouched.confidence).toBe("confirmed");
    },
  );

  it("needs a second person again when only the reporter vouches after a passage", async () => {
    const { id } = await report("reporter");
    await vote(id, "passage", "driver");

    const vouched = await vote(id, "still_there", "reporter");
    expect(vouched.confidence).toBe("unconfirmed");
  });

  it("stays contested when an older offline report arrives late", async () => {
    const place = { lat: 30.1 + Math.random() * 0.3, lng: 9.2 };
    const { id } = await report("reporter", place);
    await vote(id, "passage", "driver");

    const late = await report("offline", { ...place, ageSeconds: 600 });
    expect(late).toMatchObject({ id, confidence: "contested" });
  });

  it("does not depend on severity", async () => {
    const levels = await Promise.all(
      ["caution", "dangerous", "blocked"].map(
        async (severity) => (await report("reporter", { severity })).confidence,
      ),
    );
    expect(new Set(levels)).toEqual(new Set(["unconfirmed"]));
  });

  it("is a word, with no percentage or English summary", async () => {
    const created = await report("reporter");
    expect(created).not.toHaveProperty("freshnessSummary");
    expect(typeof created.confidence).toBe("string");
  });
});

describe("cleared reports", () => {
  const listed = async ({ lat, lng, id }: ReportDto) => {
    const response = await fetch(
      `${baseUrl}/api/reports?south=${lat - 0.01}&north=${lat + 0.01}&west=${lng - 0.01}&east=${lng + 0.01}`,
    );
    const reports = (await response.json()) as ReportDto[];
    return reports.find((other) => other.id === id);
  };
  // The only way to test an hour passing without waiting for it.
  const letPass = (id: string, minutes: number) =>
    pool.query(
      `WITH report AS (
         UPDATE reports SET
           created_at = created_at - make_interval(mins => $2),
           last_confirmed_at = last_confirmed_at - make_interval(mins => $2),
           resolved_at = resolved_at - make_interval(mins => $2)
         WHERE id = $1
       )
       UPDATE confirmations
       SET created_at = created_at - make_interval(mins => $2)
       WHERE report_id = $1`,
      [id, minutes],
    );

  it("stay listed for an hour with the time, but are not hazards", async () => {
    const created = await report("reporter");
    expect(created.clearedAt).toBeNull();
    expect(await hazardsAt(created)).toHaveLength(1);

    await vote(created.id, "cleared", "reporter");
    await letPass(created.id, 55);

    const cleared = await listed(created);
    expect(cleared?.status).toBe("resolved");
    const age = Date.now() - new Date(cleared?.clearedAt ?? 0).getTime();
    expect(Math.round(age / 60_000)).toBe(55);
    expect(await hazardsAt(created)).toEqual([]);

    await letPass(created.id, 6);
    expect(await listed(created)).toBeUndefined();
  });

  it("come back with one still there, and then need new cleared answers", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "first");
    await vote(created.id, "cleared", "second");

    const back = await vote(created.id, "still_there", "driver");
    expect(back).toMatchObject({ status: "active", clearedAt: null });
    expect(await hazardsAt(created)).toHaveLength(1);

    const third = await vote(created.id, "cleared", "third");
    expect(third.status).toBe("active");
    const fourth = await vote(created.id, "cleared", "fourth");
    expect(fourth.status).toBe("resolved");
  });

  it("come back with a new report at the same place, however old they are", async () => {
    const created = await report("reporter");
    await letPass(created.id, 120);
    await vote(created.id, "cleared", "reporter");
    await letPass(created.id, 50);

    const { lat, lng } = created;
    const again = await report("driver", { lat, lng });
    expect(again).toMatchObject({ id: created.id, status: "active" });
  });

  it("don't come back after an hour: a new report starts", async () => {
    const created = await report("reporter");
    await vote(created.id, "cleared", "reporter");
    await letPass(created.id, 61);

    const { lat, lng } = created;
    const again = await report("driver", { lat, lng });
    expect(again.id).not.toBe(created.id);
  });

  it("don't come back with an offline report from before the clearing", async () => {
    const created = await report("reporter");
    await letPass(created.id, 60);
    await vote(created.id, "cleared", "reporter");
    await letPass(created.id, 10);

    const { lat, lng } = created;
    const late = await report("offline", { lat, lng, ageSeconds: 40 * 60 });
    // It joins the cleared report, so no second one appears either.
    expect(late).toMatchObject({ id: created.id, status: "resolved" });
    expect(await hazardsAt(created)).toEqual([]);

    const after = await report("later", { lat, lng, ageSeconds: 5 * 60 });
    expect(after).toMatchObject({ id: created.id, status: "active" });
  });

  it("don't count cleared answers from before someone vouched again", async () => {
    const { id } = await report("reporter");
    await vote(id, "cleared", "first");
    await vote(id, "still_there", "driver");

    expect((await vote(id, "cleared", "second")).status).toBe("active");
    expect((await vote(id, "cleared", "third")).status).toBe("resolved");
  });
});

describe("route score", () => {
  const score = async (dto: ReportDto) => {
    const hazards = await hazardsAt(dto);
    return hazards.find(({ report }) => report.id === dto.id)?.riskContribution;
  };

  it("weighs a report by its confidence", async () => {
    const created = await report("reporter", { severity: "dangerous" });
    expect(await score(created)).toBeCloseTo(2 * 0.7, 1);

    await vote(created.id, "still_there", "neighbour");
    expect(await score(created)).toBeCloseTo(2 * 1, 1);

    await vote(created.id, "passage", "driver");
    expect(await score(created)).toBeCloseTo(2 * 0.4, 1);
  });

  it("weighs a report by its severity, once", async () => {
    const scores = [];
    for (const severity of ["caution", "dangerous", "blocked"]) {
      scores.push(await score(await report("reporter", { severity })));
    }
    expect(scores[0]).toBeCloseTo(1 * 0.7, 1);
    expect(scores[1]).toBeCloseTo(2 * 0.7, 1);
    expect(scores[2]).toBeCloseTo(3 * 0.7, 1);
  });

  it("counts an older report less", async () => {
    // Halfway between fresh (2 h) and expired (8 h) for a flood.
    const old = await report("reporter", { ageSeconds: 5 * 3_600 });
    expect(await score(old)).toBeCloseTo(3 * 0.7 * 0.5, 1);

    const recent = await report("reporter", { ageSeconds: 3_600 });
    expect(await score(recent)).toBeCloseTo(3 * 0.7, 1);
  });
});

describe("severity", () => {
  it("no longer accepts a passable report", async () => {
    const response = await post(
      "",
      { lat: 33, lng: 9, type: "flooding", severity: "safe" },
      "reporter",
    );
    expect(response.status).toBe(400);
  });
});

describe("device identity", () => {
  it.each([undefined, "", "x".repeat(129)])(
    "is required to report, answer and flag (%s)",
    async (device) => {
      const { id } = await report(randomUUID());
      const place = { lat: 33, lng: 9, type: "other", severity: "caution" };

      const responses = await Promise.all([
        post("", place, device),
        post(`/${id}/confirmations`, { vote: "still_there" }, device),
        post(`/${id}/flags`, { reason: "spam" }, device),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          error: "Device identity required",
        });
      }
    },
  );
});
