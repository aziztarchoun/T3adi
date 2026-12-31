import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type {
  CastVoteInput,
  ConfidenceLevel,
  CreateReportInput,
  PassageVehicle,
  ReportFlagReason,
  ReportDto,
  ReportStatus,
  ReportType,
} from "@road-safety-map/shared";
import { pool } from "../db/client.js";

// The website tells people when reports expire ("how" in apps/web/src/i18n).
const FRESHNESS_WINDOWS_HOURS: Record<
  ReportType,
  { fresh: number; expires: number }
> = {
  flooding: { fresh: 2, expires: 8 },
  pothole: { fresh: 24 * 14, expires: 24 * 90 },
  blocked: { fresh: 1, expires: 6 },
  accident_obstacle: { fresh: 1, expires: 6 },
  other: { fresh: 6, expires: 24 },
};

// SQL version of the expiry windows above, so expired reports are excluded
// before LIMIT is applied instead of after.
const NOT_EXPIRED_SQL = `COALESCE(r.last_confirmed_at, r.created_at) > now() - CASE r.type
  WHEN 'flooding' THEN interval '8 hours'
  WHEN 'pothole' THEN interval '90 days'
  WHEN 'blocked' THEN interval '6 hours'
  WHEN 'accident_obstacle' THEN interval '6 hours'
  ELSE interval '24 hours'
END`;

// People see that a hazard was just cleared, and can bring it back. Without
// this, two fake devices could silently erase a road that is really cut.
const CLEARED_VISIBLE_SQL = "interval '1 hour'";

/** How many different people must flag a report to hide it. */
const FLAGS_TO_HIDE = 3;

/** The device can't send anything for now. It can still read. */
export class DeviceBlockedError extends Error {
  constructor(readonly until: Date) {
    super("Device blocked");
  }
}

export interface ReportBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface ReportFilters {
  type?: ReportType;
  severity?: ReportDto["severity"];
}

type ReportRow = {
  id: string;
  lat: number;
  lng: number;
  type: ReportType;
  severity: ReportDto["severity"];
  status: ReportStatus;
  created_at: Date;
  last_confirmed_at: Date | null;
  resolved_at: Date | null;
  confirmation_count: string;
  cleared_count: string;
  contested: boolean;
  passage_count: string;
  last_passage_at: Date | null;
  last_passage_vehicle: PassageVehicle | null;
};

export function getReportFreshness(
  type: ReportType,
  lastConfirmedAt: Date | null,
  createdAt: Date,
  now = Date.now(),
) {
  const referenceTime = (lastConfirmedAt ?? createdAt).getTime();
  const ageHours = Math.max(0, (now - referenceTime) / 3_600_000);
  const window = FRESHNESS_WINDOWS_HOURS[type];
  const recencyFactor =
    ageHours <= window.fresh
      ? 1
      : Math.max(
          0,
          1 - (ageHours - window.fresh) / (window.expires - window.fresh),
        );

  return {
    recencyFactor,
    expired: ageHours >= window.expires,
  };
}

function confidenceLevel(row: ReportRow): ConfidenceLevel {
  if (row.contested) return "contested";
  return Number(row.confirmation_count) >= 2 ? "confirmed" : "unconfirmed";
}

function toReportDto(row: ReportRow): ReportDto {
  const confirmationCount = Number(row.confirmation_count);
  const clearedCount = Number(row.cleared_count);
  const passageCount = Number(row.passage_count);
  const freshness = getReportFreshness(
    row.type,
    row.last_confirmed_at,
    row.created_at,
  );
  const status =
    row.status === "active" && freshness.expired ? "expired" : row.status;

  return {
    id: row.id,
    lat: row.lat,
    lng: row.lng,
    type: row.type,
    severity: row.severity,
    status,
    createdAt: row.created_at.toISOString(),
    lastConfirmedAt: row.last_confirmed_at?.toISOString() ?? null,
    confirmationCount,
    clearedCount,
    clearedAt:
      status === "resolved" ? (row.resolved_at?.toISOString() ?? null) : null,
    passageCount,
    lastPassage: row.last_passage_at && {
      at: row.last_passage_at.toISOString(),
      vehicle: row.last_passage_vehicle,
    },
    confidence: confidenceLevel(row),
  };
}

async function ensureDevice(client: PoolClient, token: string) {
  const result = await client.query<{ id: string }>(
    `INSERT INTO devices (id, device_token)
     VALUES ($1, $2)
     ON CONFLICT (device_token) DO UPDATE SET device_token = EXCLUDED.device_token
     RETURNING id`,
    [randomUUID(), token],
  );
  return result.rows[0].id;
}

/**
 * The device that is writing. Throws when it is blocked: three of its reports
 * were hidden by flags within 30 days, and the last of them less than 30 days
 * ago. Nothing is stored about it, so restoring a report lifts the block, and
 * hidings from before a block never count towards the next one.
 */
async function writingDevice(client: PoolClient, token: string) {
  const deviceId = await ensureDevice(client, token);
  const block = await client.query<{ until: Date }>(
    `SELECT auto_hidden_at + interval '30 days' AS until
     FROM (
       SELECT auto_hidden_at,
         LAG(auto_hidden_at, 2) OVER (ORDER BY auto_hidden_at) AS two_before
       FROM reports
       WHERE reporter_device_id = $1 AND auto_hidden_at IS NOT NULL
     ) hidden
     WHERE auto_hidden_at > now() - interval '30 days'
       AND two_before > auto_hidden_at - interval '30 days'
     ORDER BY auto_hidden_at DESC
     LIMIT 1`,
    [deviceId],
  );
  if (block.rows[0]) throw new DeviceBlockedError(block.rows[0].until);
  return deviceId;
}

const reportSelect = `
  SELECT
    r.id,
    ST_Y(r.location::geometry) AS lat,
    ST_X(r.location::geometry) AS lng,
    r.type,
    r.severity,
    r.status,
    r.created_at,
    r.last_confirmed_at,
    r.resolved_at,
    COUNT(c.id) FILTER (WHERE c.vote = 'still_there') AS confirmation_count,
    COUNT(c.id) FILTER (WHERE c.vote = 'cleared') AS cleared_count,
    COALESCE(BOOL_OR(
      c.vote IN ('cleared', 'passage')
      AND c.created_at > COALESCE(r.last_confirmed_at, r.created_at)
    ), false) AS contested,
    COUNT(c.id) FILTER (WHERE c.vote = 'passage') AS passage_count,
    MAX(c.created_at) FILTER (WHERE c.vote = 'passage') AS last_passage_at,
    (ARRAY_AGG(c.vehicle ORDER BY c.created_at DESC)
      FILTER (WHERE c.vote = 'passage'))[1] AS last_passage_vehicle
  FROM reports r
  LEFT JOIN confirmations c ON c.report_id = r.id
`;

export async function listReports(
  bounds?: ReportBounds,
  filters: ReportFilters & {
    limit?: number;
    /** Also list reports cleared in the last hour, which are not hazards. */
    includeCleared?: boolean;
  } = {},
): Promise<ReportDto[]> {
  const active = `(r.status = 'active' AND ${NOT_EXPIRED_SQL})`;
  const cleared = `(r.status = 'resolved' AND r.resolved_at > now() - ${CLEARED_VISIBLE_SQL})`;
  const conditions = [
    filters.includeCleared ? `(${active} OR ${cleared})` : active,
  ];
  const values: Array<number | string> = [];
  if (bounds) {
    const start = values.length + 1;
    values.push(bounds.west, bounds.south, bounds.east, bounds.north);
    conditions.push(
      `ST_Intersects(r.location, ST_MakeEnvelope($${start}, $${start + 1}, $${start + 2}, $${start + 3}, 4326)::geography)`,
    );
  }
  if (filters.type) {
    values.push(filters.type);
    conditions.push(`r.type = $${values.length}`);
  }
  if (filters.severity) {
    values.push(filters.severity);
    conditions.push(`r.severity = $${values.length}`);
  }
  const result = await pool.query<ReportRow>(
    `${reportSelect}
     WHERE ${conditions.join(" AND ")}
     GROUP BY r.id
     ORDER BY (r.status = 'active') DESC, r.created_at DESC
     LIMIT $${values.length + 1}`,
    [...values, filters.limit ?? 100],
  );
  return result.rows.map(toReportDto);
}

export async function createReport(
  input: CreateReportInput,
  deviceToken: string,
): Promise<ReportDto> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await writingDevice(client, deviceToken);
    // Reports saved offline arrive late: they count from when they were made.
    const ageSeconds = input.ageSeconds ?? 0;
    // One that was just cleared comes back, however old it is. A late report
    // from before the clearing joins it too, but leaves it cleared.
    const duplicate = await client.query<{ id: string }>(
      `SELECT id
       FROM reports
       WHERE type = $1
         AND created_at <=
           now() - make_interval(secs => $4) + interval '30 minutes'
         AND (
           (status = 'active' AND created_at >=
             now() - make_interval(secs => $4) - interval '30 minutes')
           OR (status = 'resolved' AND resolved_at >
             now() - make_interval(secs => $4) - ${CLEARED_VISIBLE_SQL})
         )
         AND ST_DWithin(
           location,
           ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
           75
         )
       ORDER BY (status = 'active') DESC, created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [input.type, input.lng, input.lat, ageSeconds],
    );

    if (duplicate.rows[0]) {
      await client.query(
        // A late report must not replace a vote made after it.
        `INSERT INTO confirmations (id, report_id, device_id, vote, created_at)
         VALUES ($1, $2, $3, 'still_there', now() - make_interval(secs => $4))
         ON CONFLICT (report_id, device_id)
         DO UPDATE SET vote = 'still_there', vehicle = NULL,
           created_at = EXCLUDED.created_at
         WHERE confirmations.created_at <= EXCLUDED.created_at`,
        [randomUUID(), duplicate.rows[0].id, deviceId, ageSeconds],
      );
      await client.query(
        `UPDATE reports
         SET last_confirmed_at =
           GREATEST(last_confirmed_at, now() - make_interval(secs => $2))
         WHERE id = $1`,
        [duplicate.rows[0].id, ageSeconds],
      );
      await client.query(
        `UPDATE reports
         SET status = 'active', resolved_at = NULL
         WHERE id = $1 AND status = 'resolved'
           AND resolved_at < now() - make_interval(secs => $2)`,
        [duplicate.rows[0].id, ageSeconds],
      );
      const existing = await client.query<ReportRow>(
        `${reportSelect} WHERE r.id = $1 GROUP BY r.id`,
        [duplicate.rows[0].id],
      );
      await client.query("COMMIT");
      return toReportDto(existing.rows[0]);
    }

    const id = randomUUID();
    await client.query(
      `INSERT INTO reports
       (id, reporter_device_id, location, type, severity, created_at, last_confirmed_at)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6,
         now() - make_interval(secs => $7), now() - make_interval(secs => $7))`,
      [
        id,
        deviceId,
        input.lng,
        input.lat,
        input.type,
        input.severity,
        ageSeconds,
      ],
    );
    await client.query(
      `INSERT INTO confirmations (id, report_id, device_id, vote, created_at)
       VALUES ($1, $2, $3, 'still_there', now() - make_interval(secs => $4))`,
      [randomUUID(), id, deviceId, ageSeconds],
    );
    const created = await client.query<ReportRow>(
      `${reportSelect} WHERE r.id = $1 GROUP BY r.id`,
      [id],
    );
    await client.query("COMMIT");
    return toReportDto(created.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function castVote(
  reportId: string,
  input: CastVoteInput,
  deviceToken: string,
): Promise<ReportDto | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await writingDevice(client, deviceToken);
    const reportRow = await client.query<{ reporter_device_id: string }>(
      // Locked, so that two people clearing it at once count each other.
      "SELECT reporter_device_id FROM reports WHERE id = $1 FOR UPDATE",
      [reportId],
    );
    if (!reportRow.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      `INSERT INTO confirmations (id, report_id, device_id, vote, vehicle)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (report_id, device_id)
       DO UPDATE SET vote = EXCLUDED.vote, vehicle = EXCLUDED.vehicle,
         created_at = now()`,
      [randomUUID(), reportId, deviceId, input.vote, input.vehicle ?? null],
    );

    if (input.vote === "still_there") {
      // A cleared report is current again. A hidden one stays hidden, but is
      // no longer cleared if it is restored.
      await client.query(
        `UPDATE reports
         SET last_confirmed_at = now(), resolved_at = NULL,
           status = CASE status WHEN 'resolved' THEN 'active' ELSE status END
         WHERE id = $1`,
        [reportId],
      );
    } else if (input.vote === "cleared") {
      // The original reporter can clear the report alone; anyone else
      // needs two people, since the last time someone vouched for it.
      const isReporter = reportRow.rows[0].reporter_device_id === deviceId;
      let shouldResolve = isReporter;
      if (!shouldResolve) {
        const clearedVotes = await client.query<{ count: string }>(
          `SELECT COUNT(*) AS count
           FROM confirmations c JOIN reports r ON r.id = c.report_id
           WHERE r.id = $1 AND c.vote = 'cleared'
             AND c.created_at > COALESCE(r.last_confirmed_at, r.created_at)`,
          [reportId],
        );
        shouldResolve = Number(clearedVotes.rows[0]?.count ?? 0) >= 2;
      }
      if (shouldResolve) {
        await client.query(
          `UPDATE reports
           SET resolved_at = now(),
             status = CASE status WHEN 'active' THEN 'resolved' ELSE status END
           WHERE id = $1 AND resolved_at IS NULL`,
          [reportId],
        );
      }
    }

    const updated = await client.query<ReportRow>(
      `${reportSelect} WHERE r.id = $1 GROUP BY r.id`,
      [reportId],
    );
    await client.query("COMMIT");
    return updated.rows[0] ? toReportDto(updated.rows[0]) : null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function flagReport(
  reportId: string,
  reason: ReportFlagReason,
  deviceToken: string,
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await writingDevice(client, deviceToken);
    const reportExists = await client.query(
      // Locked, so that people flagging it at once count each other.
      "SELECT 1 FROM reports WHERE id = $1 FOR UPDATE",
      [reportId],
    );
    if (!reportExists.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }

    // Once a moderator closed someone's flags on this report, new ones from
    // them don't count: hiding it again takes three other people.
    await client.query(
      `INSERT INTO flags (id, report_id, device_id, reason)
       SELECT $1, $2, $3, $4
       WHERE NOT EXISTS (
         SELECT 1 FROM flags
         WHERE report_id = $2 AND device_id = $3 AND resolved
       )
       ON CONFLICT (report_id, device_id, reason) DO NOTHING`,
      [randomUUID(), reportId, deviceId, reason],
    );
    await client.query(
      `UPDATE reports SET status = 'hidden', auto_hidden_at = now()
       WHERE id = $1 AND status <> 'hidden'
         AND (SELECT COUNT(DISTINCT device_id) FROM flags
              WHERE report_id = $1 AND NOT resolved) >= $2`,
      [reportId, FLAGS_TO_HIDE],
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
