import type { ReportSeverity, ReportType } from "@road-safety-map/shared";
import { REPORT_SEVERITIES, REPORT_TYPES } from "@road-safety-map/shared";
import BottomSheet from "./BottomSheet";
import HazardIcon from "./HazardIcon";
import type { Translation } from "../i18n";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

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
                <HazardIcon type={type} size={18} />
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
