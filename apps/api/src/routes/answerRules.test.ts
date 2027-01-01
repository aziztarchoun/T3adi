// The rules in docs/test-plan-answers.md. The number of each test is the
// number of the case there.
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ReportDto } from "@road-safety-map/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "../db/client.js";
import { createApp } from "../index.js";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1000");
  server = createApp().listen(0) as Server;
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise((resolve) => server.close(resolve));
});

const SOUSSE = { lat: 35.8256, lng: 10.6084 };
const TUNIS = { lat: 36.8065, lng: 10.1815 };
const KM_NORTH = 1 / 111.2;

type Place = { lat: number; lng: number };

// A spot of its own, so that other reports don't merge with it.
const somewhere = (): Place => ({
  lat: 31 + Math.random() * 2,
  lng: 9 + Math.random(),
});
const north = ({ lat, lng }: Place, km: number) => ({
  lat: lat + km * KM_NORTH,
  lng,
});

function post(path: string, body: unknown, device: string) {
  return fetch(`${baseUrl}/api/reports${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Device-Token": device },
    body: JSON.stringify(body),
  });
}

async function report(device: string, extra: Record<string, unknown> = {}) {
  const response = await post(
    "",
    { ...somewhere(), type: "flooding", severity: "dangerous", ...extra },
    device,
  );
  expect(response.status).toBe(201);
  return (await response.json()) as ReportDto;
}

const send = (
  { id, lat, lng }: ReportDto,
  vote: string,
  device: string,
  extra: Record<string, unknown> = {},
) => post(`/${id}/confirmations`, { vote, lat, lng, ...extra }, device);

async function answer(...args: Parameters<typeof send>) {
  const response = await send(...args);
  expect(response.status).toBe(200);
  return (await response.json()) as ReportDto;
}

// The only way to test time passing without waiting for it.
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

const minutesAgo = (date: string | null | undefined) =>
  Math.round((Date.now() - new Date(date ?? 0).getTime()) / 60_000);

async function code(response: Response) {
  return ((await response.json()) as { code?: string }).code;
}

const people = (count: number) => Array.from({ length: count }, randomUUID);

describe("A. the same person repeating an answer", () => {
  it("A1 'I got through' again changes nothing for an hour", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "passage", driver, { vehicle: "car" });
    await letPass(created.id, 20);

    const again = await answer(created, "passage", driver, { vehicle: "car" });
    expect(again.passageCount).toBe(1);
    expect(minutesAgo(again.lastPassage?.at)).toBe(20);
  });

  it("A2 'cleared' again never counts as a second person", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    for (let time = 0; time < 5; time += 1) {
      const updated = await answer(created, "cleared", driver);
      expect(updated).toMatchObject({ status: "active", clearedCount: 1 });
    }
  });

  it("A3 'still there' again can't keep a report fresh", async () => {
    const reporter = randomUUID();
    const created = await report(reporter);
    await letPass(created.id, 30);

    const again = await answer(created, "still_there", reporter);
    expect(minutesAgo(again.lastConfirmedAt)).toBe(30);
  });

  it("A4 the same report sent again can't keep it fresh either", async () => {
    const reporter = randomUUID();
    const { id, lat, lng } = await report(reporter);
    await letPass(id, 20);

    const again = await report(reporter, { lat, lng });
    expect(again).toMatchObject({ id, confirmationCount: 1 });
    expect(minutesAgo(again.lastConfirmedAt)).toBe(20);
  });

  it("A5 counts again after an hour: they may have driven past again", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "passage", driver);
    await letPass(created.id, 61);

    const again = await answer(created, "passage", driver);
    expect(again.passageCount).toBe(1);
    expect(minutesAgo(again.lastPassage?.at)).toBe(0);
  });

  it("A6 counts again when someone said the opposite since", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await letPass(created.id, 20);
    await answer(created, "passage", driver);

    const vouched = await answer(created, "still_there", reporter);
    expect(vouched.confidence).not.toBe("contested");
    expect(minutesAgo(vouched.lastConfirmedAt)).toBe(0);
  });

  it("A7 can add the vehicle after, without a new passage", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "passage", driver);
    await letPass(created.id, 5);

    const updated = await answer(created, "passage", driver, {
      vehicle: "high_vehicle",
    });
    expect(updated.passageCount).toBe(1);
    expect(updated.lastPassage?.vehicle).toBe("high_vehicle");
    expect(minutesAgo(updated.lastPassage?.at)).toBe(5);
  });
});

describe("B. changing an answer", () => {
  it("B1 keeps only the last one: never cleared and got through", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "cleared", driver);

    const changed = await answer(created, "passage", driver, {
      vehicle: "car",
    });
    expect(changed).toMatchObject({ clearedCount: 0, passageCount: 1 });
  });

  it("B2 to 'still there' removes the passage and its vehicle", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "passage", driver, { vehicle: "car" });

    expect(await answer(created, "still_there", driver)).toMatchObject({
      passageCount: 0,
      lastPassage: null,
      confirmationCount: 2,
    });
  });
});

describe("C. a cleared report", () => {
  it("C1 ignores 'I got through' from the person who cleared it", async () => {
    const reporter = randomUUID();
    const created = await report(reporter);
    await answer(created, "cleared", reporter);

    expect(
      await answer(created, "passage", reporter, { vehicle: "car" }),
    ).toMatchObject({
      status: "resolved",
      clearedCount: 1,
      passageCount: 0,
    });
  });

  it("C2 ignores 'I got through' and 'cleared' from anyone else", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "cleared", reporter);

    for (const vote of ["passage", "cleared"]) {
      expect(await answer(created, vote, driver)).toMatchObject({
        status: "resolved",
        clearedCount: 1,
        passageCount: 0,
      });
    }
  });

  it("C3 comes back with one 'still there'", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "cleared", reporter);

    expect(await answer(created, "still_there", driver)).toMatchObject({
      status: "active",
      clearedAt: null,
    });
  });

  it("C4 can't come back once it left the map", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await answer(created, "cleared", reporter);
    await letPass(created.id, 61);

    const response = await send(created, "still_there", driver);
    expect(response.status).toBe(409);
    expect(await code(response)).toBe("report_ended");
  });
});

describe("D. an expired report", () => {
  it.each(["still_there", "cleared", "passage"])(
    "D1 no longer accepts '%s'",
    async (vote) => {
      const [reporter, driver] = people(2);
      const created = await report(reporter);
      await letPass(created.id, 9 * 60);

      const response = await send(created, vote, driver);
      expect(response.status).toBe(409);
      expect(await code(response)).toBe("report_ended");
    },
  );
});

describe("E. answering from far away", () => {
  it.each(["still_there", "cleared", "passage"])(
    "E1 '%s' about Tunis is refused from Sousse",
    async (vote) => {
      const [reporter, driver] = people(2);
      const place = north(TUNIS, Math.random() * 5);
      const created = await report(reporter, place);

      const response = await send(created, vote, driver, SOUSSE);
      expect(response.status).toBe(403);
      expect(await code(response)).toBe("too_far");
    },
  );

  it("E2 is refused for the reporter too, once they left", async () => {
    const reporter = randomUUID();
    const created = await report(reporter);

    const response = await send(created, "cleared", reporter, SOUSSE);
    expect(response.status).toBe(403);
  });

  it("E3 is accepted at 1.9 km and refused at 2.1 km", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);

    await answer(created, "passage", driver, north(created, 1.9));
    const far = await send(created, "cleared", driver, north(created, 2.1));
    expect(far.status).toBe(403);
  });

  it("E4 is refused without a position", async () => {
    const [reporter, driver] = people(2);
    const { id } = await report(reporter);

    const response = await post(
      `/${id}/confirmations`,
      { vote: "cleared" },
      driver,
    );
    expect(response.status).toBe(400);
  });

  it("E5 a refused answer leaves the report as it was", async () => {
    const [reporter, driver] = people(2);
    const created = await report(reporter);
    await send(created, "cleared", driver, SOUSSE);

    const after = await answer(created, "passage", driver);
    expect(after).toMatchObject({ clearedCount: 0, passageCount: 1 });
  });
});

describe("F. reporting the same hazard again", () => {
  it("F1 joins the report on the map, even hours later", async () => {
    const [reporter, driver] = people(2);
    const { id, lat, lng } = await report(reporter);
    await letPass(id, 180);

    expect(await report(driver, { lat, lng })).toMatchObject({
      id,
      confirmationCount: 2,
    });
  });

  it("F2 one person can't fill a place with copies", async () => {
    const reporter = randomUUID();
    const { id, lat, lng } = await report(reporter, { type: "pothole" });
    const ids = new Set([id]);
    for (let day = 0; day < 4; day += 1) {
      await letPass(id, 24 * 60);
      ids.add((await report(reporter, { lat, lng, type: "pothole" })).id);
    }
    expect(ids.size).toBe(1);
  });

  it("F3 starts a new one when the old one expired", async () => {
    const [reporter, driver] = people(2);
    const { id, lat, lng } = await report(reporter);
    await letPass(id, 9 * 60);

    expect((await report(driver, { lat, lng })).id).not.toBe(id);
  });

  it("F4 a worse severity is kept: the flood is rising", async () => {
    const [reporter, driver] = people(2);
    const { id, lat, lng } = await report(reporter, { severity: "caution" });

    expect(
      await report(driver, { lat, lng, severity: "blocked" }),
    ).toMatchObject({ id, severity: "blocked" });
  });

  it("F5 a milder one from someone else doesn't weaken the warning", async () => {
    const [reporter, driver] = people(2);
    const { lat, lng } = await report(reporter, { severity: "blocked" });

    const joined = await report(driver, { lat, lng, severity: "caution" });
    expect(joined.severity).toBe("blocked");
  });

  it("F6 the reporter can correct their own severity", async () => {
    const reporter = randomUUID();
    const { lat, lng } = await report(reporter, { severity: "blocked" });

    const fixed = await report(reporter, { lat, lng, severity: "caution" });
    expect(fixed.severity).toBe("caution");
  });

  it("F7 a late offline report doesn't change the severity", async () => {
    const [reporter, driver, offline] = people(3);
    const created = await report(reporter, { severity: "caution" });
    await letPass(created.id, 60);
    await answer(created, "still_there", driver);

    const { lat, lng } = created;
    const late = { lat, lng, severity: "blocked", ageSeconds: 1800 };
    expect((await report(offline, late)).severity).toBe("caution");
  });
});
