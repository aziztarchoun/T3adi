// @vitest-environment jsdom
import type { CreateReportInput } from "@road-safety-map/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearQueue,
  enqueueReport,
  flushQueue,
  hasQueuedReports,
  registerOnlineFlush,
} from "./offlineQueue";

const sampleReport: CreateReportInput = {
  lat: 36.8,
  lng: 10.1,
  type: "pothole",
  severity: "caution",
};

afterEach(() => {
  vi.useRealTimers();
  clearQueue();
  vi.restoreAllMocks();
});

describe("offline report queue", () => {
  it("queues a report and flushes it successfully", async () => {
    enqueueReport(sampleReport);
    expect(hasQueuedReports()).toBe(true);

    const submitFn = vi.fn().mockResolvedValue(undefined);
    const sent = await flushQueue(submitFn);

    expect(sent).toBe(1);
    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(submitFn).toHaveBeenCalledWith({ ...sampleReport, ageSeconds: 0 });
    expect(hasQueuedReports()).toBe(false);
  });

  it("keeps failed reports queued for a later retry", async () => {
    enqueueReport(sampleReport);

    const submitFn = vi.fn().mockRejectedValue(new Error("still offline"));
    const sent = await flushQueue(submitFn);

    expect(sent).toBe(0);
    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(hasQueuedReports()).toBe(true);
  });

  it("sends reports left over from an earlier visit on startup", async () => {
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);
    const onFlush = vi.fn();

    const stop = registerOnlineFlush(onFlush, submitFn);

    await vi.waitFor(() => expect(onFlush).toHaveBeenCalledWith(1));
    expect(hasQueuedReports()).toBe(false);
    stop();
  });

  it("sends how long ago a saved report was made", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    enqueueReport(sampleReport);
    vi.setSystemTime(Date.now() + 5 * 60 * 60 * 1_000);
    const submitFn = vi.fn().mockResolvedValue(undefined);

    await flushQueue(submitFn);

    expect(submitFn).toHaveBeenCalledWith({
      ...sampleReport,
      ageSeconds: 5 * 60 * 60,
    });
  });

  it("drops a report too old to be shown", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    enqueueReport(sampleReport);
    vi.setSystemTime(Date.now() + 91 * 24 * 60 * 60 * 1_000);
    const submitFn = vi.fn();

    expect(await flushQueue(submitFn)).toBe(0);
    expect(submitFn).not.toHaveBeenCalled();
    expect(hasQueuedReports()).toBe(false);
  });

  it("sends a report that an older app saved with a description", async () => {
    const saved = { ...sampleReport, description: "Deep", photoUrl: null };
    enqueueReport(saved);

    expect(await flushQueue(vi.fn().mockResolvedValue(undefined))).toBe(1);
    expect(hasQueuedReports()).toBe(false);
  });

  it("drops a passable report saved by an older app", async () => {
    enqueueReport({ ...sampleReport, severity: "safe" as "caution" });
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);

    expect(await flushQueue(submitFn)).toBe(1);
    expect(submitFn).toHaveBeenCalledWith({ ...sampleReport, ageSeconds: 0 });
    expect(hasQueuedReports()).toBe(false);
  });

  it("sends each report once when two flushes overlap", async () => {
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);

    await Promise.all([flushQueue(submitFn), flushQueue(submitFn)]);

    expect(submitFn).toHaveBeenCalledTimes(1);
  });

  it("keeps a report added while another is being sent", async () => {
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockImplementationOnce(async () => {
      enqueueReport(sampleReport);
    });

    expect(await flushQueue(submitFn)).toBe(1);
    expect(hasQueuedReports()).toBe(true);
  });

  it("flushes queued reports when the browser comes back online", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);
    const onFlush = vi.fn();

    const stop = registerOnlineFlush(onFlush, submitFn);
    expect(submitFn).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("online"));

    await vi.waitFor(() => {
      expect(onFlush).toHaveBeenCalledWith(1);
    });
    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(hasQueuedReports()).toBe(false);

    stop();
    enqueueReport(sampleReport);
    window.dispatchEvent(new Event("online"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(submitFn).toHaveBeenCalledTimes(1);
  });
});
