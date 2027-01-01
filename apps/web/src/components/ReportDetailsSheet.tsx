import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ANSWER_RADIUS_METERS,
  CONFIRMATION_VOTES,
  PASSAGE_VEHICLES,
  type CastVoteInput,
  type ReportDto,
} from "@road-safety-map/shared";
import { castReportVote, flagReport, ReportEndedError } from "../api/reports";
import { metersBetween, type LatLng } from "../hooks/useUserLocation";
import type { Language, Translation } from "../i18n";
import { colon, formatConfidence, formatReportAge } from "../utils/format";
import { currentAnswer, rememberAnswer } from "../utils/myAnswers";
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
  /** Answers are only taken from people near the report. */
  userLocation: LatLng | null;
  onLocationRequest: () => void;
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
  userLocation,
  onLocationRequest,
  onClose,
  onUpdated,
  onFlagged,
  onToast,
  onError,
}: ReportDetailsSheetProps) {
  const [isChanging, setIsChanging] = useState(false);
  // Once cleared, the only news is that the hazard is back.
  const isCleared = report.status === "resolved";
  const answer = isCleared ? null : currentAnswer(report);
  const isNear =
    userLocation !== null &&
    metersBetween(userLocation, report) <= ANSWER_RADIUS_METERS;
  const queryClient = useQueryClient();

  const voteMutation = useMutation({
    mutationFn: async (given: Pick<CastVoteInput, "vote" | "vehicle">) => {
      if (!userLocation) throw new Error("No position");
      const { lat, lng } = userLocation;
      return castReportVote(report.id, { ...given, lat, lng });
    },
    onSuccess: (updatedReport, given) => {
      // The server ignores it if someone cleared the report in the meantime.
      if (updatedReport.status === "active") {
        rememberAnswer(updatedReport, given);
      }
      setIsChanging(false);
      onUpdated(updatedReport);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      // The message would cover the question about the vehicle, which already
      // shows that the passage was saved.
      if (given.vote !== "passage" || given.vehicle) onToast("vote-success");
    },
    onError: (error) => {
      if (error instanceof ReportEndedError) {
        void queryClient.invalidateQueries({ queryKey: ["reports"] });
      }
      onError(error);
    },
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

        {/* Answers */}
        <div className="flex flex-col gap-2.5">
          <div role="status" className="flex flex-col gap-2.5 empty:hidden">
            {answer && !isChanging && (
              <>
                <div className="flex min-h-[52px] items-center justify-between gap-3 rounded-[14px] border-2 border-[#0F283C] bg-[#FFF4D6] py-1 pe-1 ps-3.5">
                  <p className="py-1.5 text-[15.5px] leading-snug text-[#0F283C]">
                    {copy.myAnswer}
                    {colon(language)}
                    <strong>
                      {answer.vote === "passage"
                        ? copy.passage
                        : copy.voteLabel[answer.vote]}
                      {answer.vehicle &&
                        ` (${copy.vehicleLabel[answer.vehicle]})`}
                    </strong>
                  </p>
                  {isNear && (
                    <button
                      type="button"
                      onClick={() => setIsChanging(true)}
                      className="min-h-11 shrink-0 rounded-[10px] px-2.5 text-[15px] font-semibold text-[#0F283C] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
                    >
                      {copy.changeAnswer}
                    </button>
                  )}
                </div>
                {isNear && answer.vote === "passage" && !answer.vehicle && (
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
                    {PASSAGE_VEHICLES.map((vehicle) => (
                      <button
                        key={vehicle}
                        type="button"
                        disabled={voteMutation.isPending}
                        onClick={() =>
                          voteMutation.mutate({ vote: "passage", vehicle })
                        }
                        className={answerClass(false)}
                      >
                        {copy.vehicleLabel[vehicle]}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {(!answer || isChanging) && (
            <>
              <h3
                style={{ fontFamily: "var(--font-display)" }}
                className="text-[18px] font-bold leading-snug text-[#0F283C]"
              >
                {copy.votePrompt}
              </h3>
              {isNear ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {CONFIRMATION_VOTES.filter(
                    (vote) => !isCleared || vote === "still_there",
                  ).map((vote) => (
                    <button
                      key={vote}
                      type="button"
                      disabled={voteMutation.isPending}
                      onClick={() => voteMutation.mutate({ vote })}
                      aria-pressed={answer?.vote === vote}
                      className={`${isCleared ? "col-span-2 " : ""}${answerClass(answer?.vote === vote)}`}
                    >
                      {copy.voteLabel[vote]}
                    </button>
                  ))}
                  {!isCleared && (
                    <button
                      type="button"
                      disabled={voteMutation.isPending}
                      onClick={() => voteMutation.mutate({ vote: "passage" })}
                      aria-pressed={answer?.vote === "passage"}
                      className={`col-span-2 ${answerClass(answer?.vote === "passage")}`}
                    >
                      {copy.passage}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-[15px] leading-snug text-[#4B5B68]">
                  {userLocation ? copy.answerTooFar : copy.answerNeedsLocation}
                </p>
              )}
              {!userLocation && (
                <button
                  type="button"
                  onClick={onLocationRequest}
                  className={answerClass(false)}
                >
                  {copy.allowLocation}
                </button>
              )}
            </>
          )}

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
