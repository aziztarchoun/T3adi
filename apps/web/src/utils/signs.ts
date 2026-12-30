import type { ReportDto } from "@road-safety-map/shared";

/** Sign for a report: the shape shows severity, the symbol the hazard. */
export function signUrl({
  severity,
  type,
}: Pick<ReportDto, "severity" | "type">) {
  return `${import.meta.env.BASE_URL}assets/markers/${severity}-${type}.svg`;
}
