import { useEffect, useRef, useState } from "react";
import {
  REPORT_SEVERITIES,
  type CreateReportInput,
  type ReportSeverity,
  type ReportType,
} from "@road-safety-map/shared";
import { uploadReportPhoto } from "../api/reports";
import { type Language, translations } from "../i18n";

interface ReportFormProps {
  onSubmit: (input: CreateReportInput) => Promise<void>;
  onCancel: () => void;
  defaultLat: number;
  defaultLng: number;
  language: Language;
  onAdjustLocation: () => void;
}

const typeOptions = [
  { value: "flooding", icon: "flooding" },
  { value: "pothole", icon: "pothole" },
  { value: "blocked", icon: "blocked" },
  { value: "accident_obstacle", icon: "accident" },
  { value: "other", icon: "other" },
] as const;

const severityStyles: Record<
  ReportSeverity,
  { dot: string; selected: string; ring: string }
> = {
  safe: {
    dot: "bg-emerald-500",
    selected: "border-emerald-500 bg-emerald-50 text-emerald-950",
    ring: "ring-emerald-500/40",
  },
  caution: {
    dot: "bg-amber-400",
    selected: "border-amber-400 bg-amber-50 text-amber-950",
    ring: "ring-amber-400/40",
  },
  dangerous: {
    dot: "bg-rose-500",
    selected: "border-rose-500 bg-rose-50 text-rose-950",
    ring: "ring-rose-500/40",
  },
  blocked: {
    dot: "bg-[#0f283c]",
    selected: "border-[#0f283c] bg-[#0f283c] text-white",
    ring: "ring-[#0f283c]/30",
  },
};

function HazardIcon({ type }: { type: (typeof typeOptions)[number]["icon"] }) {
  const paths = {
    flooding: (
      <>
        <path d="M3 9c2.2-2 4.2-2 6.4 0s4.2 2 6.4 0 4.2-2 6.4 0 4.2 2 6.4 0" />
        <path d="M3 15c2.2-2 4.2-2 6.4 0s4.2 2 6.4 0 4.2-2 6.4 0 4.2 2 6.4 0" />
        <path d="M3 21c2.2-2 4.2-2 6.4 0s4.2 2 6.4 0 4.2-2 6.4 0 4.2 2 6.4 0" />
      </>
    ),
    pothole: (
      <>
        <path d="M8 5h16l5 22H3L8 5Z" />
        <ellipse
          cx="16"
          cy="20"
          rx="5.5"
          ry="3.2"
          fill="currentColor"
          stroke="none"
        />
        <path d="M11 20c1.8 1.3 3.2 1.3 5 0 1.8 1.3 3.2 1.3 5 0" />
      </>
    ),
    blocked: (
      <>
        <path d="M4 26h24M8 26V9m16 17V9" />
        <path d="M5 9h22v8H5Z" />
        <path d="m8 9 8 8m0-8-8 8m8-8 8 8m0-8-8 8" />
      </>
    ),
    accident: (
      <>
        <path d="m16 3 13 24H3L16 3Z" />
        <path d="M16 11v7m0 4h.01" />
      </>
    ),
    other: (
      <>
        <path d="M16 28s9-8.2 9-15A9 9 0 1 0 7 13c0 6.8 9 15 9 15Z" />
        <circle cx="16" cy="13" r="3" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      viewBox="0 0 32 32"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.6"
    >
      {paths[type]}
    </svg>
  );
}

function StepNumber({ value }: { value: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#0f283c] text-[10px] font-bold text-white"
    >
      {value}
    </span>
  );
}

export default function ReportForm({
  onSubmit,
  onCancel,
  defaultLat,
  defaultLng,
  language,
  onAdjustLocation,
}: ReportFormProps) {
  const copy = translations[language];
  const [type, setType] = useState<ReportType | null>(null);
  const [severity, setSeverity] = useState<ReportSeverity | null>(null);
  const [description, setDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!type || !severity) return;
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

  const submitDisabled = isSubmitting || !type || !severity;

  return (
    <form
      onSubmit={handleSubmit}
      className="flex max-h-[calc(100dvh-1.5rem)] w-full flex-col bg-[#f8f8f6]"
    >
      <div className="border-b border-[#0f283c]/10 px-4 pb-3 pt-2">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#0f283c]/20" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[#0f283c]">
              {copy.reportTitle}
            </h2>
            <button
              type="button"
              onClick={onAdjustLocation}
              className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-lg py-0.5 text-xs font-semibold text-[#087f68] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82]"
            >
              <svg
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 21s7-6.4 7-11.5A7 7 0 1 0 5 9.5C5 14.6 12 21 12 21Z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              <span className="truncate">
                {copy.adjustLocation} · {defaultLat.toFixed(4)},{" "}
                {defaultLng.toFixed(4)}
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={copy.close}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#0f283c]/15 text-[#0f283c] transition-colors hover:bg-[#0f283c]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82]"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              ✕
            </span>
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <p className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium leading-5 text-amber-950">
          <svg
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m12 3 10 18H2L12 3Z" />
            <path d="M12 9v4m0 3h.01" />
          </svg>
          <span>{copy.reportSafetyNote}</span>
        </p>

        <section aria-labelledby="report-type-heading">
          <div className="mb-2 flex items-center gap-2">
            <StepNumber value={1} />
            <p
              id="report-type-heading"
              className="text-xs font-bold uppercase tracking-wider text-[#0f283c]"
            >
              {copy.hazardType}
            </p>
          </div>
          <div
            className="grid grid-cols-2 gap-2 sm:grid-cols-3"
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
                  className={`flex min-h-[64px] items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-start text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82] ${
                    selected
                      ? "border-[#03ab82] bg-[#eef8f5] text-[#0f283c] shadow-sm ring-1 ring-[#03ab82]"
                      : "border-[#0f283c]/15 bg-white text-[#0f283c] hover:border-[#03ab82]/50 hover:bg-white"
                  }`}
                >
                  <span
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${
                      selected
                        ? "bg-[#03ab82] text-white"
                        : "bg-[#0f283c]/5 text-[#0f283c]"
                    }`}
                  >
                    <HazardIcon type={option.icon} />
                  </span>
                  <span className="leading-tight">
                    {copy.type[option.value]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="report-severity-heading">
          <div className="mb-2 flex items-center gap-2">
            <StepNumber value={2} />
            <p
              id="report-severity-heading"
              className="text-xs font-bold uppercase tracking-wider text-[#0f283c]"
            >
              {copy.severity}
            </p>
          </div>
          <div
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            role="radiogroup"
            aria-label={copy.severity}
          >
            {REPORT_SEVERITIES.map((option) => {
              const selected = severity === option;
              const style = severityStyles[option];
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSeverity(option)}
                  className={`flex min-h-[52px] items-center gap-2 rounded-2xl border px-3 py-2 text-start text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82] ${
                    selected
                      ? `${style.selected} shadow-sm ring-2 ring-offset-1 ${style.ring}`
                      : "border-[#0f283c]/15 bg-white text-[#0f283c] hover:border-[#0f283c]/25"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 shrink-0 rounded-full ${style.dot} ${
                      option === "blocked" && selected
                        ? "ring-2 ring-white/70"
                        : ""
                    }`}
                  />
                  <span className="leading-tight">
                    {copy.severityLabel[option]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section
          aria-labelledby="report-details-heading"
          className="rounded-2xl border border-[#0f283c]/10 bg-white p-3"
        >
          <div className="mb-3 flex items-center gap-2">
            <StepNumber value={3} />
            <p
              id="report-details-heading"
              className="text-xs font-bold uppercase tracking-wider text-[#0f283c]"
            >
              {copy.reportOptionalDetails}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              {photoPreview ? (
                <div className="relative overflow-hidden rounded-2xl border border-[#0f283c]/10">
                  <img
                    src={photoPreview}
                    alt={copy.photoProof}
                    className="h-36 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="absolute end-2 top-2 rounded-lg bg-[#0f283c]/85 px-2.5 py-1 text-xs font-semibold text-white shadow hover:bg-[#0f283c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {copy.removePhoto}
                  </button>
                </div>
              ) : (
                <label className="flex min-h-[72px] cursor-pointer items-center justify-center gap-3 rounded-2xl border border-dashed border-[#0f283c]/25 bg-[#f8f8f6] px-3 py-2 text-xs font-semibold text-[#0f283c] transition-colors hover:border-[#03ab82] hover:bg-[#eef8f5] focus-within:ring-2 focus-within:ring-[#03ab82]">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#087f68] shadow-sm">
                    <svg
                      aria-hidden="true"
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </span>
                  <span>{copy.addPhoto}</span>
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
                  className="mt-1.5 text-xs font-semibold text-rose-600"
                >
                  {uploadError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="report-description"
                className="mb-1 block text-xs font-semibold text-[#6d737b]"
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
                className="w-full resize-none rounded-2xl border border-[#0f283c]/15 bg-white px-3 py-2 text-sm text-[#0f283c] outline-none placeholder:text-[#6d737b]/70 focus:border-[#03ab82] focus:ring-2 focus:ring-[#03ab82]/25"
              />
              <p
                className="mt-0.5 text-end text-[11px] text-[#6d737b]"
                aria-live="polite"
              >
                {description.length}/200
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="border-t border-[#0f283c]/10 bg-[#f8f8f6] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-3">
        <button
          type="submit"
          disabled={submitDisabled}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#03ab82] px-4 text-base font-bold text-white shadow-[0_6px_20px_rgba(3,171,130,0.28)] transition-all hover:bg-[#087f68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#03ab82] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
        >
          {isSubmitting ? (
            <span>{photoFile ? copy.photoUploading : copy.submitting}</span>
          ) : (
            <>
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m5 12 4.5 4.5L19 7" />
              </svg>
              <span>{copy.confirmReport}</span>
            </>
          )}
        </button>
        {!type || !severity ? (
          <p
            className="mt-2 text-center text-[11px] font-medium text-[#6d737b]"
            aria-live="polite"
          >
            {copy.reportRequiredHint}
          </p>
        ) : null}
      </div>
    </form>
  );
}
