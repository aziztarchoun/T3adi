// @vitest-environment jsdom
import type { CreateReportInput } from "@road-safety-map/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeviceBlockedError } from "../api/reports";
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
    const { sent } = await flushQueue(submitFn);

    expect(sent).toBe(1);
    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(submitFn).toHaveBeenCalledWith({ ...sampleReport, ageSeconds: 0 });
    expect(hasQueuedReports()).toBe(false);
  });

  it("keeps failed reports queued for a later retry", async () => {
    enqueueReport(sampleReport);

    const submitFn = vi.fn().mockRejectedValue(new Error("still offline"));
    const { sent } = await flushQueue(submitFn);

    expect(sent).toBe(0);
    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(hasQueuedReports()).toBe(true);
  });

  it("sends reports left over from an earlier visit on startup", async () => {
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);
    const onFlush = vi.fn();

    const stop = registerOnlineFlush(onFlush, submitFn);

    await vi.waitFor(() =>
      expect(onFlush).toHaveBeenCalledWith({ sent: 1, blocked: null }),
    );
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

    expect(await flushQueue(submitFn)).toMatchObject({ sent: 0 });
    expect(submitFn).not.toHaveBeenCalled();
    expect(hasQueuedReports()).toBe(false);
  });

  it("sends a report that an older app saved with a description", async () => {
    const saved = { ...sampleReport, description: "Deep", photoUrl: null };
    enqueueReport(saved);

    expect(
      await flushQueue(vi.fn().mockResolvedValue(undefined)),
    ).toMatchObject({ sent: 1 });
    expect(hasQueuedReports()).toBe(false);
  });

  it("drops a passable report saved by an older app", async () => {
    enqueueReport({ ...sampleReport, severity: "safe" as "caution" });
    enqueueReport(sampleReport);
    const submitFn = vi.fn().mockResolvedValue(undefined);

    expect(await flushQueue(submitFn)).toMatchObject({ sent: 1 });
    expect(submitFn).toHaveBeenCalledWith({ ...sampleReport, ageSeconds: 0 });
    expect(hasQueuedReports()).toBe(false);
  });

  it("drops reports refused because the device is blocked, and says so", async () => {
    enqueueReport(sampleReport);
    enqueueReport(sampleReport);
    const refusal = new DeviceBlockedError("2027-01-30T10:00:00.000Z");
    const submitFn = vi.fn().mockRejectedValue(refusal);
    const onFlush = vi.fn();

    const stop = registerOnlineFlush(onFlush, submitFn);

    await vi.waitFor(() =>
      expect(onFlush).toHaveBeenCalledWith({ sent: 0, blocked: refusal }),
    );
    expect(submitFn).toHaveBeenCalledTimes(2);
    expect(hasQueuedReports()).toBe(false);
    stop();
  });

  it("keeps a report that failed for another reason than the block", async () => {
    enqueueReport(sampleReport);
    enqueueReport({ ...sampleReport, type: "flooding" });
    const refusal = new DeviceBlockedError("2027-01-30T10:00:00.000Z");
    const submitFn = vi
      .fn()
      .mockRejectedValueOnce(refusal)
      .mockRejectedValueOnce(new Error("Too many write requests"))
      .mockResolvedValue(undefined);

    expect(await flushQueue(submitFn)).toEqual({ sent: 0, blocked: refusal });
    expect(hasQueuedReports()).toBe(true);

    expect(await flushQueue(submitFn)).toEqual({ sent: 1, blocked: null });
    expect(submitFn).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "flooding" }),
    );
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

    expect(await flushQueue(submitFn)).toMatchObject({ sent: 1 });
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
      expect(onFlush).toHaveBeenCalledWith({ sent: 1, blocked: null });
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
