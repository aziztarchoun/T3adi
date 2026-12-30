export * from "./googleMaps.js";
import { z } from "zod";

/**
 * Types shared between apps/web and apps/api so the frontend and backend
 * never drift out of sync on the shape of a report.
 *
 * See docs/PROJECT_PLAN.md for the full rationale behind these values.
 */

export const REPORT_TYPES = [
  "flooding",
  "pothole",
  "blocked",
  "accident_obstacle",
  "other",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_SEVERITIES = [
  "safe",
  "caution",
  "dangerous",
  "blocked",
] as const;
export type ReportSeverity = (typeof REPORT_SEVERITIES)[number];

export const REPORT_STATUSES = [
  "active",
  "resolved",
  "expired",
  "hidden",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const CONFIRMATION_VOTES = ["confirm", "dispute", "resolved"] as const;
export type ConfirmationVote = (typeof CONFIRMATION_VOTES)[number];

export const REPORT_FLAG_REASONS = ["inaccurate", "spam", "offensive"] as const;
export type ReportFlagReason = (typeof REPORT_FLAG_REASONS)[number];

/** Request body for POST /api/reports/:id/flags */
export const flagReportSchema = z.object({
  reason: z.enum(REPORT_FLAG_REASONS),
});
export type FlagReportInput = z.infer<typeof flagReportSchema>;

/** 90 days: after that, no type of report is shown any more. */
export const MAX_REPORT_AGE_SECONDS = 90 * 24 * 60 * 60;

/** Request body for POST /api/reports */
export const createReportSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  type: z.enum(REPORT_TYPES),
  severity: z.enum(REPORT_SEVERITIES),
  description: z.string().max(200).optional(),
  photoUrl: z.string().max(1000).optional().nullable(),
  /**
   * How long ago the report was made, when it was saved offline and sent later.
   * An age rather than a date, so a phone with a wrong clock can't misdate it.
   */
  ageSeconds: z.number().int().min(0).max(MAX_REPORT_AGE_SECONDS).optional(),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

/** Request body for POST /api/reports/:id/confirmations */
export const castVoteSchema = z.object({
  vote: z.enum(CONFIRMATION_VOTES),
});
export type CastVoteInput = z.infer<typeof castVoteSchema>;

/** A report as returned by the API, including computed display fields. */
export interface ReportDto {
  id: string;
  lat: number;
  lng: number;
  type: ReportType;
  severity: ReportSeverity;
  description: string | null;
  photoUrl?: string | null;
  status: ReportStatus;
  createdAt: string;
  lastConfirmedAt: string | null;
  confirmationCount: number;
  disputeCount: number;
  /** 0-100, see docs/PROJECT_PLAN.md Phase 6 */
  confidence: number;
  /** Human-readable summary, e.g. "3 confirmations, last confirmed 4 minutes ago" */
  freshnessSummary: string;
}

export const routeRiskRequestSchema = z.object({
  originLat: z.coerce.number().min(-90).max(90),
  originLng: z.coerce.number().min(-180).max(180),
  destinationLat: z.coerce.number().min(-90).max(90),
  destinationLng: z.coerce.number().min(-180).max(180),
});
export type RouteRiskRequest = z.infer<typeof routeRiskRequestSchema>;

export interface RouteHazard {
  report: ReportDto;
  distanceMeters: number;
  riskContribution: number;
}

export interface RouteOptionDto {
  geometry: Array<[number, number]>;
  distanceMeters: number;
  durationSeconds: number;
  riskScore: number;
  riskLabel: "low" | "moderate" | "high";
  hazards: RouteHazard[];
  advisory: string;
}

export interface RouteRiskDto {
  routes: RouteOptionDto[];
}

export interface OpenFlagDto {
  id: string;
  reportId: string;
  reason: ReportFlagReason;
  createdAt: string;
  reportType: ReportType;
  reportSeverity: ReportSeverity;
  reportStatus: ReportStatus;
  reportDescription: string | null;
  reportPhotoUrl: string | null;
  flagCount: number;
}
