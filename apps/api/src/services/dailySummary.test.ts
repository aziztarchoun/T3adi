import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { ReportDto } from "@road-safety-map/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { pool } from "../db/client.js";
import { createApp } from "../index.js";
import { sendDailySummary, startDailySummaries } from "./dailySummary.js";

const TOKEN = "123:telegram-test-token";
// Everything here happens in 2020, because other test files hide reports today
// in the same database. 20:00 in Tunisia is 19:00 UTC.
const BEFORE = "2020-03-10T12:00:00Z";
const DUE = new Date("2020-03-10T19:00:00Z");
const RETRY = new Date("2020-03-10T19:05:00Z");
const NEXT_DAY = new Date("2020-03-11T19:00:00Z");

let api: Server;
let baseUrl: string;
let telegram: Server;
let messages: Array<{ url?: string; chat_id: string; text: string }>;
let telegramAnswers: { status: number; body: unknown };

const listen = async (server: Server) => {
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const close = (server: Server) => {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
};
const forgetOldReports = () =>
  pool.query(
    "UPDATE reports SET auto_hidden_at = NULL WHERE auto_hidden_at < '2021-01-01'",
  );

beforeAll(async () => {
  api = createServer(createApp());
  baseUrl = await listen(api);
  telegram = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      messages.push({ url: req.url, ...JSON.parse(raw) });
      res.statusCode = telegramAnswers.status;
      res.end(JSON.stringify(telegramAnswers.body));
    });
  });
  const telegramUrl = await listen(telegram);
  vi.stubEnv("TELEGRAM_API_URL", telegramUrl);
});

beforeEach(async () => {
  messages = [];
  telegramAnswers = { status: 200, body: { ok: true } };
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1000");
  vi.stubEnv("MODERATOR_TOKEN", "summary-test-token");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", TOKEN);
  vi.stubEnv("TELEGRAM_CHAT_ID", "42");
  vi.stubEnv("SITE_ADDRESS", "example.tn");
  await forgetOldReports();
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await forgetOldReports();
  vi.unstubAllEnvs();
  await Promise.all([close(api), close(telegram)]);
});

async function post(path: string, body: unknown, device: string) {
  const response = await fetch(`${baseUrl}/api/reports${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Device-Token": device },
    body: JSON.stringify(body),
  });
  expect(response.ok).toBe(true);
  return response.json();
}

async function report(type = "flooding") {
  const reporter = randomUUID();
  const created = (await post(
    "",
    {
      // A spot of its own, so that other reports don't merge with it.
      lat: 35 + Math.random() * 2,
      lng: 9 + Math.random(),
      type,
      severity: "blocked",
    },
    reporter,
  )) as ReportDto;
  return { ...created, devices: [reporter] };
}

/** Has three new people flag a report, then moves the hiding to `at`. */
async function hide(
  created: Awaited<ReturnType<typeof report>>,
  at = BEFORE,
  reasons = ["inaccurate", "spam", "spam"],
) {
  for (const reason of reasons) {
    const device = randomUUID();
    created.devices.push(device);
    await post(`/${created.id}/flags`, { reason }, device);
  }
  const moved = await pool.query(
    "UPDATE reports SET auto_hidden_at = $2 WHERE id = $1 AND auto_hidden_at IS NOT NULL",
    [created.id, at],
  );
  expect(moved.rowCount).toBe(1);
  return created;
}

async function restore(id: string) {
  const response = await fetch(
    `${baseUrl}/api/moderation/reports/${id}/unhide`,
    {
      method: "POST",
      headers: { Authorization: "Bearer summary-test-token" },
    },
  );
  expect(response.status).toBe(200);
}

const place = ({ lat, lng }: ReportDto) =>
  `${lat.toFixed(5)},${lng.toFixed(5)}`;

describe("daily summary", () => {
  it("is not sent when nothing was hidden", async () => {
    const created = await report();
    await post(`/${created.id}/flags`, { reason: "spam" }, randomUUID());

    expect(await sendDailySummary(DUE)).toBe(false);
    expect(messages).toEqual([]);
  });

  it("gives the type, place and reasons, and links to moderation", async () => {
    const flood = await hide(await report());
    const pothole = await hide(await report("pothole"), "2020-03-10T13:00Z", [
      "offensive",
      "offensive",
      "offensive",
    ]);

    expect(await sendDailySummary(DUE)).toBe(true);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      url: `/bot${TOKEN}/sendMessage`,
      chat_id: "42",
      parse_mode: "HTML",
    });
    const link = (created: ReportDto) =>
      `<a href="https://www.google.com/maps?q=${place(created)}">${place(created)}</a>`;
    expect(messages[0]?.text).toBe(
      [
        "2 signalements masqués automatiquement :",
        "",
        `• Inondation, ${link(flood)} (faux, spam)`,
        `• Nid-de-poule, ${link(pothole)} (offensant)`,
        "",
        'Pour vérifier ou rétablir : <a href="https://example.tn/#moderation">https://example.tn/#moderation</a>',
      ].join("\n"),
    );
  });

  it("never includes a device identity", async () => {
    const { devices } = await hide(await report());
    const stored = await pool.query<{ id: string }>(
      "SELECT id FROM devices WHERE device_token = ANY($1)",
      [devices],
    );
    expect(stored.rows).toHaveLength(4);

    await sendDailySummary(DUE);

    const sent = JSON.stringify(messages);
    expect(sent).toContain("Inondation");
    for (const identity of [...devices, ...stored.rows.map(({ id }) => id)]) {
      expect(sent).not.toContain(identity);
    }
  });

  it("is sent once, even by two copies of the API at the same time", async () => {
    await hide(await report());

    await Promise.all([sendDailySummary(DUE), sendDailySummary(DUE)]);
    await sendDailySummary(RETRY);
    await sendDailySummary(NEXT_DAY);

    expect(messages).toHaveLength(1);
  });

  it("waits for 20:00 in Tunisia, once a day", async () => {
    const first = await hide(await report());
    expect(await sendDailySummary(new Date("2020-03-10T18:59:59Z"))).toBe(
      false,
    );
    expect(await sendDailySummary(DUE)).toBe(true);

    const second = await hide(await report(), "2020-03-10T19:01:00Z");
    expect(await sendDailySummary(RETRY)).toBe(false);
    expect(await sendDailySummary(NEXT_DAY)).toBe(true);
    expect(messages).toHaveLength(2);
    expect(messages[1]?.text).toContain(place(second));
    expect(messages[1]?.text).not.toContain(place(first));
  });

  it("leaves later when the server was down at 20:00", async () => {
    const created = await hide(await report());

    expect(await sendDailySummary(new Date("2020-03-11T07:30:00Z"))).toBe(true);
    expect(messages[0]?.text).toContain(place(created));
  });

  it("is tried again after Telegram fails, without revealing the token", async () => {
    const created = await hide(await report());
    telegramAnswers = {
      status: 401,
      body: { ok: false, description: `Unauthorized /bot${TOKEN}/` },
    };
    await expect(sendDailySummary(DUE)).rejects.toThrow(
      "Telegram answered 401 Unauthorized /bot***/",
    );

    // fetch puts an address it can't read in its error.
    const url = process.env.TELEGRAM_API_URL;
    for (const broken of ["http://127.0.0.1:1", "not an address"]) {
      vi.stubEnv("TELEGRAM_API_URL", broken);
      const error = await sendDailySummary(DUE).catch((e: Error) => e);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("Telegram did not answer");
      expect((error as Error).stack).not.toContain(TOKEN);
      expect((error as Error).cause).toBeUndefined();
    }
    vi.stubEnv("TELEGRAM_API_URL", url);

    telegramAnswers = { status: 200, body: { ok: true } };
    messages = [];
    expect(await sendDailySummary(RETRY)).toBe(true);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.text).toContain(place(created));
  });

  it("leaves out a restored report, until it is hidden again", async () => {
    const created = await hide(await report());
    await restore(created.id);
    expect(await sendDailySummary(DUE)).toBe(false);

    await hide(created);
    expect(await sendDailySummary(DUE)).toBe(true);

    await restore(created.id);
    await hide(created, "2020-03-11T12:00:00Z");
    expect(await sendDailySummary(NEXT_DAY)).toBe(true);
  });

  it("stays one message within Telegram's limit with many reports", async () => {
    const { id } = await hide(await report());
    // Straight into the database: 200 reports would take 800 requests.
    await pool.query(
      `INSERT INTO reports (id, reporter_device_id, location, type, severity,
         status, auto_hidden_at)
       SELECT gen_random_uuid(), reporter_device_id, location,
         'accident_obstacle', severity, status, auto_hidden_at
       FROM reports, generate_series(1, 200) WHERE id = $1`,
      [id],
    );

    expect(await sendDailySummary(DUE)).toBe(true);
    expect(await sendDailySummary(RETRY)).toBe(false);

    expect(messages).toHaveLength(1);
    const text = messages[0]?.text.replace(/<[^>]+>/g, "") ?? "";
    expect(text.length).toBeLessThanOrEqual(4096);
    expect(text).toContain("201 signalements");
    expect(text).toContain("https://example.tn/#moderation");
    const listed = text.match(/^• (?!et )/gm)?.length ?? 0;
    expect(listed).toBeGreaterThan(50);
    expect(text).toContain(`• et ${201 - listed} de plus`);
  });

  it("is off without both settings, and says so", async () => {
    await hide(await report());
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    startDailySummaries();
    expect(await sendDailySummary(DUE)).toBe(false);

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toContain("Daily summaries are off");
    expect(messages).toEqual([]);
  });
});
