import { useEffect, useState } from "react";
import type { Translation } from "../i18n";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "t3adi-pwa-install-dismissed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    ("standalone" in window.navigator &&
      (window.navigator as { standalone?: boolean }).standalone === true)
  );
}

export default function InstallPrompt({ copy }: { copy: Translation }) {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isStandalone() || dismissed) return;
    const handler = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, [dismissed]);

  function handleInstall() {
    if (!prompt) return;
    void prompt.prompt();
    void prompt.userChoice.then(() => {
      setPrompt(null);
    });
  }

  function handleDismiss() {
    setDismissed(true);
    setPrompt(null);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }

  if (!prompt || dismissed) return null;

  return (
    <div
      role="banner"
      className="pointer-events-auto mx-auto flex w-full max-w-md items-center gap-3 rounded-[16px] bg-[#0F283C] px-4 py-3 shadow-[0_4px_20px_rgb(15_40_60/35%)]"
    >
      <div className="flex h-10 w-10 shrink-0 max-[379px]:hidden items-center justify-center rounded-[12px] bg-[#FBB615]">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#0F283C"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7Z" />
          <circle cx="12" cy="9" r="2.5" />
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-tight text-white">
          {copy.installApp}
        </p>
        <p className="mt-0.5 text-[13px] leading-snug text-white/80">
          {copy.installBannerText}
        </p>
      </div>

      <button
        type="button"
        onClick={handleInstall}
        className="min-h-11 shrink-0 rounded-[14px] bg-[#FBB615] px-3 text-[14px] font-bold text-[#0F283C] transition-colors hover:bg-[#E5A20A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBB615] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F283C]"
      >
        {copy.installAction}
      </button>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label={copy.close}
        className="-me-2 grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-white/80 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
