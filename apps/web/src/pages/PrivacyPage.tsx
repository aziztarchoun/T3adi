import { useEffect, useRef } from "react";
import { GITHUB_REPO_URL } from "../components/Sidebar";
import {
  LANGUAGES,
  languageLabels,
  translations,
  type Language,
} from "../i18n";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C] focus-visible:ring-offset-[3px]";
const displayFont = { fontFamily: "var(--font-display)" };

interface PrivacyPageProps {
  language: Language;
  onLanguageChange: (language: Language) => void;
  onClose: () => void;
}

/** Every statement here describes the code. Change both together. */
export default function PrivacyPage({
  language,
  onLanguageChange,
  onClose,
}: PrivacyPageProps) {
  const copy = translations[language];
  const { privacy } = copy;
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
          {privacy.backToMap}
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
          {privacy.title}
        </h1>
        <p className="mt-2 text-[16px] leading-relaxed">{privacy.intro}</p>

        {privacy.sections.map((section) => (
          <section key={section.title} className="mt-7">
            <h2 style={displayFont} className="text-[20px] font-bold">
              {section.title}
            </h2>
            {"intro" in section && (
              <p className="mt-1 text-[15px] leading-relaxed text-[#4B5B68]">
                {section.intro}
              </p>
            )}
            <dl className="mt-2 divide-y divide-[#C9D1D6] border-y border-[#C9D1D6]">
              {section.items.map(([term, text]) => (
                <div key={term} className="py-2.5 text-[15px] leading-relaxed">
                  <dt className="font-bold">{term}</dt>
                  <dd className="text-[#4B5B68]">{text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}

        <section className="mt-7">
          <h2 style={displayFont} className="text-[20px] font-bold">
            {privacy.contactTitle}
          </h2>
          <p className="mt-1 text-[15px] leading-relaxed text-[#4B5B68]">
            {privacy.contactText}
          </p>
          <p className="mt-3 rounded-[14px] bg-[#FFF4D6] p-3 text-[15px] font-semibold leading-relaxed">
            {privacy.contactWarning}
          </p>
          <a
            href={`${GITHUB_REPO_URL}/issues`}
            target="_blank"
            rel="noreferrer"
            className={`mt-3 flex min-h-[52px] items-center justify-center rounded-[14px] bg-[#FBB615] px-4 text-center text-[16px] font-bold text-[#0F283C] no-underline ${FOCUS_RING}`}
          >
            {privacy.contactAction}
          </a>
        </section>
      </div>
    </main>
  );
}
