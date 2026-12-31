import { useEffect, useRef, useState } from "react";
import {
  LANGUAGES,
  languageLabels,
  languageAbbr,
  type Language,
} from "../i18n";

interface MapHeaderProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  onMenuOpen: () => void;
  logoSrc?: string;
  disclaimer: string;
  menuLabel: string;
  languageLabel: string;
  appName: string;
}

export default function MapHeader({
  language,
  onLanguageChange,
  onMenuOpen,
  logoSrc,
  disclaimer,
  menuLabel,
  languageLabel,
  appName,
}: MapHeaderProps) {
  const [languageMenuOpen, setLanguageMenuOpen] = useState(false);
  const languageMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!languageMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!languageMenuRef.current?.contains(event.target as Node)) {
        setLanguageMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLanguageMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [languageMenuOpen]);

  return (
    <header
      dir={language === "ar" ? "rtl" : "ltr"}
      aria-label={`${appName}. ${disclaimer}`}
      // The language menu opens over the search bar (1400).
      className={`brand-header pointer-events-none fixed inset-x-0 top-0 h-16 bg-[#0F283C] shadow-[0_2px_12px_rgba(15,40,60,0.24)] md:h-[4.5rem] ${
        languageMenuOpen ? "z-[1450]" : "z-[1200]"
      }`}
    >
      <div className="flex h-full w-full items-center gap-4 px-4 md:px-6">
        <div className="flex min-w-0 max-w-[calc(100%-148px)] items-center gap-3">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={appName}
              className="h-9 w-auto max-w-[9rem] shrink-0 object-contain md:h-11 md:max-w-[12rem]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-9 w-9 shrink-0 rounded-xl border border-slate-300 bg-slate-100"
            />
          )}
          {/* Phones have no room for it here. The legend shows it there. */}
          <div className="hidden min-w-0 md:block">
            <p className="header-brand-subtitle truncate text-[11px] leading-tight opacity-80">
              {disclaimer}
            </p>
          </div>
        </div>

        <div className="pointer-events-auto ms-auto flex items-center">
          <div ref={languageMenuRef} className="relative">
            <button
              type="button"
              aria-label={languageLabel}
              aria-haspopup="menu"
              aria-expanded={languageMenuOpen}
              onClick={() => setLanguageMenuOpen((open) => !open)}
              className="flex h-11 w-11 items-center justify-center text-sm font-bold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#FBB615] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F283C]"
            >
              {languageAbbr[language]}
            </button>
            {languageMenuOpen && (
              <div
                role="menu"
                aria-label={languageLabel}
                className="absolute end-0 top-[calc(100%+0.5rem)] min-w-36 overflow-hidden rounded-xl border border-[#0F283C]/15 bg-[#F8F8F6] p-1 shadow-[0_12px_30px_rgba(15,40,60,0.22)]"
              >
                {LANGUAGES.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="menuitemradio"
                    aria-checked={language === option}
                    onClick={() => {
                      onLanguageChange(option);
                      setLanguageMenuOpen(false);
                    }}
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F283C] ${
                      language === option
                        ? "bg-[#0F283C] font-bold text-[#FBB615]"
                        : "text-[#0F283C] hover:bg-[#0F283C]/10"
                    }`}
                  >
                    <span>{languageLabels[option]}</span>
                    {language === option && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onMenuOpen}
            aria-label={menuLabel}
            className="flex h-11 w-11 items-center justify-center text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#FBB615] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F283C]"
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
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
