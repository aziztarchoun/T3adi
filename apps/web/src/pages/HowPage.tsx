import type { ReactNode } from "react";
import HazardIcon from "../components/HazardIcon";
import InfoPage, {
  displayFont,
  type InfoPageProps,
} from "../components/InfoPage";
import { translations } from "../i18n";

const LEVELS = ["confirmed", "unconfirmed", "contested"] as const;
const HAZARDS = [
  "flooding",
  "blocked",
  "accident_obstacle",
  "other",
  "pothole",
] as const;
// Checked in December 2026 against the UK, Australian and French travel advice.
const EMERGENCY_NUMBERS = ["197", "193", "190", "198"] as const;

function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 style={displayFont} className="text-[20px] font-bold leading-snug">
        {title}
      </h2>
      <div className="mt-1 text-[16px] leading-relaxed text-[#4B5B68]">
        {children}
      </div>
    </section>
  );
}

export default function HowPage(props: InfoPageProps) {
  const copy = translations[props.language];
  const { how } = copy;

  return (
    <InfoPage {...props} title={how.title} intro={how.intro}>
      <div className="mt-6 flex gap-4">
        {/* A road that leads to the emergency numbers. */}
        <div
          aria-hidden="true"
          className="flex w-6 shrink-0 justify-center rounded-t-full bg-[#0F283C] pt-5"
        >
          <div className="w-[3px] bg-[repeating-linear-gradient(to_bottom,#FBB615_0_14px,transparent_14px_28px)]" />
        </div>

        <div className="min-w-0 flex-1 space-y-7 pb-7">
          <Point title={how.driversTitle}>{how.driversText}</Point>
          <Point title={how.emptyTitle}>{how.emptyText}</Point>

          <Point title={how.confidenceTitle}>
            <dl className="mt-2 space-y-2.5">
              {LEVELS.map((level) => (
                <div key={level}>
                  <dt className="font-bold text-[#0F283C]">
                    {copy.confidenceLevel[level]}
                  </dt>
                  <dd>{how.confidenceText[level]}</dd>
                </div>
              ))}
            </dl>
          </Point>

          <Point title={how.expiryTitle}>
            <p>{how.expiryText}</p>
            <dl className="mt-2">
              {HAZARDS.map((type) => (
                <div
                  key={type}
                  className="flex items-center gap-3 border-b border-[#C9D1D6] py-2 text-[#0F283C] last:border-b-0"
                >
                  <HazardIcon type={type} size={22} />
                  <dt className="min-w-0 flex-1">{copy.type[type]}</dt>
                  <dd className="shrink-0 font-bold">{how.expiry[type]}</dd>
                </div>
              ))}
            </dl>
          </Point>
        </div>
      </div>

      <section className="rounded-b-[22px] rounded-se-[22px] bg-[#0F283C] p-4 text-white">
        <h2 style={displayFont} className="text-[22px] font-bold leading-snug">
          {how.emergencyTitle}
        </h2>
        <p className="mt-0.5 text-[15px] leading-relaxed">
          {how.emergencyText}
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-2">
          {EMERGENCY_NUMBERS.map((number) => {
            const [service, detail] = how.emergency[number];
            return (
              <li key={number}>
                <a
                  href={`tel:${number}`}
                  className="flex h-full flex-col rounded-[14px] bg-[#FBB615] px-3 py-2.5 leading-snug text-[#0F283C] no-underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#FBB615] focus-visible:ring-offset-[3px] focus-visible:ring-offset-[#0F283C]"
                >
                  <span
                    style={displayFont}
                    className="text-[30px] font-extrabold leading-none"
                  >
                    {number}
                  </span>
                  <span className="mt-1 text-[15px] font-bold">{service}</span>
                  <span className="text-[14px]">{detail}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </InfoPage>
  );
}
