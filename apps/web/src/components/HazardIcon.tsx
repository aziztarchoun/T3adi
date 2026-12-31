import type { ReportType } from "@road-safety-map/shared";

const PATHS: Record<Exclude<ReportType, "accident_obstacle">, string> = {
  flooding:
    "M3 7.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 13q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 18.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0",
  pothole: "M2 8.5h5l1.5 5 3 3 3.5-1.5 2-6.5h5",
  blocked: "M3 7h18v6.5H3ZM9 13.5l4-6.5M15 13.5l4-6.5M6.5 13.5V20M17.5 13.5V20",
  other: "M12 4v9.5M12 19v.2",
};

export default function HazardIcon({
  type,
  size,
}: {
  type: ReportType;
  size: number;
}) {
  if (type === "accident_obstacle") {
    return (
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className="shrink-0"
      >
        <path d="M10.4 3h3.2l1.5 4.8H8.9ZM8.2 10.2h7.6l1.5 4.8H6.7ZM3 17.8h18v2.7H3Z" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={PATHS[type]} />
    </svg>
  );
}
