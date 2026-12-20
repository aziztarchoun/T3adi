import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ConfirmationVote, ReportDto } from "@road-safety-map/shared";
import {
  castReportVote,
  flagReport,
  getPhotoFullUrl,
} from "../api/reports";
import type { Language, Translation } from "../i18n";
import BottomSheet from "./BottomSheet";

interface ReportDetailsSheetProps {
  report: ReportDto;
  language: Language;
  copy: Translation;
  onClose: () => void;
  onUpdated: (report: ReportDto) => void;
  onToast: (
    message: "vote-success" | "error" | "flag-success",
  ) => void;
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

export default function ReportDetailsSheet({
  report,
  language,
  copy,
  onClose,
  onUpdated,
  onToast,
}: ReportDetailsSheetProps) {
  const [selectedVote, setSelectedVote] = useState<ConfirmationVote | null>(
    null,
  );
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const voteMutation = useMutation({
    mutationFn: (vote: ConfirmationVote) => castReportVote(report.id, { vote }),
    onSuccess: (updatedReport, vote) => {
      onUpdated(updatedReport);
      setSelectedVote(vote);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      onToast("vote-success");
    },
    onError: () => onToast("error"),
  });

  const flagMutation = useMutation({
    mutationFn: () => flagReport(report.id, { reason: "inaccurate" }),
    onSuccess: () => onToast("flag-success"),
    onError: () => onToast("error"),
  });

  const photoFullUrl = getPhotoFullUrl(report.photoUrl);

  return (
    <>
      <BottomSheet onClose={onClose} label={copy.detailsType}>
        <div className="p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">{copy.detailsType}</p>
              <h2 className="text-lg font-medium text-slate-900">
                {copy.type[report.type]}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={copy.close}
              className="flex h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 px-2 text-sm text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <span aria-hidden="true" className="text-xl leading-none">
                ✕
              </span>
            </button>
          </div>

          <p className="mb-4 text-sm text-slate-700">
            {formatReportAge(
              report.createdAt,
              report.lastConfirmedAt,
              language,
              copy.recentReport,
            )}
          </p>

          {photoFullUrl && (
            <div className="mb-4">
              <p className="mb-1.5 text-xs font-semibold text-slate-500">
                {copy.photoProof}
              </p>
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
                className="group relative cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
              >
                <img
                  src={photoFullUrl}
                  alt={copy.photoProof}
                  className="h-44 w-full object-cover transition duration-200 group-hover:scale-105"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition group-hover:opacity-100">
                  <span className="rounded-lg bg-black/70 px-3 py-1.5 text-xs font-semibold text-white">
                    🔍 {copy.clickToEnlarge}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{copy.severity}</p>
              <span
                className={`mt-1.5 inline-block rounded-lg px-2.5 py-1 text-xs font-bold ${
                  report.severity === "blocked"
                    ? "bg-slate-900 text-white"
                    : report.severity === "dangerous"
                      ? "bg-red-600 text-white"
                      : report.severity === "caution"
                        ? "bg-amber-400 text-slate-950"
                        : "bg-emerald-600 text-white"
                }`}
              >
                {copy.severityLabel[report.severity]}
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{copy.confidence}</p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-900">
                  {report.confidence}%
                </span>
                <span
                  className={`text-xs font-medium ${
                    report.confidence >= 50
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  ({copy.statusLabel[report.status]})
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{copy.confirmations}</p>
              <p className="mt-1 font-semibold text-emerald-700">
                ✓ {report.confirmationCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{copy.disputes}</p>
              <p className="mt-1 font-semibold text-red-600">
                ✗ {report.disputeCount}
              </p>
            </div>
          </div>

          {report.description && (
            <p className="mb-4 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
              {report.description}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={voteMutation.isPending}
              onClick={() => voteMutation.mutate("confirm")}
              className={`report-vote-button report-vote-confirm ${selectedVote === "confirm" ? "is-selected" : ""}`}
            >
              {copy.stillThere}
            </button>
            <button
              type="button"
              disabled={voteMutation.isPending}
              onClick={() => voteMutation.mutate("resolved")}
              className={`report-vote-button report-vote-resolved ${selectedVote === "resolved" ? "is-selected" : ""}`}
            >
              {copy.clearNow}
            </button>
            <button
              type="button"
              disabled={voteMutation.isPending}
              onClick={() => voteMutation.mutate("dispute")}
              className={`report-vote-button report-vote-dispute ${selectedVote === "dispute" ? "is-selected" : ""}`}
            >
              {copy.dispute}
            </button>
          </div>
          <button
            type="button"
            disabled={flagMutation.isPending}
            onClick={() => flagMutation.mutate()}
            className="mt-3 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:cursor-wait disabled:opacity-60"
          >
            {flagMutation.isPending ? copy.flagging : copy.flagReport}
          </button>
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
          <div className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-black">
            <button
              type="button"
              onClick={() => setEnlargedPhoto(null)}
              aria-label={copy.close}
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-lg font-bold text-white hover:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              ✕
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
