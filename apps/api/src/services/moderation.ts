import { randomUUID } from "node:crypto";
import type {
  FlaggedReportDto,
  ReportFlagReason,
  ReportSeverity,
  ReportStatus,
  ReportType,
} from "@road-safety-map/shared";
import { pool } from "../db/client.js";

/**
 * Reports that flags hid come first. After 90 days they are left out: no
 * report is shown for longer, so restoring one would change nothing.
 */
export async function listFlaggedReports(): Promise<FlaggedReportDto[]> {
  const result = await pool.query<{
    id: string;
    type: ReportType;
    severity: ReportSeverity;
    status: ReportStatus;
    auto_hidden_at: Date | null;
    flagged_by: string;
    reasons: ReportFlagReason[];
    last_flagged_at: Date | null;
  }>(
    `SELECT
       r.id, r.type, r.severity, r.status, r.auto_hidden_at,
       COUNT(DISTINCT f.device_id) AS flagged_by,
       COALESCE(ARRAY_AGG(DISTINCT f.reason) FILTER (WHERE f.id IS NOT NULL),
         '{}') AS reasons,
       MAX(f.created_at) AS last_flagged_at
     FROM reports r
     LEFT JOIN flags f ON f.report_id = r.id AND NOT f.resolved
     WHERE r.auto_hidden_at > now() - interval '90 days'
       OR (r.status <> 'hidden' AND f.id IS NOT NULL)
     GROUP BY r.id
     ORDER BY r.auto_hidden_at DESC NULLS LAST, last_flagged_at DESC
     LIMIT 100`,
  );

  return result.rows.map((row) => ({
    reportId: row.id,
    reportType: row.type,
    reportSeverity: row.severity,
    reportStatus: row.status,
    flaggedBy: Number(row.flagged_by),
    reasons: row.reasons,
    lastFlaggedAt: row.last_flagged_at?.toISOString() ?? null,
    autoHiddenAt: row.auto_hidden_at?.toISOString() ?? null,
  }));
}

export async function setReportVisibility(
  reportId: string,
  action: "hide" | "unhide",
): Promise<{ id: string; status: string } | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query<{ id: string; status: string }>(
      // Hiding keeps the dates, so a restored report is as old, or as cleared,
      // as it was.
      action === "hide"
        ? "UPDATE reports SET status = 'hidden' WHERE id = $1 RETURNING id, status"
        : `UPDATE reports
           SET auto_hidden_at = NULL,
             status = CASE WHEN resolved_at IS NULL THEN 'active' ELSE 'resolved' END
           WHERE id = $1 RETURNING id, status`,
      [reportId],
    );
    if (!updated.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      `INSERT INTO moderation_actions (id, report_id, action)
       VALUES ($1, $2, $3)`,
      [randomUUID(), reportId, action],
    );
    await client.query(
      "UPDATE flags SET resolved = true WHERE report_id = $1",
      [reportId],
    );
    await client.query("COMMIT");
    return updated.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function dismissFlags(
  reportId: string,
): Promise<{ id: string; status: string } | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const report = await client.query<{ id: string; status: string }>(
      // Locked, so that a flag sent now is either closed too or counted after.
      "SELECT id, status FROM reports WHERE id = $1 FOR UPDATE",
      [reportId],
    );
    if (!report.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      `INSERT INTO moderation_actions (id, report_id, action)
       VALUES ($1, $2, 'dismiss')`,
      [randomUUID(), reportId],
    );
    await client.query(
      "UPDATE flags SET resolved = true WHERE report_id = $1",
      [reportId],
    );
    await client.query("COMMIT");
    return report.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
