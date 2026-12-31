import type { ReportDto } from "@road-safety-map/shared";
import type { Language, Translation } from "../i18n";

// Tunisia writes Arabic with Latin digits.
const numberLocale: Record<Language, string> = {
  ar: "ar-TN",
  fr: "fr",
  en: "en",
};

/** French puts a space before a colon. */
export function colon(language: Language) {
  return language === "fr" ? "\u00a0: " : ": ";
}

export function formatKilometers(
  meters: number,
  language: Language,
  copy: Translation,
) {
  const kilometers = new Intl.NumberFormat(numberLocale[language], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(meters / 1_000);
  return `${kilometers} ${copy.routeKmUnit}`;
}

/** Time since a report was made or last confirmed, such as "il y a 20 min". */
export function formatReportAge(
  report: Pick<ReportDto, "createdAt" | "lastConfirmedAt">,
  language: Language,
): string | null {
  const minutes = Math.floor(
    (Date.now() -
      new Date(report.lastConfirmedAt ?? report.createdAt).getTime()) /
      60_000,
  );
  if (!Number.isFinite(minutes)) return null;
  const elapsed = Math.max(0, minutes);
  return new Intl.RelativeTimeFormat(numberLocale[language], {
    numeric: "auto",
    style: "short",
  }).format(
    elapsed < 60 ? -elapsed : -Math.floor(elapsed / 60),
    elapsed < 60 ? "minute" : "hour",
  );
}

export function formatDateTime(date: string, language: Language) {
  return new Intl.DateTimeFormat(numberLocale[language], {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

/** A day, such as "30 janvier 2027". */
export function formatDate(date: string, language: Language) {
  return new Intl.DateTimeFormat(numberLocale[language], {
    dateStyle: "long",
  }).format(new Date(date));
}

/** How sure we are and since when, such as "Confirmé · il y a 20 min". */
export function formatConfidence(
  report: Pick<ReportDto, "confidence" | "createdAt" | "lastConfirmedAt">,
  language: Language,
  copy: Translation,
): string {
  return [
    copy.confidenceLevel[report.confidence],
    formatReportAge(report, language),
  ]
    .filter(Boolean)
    .join("\u00a0· ");
}
