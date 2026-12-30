import { useEffect, useRef, useState } from "react";
import {
  REPORT_SEVERITIES,
  type CreateReportInput,
  type ReportSeverity,
  type ReportType,
} from "@road-safety-map/shared";
import { uploadReportPhoto } from "../api/reports";
import { type Language, translations } from "../i18n";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

interface ReportFormProps {
  onSubmit: (input: CreateReportInput) => Promise<void>;
  onCancel: () => void;
  defaultLat: number;
  defaultLng: number;
  /** The position is too rough to place a report on the right road. */
  positionUncertain: boolean;
  language: Language;
}

const typeOptions = [
  { value: "flooding", icon: "flooding" },
  { value: "pothole", icon: "pothole" },
  { value: "blocked", icon: "blocked" },
  { value: "accident_obstacle", icon: "accident" },
  { value: "other", icon: "other" },
] as const;

function HazardIcon({ type }: { type: (typeof typeOptions)[number]["icon"] }) {
  if (type === "accident") {
    return (
      <svg
        aria-hidden="true"
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="shrink-0"
      >
        <path d="M10.4 3h3.2l1.5 4.8H8.9ZM8.2 10.2h7.6l1.5 4.8H6.7ZM3 17.8h18v2.7H3Z" />
      </svg>
    );
  }

  const paths: Record<string, React.ReactNode> = {
    flooding: (
      <path d="M3 7.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 13q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0M3 18.5q2.25-3 4.5 0t4.5 0 4.5 0 4.5 0" />
    ),
    pothole: (
      <path d="M2 8.5h5l1.5-2.5h6L16.5 8H20v11H4ZM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z" />
    ),
    blocked: (
      <path d="M3 7h18v6.5H3ZM9 13.5l4-6.5M15 13.5l4-6.5M6.5 13.5V20M17.5 13.5V20" />
    ),
    other: <path d="M12 4v9.5M12 19v.2" />,
  };

  return (
    <svg
      aria-hidden="true"
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {paths[type]}
    </svg>
  );
}

export default function ReportForm({
  onSubmit,
  onCancel,
  defaultLat,
  defaultLng,
  positionUncertain,
  language,
}: ReportFormProps) {
  const copy = translations[language];
  const [type, setType] = useState<ReportType | null>(null);
  const [severity, setSeverity] = useState<ReportSeverity | null>(null);
  const [description, setDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  function handlePhotoSelect(event: React.ChangeEvent<HTMLInputElement>) {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setUploadError(copy.photoTooLarge);
      return;
    }
    setPhotoFile(file);
  }

  function handleRemovePhoto() {
    setPhotoFile(null);
    setPhotoPreview(null);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitDisabled) return;
    setIsSubmitting(true);
    setUploadError(null);

    try {
      let photoUrl: string | undefined = undefined;
      if (photoFile) {
        try {
          photoUrl = await uploadReportPhoto(photoFile);
        } catch {
          setUploadError(copy.photoUploadError);
          setIsSubmitting(false);
          return;
        }
      }

      await onSubmit({
        lat: defaultLat,
        lng: defaultLng,
        type,
        severity,
        description: description.trim() || undefined,
        photoUrl,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const submitDisabled =
    isSubmitting || !type || !severity || positionUncertain;
  const showPhotoField = !!photoFile || !!photoPreview || !!uploadError;
  const showDescriptionField = descriptionOpen || description.length > 0;
  const anyOptionalOpen = showPhotoField || showDescriptionField;

  const tileBase =
    "flex items-center rounded-[14px] border-2 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2";
  const tileUnselected =
    "border-[#C9D1D6] bg-white text-[#0F283C] hover:border-[#8795A0]";
  const tileSelected = "border-[#0F283C] bg-[#FFF4D6] text-[#0F283C]";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col bg-white">
      {/* Header */}
      <div className="flex flex-col gap-3 px-[18px] pb-4 pt-3">
        <div className="flex items-center justify-between -me-2.5">
          <h2
            style={{ fontFamily: "var(--font-display)" }}
            className="text-[1.5rem] font-extrabold leading-tight text-[#0F283C]"
          >
            {copy.reportTitle}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label={copy.close}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0F283C] transition-colors hover:bg-[#0F283C]/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-[14.5px] leading-snug text-[#4B5B68]">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
          >
            <path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12ZM12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
          </svg>
          <span>{copy.yourLocation}</span>
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex flex-col gap-[18px] px-[18px]">
        {/* Type */}
        <section aria-labelledby="report-type-heading">
          <h2
            id="report-type-heading"
            style={{ fontFamily: "var(--font-display)" }}
            className="mb-2 text-[17px] font-bold leading-tight text-[#0F283C]"
          >
            {copy.hazardType}
          </h2>
          <div
            className="grid grid-cols-2 gap-2"
            role="radiogroup"
            aria-label={copy.hazardType}
          >
            {typeOptions.map((option) => {
              const selected = type === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setType(option.value)}
                  className={`${tileBase} min-h-14 gap-2.5 px-3 py-1.5 text-start text-[15px] font-semibold leading-snug ${option.value === "other" ? "col-span-2" : ""} ${selected ? tileSelected : tileUnselected}`}
                >
                  <HazardIcon type={option.icon} />
                  {copy.type[option.value]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Severity */}
        <section aria-labelledby="report-severity-heading">
          <h2
            id="report-severity-heading"
            style={{ fontFamily: "var(--font-display)" }}
            className="mb-2 text-[17px] font-bold leading-tight text-[#0F283C]"
          >
            {copy.severity}
          </h2>
          <div
            className="grid grid-cols-4 gap-2"
            role="radiogroup"
            aria-label={copy.severity}
          >
            {REPORT_SEVERITIES.map((option) => {
              const selected = severity === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSeverity(option)}
                  className={`${tileBase} min-h-[84px] flex-col justify-center gap-1.5 px-0.5 py-2 text-[12.5px] font-bold leading-tight ${selected ? tileSelected : tileUnselected}`}
                >
                  <img
                    src={`${WEB_BASE_URL}assets/markers/${option}-other.png`}
                    alt=""
                    aria-hidden="true"
                    className="h-[38px] w-[38px] object-contain"
                  />
                  {copy.severityLabel[option]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional: photo + description */}
        <section aria-labelledby="report-optional-heading">
          <h2
            id="report-optional-heading"
            style={{ fontFamily: "var(--font-display)" }}
            className="mb-2 text-[17px] font-bold leading-tight text-[#0F283C]"
          >
            {copy.reportOptionalDetails}
          </h2>

          {anyOptionalOpen ? (
            <div className="space-y-3">
              {/* Photo area */}
              {showPhotoField ? (
                <div>
                  {photoPreview ? (
                    <div className="relative overflow-hidden rounded-[14px] border border-[#C9D1D6]">
                      <img
                        src={photoPreview}
                        alt={copy.photoProof}
                        className="h-36 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="absolute end-2 top-2 rounded-lg bg-[#0F283C]/85 px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0F283C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        {copy.removePhoto}
                      </button>
                    </div>
                  ) : (
                    <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#8795A0] bg-white px-3 py-2 text-[15px] font-semibold text-[#0F283C] hover:border-[#0F283C] focus-within:ring-[3px] focus-within:ring-[#0F283C]">
                      <svg
                        aria-hidden="true"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="shrink-0"
                      >
                        <path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4ZM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z" />
                      </svg>
                      {copy.addPhoto}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture="environment"
                        className="sr-only"
                        onChange={handlePhotoSelect}
                      />
                    </label>
                  )}
                  {uploadError && (
                    <p
                      role="alert"
                      className="mt-1.5 text-xs font-semibold text-red-700"
                    >
                      {uploadError}
                    </p>
                  )}
                </div>
              ) : (
                <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#8795A0] bg-white px-3 py-2 text-[15px] font-semibold text-[#0F283C] hover:border-[#0F283C] focus-within:ring-[3px] focus-within:ring-[#0F283C]">
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0"
                  >
                    <path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4ZM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z" />
                  </svg>
                  {copy.addPhoto}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="sr-only"
                    onChange={handlePhotoSelect}
                  />
                </label>
              )}

              {/* Description area */}
              {showDescriptionField ? (
                <div>
                  <label
                    htmlFor="report-description"
                    className="mb-1 block text-xs font-semibold text-[#4B5B68]"
                  >
                    {copy.description}
                  </label>
                  <textarea
                    id="report-description"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={3}
                    maxLength={200}
                    placeholder={copy.descriptionPlaceholder}
                    className="w-full resize-none rounded-[14px] border border-[#C9D1D6] bg-white px-3 py-2 text-sm text-[#0F283C] outline-none placeholder:text-[#4B5B68]/50 focus:border-[#0F283C] focus:ring-2 focus:ring-[#0F283C]/20"
                  />
                  <p
                    className="mt-0.5 text-end text-[11px] text-[#4B5B68]"
                    aria-live="polite"
                  >
                    {description.length}/200
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setDescriptionOpen(true)}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#8795A0] bg-white px-3 py-2 text-[15px] font-semibold text-[#0F283C] hover:border-[#0F283C] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
                >
                  <svg
                    aria-hidden="true"
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="shrink-0"
                  >
                    <path d="M5 6h14M5 11h14M5 16h9" />
                  </svg>
                  {copy.description}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#8795A0] bg-white px-3 py-2 text-[15px] font-semibold text-[#0F283C] hover:border-[#0F283C] focus-within:ring-[3px] focus-within:ring-[#0F283C]">
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0"
                >
                  <path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4ZM12 10a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z" />
                </svg>
                {copy.addPhoto}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  onChange={handlePhotoSelect}
                />
              </label>

              <button
                type="button"
                onClick={() => setDescriptionOpen(true)}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] border border-dashed border-[#8795A0] bg-white px-3 py-2 text-[15px] font-semibold text-[#0F283C] hover:border-[#0F283C] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
              >
                <svg
                  aria-hidden="true"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="shrink-0"
                >
                  <path d="M5 6h14M5 11h14M5 16h9" />
                </svg>
                {copy.description}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Sticky footer: safety note + submit */}
      <div className="sticky bottom-0 z-10 mt-[18px] bg-white px-[18px] pb-[calc(env(safe-area-inset-bottom,0px)+22px)] pt-3 shadow-[0_-1px_0_#C9D1D6]">
        <p className="mb-3 text-[13.5px] leading-snug text-[#4B5B68]">
          {copy.reportSafetyNote}
        </p>
        {positionUncertain && (
          <p
            role="status"
            className="mb-3 rounded-[14px] bg-[#FFF4D6] px-3 py-2.5 text-[14px] font-semibold leading-snug text-[#0F283C]"
          >
            {copy.positionUncertain}
          </p>
        )}
        <button
          type="submit"
          disabled={submitDisabled}
          className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
            submitDisabled
              ? "bg-[#DDE2E5] text-[#4B5B68]"
              : "bg-[#FBB615] text-[#0F283C] hover:bg-[#E5A20A]"
          }`}
        >
          {isSubmitting ? (
            <span>{photoFile ? copy.photoUploading : copy.submitting}</span>
          ) : !type ? (
            copy.chooseTypeHint
          ) : !severity ? (
            copy.chooseSeverityHint
          ) : (
            <>
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m5 12 4.5 4.5L19 7" />
              </svg>
              {copy.confirmReport}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
