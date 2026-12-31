import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  CONFIRMATION_VOTES,
  PASSAGE_VEHICLES,
  type CastVoteInput,
  type ReportDto,
} from "@road-safety-map/shared";
import { castReportVote, flagReport, getPhotoFullUrl } from "../api/reports";
import type { Language, Translation } from "../i18n";
import BottomSheet from "./BottomSheet";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

interface ReportDetailsSheetProps {
  report: ReportDto;
  language: Language;
  copy: Translation;
  onClose: () => void;
  onUpdated: (report: ReportDto) => void;
  onToast: (message: "vote-success" | "error" | "flag-success") => void;
}

function formatReportAge(
  createdAt: string,
  lastConfirmedAt: string | null,
  language: Language,
  fallback: string,
) {
  const timestamp = lastConfirmedAt ?? createdAt;
  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000),
  );
  if (!Number.isFinite(elapsedMinutes)) return fallback;
  const unit =
    elapsedMinutes < 60
      ? { value: -elapsedMinutes, unit: "minute" as const }
      : { value: -Math.floor(elapsedMinutes / 60), unit: "hour" as const };
  return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(
    unit.value,
    unit.unit,
  );
}

const severityColor: Record<ReportDto["severity"], string> = {
  caution: "#B45309",
  dangerous: "#B91C1C",
  blocked: "#0F283C",
};

function answerClass(selected: boolean) {
  return `min-h-[52px] rounded-[14px] px-2 py-1.5 text-[15.5px] font-bold leading-snug transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60 ${
    selected
      ? "border-2 border-[#0F283C] bg-[#FFF4D6] text-[#0F283C]"
      : "border border-[#8795A0] bg-white text-[#0F283C] hover:border-[#0F283C]"
  }`;
}

export default function ReportDetailsSheet({
  report,
  language,
  copy,
  onClose,
  onUpdated,
  onToast,
}: ReportDetailsSheetProps) {
  const [selectedVote, setSelectedVote] = useState<
    CastVoteInput["vote"] | null
  >(null);
  const [vehicle, setVehicle] = useState<CastVoteInput["vehicle"]>();
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const voteMutation = useMutation({
    mutationFn: (answer: CastVoteInput) => castReportVote(report.id, answer),
    onSuccess: (updatedReport, answer) => {
      onUpdated(updatedReport);
      setSelectedVote(answer.vote);
      setVehicle(answer.vehicle);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      // The message would cover the question about the vehicle, which already
      // shows that the passage was saved.
      if (answer.vote !== "passage" || answer.vehicle) onToast("vote-success");
    },
    onError: () => onToast("error"),
  });

  const flagMutation = useMutation({
    mutationFn: () => flagReport(report.id, { reason: "inaccurate" }),
    onSuccess: () => onToast("flag-success"),
    onError: () => onToast("error"),
  });

  const photoFullUrl = getPhotoFullUrl(report.photoUrl);
  const age = formatReportAge(
    report.createdAt,
    report.lastConfirmedAt,
    language,
    copy.recentReport,
  );

  return (
    <>
      <BottomSheet onClose={onClose} label={copy.type[report.type]}>
        <div className="flex flex-col gap-[18px] px-[18px] pb-[22px] pt-2">
          {/* Header: marker + type/severity/age + close */}
          <div className="flex items-center gap-3.5 -me-2.5">
            <img
              src={`${WEB_BASE_URL}assets/markers/${report.severity}-${report.type}.png`}
              alt=""
              aria-hidden="true"
              className="h-[60px] w-[60px] shrink-0 object-contain"
            />
            <div className="flex-1 min-w-0">
              <h2
                style={{ fontFamily: "var(--font-display)" }}
                className="text-[25px] font-extrabold leading-tight text-[#0F283C]"
              >
                {copy.type[report.type]}
              </h2>
              <p className="mt-0.5 text-[15px] leading-snug">
                <strong style={{ color: severityColor[report.severity] }}>
                  {copy.severityLabel[report.severity]}
                </strong>
                {" · "}
                {age}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-full text-[#0F283C] transition-colors hover:bg-[#0F283C]/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2"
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

          {/* Confidence */}
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-[15px] leading-snug">
              <span>{copy.confidence}</span>
              <span>
                <strong
                  style={{ fontFamily: "var(--font-display)" }}
                  className="text-[22px] font-extrabold leading-none"
                >
                  {report.confidence}%
                </strong>
                {" · "}
                {copy.statusLabel[report.status]}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#E3E7E9]">
              <div
                className="h-2.5 rounded-full bg-[#0F283C] transition-all"
                style={{ width: `${report.confidence}%` }}
              />
            </div>
            <p className="text-[14px] leading-relaxed text-[#4B5B68]">
              {copy.voteLabel.still_there}: {report.confirmationCount} ·{" "}
              {copy.voteLabel.cleared}: {report.clearedCount}.{" "}
              {copy.confidenceHelp}
            </p>
            {report.lastPassage && (
              <p className="text-[15px] font-medium leading-snug text-[#0F283C]">
                {copy.passageCount}: {report.passageCount} ·{" "}
                {copy.passageLatest.replace(
                  "{age}",
                  formatReportAge(
                    report.lastPassage.at,
                    null,
                    language,
                    copy.recentReport,
                  ),
                )}
                {report.lastPassage.vehicle &&
                  ` · ${copy.vehicleLabel[report.lastPassage.vehicle]}`}
              </p>
            )}
          </div>

          {/* Photo (if present) */}
          {photoFullUrl && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setEnlargedPhoto(photoFullUrl)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setEnlargedPhoto(photoFullUrl);
                }
              }}
              className="group relative cursor-pointer overflow-hidden rounded-[14px] border border-[#C9D1D6]"
            >
              <img
                src={photoFullUrl}
                alt={copy.photoProof}
                className="h-44 w-full object-cover transition duration-200 group-hover:scale-105"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition group-hover:opacity-100">
                <span className="rounded-lg bg-black/70 px-3 py-1.5 text-xs font-semibold text-white">
                  {copy.clickToEnlarge}
                </span>
              </div>
            </div>
          )}

          {/* Description (if present) */}
          {report.description && (
            <p className="rounded-[14px] border border-[#C9D1D6] px-3 py-2.5 text-[15px] leading-relaxed text-[#0F283C]">
              {report.description}
            </p>
          )}

          {/* Votes */}
          <div className="flex flex-col gap-2.5">
            <h3
              style={{ fontFamily: "var(--font-display)" }}
              className="text-[18px] font-bold leading-snug text-[#0F283C]"
            >
              {copy.votePrompt}
            </h3>

            <div className="grid grid-cols-2 gap-2.5">
              {CONFIRMATION_VOTES.map((vote) => (
                <button
                  key={vote}
                  type="button"
                  disabled={voteMutation.isPending}
                  onClick={() => voteMutation.mutate({ vote })}
                  aria-pressed={selectedVote === vote}
                  className={answerClass(selectedVote === vote)}
                >
                  {copy.voteLabel[vote]}
                </button>
              ))}
              <button
                type="button"
                disabled={voteMutation.isPending}
                onClick={() => voteMutation.mutate({ vote: "passage" })}
                aria-pressed={selectedVote === "passage"}
                className={`col-span-2 ${answerClass(selectedVote === "passage")}`}
              >
                {copy.passage}
              </button>
            </div>

            <div role="status">
              {selectedVote === "passage" && (
                <div
                  role="group"
                  aria-labelledby="passage-vehicle"
                  className="grid grid-cols-2 gap-2.5"
                >
                  <p
                    id="passage-vehicle"
                    className="col-span-2 text-[15px] leading-snug text-[#0F283C]"
                  >
                    {copy.passageVehiclePrompt}
                  </p>
                  {PASSAGE_VEHICLES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      disabled={voteMutation.isPending}
                      onClick={() =>
                        voteMutation.mutate({
                          vote: "passage",
                          vehicle: option,
                        })
                      }
                      aria-pressed={vehicle === option}
                      className={answerClass(vehicle === option)}
                    >
                      {copy.vehicleLabel[option]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={flagMutation.isPending}
              onClick={() => flagMutation.mutate()}
              className="min-h-11 w-full px-3 py-1.5 text-center text-[14px] font-medium text-[#4B5B68] underline underline-offset-2 transition-colors hover:text-[#0F283C] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              {flagMutation.isPending ? copy.flagging : copy.flagReport}
            </button>
          </div>
        </div>
      </BottomSheet>

      {enlargedPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.photoProof}
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setEnlargedPhoto(null)}
        >
          <div className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-[22px] bg-black">
            <button
              type="button"
              onClick={() => setEnlargedPhoto(null)}
              aria-label={copy.close}
              className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <img
              src={enlargedPhoto}
              alt={copy.photoProof}
              className="max-h-[85vh] w-auto object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
}
