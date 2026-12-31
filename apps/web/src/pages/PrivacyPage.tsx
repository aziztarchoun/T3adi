import InfoPage, {
  displayFont,
  FOCUS_RING,
  type InfoPageProps,
} from "../components/InfoPage";
import { GITHUB_REPO_URL } from "../config";
import { translations } from "../i18n";

/** Every statement here describes the code. Change both together. */
export default function PrivacyPage(props: InfoPageProps) {
  const { privacy } = translations[props.language];

  return (
    <InfoPage {...props} title={privacy.title} intro={privacy.intro}>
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
    </InfoPage>
  );
}
