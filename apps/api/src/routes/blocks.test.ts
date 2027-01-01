import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { DeviceBlockedDto, ReportDto } from "@road-safety-map/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "../db/client.js";
import { createApp } from "../index.js";

const DAY = 24 * 60 * 60_000;

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  // Every request here comes from one address; the limit has its own test.
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1000");
  vi.stubEnv("MODERATOR_TOKEN", "blocks-test-token");
  server = createApp().listen(0) as Server;
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

const sent: string[] = [];

afterAll(async () => {
  // Or they would fill the moderation list, which other tests read.
  await pool.query("DELETE FROM reports WHERE id = ANY($1)", [sent]);
  vi.unstubAllEnvs();
  await new Promise((resolve) => server.close(resolve));
});

function post(path: string, body: unknown, device: string) {
  return fetch(`${baseUrl}/api/reports${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Device-Token": device },
    body: JSON.stringify(body),
  });
}

const sendReport = (device: string, extra: Record<string, unknown> = {}) =>
  post(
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

async function report(device: string) {
  const response = await sendReport(device);
  expect(response.status).toBe(201);
  const created = (await response.json()) as ReportDto;
  sent.push(created.id);
  return created;
}

async function flagByThree(id: string) {
  for (const number of [1, 2, 3]) {
    const flag = { reason: "inaccurate" };
    const response = await post(`/${id}/flags`, flag, `flagger-${number}`);
    expect(response.status).toBe(202);
  }
}

/** Reports of this device, each hidden by flags that many days ago. */
async function hiddenReports(device: string, ...daysAgo: number[]) {
  const hidden: Array<{ id: string; days: number }> = [];
  // All sent first: the device can't send any more once it is blocked.
  for (const days of daysAgo) {
    hidden.push({ id: (await report(device)).id, days });
  }
  for (const { id, days } of hidden) {
    await flagByThree(id);
    await letDaysPass(id, days);
  }
  return hidden.map(({ id }) => id);
}

// The only way to test time passing without waiting for it.
const letDaysPass = (id: string, days: number) =>
  pool.query(
    `UPDATE reports SET
       created_at = created_at - make_interval(secs => $2),
       last_confirmed_at = last_confirmed_at - make_interval(secs => $2),
       auto_hidden_at = auto_hidden_at - make_interval(secs => $2)
     WHERE id = $1`,
    [id, days * 24 * 60 * 60],
  );

async function moderate(id: string, action: "hide" | "unhide") {
  const response = await fetch(
    `${baseUrl}/api/moderation/reports/${id}/${action}`,
    { method: "POST", headers: { Authorization: "Bearer blocks-test-token" } },
  );
  expect(response.status).toBe(200);
}

/** Checks that it is the refusal of a block, and returns the days left. */
async function daysLeft(response: Response) {
  expect(response.status).toBe(403);
  const body = (await response.json()) as DeviceBlockedDto;
  // Nothing about the flags or the reports.
  expect(body).toEqual({
    error: expect.any(String),
    code: "device_blocked",
    until: expect.any(String),
  });
  return Math.round((new Date(body.until).getTime() - Date.now()) / DAY);
}

async function listAround({ lat, lng }: Pick<ReportDto, "lat" | "lng">) {
  const response = await fetch(
    `${baseUrl}/api/reports?south=${lat - 0.01}&north=${lat + 0.01}&west=${lng - 0.01}&east=${lng + 0.01}`,
  );
  expect(response.status).toBe(200);
  return (await response.json()) as ReportDto[];
}

describe("a device with reports hidden by flags", () => {
  it("can still send with two, and is blocked for 30 days at the third", async () => {
    const device = randomUUID();
    const third = await report(device);
    await hiddenReports(device, 0, 0);
    await report(device);

    await flagByThree(third.id);

    expect(await daysLeft(await sendReport(device))).toBe(30);
  });

  it("can't send reports, answers or flags, and nothing is saved", async () => {
    const device = randomUUID();
    const other = await report("driver");
    await hiddenReports(device, 0, 0, 0);

    const place = { lat: 34 + Math.random() / 2, lng: 9 + Math.random() };
    await daysLeft(await sendReport(device, place));
    expect(await listAround(place)).toEqual([]);

    // One that would join the report of someone else.
    const { lat, lng } = other;
    await daysLeft(await sendReport(device, { lat, lng }));
    for (const body of [
      { vote: "still_there", lat, lng },
      { vote: "cleared", lat, lng },
      { vote: "passage", vehicle: "car", lat, lng },
    ]) {
      await daysLeft(await post(`/${other.id}/confirmations`, body, device));
    }
    expect(await listAround(other)).toContainEqual(other);

    // With two flags from other people, one more would hide it.
    const flag = { reason: "spam" };
    await post(`/${other.id}/flags`, flag, "flagger-1");
    await post(`/${other.id}/flags`, flag, "flagger-2");
    await daysLeft(await post(`/${other.id}/flags`, flag, device));
    expect(await listAround(other)).toContainEqual(other);
  });

  it("can still read the map and plan a route", async () => {
    const device = randomUUID();
    await hiddenReports(device, 0, 0, 0);
    await daysLeft(await sendReport(device));
    const headers = { "X-Device-Token": device };

    const map = await fetch(`${baseUrl}/api/reports`, { headers });
    expect(map.status).toBe(200);

    const provider = createServer((_req, res) => {
      const coordinates = [
        [10.18, 36.8],
        [10.19, 36.8],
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
      const route = await fetch(
        `${baseUrl}/api/routes/risk?originLat=36.8&originLng=10.18&destinationLat=36.8&destinationLng=10.19`,
        { headers },
      );
      expect(route.status).toBe(200);
    } finally {
      provider.closeAllConnections();
      await new Promise((done) => provider.close(done));
    }
  });

  it("can send again when one of the three is restored", async () => {
    const device = randomUUID();
    const [first = ""] = await hiddenReports(device, 0, 0, 0);
    await daysLeft(await sendReport(device));

    await moderate(first, "unhide");

    await report(device);
  });

  it("can send again after 30 days", async () => {
    const device = randomUUID();
    const ids = await hiddenReports(device, 1, 1, 0);
    for (const id of ids) await letDaysPass(id, 29.9);
    await daysLeft(await sendReport(device));

    for (const id of ids) await letDaysPass(id, 0.2);

    await report(device);
  });

  it("starts from zero after a block", async () => {
    const device = randomUUID();
    await hiddenReports(device, 31, 31, 31);
    const third = await report(device);
    await hiddenReports(device, 0, 0);
    await report(device);

    await flagByThree(third.id);

    expect(await daysLeft(await sendReport(device))).toBe(30);
  });

  it("is not blocked for three that are months apart", async () => {
    const device = randomUUID();
    await hiddenReports(device, 80, 40, 0);

    await report(device);
  });

  it("stays blocked for 30 days after the last one, when there are more", async () => {
    const device = randomUUID();
    const [, , , last = ""] = await hiddenReports(device, 12, 11, 10, 2);
    expect(await daysLeft(await sendReport(device))).toBe(28);

    await moderate(last, "unhide");

    expect(await daysLeft(await sendReport(device))).toBe(20);
  });

  it("is not blocked for a report that a moderator hid", async () => {
    const device = randomUUID();
    const third = await report(device);
    await hiddenReports(device, 0, 0);

    await moderate(third.id, "hide");
    await flagByThree(third.id);

    await report(device);
  });

  it("doesn't get other devices blocked", async () => {
    const other = randomUUID();
    await hiddenReports(other, 0, 0);
    await hiddenReports(randomUUID(), 0, 0, 0);

    await report(other);
  });
});
