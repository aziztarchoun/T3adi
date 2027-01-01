import {
  type CastVoteInput,
  type ReportDto,
  SAME_ANSWER_SECONDS,
} from "@road-safety-map/shared";

// Only on this phone: the server never tells who answered what.
const ANSWERS_KEY = "t3adi-my-answers";

type Answer = Pick<CastVoteInput, "vote" | "vehicle">;

interface MyAnswer extends Answer {
  at: number;
  /** When someone had last vouched for the report. */
  vouchedAt: string | null;
}

function readAnswers(): Record<string, MyAnswer> {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(ANSWERS_KEY) ?? "null",
    );
    return saved && typeof saved === "object"
      ? (saved as Record<string, MyAnswer>)
      : {};
  } catch {
    return {};
  }
}

const isRecent = ({ at }: MyAnswer, now: number) =>
  Math.abs(now - at) < SAME_ANSWER_SECONDS * 1000;

/** Remembers an answer. `report` is the report as it is after it. */
export function rememberAnswer(
  report: ReportDto,
  { vote, vehicle }: Answer,
  now = Date.now(),
): void {
  // The server keeps the time and vehicle of an answer that is repeated.
  const earlier = currentAnswer(report, now);
  const repeated = earlier?.vote === vote ? earlier : null;
  const answers = Object.fromEntries(
    Object.entries(readAnswers()).filter(([, answer]) => isRecent(answer, now)),
  );
  answers[report.id] = {
    vote,
    vehicle: vehicle ?? repeated?.vehicle,
    at: repeated?.at ?? now,
    vouchedAt: report.lastConfirmedAt,
  };
  try {
    localStorage.setItem(ANSWERS_KEY, JSON.stringify(answers));
  } catch {
    // ignore storage errors
  }
}

/**
 * This person's answer, while giving it again would change nothing. The server
 * decides in the same way (saveAnswer in apps/api/src/services/reports.ts).
 */
export function currentAnswer(
  report: ReportDto,
  now = Date.now(),
): MyAnswer | null {
  const answer = readAnswers()[report.id];
  if (!answer || !isRecent(answer, now)) return null;
  const wasContradicted =
    answer.vote === "still_there"
      ? report.status === "resolved" || report.confidence === "contested"
      : report.status === "active" &&
        report.lastConfirmedAt !== answer.vouchedAt;
  return wasContradicted ? null : answer;
}
