import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ReportDto } from "@road-safety-map/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../index.js";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0) as Server;
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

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

async function vote(id: string, answer: string, device: string) {
  const response = await post(`/${id}/confirmations`, { vote: answer }, device);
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
