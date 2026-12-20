import { useEffect } from "react";
import type { Translation } from "../i18n";

interface LocationPromptProps {
  copy: Translation;
  requesting: boolean;
  onAllow: () => void;
  onUseTunis: () => void;
  onClose: () => void;
}

export default function LocationPrompt({
  copy,
  requesting,
  onAllow,
  onUseTunis,
  onClose,
}: LocationPromptProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[1700] flex items-center justify-center bg-[#0F283C]/45 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-prompt-title"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="location-prompt-title"
              className="text-xl font-bold text-slate-900"
            >
              {copy.locationPromptTitle}
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-700">
              {copy.locationPromptBody}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onAllow}
            disabled={requesting}
            className="min-h-12 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:cursor-wait disabled:opacity-70"
          >
            {requesting ? copy.locationRequesting : copy.allowLocation}
          </button>
          <button
            type="button"
            onClick={onUseTunis}
            disabled={requesting}
            className="min-h-12 rounded-xl border border-slate-300 bg-slate-50 px-4 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            {copy.useTunisTest}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={requesting}
            className="min-h-11 rounded-xl bg-slate-200 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 disabled:opacity-60"
          >
            {copy.continueWithoutLocation}
          </button>
        </div>
      </div>
    </div>
  );
}
