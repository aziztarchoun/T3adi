import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ReportDto } from "@road-safety-map/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../index.js";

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
      ...(device === undefined ? {} : { "X-Device-Token": device }),
    },
    body: JSON.stringify(body),
  });
}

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
  return (await response.json()) as ReportDto;
}

async function vote(
  id: string,
  answer: string,
  device: string,
  vehicle?: string,
) {
  const response = await post(
    `/${id}/confirmations`,
    { vote: answer, vehicle },
    device,
  );
  expect(response.status).toBe(200);
  return (await response.json()) as ReportDto;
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
    const first = await report("reporter", { ...place, ageSeconds: 1_200 });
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
        { vote: answer },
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

  it("lowers confidence but never removes the report or its warning", async () => {
    const created = await report("reporter");
    const first = await vote(created.id, "passage", "driver-0");
    expect(first.confidence).toBeLessThan(created.confidence);

    for (let driver = 1; driver < 8; driver += 1) {
      await vote(created.id, "passage", `driver-${driver}`);
    }
    const last = await vote(created.id, "passage", "reporter");

    expect(last).toMatchObject({ status: "active", passageCount: 9 });
    expect(last.confidence).toBeGreaterThan(0);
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
    const response = await post(`/${id}/confirmations`, answer, "driver");
    expect(response.status).toBe(400);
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
