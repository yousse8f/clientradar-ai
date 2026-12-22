import { useEffect, useState } from "react";
type Company = {
  entity: string;
  region: string;
  name: string;
  website: string;
  source: string;
  observed: string;
  founded: number;
  verified?: boolean;
  description?: string;
  industry?: string;
  contacts?:
    | {
        address: string;
        role: string;
        source: string;
        status: string;
        checked: string;
      }[]
    | null;
  startup_evidence: boolean;
  active_jobs: number;
};
const regions: Record<string, string> = {
  US: "United States|الولايات المتحدة",
  UK: "United Kingdom|المملكة المتحدة",
  EU: "European Union|الاتحاد الأوروبي",
  Europe: "Other European countries|دول أوروبية أخرى",
  CA: "Canada|كندا",
  AU: "Australia|أستراليا",
  NZ: "New Zealand|نيوزيلندا",
};
type Result = {
  companies: Company[];
  coverage: { region: string; companies: number; countries: number }[];
  latest: { state: string; region: string } | null;
};
export function CompanyDirectory({
  api,
  t,
}: {
  api: (route: string) => Promise<Result>;
  t: (copy: string) => string;
}) {
  const [region, select] = useState("");
  const [data, show] = useState<Result>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    show(undefined);
    fail(false);
    api("discovery/companies" + (region ? "?region=" + region : ""))
      .then((result) => {
        if (active) show(result);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [api, region]);
  return (
    <section className="company-directory">
      <h2>{t("Company discovery|اكتشاف الشركات")}</h2>
      <p>
        {t(
          "Explore companies from Wikidata. A registry entry does not establish current hiring activity.|استكشف الشركات المسجلة في ويكي بيانات. لا يعني السجل وجود وظائف حالية.",
        )}
      </p>
      <label>
        {t("Region|المنطقة")}
        <select value={region} onChange={(event) => select(event.target.value)}>
          <option value="">{t("All regions|جميع المناطق")}</option>
          {Object.entries(regions).map(([code, label]) => (
            <option key={code} value={code}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
      {failed && (
        <p role="alert">
          {t(
            "Could not load company discovery.|تعذر تحميل نتائج اكتشاف الشركات.",
          )}
        </p>
      )}
      {!data && !failed && (
        <p role="status">{t("Loading companies…|جارٍ تحميل الشركات…")}</p>
      )}
      {data && (
        <>
          <dl className="directory-coverage">
            {data.coverage.map((item) => (
              <div key={item.region}>
                <dt>{t(regions[item.region] || item.region)}</dt>
                <dd>
                  {item.companies} {t("companies|شركة")} · {item.countries}{" "}
                  {t("countries|دول")}
                </dd>
              </div>
            ))}
          </dl>
          {data.latest?.state === "retry" && (
            <p role="status">
              {t(
                "The company source will be retried.|ستُعاد محاولة الاتصال بمصدر الشركات.",
              )}
            </p>
          )}
          {data.latest?.state === "failed" && (
            <p role="status">
              {t(
                "The last scheduled company scan failed.|تعذر إكمال آخر بحث مجدول عن الشركات.",
              )}
            </p>
          )}
          {data.companies.length === 0 && (
            <p>
              {t(
                "No companies have been collected for this region yet.|لم تُجمع شركات لهذه المنطقة بعد.",
              )}
            </p>
          )}
          <div className="researchCards">
            {data.companies.map((company) => (
              <section key={company.entity}>
                <span className="company-initial" aria-hidden="true">{company.name.slice(0, 2).toUpperCase()}</span>
                <div className="company-directory-details">
                <h3>
                  <a
                    dir="auto"
                    href={company.website}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {company.name}
                  </a>
                </h3>
                <p>
                  {t(regions[company.region] || company.region)} ·{" "}
                  {company.founded ? company.founded + " · " : ""}
                  {company.startup_evidence
                    ? t("Listed as startup by source|يصنفها المصدر كشركة ناشئة")
                    : t("Company|شركة")}
                </p>
                {company.verified && (
                  <p>
                    {t(
                      "Official careers source checked|تمت مراجعة مصدر التوظيف الرسمي",
                    )}
                  </p>
                )}
                {company.description && <p dir="auto">{company.description}</p>}
                {company.industry && <p dir="auto">{company.industry}</p>}
                {company.contacts?.map((contact) => (
                  <p key={contact.address}>
                    {t("Published recruitment address|عنوان توظيف منشور")} ·{" "}
                    <bdi>{contact.address}</bdi>{" "}
                    <a href={contact.source} target="_blank" rel="noreferrer">
                      {t("Evidence|الدليل")}
                    </a>
                  </p>
                ))}
                <p>
                  {company.active_jobs
                    ? company.active_jobs +
                      " " +
                      t(
                        "fresh listings in ClientRadar|وظائف حديثة في ClientRadar",
                      )
                    : t(
                        "No verified openings in ClientRadar|لا توجد وظائف مؤكدة في ClientRadar",
                      )}
                </p>
                <a href={company.source} target="_blank" rel="noreferrer">
                  {t("Source record|سجل المصدر")}
                </a>
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
