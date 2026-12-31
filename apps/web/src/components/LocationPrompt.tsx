import { useEffect } from "react";
import type { Translation } from "../i18n";

interface LocationPromptProps {
  copy: Translation;
  requesting: boolean;
  onAllow: () => void;
  onClose: () => void;
}

export default function LocationPrompt({
  copy,
  requesting,
  onAllow,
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
    <>
      <div
        className="bottom-sheet-backdrop fixed inset-0 z-[1699] bg-[rgb(15_40_60/45%)]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-prompt-title"
        className="bottom-sheet-panel fixed inset-x-0 bottom-0 z-[1700] mx-auto max-w-[500px] rounded-t-[22px] bg-white px-5 pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] pt-3 shadow-[0_-4px_20px_rgb(15_40_60/18%)]"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-5 h-1 w-10 rounded-full bg-[#C9D1D6]"
        />

        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#FFF4D6]">
          <svg
            aria-hidden="true"
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#0F283C"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7Z" />
            <circle cx="12" cy="9" r="2.5" />
          </svg>
        </div>

        <h2
          id="location-prompt-title"
          style={{ fontFamily: "var(--font-display)" }}
          className="mb-2 text-[26px] font-extrabold leading-tight text-[#0F283C]"
        >
          {copy.locationPromptTitle}
        </h2>

        <p className="mb-6 text-[15px] leading-relaxed text-[#4B5B68]">
          {copy.locationPromptBody}
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onAllow}
            disabled={requesting}
            className="min-h-[52px] rounded-[14px] bg-[#FBB615] px-4 text-[16px] font-bold text-[#0F283C] transition-colors hover:bg-[#E5A20A] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-[3px] disabled:cursor-wait disabled:opacity-70"
          >
            {requesting ? copy.locationRequesting : copy.allowLocation}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={requesting}
            className="min-h-[52px] rounded-[14px] border border-[#C9D1D6] bg-white text-[15px] font-semibold text-[#4B5B68] transition-colors hover:bg-[#F1F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F283C] disabled:opacity-60"
          >
            {copy.continueWithoutLocation}
          </button>
        </div>
      </div>
    </>
  );
}
