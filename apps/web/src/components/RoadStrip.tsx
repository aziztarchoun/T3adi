import type { PlacedHazard } from "../utils/routeHazards";
import { signUrl } from "../utils/signs";

const SEVERITY_LAYER = { safe: 0, caution: 1, dangerous: 2, blocked: 3 };

const endpoint =
  "grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#0F283C] text-[12px] font-bold leading-none text-white";

/** The whole trip as a straight road, with each hazard where it comes up. */
export default function RoadStrip({ hazards }: { hazards: PlacedHazard[] }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 min-w-0 flex-1 items-center gap-1"
    >
      <span className={endpoint}>A</span>
      <span className="relative h-2 flex-1 rounded-full bg-[#0F283C]">
        {/* Yellow centre line, as on the logo's road. */}
        <span className="absolute inset-x-1.5 top-[3px] h-0.5 bg-[repeating-linear-gradient(90deg,#FBB615_0_8px,transparent_8px_14px)]" />
        {/* Kept inside the road, so a sign never covers A or B. */}
        <span className="absolute inset-x-3 inset-y-0">
          {hazards.map(({ report, share }) => (
            <img
              key={report.id}
              src={signUrl(report)}
              alt=""
              className="absolute top-1/2 h-7 w-7 max-w-none -translate-y-1/2"
              style={{
                insetInlineStart: `calc(${share * 100}% - 14px)`,
                // Where signs overlap, the most serious one stays visible.
                zIndex: SEVERITY_LAYER[report.severity],
              }}
            />
          ))}
        </span>
      </span>
      <span className={endpoint}>B</span>
    </span>
  );
}
