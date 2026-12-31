import type { ReportFlagReason, ReportType } from "@road-safety-map/shared";
import { pool } from "../db/client.js";
import { logError } from "./logError.js";

/** When the summary leaves, in Tunisia's time. */
const SUMMARY_HOUR = 20;
const CHECK_INTERVAL_MS = 5 * 60_000;
// Shorter than the 10 seconds Docker leaves the API to stop, so that a summary
// being sent can still be recorded.
const TELEGRAM_TIMEOUT_MS = 5_000;
const TELEGRAM_MAX_LENGTH = 4096;
// Telegram ignores links after the 100th, and one goes to the moderation page.
const MAX_LISTED = 99;
// Any fixed number that no other lock uses.
const SUMMARY_LOCK_ID = 7_383_235;

// The owner reads French, the app's default language. The words match those of
// the moderation page, in apps/web/src/i18n.
const TYPE_LABELS: Record<ReportType, string> = {
  flooding: "Inondation",
  pothole: "Nid-de-poule",
  blocked: "Route coupée",
  accident_obstacle: "Accident / obstacle",
  other: "Autre",
};
const REASON_LABELS: Record<ReportFlagReason, string> = {
  inaccurate: "faux",
  spam: "spam",
  offensive: "offensant",
};

interface HiddenReport {
  id: string;
  type: ReportType;
  lat: number;
  lng: number;
  reasons: ReportFlagReason[];
  /** Text, because a JavaScript date would lose the microseconds. */
  hidden_at: string;
}

function telegramSettings() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  return token && chatId ? { token, chatId } : null;
}

function moderationUrl() {
  const address = process.env.SITE_ADDRESS || "http://localhost:5173";
  const site = address.startsWith("http") ? address : `https://${address}`;
  return `${site}/#moderation`;
}

function describe({ type, lat, lng, reasons }: HiddenReport) {
  const place = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const why = reasons.map((reason) => REASON_LABELS[reason]).join(", ");
  return `• ${TYPE_LABELS[type]}, <a href="https://www.google.com/maps?q=${place}">${place}</a>${why && ` (${why})`}`;
}

function writeSummary(reports: HiddenReport[]) {
  const count = reports.length;
  const url = moderationUrl();
  const write = (listed: number) =>
    [
      count === 1
        ? "1 signalement masqué automatiquement :"
        : `${count} signalements masqués automatiquement :`,
      "",
      ...reports.slice(0, listed).map(describe),
      ...(listed < count ? [`• et ${count - listed} de plus`] : []),
      "",
      `Pour vérifier ou rétablir : <a href="${url}">${url}</a>`,
    ].join("\n");

  let listed = Math.min(count, MAX_LISTED);
  // Telegram counts the text without its tags.
  while (write(listed).replace(/<[^>]+>/g, "").length > TELEGRAM_MAX_LENGTH) {
    listed -= 1;
  }
  return write(listed);
}

/**
 * Telegram's address contains the bot's token, and fetch can put the address in
 * its errors. So those are replaced, never passed on.
 */
async function sendToTelegram(
  { token, chatId }: { token: string; chatId: string },
  text: string,
) {
  const base = process.env.TELEGRAM_API_URL || "https://api.telegram.org";
  let response: Response;
  try {
    response = await fetch(`${base}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: string } };
    // eslint-disable-next-line preserve-caught-error -- it can hold the token
    throw new Error(`Telegram did not answer (${cause?.code ?? name})`);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      description?: string;
    } | null;
    const reason = String(body?.description ?? "").replaceAll(token, "***");
    throw new Error(`Telegram answered ${response.status} ${reason}`.trim());
  }
}

/**
 * Tells the owner about the reports that flags hid before the last summary
 * hour, unless they were told already. Because later ones wait for the next
 * hour, there is one message a day at most. Returns whether one was sent.
 *
 * What was sent is recorded after sending. A crash in between, or an answer
 * from Telegram that gets lost, sends the same summary twice. Recording first
 * would lose it instead, and nobody would notice that.
 */
export async function sendDailySummary(now = new Date()): Promise<boolean> {
  const settings = telegramSettings();
  if (!settings) return false;

  const client = await pool.connect();
  let failure: Error | undefined;
  try {
    await client.query("BEGIN");
    // During a release, two copies of the API run for a moment.
    const lock = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_xact_lock($1) AS locked",
      [SUMMARY_LOCK_ID],
    );
    if (!lock.rows[0]?.locked) {
      await client.query("ROLLBACK");
      return false;
    }

    // Like the moderation page, leaves out reports hidden over 90 days ago.
    const { rows: reports } = await client.query<HiddenReport>(
      `WITH last_summary AS (
         SELECT (date_trunc('day', $1::timestamptz AT TIME ZONE 'Africa/Tunis'
           - make_interval(hours => $2)) + make_interval(hours => $2))
           AT TIME ZONE 'Africa/Tunis' AS due_at
       )
       SELECT r.id, r.type, r.auto_hidden_at::text AS hidden_at,
         ST_Y(r.location::geometry) AS lat,
         ST_X(r.location::geometry) AS lng,
         ARRAY(SELECT DISTINCT f.reason FROM flags f
               WHERE f.report_id = r.id AND NOT f.resolved
               ORDER BY f.reason) AS reasons
       FROM reports r, last_summary
       WHERE r.auto_hidden_at <= due_at
         AND r.auto_hidden_at > $1::timestamptz - interval '90 days'
         AND r.summarized_hidden_at IS DISTINCT FROM r.auto_hidden_at
       ORDER BY r.auto_hidden_at`,
      [now, SUMMARY_HOUR],
    );
    if (reports.length > 0) {
      await sendToTelegram(settings, writeSummary(reports));
      await client.query(
        `UPDATE reports r SET summarized_hidden_at = sent.hidden_at
         FROM unnest($1::uuid[], $2::timestamptz[]) AS sent (id, hidden_at)
         WHERE r.id = sent.id`,
        [reports.map(({ id }) => id), reports.map((r) => r.hidden_at)],
      );
    }
    await client.query("COMMIT");
    return reports.length > 0;
  } catch (error) {
    failure = error as Error;
    throw error;
  } finally {
    // After a failure, closing the connection also ends the transaction.
    client.release(failure);
  }
}

/**
 * Checks every few minutes rather than once at the summary hour, so a summary
 * missed because the server was down or Telegram failed leaves later. The first
 * check waits too: a release starts a copy of the API that is soon stopped.
 */
export function startDailySummaries() {
  if (!telegramSettings()) {
    console.log(
      "Daily summaries are off: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set",
    );
    return;
  }
  console.log(`Daily summaries are on, at ${SUMMARY_HOUR}:00 in Tunisia`);
  setInterval(() => {
    sendDailySummary().catch((error: unknown) => {
      logError("Daily summary not sent, will retry:", error);
    });
  }, CHECK_INTERVAL_MS).unref();
}
