import { useEffect, useState } from "react";
import {
  LANGUAGES,
  languageLabels,
  translations,
  type Language,
} from "../i18n";

export const GITHUB_REPO_URL = "https://github.com/aziztarchoun/T3adi";

const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onSelectTestLocation?: (loc: { lat: number; lng: number }) => void;
  onOpenModeration?: () => void;
}

const TEST_LOCATIONS = [
  { name: "Tunis (Centre-Ville)", lat: 36.8065, lng: 10.1815 },
  { name: "Ariana / Ennasr", lat: 36.8665, lng: 10.1647 },
  { name: "La Marsa", lat: 36.8782, lng: 10.3247 },
  { name: "Sousse", lat: 35.8256, lng: 10.6369 },
  { name: "Sfax", lat: 34.7406, lng: 10.7603 },
] as const;

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 opacity-50 rtl:rotate-180"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export default function Sidebar({
  open,
  onClose,
  language,
  onLanguageChange,
  onSelectTestLocation,
  onOpenModeration,
}: SidebarProps) {
  const [showAbout, setShowAbout] = useState(false);
  const copy = translations[language];

  useEffect(() => {
    if (!open && !showAbout) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showAbout) {
        setShowAbout(false);
      } else {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open, showAbout]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[1400] bg-black/30"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label={copy.menu}
        aria-hidden={!open}
        dir={language === "ar" ? "rtl" : "ltr"}
        className={`t3adi-sidebar fixed right-0 top-0 z-[1500] h-full w-80 transform overflow-y-auto text-[#F8F8F6] shadow-[0_0_28px_rgba(15,40,60,0.35)] transition-[transform,visibility] duration-200 ${
          open ? "visible translate-x-0" : "invisible translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="t3adi-sidebar-header flex items-center justify-between px-5 py-4">
          <img
            src={`${WEB_BASE_URL}assets/brand/logo-${language === "ar" ? "arabic" : "latin"}-on-dark.svg`}
            alt={copy.appName}
            className="h-8 object-contain"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="grid h-11 w-11 place-items-center rounded-[14px] text-[#FBB615] transition-colors hover:bg-[#FBB615]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBB615]"
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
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

        {/* Language picker */}
        <div className="border-b border-white/[0.12] px-5 py-4">
          <p
            style={{ fontFamily: "var(--font-display)" }}
            className="mb-3 text-[17px] font-bold text-white"
          >
            {copy.chooseLanguage}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onLanguageChange(lang)}
                className={`min-h-[44px] rounded-[12px] text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBB615] ${
                  language === lang
                    ? "bg-[#FBB615] text-[#0F283C]"
                    : "border border-white/40 text-white hover:border-white/70 hover:bg-white/10"
                }`}
              >
                {languageLabels[lang]}
              </button>
            ))}
          </div>
        </div>

        {/* Nav */}
        <nav aria-label={copy.menu}>
          <button
            type="button"
            onClick={() => setShowAbout(true)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-white/[0.12] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FBB615]"
          >
            {copy.about}
            <ChevronIcon />
          </button>

          <a
            href="#privacy"
            onClick={onClose}
            className="flex min-h-[52px] items-center justify-between border-b border-white/[0.12] px-5 text-[15px] font-semibold text-white no-underline transition-colors hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FBB615]"
          >
            {copy.privacy.title}
            <ChevronIcon />
          </a>

          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[52px] items-center justify-between border-b border-white/[0.12] px-5 text-[15px] font-semibold text-white no-underline transition-colors hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FBB615]"
          >
            {copy.github}
            <ChevronIcon />
          </a>

          <a
            href={`${GITHUB_REPO_URL}/issues/new`}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-[52px] items-center justify-between border-b border-white/[0.12] px-5 text-[15px] font-semibold text-white no-underline transition-colors hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FBB615]"
          >
            {copy.reportSiteIssue}
            <ChevronIcon />
          </a>

          <button
            type="button"
            onClick={() => {
              onOpenModeration?.();
              onClose();
            }}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-white/[0.12] px-5 text-[13px] text-white/50 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FBB615]"
          >
            🔒 {copy.moderation}
            <ChevronIcon />
          </button>
        </nav>

        {/* Test locations */}
        <div className="p-4 pt-3">
          <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-widest text-[#FBB615]/60">
            {copy.testLocations}
          </p>
          <div className="flex flex-col gap-0.5">
            {TEST_LOCATIONS.map((loc) => (
              <button
                key={loc.name}
                type="button"
                onClick={() => {
                  onSelectTestLocation?.(loc);
                  onClose();
                }}
                className="flex min-h-[42px] items-center rounded-[10px] px-3 py-1.5 text-start text-[13px] text-[#F8F8F6]/80 transition-colors hover:bg-white/10 hover:text-[#FBB615] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBB615]"
              >
                📍 {loc.name}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {showAbout && (
        <div
          role="presentation"
          className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowAbout(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={copy.about}
            className="max-h-[calc(100vh-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <h2 className="text-xl font-bold text-slate-900">{copy.about}</h2>
              <button
                type="button"
                onClick={() => setShowAbout(false)}
                aria-label={copy.close}
                className="flex h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 px-2 text-sm text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <span aria-hidden="true" className="text-xl leading-none">
                  ✕
                </span>
              </button>
            </div>
            <p className="mt-2 text-slate-700">{copy.aboutText}</p>
            <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
              {copy.communityNotice}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
