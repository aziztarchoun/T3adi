import {
  type CreateReportInput,
  MAX_REPORT_AGE_SECONDS,
  REPORT_SEVERITIES,
} from "@road-safety-map/shared";
import { DeviceBlockedError } from "../api/reports";

const QUEUE_KEY = "t3adi-offline-queue";

export interface QueuedReport {
  id: string;
  input: CreateReportInput;
  queuedAt: string;
}

function readQueue(): QueuedReport[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as QueuedReport[];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedReport[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore storage errors
  }
}

export function enqueueReport(input: CreateReportInput): void {
  const queue = readQueue();
  queue.push({
    id: crypto.randomUUID(),
    input,
    queuedAt: new Date().toISOString(),
  });
  writeQueue(queue);
}

export function hasQueuedReports(): boolean {
  return readQueue().length > 0;
}

export function clearQueue(): void {
  localStorage.removeItem(QUEUE_KEY);
}

export interface FlushResult {
  sent: number;
  /** Set when reports were refused, and dropped, because of a block. */
  blocked: DeviceBlockedError | null;
}

let activeFlush: Promise<FlushResult> | null = null;

/**
 * Send the queued reports.
 * Failed reports are left in the queue for retry. Calls made while a flush is
 * running share its result, so a report is never sent twice.
 */
export function flushQueue(
  submitFn: (input: CreateReportInput) => Promise<unknown>,
): Promise<FlushResult> {
  activeFlush ??= sendQueue(submitFn).finally(() => {
    activeFlush = null;
  });
  return activeFlush;
}

async function sendQueue(
  submitFn: (input: CreateReportInput) => Promise<unknown>,
): Promise<FlushResult> {
  const result: FlushResult = { sent: 0, blocked: null };
  for (const item of readQueue()) {
    const ageSeconds = Math.max(
      0,
      Math.round((Date.now() - new Date(item.queuedAt).getTime()) / 1_000),
    );
    // The server refuses a report past this age, or one saved by an older app
    // with the "passable" severity. Drop those instead of retrying forever.
    if (
      ageSeconds <= MAX_REPORT_AGE_SECONDS &&
      REPORT_SEVERITIES.includes(item.input.severity)
    ) {
      try {
        await submitFn({ ...item.input, ageSeconds });
        result.sent++;
      } catch (error) {
        // The block lasts weeks: drop it instead of retrying all that time.
        if (!(error instanceof DeviceBlockedError)) continue;
        result.blocked = error;
      }
    }
    // Read again: a report may have been added while this one was sent.
    writeQueue(readQueue().filter(({ id }) => id !== item.id));
  }
  return result;
}

/**
 * Send queued reports now, in case the app was closed while offline, and each
 * time the device reconnects. Call the returned function to stop.
 */
export function registerOnlineFlush(
  onFlush: (result: FlushResult) => void,
  submitFn: (input: CreateReportInput) => Promise<unknown>,
): () => void {
  let stopped = false;
  const handler = async () => {
    const result = await flushQueue(submitFn);
    if ((result.sent > 0 || result.blocked) && !stopped) onFlush(result);
  };

  window.addEventListener("online", handler);
  if (navigator.onLine) void handler();
  return () => {
    stopped = true;
    window.removeEventListener("online", handler);
  };
}
