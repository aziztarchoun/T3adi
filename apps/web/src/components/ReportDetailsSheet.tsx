import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  CONFIRMATION_VOTES,
  PASSAGE_VEHICLES,
  type CastVoteInput,
  type ReportDto,
} from "@road-safety-map/shared";
import { castReportVote, flagReport } from "../api/reports";
import type { Language, Translation } from "../i18n";
import { colon, formatConfidence, formatReportAge } from "../utils/format";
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
  onFlagged: () => void;
  onToast: (message: "vote-success" | "flag-success") => void;
  onError: (error: Error) => void;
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
  onFlagged,
  onToast,
  onError,
}: ReportDetailsSheetProps) {
  const [selectedVote, setSelectedVote] = useState<
    CastVoteInput["vote"] | null
  >(null);
  const [vehicle, setVehicle] = useState<CastVoteInput["vehicle"]>();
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
    onError,
  });

  const flagMutation = useMutation({
    mutationFn: () => flagReport(report.id, { reason: "inaccurate" }),
    onSuccess: () => {
      // It may have hidden the report, which the answer doesn't say.
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      onFlagged();
      onToast("flag-success");
    },
    onError,
  });

  const clearedAge =
    report.clearedAt &&
    formatReportAge(
      { createdAt: report.clearedAt, lastConfirmedAt: null },
      language,
    );

  return (
    <BottomSheet onClose={onClose} label={copy.type[report.type]}>
      <div className="flex flex-col gap-[18px] px-[18px] pb-[22px] pt-2">
        {/* Header: marker + type/severity/age + close */}
        <div className="flex items-center gap-3.5 -me-2.5">
          <img
            src={`${WEB_BASE_URL}assets/markers/${report.severity}-${report.type}.png`}
            alt=""
            aria-hidden="true"
            className={`h-[60px] w-[60px] shrink-0 object-contain ${report.status === "resolved" ? "opacity-45" : ""}`}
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
        <div className="flex flex-col gap-1.5">
          <p
            style={{ fontFamily: "var(--font-display)" }}
            className="text-[19px] font-bold leading-snug text-[#0F283C]"
          >
            {report.status === "active"
              ? formatConfidence(report, language, copy)
              : [copy.statusLabel[report.status], clearedAge]
                  .filter(Boolean)
                  .join("\u00a0· ")}
          </p>
          {report.status === "resolved" && (
            <p className="text-[15px] leading-snug text-[#4B5B68]">
              {copy.clearedHelp}
            </p>
          )}
          {report.status === "active" && (
            <p className="text-[15px] leading-snug text-[#4B5B68]">
              {copy.confidenceReason[report.confidence].replace(
                "{count}",
                String(report.confirmationCount),
              )}
            </p>
          )}
          {report.lastPassage && (
            <p className="text-[15px] font-medium leading-snug text-[#0F283C]">
              {copy.passageCount}
              {colon(language)}
              {report.passageCount}&nbsp;·{" "}
              {copy.passageLatest.replace(
                "{age}",
                formatReportAge(
                  { createdAt: report.lastPassage.at, lastConfirmedAt: null },
                  language,
                ) ?? "",
              )}
              {report.lastPassage.vehicle &&
                `\u00a0· ${copy.vehicleLabel[report.lastPassage.vehicle]}`}
            </p>
          )}
        </div>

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
  );
}
