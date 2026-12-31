import type { Place } from "../api/search";
import type { Translation } from "../i18n";

interface PlaceCardProps {
  place: Place;
  copy: Translation;
  routeLoading: boolean;
  /** Set when a trip is waiting for its starting point. */
  waitingForStart: boolean;
  onDirections: () => void;
  onStartHere: () => void;
  onClose: () => void;
}

const primaryButton =
  "bg-[#FBB615] text-[#0F283C] hover:bg-[#E5A20A] focus-visible:ring-[#0F283C]";
const secondaryButton =
  "border border-[#C9D1D6] bg-white text-[#0F283C] hover:bg-[#F1F4F5] focus-visible:ring-[#0F283C]";

export default function PlaceCard({
  place,
  copy,
  routeLoading,
  waitingForStart,
  onDirections,
  onStartHere,
  onClose,
}: PlaceCardProps) {
  const actions = [
    {
      label: routeLoading ? copy.routeLoading : copy.directions,
      onClick: onDirections,
      primary: !waitingForStart,
    },
    {
      label: copy.startFromHere,
      onClick: onStartHere,
      primary: waitingForStart,
    },
  ];

  return (
    <section className="route-sheet" aria-label={place.name}>
      <div className="flex flex-col gap-[14px] px-[18px] pb-[max(1.375rem,env(safe-area-inset-bottom,0px))] pt-4">
        <div className="-me-2.5 flex items-start">
          <div className="min-w-0 flex-1">
            <h2
              dir="auto"
              style={{ fontFamily: "var(--font-display)" }}
              className="line-clamp-2 text-left text-[22px] rtl:text-right font-extrabold leading-tight text-[#0F283C]"
            >
              {place.name}
            </h2>
            {place.detail && (
              <p
                dir="auto"
                className="mt-[3px] truncate text-left text-[14.5px] rtl:text-right leading-snug text-[#4B5B68]"
              >
                {place.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0F283C] transition-colors hover:bg-[#0F283C]/5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#0F283C]"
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
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="flex gap-2.5">
          {actions.map(({ label, onClick, primary }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              disabled={routeLoading}
              className={`min-h-[52px] flex-1 rounded-[14px] px-3 text-[16px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 ${
                primary ? primaryButton : secondaryButton
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
