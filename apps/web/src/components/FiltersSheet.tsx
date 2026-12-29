import type { ReportSeverity, ReportType } from "@road-safety-map/shared";
import { REPORT_SEVERITIES, REPORT_TYPES } from "@road-safety-map/shared";
import BottomSheet from "./BottomSheet";
import type { Translation } from "../i18n";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

const TYPE_ICONS: Record<ReportType, React.ReactNode> = {
  flooding: (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <path d="M2 15c2-3 5-3 7 0s5 3 7 0 3-2 6 0" />
      <path d="M2 20c2-3 5-3 7 0s5 3 7 0" />
    </svg>
  ),
  pothole: (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <rect x="2" y="9" width="20" height="6" rx="1.5" />
      <ellipse cx="12" cy="12" rx="4" ry="1.8" />
    </svg>
  ),
  blocked: (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <rect x="2" y="8" width="20" height="8" rx="2" />
      <path d="M8 10l8 4M16 10l-8 4" />
    </svg>
  ),
  accident_obstacle: (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.3 3.5L2 20h20L13.7 3.5a2 2 0 0 0-3.4 0Z" />
      <path d="M12 10v4M12 17h.01" />
    </svg>
  ),
  other: (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  ),
};

export interface FilterChipsContentProps {
  typeFilter: ReportType | "all";
  severityFilter: ReportSeverity | "all";
  onTypeChange: (type: ReportType | "all") => void;
  onSeverityChange: (severity: ReportSeverity | "all") => void;
  copy: Translation;
  onReset?: () => void;
  onClose?: () => void;
  showFooter?: boolean;
}

export function FilterChipsContent({
  typeFilter,
  severityFilter,
  onTypeChange,
  onSeverityChange,
  copy,
  onReset,
  onClose,
  showFooter = false,
}: FilterChipsContentProps) {
  return (
    <div className="flex flex-col gap-5 px-4 pb-2 pt-4">
      <div>
        <p className="mb-2.5 text-[12px] font-bold uppercase tracking-widest text-[#4B5B68]">
          {copy.hazardType}
        </p>
        <div className="flex flex-wrap gap-2">
          {REPORT_TYPES.map((type) => {
            const selected = typeFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onTypeChange(selected ? "all" : type)}
                className={`filter-chip ${selected ? "filter-chip-selected" : "filter-chip-idle"}`}
              >
                {TYPE_ICONS[type]}
                <span>{copy.type[type]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-2.5 text-[12px] font-bold uppercase tracking-widest text-[#4B5B68]">
          {copy.severity}
        </p>
        <div className="flex flex-wrap gap-2">
          {REPORT_SEVERITIES.map((severity) => {
            const selected = severityFilter === severity;
            return (
              <button
                key={severity}
                type="button"
                onClick={() => onSeverityChange(selected ? "all" : severity)}
                className={`filter-chip ${selected ? "filter-chip-selected" : "filter-chip-idle"}`}
              >
                <img
                  src={`${WEB_BASE_URL}assets/markers/${severity}-other.png`}
                  alt=""
                  aria-hidden="true"
                  className="h-[18px] w-[18px] object-contain"
                />
                <span>{copy.severityLabel[severity]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {showFooter && (
        <div className="mt-1 grid grid-cols-[1fr_1.6fr] gap-2.5 pb-2">
          <button
            type="button"
            onClick={onReset}
            className="min-h-[52px] rounded-[14px] border border-[#C9D1D6] bg-white text-[15px] font-semibold text-[#0F283C] transition-colors hover:bg-[#F1F4F5] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
          >
            {copy.resetFilters}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] rounded-[14px] bg-[#FBB615] text-[15px] font-semibold text-[#0F283C] transition-colors hover:bg-[#E5A20A] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
          >
            {copy.showMap}
          </button>
        </div>
      )}
    </div>
  );
}

interface FiltersSheetProps extends FilterChipsContentProps {
  open: boolean;
  onClose: () => void;
}

export default function FiltersSheet({
  open,
  onClose,
  typeFilter,
  severityFilter,
  onTypeChange,
  onSeverityChange,
  copy,
  onReset,
}: FiltersSheetProps) {
  if (!open) return null;
  return (
    <BottomSheet onClose={onClose} label={copy.filters}>
      <FilterChipsContent
        typeFilter={typeFilter}
        severityFilter={severityFilter}
        onTypeChange={onTypeChange}
        onSeverityChange={onSeverityChange}
        copy={copy}
        onReset={onReset}
        onClose={onClose}
        showFooter={true}
      />
    </BottomSheet>
  );
}
