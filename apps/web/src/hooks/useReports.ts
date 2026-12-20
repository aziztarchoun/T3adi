import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ReportDto } from "@road-safety-map/shared";
import {
  fetchReports,
  type ReportBounds,
  type ReportFilters,
} from "../api/reports";

const REPORTS_CACHE_KEY = "t3adi-reports-cache";

export function useReports(
  bounds?: ReportBounds | null,
  filters: ReportFilters = {},
) {
  return useQuery({
    queryKey: ["reports", bounds, filters],
    queryFn: async () => {
      try {
        const reports = await fetchReports(bounds, filters);
        try {
          localStorage.setItem(REPORTS_CACHE_KEY, JSON.stringify(reports));
        } catch {
          // ignore storage errors
        }
        return reports;
      } catch (error) {
        // Fall back to the last saved list whenever a request fails (offline
        // or server unreachable), not only when the browser reports offline.
        try {
          const cached = localStorage.getItem(REPORTS_CACHE_KEY);
          if (cached) return JSON.parse(cached) as ReportDto[];
        } catch {
          // ignore storage errors
        }
        throw error;
      }
    },
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
