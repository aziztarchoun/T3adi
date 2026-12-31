import { useEffect, useRef } from "react";
import { CONTACT_EMAIL, GITHUB_REPO_URL, SHOW_TEST_LOCATIONS } from "../config";
import { translations, type Language } from "../i18n";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  language: Language;
  onSelectTestLocation: (loc: { lat: number; lng: number }) => void;
}

const TEST_LOCATIONS = [
  { name: "Tunis", lat: 36.8065, lng: 10.1815 },
  { name: "Ariana", lat: 36.8665, lng: 10.1647 },
  { name: "La Marsa", lat: 36.8782, lng: 10.3247 },
  { name: "Sousse", lat: 35.8256, lng: 10.6369 },
  { name: "Sfax", lat: 34.7406, lng: 10.7603 },
] as const;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-[#FBB615]";
const LINK = `flex min-h-[56px] items-center rounded-[14px] px-3 text-[20px] font-bold leading-snug text-white no-underline transition-colors hover:bg-white/10 ${FOCUS_RING}`;
const external = { target: "_blank", rel: "noreferrer" };

export default function Sidebar({
  open,
  onClose,
  language,
  onSelectTestLocation,
}: SidebarProps) {
  const copy = translations[language];
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const menuButton = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (menuButton instanceof HTMLElement) menuButton.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[1400] bg-[rgb(15_40_60/45%)]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Opens from the side of its button, which Arabic puts on the left. */}
      <aside
        aria-label={copy.menu}
        aria-hidden={!open}
        className={`fixed end-0 top-0 z-[1500] flex h-full w-[min(20rem,88vw)] flex-col overflow-y-auto rounded-s-[22px] bg-[#0F283C] pb-[max(1rem,env(safe-area-inset-bottom,0px))] text-white duration-200 ${
          open
            ? // Visible at once, or the close button couldn't take the focus.
              "visible translate-x-0 transition-transform"
            : "invisible translate-x-full transition-[transform,visibility] rtl:-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between pb-3 pe-3 ps-6 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
          <img
            src={`${import.meta.env.BASE_URL}assets/brand/logo-${language === "ar" ? "arabic" : "latin"}-on-dark.svg`}
            alt={copy.appName}
            className="h-9 object-contain"
          />
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className={`grid h-11 w-11 place-items-center rounded-[14px] text-white transition-colors hover:bg-white/10 ${FOCUS_RING}`}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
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
        <div
          aria-hidden="true"
          className="mx-6 h-[3px] shrink-0 bg-[repeating-linear-gradient(to_right,#FBB615_0_14px,transparent_14px_28px)]"
        />

        <nav
          aria-label={copy.menu}
          style={{ fontFamily: "var(--font-display)" }}
          className="px-3 pt-4"
        >
          <a href="#how" onClick={onClose} className={LINK}>
            {copy.how.title}
          </a>
          {CONTACT_EMAIL ? (
            <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>
              {copy.contact}
            </a>
          ) : (
            <a
              href={`${GITHUB_REPO_URL}/issues/new`}
              {...external}
              className={LINK}
            >
              {copy.reportSiteIssue}
            </a>
          )}
          <a href="#privacy" onClick={onClose} className={LINK}>
            {copy.privacy.title}
          </a>
        </nav>

        <div className="mt-auto px-3 pt-6">
          {SHOW_TEST_LOCATIONS && (
            <div className="mx-3 mb-4 rounded-[14px] border-[1.5px] border-dashed border-white/40 p-3">
              <p className="text-[14px]">{copy.testLocations}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {TEST_LOCATIONS.map((loc) => (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      onSelectTestLocation(loc);
                      onClose();
                    }}
                    className={`min-h-[44px] rounded-[12px] bg-white/10 px-3 text-[14px] font-semibold text-white transition-colors hover:bg-white/20 ${FOCUS_RING}`}
                  >
                    {loc.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <a
            href={GITHUB_REPO_URL}
            {...external}
            className={`flex min-h-[44px] items-center rounded-[14px] px-3 text-[14px] text-white/80 no-underline transition-colors hover:bg-white/10 ${FOCUS_RING}`}
          >
            {copy.sourceCode}
          </a>
        </div>
      </aside>
    </>
  );
}
