import type { ReportSeverity } from "@road-safety-map/shared";

/**
 * Sound and vibration for driving alerts. Browsers only allow sound
 * after a tap, so `unlock` has to be called from the start button.
 */
export function createDriveSound() {
  let context: AudioContext | null = null;
  let muted = false;

  function beep(count: number) {
    if (!context || muted) return;
    // iOS suspends audio after a call or when the app was in the background.
    void context.resume();
    for (let index = 0; index < count; index += 1) {
      const start = context.currentTime + index * 0.28;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.6, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.22);
    }
  }

  return {
    unlock() {
      try {
        context ??= new AudioContext();
        void context.resume();
      } catch {
        // No audio on this device; the banner and vibration still work.
      }
    },
    warn(severity: ReportSeverity) {
      const isSerious = severity === "dangerous" || severity === "blocked";
      beep(isSerious ? 3 : 2);
      navigator.vibrate?.(
        isSerious ? [300, 120, 300, 120, 300] : [250, 120, 250],
      );
    },
    setMuted(next: boolean) {
      muted = next;
    },
    stop() {
      void context?.close();
      context = null;
    },
  };
}

export type DriveSound = ReturnType<typeof createDriveSound>;
