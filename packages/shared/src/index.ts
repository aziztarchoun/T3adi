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

export const REPORT_SEVERITIES = ["caution", "dangerous", "blocked"] as const;
export type ReportSeverity = (typeof REPORT_SEVERITIES)[number];

export const REPORT_STATUSES = [
  "active",
  "resolved",
  "expired",
  "hidden",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const CONFIRMATION_VOTES = ["still_there", "cleared"] as const;
export type ConfirmationVote = (typeof CONFIRMATION_VOTES)[number];

/**
 * How sure we are that a report is still true, whatever its severity.
 * unconfirmed: only one person vouched for it. confirmed: at least two did.
 * contested: someone got through, or said "cleared", since the last of them.
 */
export const CONFIDENCE_LEVELS = [
  "unconfirmed",
  "confirmed",
  "contested",
] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

/** What the person who got through was driving. */
export const PASSAGE_VEHICLES = ["car", "high_vehicle"] as const;
export type PassageVehicle = (typeof PASSAGE_VEHICLES)[number];

export const REPORT_FLAG_REASONS = ["inaccurate", "spam", "offensive"] as const;
export type ReportFlagReason = (typeof REPORT_FLAG_REASONS)[number];

/** Request body for POST /api/reports/:id/flags */
export const flagReportSchema = z.object({
  reason: z.enum(REPORT_FLAG_REASONS),
});
export type FlagReportInput = z.infer<typeof flagReportSchema>;

/** Answer to any write from a device that is blocked for now, with status 403. */
export interface DeviceBlockedDto {
  error: string;
  code: typeof DEVICE_BLOCKED;
  /** When it can send again. */
  until: string;
}
export const DEVICE_BLOCKED = "device_blocked";

/** Code of the answer to a vote or passage from too far away, status 403. */
export const TOO_FAR = "too_far";
/** Code of the answer about a report that left the map, status 409. */
export const REPORT_ENDED = "report_ended";

/**
 * How near a report someone must be to answer about it. Nobody should answer
 * while driving, so it leaves room to stop after passing the hazard.
 */
export const ANSWER_RADIUS_METERS = 2_000;

/**
 * The same answer from the same person changes nothing for this long. After
 * that they may have driven past again.
 */
export const SAME_ANSWER_SECONDS = 60 * 60;

/** 90 days: after that, no type of report is shown any more. */
export const MAX_REPORT_AGE_SECONDS = 90 * 24 * 60 * 60;

/** Request body for POST /api/reports */
export const createReportSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  type: z.enum(REPORT_TYPES),
  severity: z.enum(REPORT_SEVERITIES),
  /**
   * How long ago the report was made, when it was saved offline and sent later.
   * An age rather than a date, so a phone with a wrong clock can't misdate it.
   */
  ageSeconds: z.number().int().min(0).max(MAX_REPORT_AGE_SECONDS).optional(),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

/**
 * Request body for POST /api/reports/:id/confirmations. A device has one
 * current answer per report: a vote, or a passage ("I got through").
 */
export const castVoteSchema = z
  .object({
    vote: z.enum([...CONFIRMATION_VOTES, "passage"]),
    vehicle: z.enum(PASSAGE_VEHICLES).optional(),
    /** Where the person is: only to check the distance, and never stored. */
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .refine(({ vote, vehicle }) => !vehicle || vote === "passage", {
    message: "Only a passage has a vehicle",
    path: ["vehicle"],
  });
export type CastVoteInput = z.infer<typeof castVoteSchema>;

/** A report as returned by the API, including computed display fields. */
export interface ReportDto {
  id: string;
  lat: number;
  lng: number;
  type: ReportType;
  severity: ReportSeverity;
  status: ReportStatus;
  createdAt: string;
  /** When someone last vouched for it, by reporting or with "still there". */
  lastConfirmedAt: string | null;
  /** How many people vouch for it, counting the reporter. */
  confirmationCount: number;
  clearedCount: number;
  /** Set while the status is "resolved": it stays on the map for an hour. */
  clearedAt: string | null;
  /** How many people got through, and the latest of them. */
  passageCount: number;
  lastPassage: { at: string; vehicle: PassageVehicle | null } | null;
  confidence: ConfidenceLevel;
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

/** A report with open flags, or hidden by them, as moderation sees it. */
export interface FlaggedReportDto {
  reportId: string;
  reportType: ReportType;
  reportSeverity: ReportSeverity;
  reportStatus: ReportStatus;
  /** How many different people have an open flag on it. */
  flaggedBy: number;
  reasons: ReportFlagReason[];
  lastFlaggedAt: string | null;
  /** When the flags hid it. Null when it is still on the map. */
  autoHiddenAt: string | null;
}
