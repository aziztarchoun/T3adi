import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import type {
  CastVoteInput,
  CreateReportInput,
  ReportFlagReason,
  ReportDto,
  ReportStatus,
  ReportType,
} from "@road-safety-map/shared";
import { pool } from "../db/client.js";

const LEGACY_DEVICE_TOKEN = "legacy-anonymous-device";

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

const SEVERITY_WEIGHT: Record<ReportDto["severity"], number> = {
  safe: 0.4,
  caution: 0.6,
  dangerous: 0.8,
  blocked: 1.0,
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

export function calculateConfidence(
  type: ReportType,
  severity: ReportDto["severity"],
  lastConfirmedAt: Date | null,
  createdAt: Date,
  confirmationCount: number,
  disputeCount: number,
  now = Date.now(),
): number {
  const freshness = getReportFreshness(type, lastConfirmedAt, createdAt, now);
  if (freshness.recencyFactor <= 0) return 0;
  const netWeightedVotes = confirmationCount - disputeCount;
  const trustFactor = Math.min(1, Math.max(0, 0.6 + 0.2 * netWeightedVotes));
  return Math.round(
    SEVERITY_WEIGHT[severity] * freshness.recencyFactor * trustFactor * 100,
  );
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
  description: string | null;
  photo_url: string | null;
  status: ReportStatus;
  created_at: Date;
  last_confirmed_at: Date | null;
  confirmation_count: string;
  dispute_count: string;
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
    ageMinutes: Math.floor(ageHours * 60),
    recencyFactor,
    expired: ageHours >= window.expires,
  };
}

function freshnessSummary(
  type: ReportType,
  lastConfirmedAt: Date | null,
  createdAt: Date,
) {
  const { ageMinutes } = getReportFreshness(type, lastConfirmedAt, createdAt);
  if (ageMinutes < 1) return "Just reported";
  if (ageMinutes === 1) return "Confirmed 1 minute ago";
  if (ageMinutes < 60) return `Confirmed ${ageMinutes} minutes ago`;
  const ageHours = Math.floor(ageMinutes / 60);
  return ageHours === 1
    ? "Confirmed 1 hour ago"
    : `Confirmed ${ageHours} hours ago`;
}

function toReportDto(row: ReportRow): ReportDto {
  const confirmationCount = Number(row.confirmation_count);
  const disputeCount = Number(row.dispute_count);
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
    description: row.description,
    photoUrl: row.photo_url,
    status,
    createdAt: row.created_at.toISOString(),
    lastConfirmedAt: row.last_confirmed_at?.toISOString() ?? null,
    confirmationCount,
    disputeCount,
    confidence: calculateConfidence(
      row.type,
      row.severity,
      row.last_confirmed_at,
      row.created_at,
      confirmationCount,
      disputeCount,
    ),
    freshnessSummary: freshnessSummary(
      row.type,
      row.last_confirmed_at,
      row.created_at,
    ),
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

const reportSelect = `
  SELECT
    r.id,
    ST_Y(r.location::geometry) AS lat,
    ST_X(r.location::geometry) AS lng,
    r.type,
    r.severity,
    r.description,
    r.photo_url,
    r.status,
    r.created_at,
    r.last_confirmed_at,
    COUNT(c.id) FILTER (WHERE c.vote = 'confirm') AS confirmation_count,
    COUNT(c.id) FILTER (WHERE c.vote = 'dispute') AS dispute_count
  FROM reports r
  LEFT JOIN confirmations c ON c.report_id = r.id
`;

export async function listReports(
  bounds?: ReportBounds,
  filters: ReportFilters & { limit?: number } = {},
): Promise<ReportDto[]> {
  // A resolved hazard is gone: it must not stay on the map or count as a
  // danger on a route.
  const conditions = ["r.status = 'active'", NOT_EXPIRED_SQL];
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
     ORDER BY r.created_at DESC
     LIMIT $${values.length + 1}`,
    [...values, filters.limit ?? 100],
  );
  return result.rows.map(toReportDto);
}

export async function createReport(
  input: CreateReportInput,
  deviceToken = LEGACY_DEVICE_TOKEN,
): Promise<ReportDto> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await ensureDevice(client, deviceToken);
    // Reports saved offline arrive late: they count from when they were made.
    const ageSeconds = input.ageSeconds ?? 0;
    const duplicate = await client.query<{ id: string }>(
      `SELECT id
       FROM reports
       WHERE type = $1
         AND status = 'active'
         AND created_at BETWEEN
           now() - make_interval(secs => $4) - interval '30 minutes'
           AND now() - make_interval(secs => $4) + interval '30 minutes'
         AND ST_DWithin(
           location,
           ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
           75
         )
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [input.type, input.lng, input.lat, ageSeconds],
    );

    if (duplicate.rows[0]) {
      const previousVote = await client.query<{ vote: CastVoteInput["vote"] }>(
        "SELECT vote FROM confirmations WHERE report_id = $1 AND device_id = $2",
        [duplicate.rows[0].id, deviceId],
      );
      await client.query(
        // A late report must not replace a vote made after it.
        `INSERT INTO confirmations (id, report_id, device_id, vote, created_at)
         VALUES ($1, $2, $3, 'confirm', now() - make_interval(secs => $4))
         ON CONFLICT (report_id, device_id)
         DO UPDATE SET vote = 'confirm', created_at = EXCLUDED.created_at
         WHERE confirmations.created_at <= EXCLUDED.created_at`,
        [randomUUID(), duplicate.rows[0].id, deviceId, ageSeconds],
      );
      if (previousVote.rows[0]?.vote !== "confirm") {
        await client.query(
          `UPDATE reports
           SET last_confirmed_at =
             GREATEST(last_confirmed_at, now() - make_interval(secs => $2))
           WHERE id = $1`,
          [duplicate.rows[0].id, ageSeconds],
        );
      }
      if (input.photoUrl) {
        await client.query(
          "UPDATE reports SET photo_url = COALESCE(photo_url, $1) WHERE id = $2",
          [input.photoUrl, duplicate.rows[0].id],
        );
      }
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
       (id, reporter_device_id, location, type, severity, description, photo_url, created_at, last_confirmed_at)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8,
         now() - make_interval(secs => $9), now() - make_interval(secs => $9))`,
      [
        id,
        deviceId,
        input.lng,
        input.lat,
        input.type,
        input.severity,
        input.description ?? null,
        input.photoUrl ?? null,
        ageSeconds,
      ],
    );
    await client.query(
      `INSERT INTO confirmations (id, report_id, device_id, vote, created_at)
       VALUES ($1, $2, $3, 'confirm', now() - make_interval(secs => $4))`,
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
  deviceToken = LEGACY_DEVICE_TOKEN,
): Promise<ReportDto | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await ensureDevice(client, deviceToken);
    const reportRow = await client.query<{ reporter_device_id: string }>(
      "SELECT reporter_device_id FROM reports WHERE id = $1",
      [reportId],
    );
    if (!reportRow.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    const previousVote = await client.query<{ vote: CastVoteInput["vote"] }>(
      "SELECT vote FROM confirmations WHERE report_id = $1 AND device_id = $2",
      [reportId, deviceId],
    );
    await client.query(
      `INSERT INTO confirmations (id, report_id, device_id, vote)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (report_id, device_id)
       DO UPDATE SET vote = EXCLUDED.vote, created_at = now()`,
      [randomUUID(), reportId, deviceId, input.vote],
    );

    if (input.vote === "confirm" && previousVote.rows[0]?.vote !== "confirm") {
      await client.query(
        "UPDATE reports SET last_confirmed_at = now() WHERE id = $1",
        [reportId],
      );
    } else if (input.vote === "resolved") {
      // The original reporter can clear the report alone; anyone else
      // needs two resolved votes (see docs/PROJECT_PLAN.md Phase 6).
      const isReporter = reportRow.rows[0].reporter_device_id === deviceId;
      let shouldResolve = isReporter;
      if (!shouldResolve) {
        const resolvedVotes = await client.query<{ count: string }>(
          "SELECT COUNT(*) AS count FROM confirmations WHERE report_id = $1 AND vote = 'resolved'",
          [reportId],
        );
        shouldResolve = Number(resolvedVotes.rows[0]?.count ?? 0) >= 2;
      }
      if (shouldResolve) {
        await client.query(
          "UPDATE reports SET status = 'resolved', resolved_at = now() WHERE id = $1 AND status = 'active'",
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
  deviceToken = LEGACY_DEVICE_TOKEN,
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deviceId = await ensureDevice(client, deviceToken);
    const reportExists = await client.query(
      "SELECT 1 FROM reports WHERE id = $1",
      [reportId],
    );
    if (!reportExists.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }

    await client.query(
      `INSERT INTO flags (id, report_id, device_id, reason)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (report_id, device_id, reason) DO NOTHING`,
      [randomUUID(), reportId, deviceId, reason],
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
