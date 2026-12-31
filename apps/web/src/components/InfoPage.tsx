import { useEffect, useRef, type ReactNode } from "react";
import {
  LANGUAGES,
  languageLabels,
  translations,
  type Language,
} from "../i18n";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-[3px]";
export const displayFont = { fontFamily: "var(--font-display)" };

export interface InfoPageProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  onClose: () => void;
}

/** A page of text that covers the map. */
export default function InfoPage({
  language,
  onLanguageChange,
  onClose,
  title,
  intro,
  children,
}: InfoPageProps & { title: string; intro: string; children: ReactNode }) {
  const copy = translations[language];
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => titleRef.current?.focus(), []);

  return (
    <main
      dir={language === "ar" ? "rtl" : "ltr"}
      className="app-shell fixed inset-0 z-[2000] overflow-y-auto"
    >
      <div className="mx-auto max-w-2xl px-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))] pt-[max(1rem,env(safe-area-inset-top,0px))]">
        <button
          type="button"
          onClick={onClose}
          className={`min-h-[44px] rounded-[14px] border-[1.5px] border-[#8795A0] bg-white px-4 text-[15px] font-semibold text-[#0F283C] ${FOCUS_RING}`}
        >
          {copy.backToMap}
        </button>

        <div
          role="group"
          aria-label={copy.chooseLanguage}
          className="mt-3 grid grid-cols-3 gap-2"
        >
          {LANGUAGES.map((option) => (
            <button
              key={option}
              type="button"
              lang={option}
              aria-pressed={language === option}
              onClick={() => onLanguageChange(option)}
              className={`min-h-[44px] rounded-[12px] text-[14px] font-semibold ${FOCUS_RING} ${
                language === option
                  ? "bg-[#0F283C] text-white"
                  : "border-[1.5px] border-[#8795A0] bg-white text-[#0F283C]"
              }`}
            >
              {languageLabels[option]}
            </button>
          ))}
        </div>

        <h1
          ref={titleRef}
          tabIndex={-1}
          style={displayFont}
          className="mt-6 text-[28px] font-extrabold leading-tight outline-none"
        >
          {title}
        </h1>
        <p className="mt-2 text-[16px] leading-relaxed">{intro}</p>

        {children}
      </div>
    </main>
  );
}
