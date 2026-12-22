import { useState } from "react";
const personal = {
  fullName: "Full name|الاسم الكامل",
  experience: "Experience level|مستوى الخبرة",
  markets: "Preferred markets|الأسواق",
  links: "Portfolio links|روابط الأعمال",
  github: "GitHub|جيت هب",
  interests: "Professional interests|الاهتمامات",
  title: "Professional title|المسمى الوظيفي",
  specialization: "Specialization|التخصص",
  years: "Years of experience|سنوات الخبرة",
  proficiency: "Skills and levels|المهارات ومستوى الإتقان",
  languagesCode: "Programming languages|لغات البرمجة",
  frameworks: "Frameworks|أطر العمل",
  databases: "Databases|قواعد البيانات",
  cloud: "Cloud platforms|المنصات السحابية",
  ai: "AI technologies|تقنيات الذكاء الاصطناعي",
  mobile: "Mobile|تطبيقات الهاتف",
  backend: "Backend|الخوادم",
  frontend: "Frontend|الواجهات",
  devops: "DevOps|عمليات التشغيل",
  apis: "API integrations|تكامل الواجهات",
  automation: "Automation|الأتمتة",
  languages: "Spoken languages|اللغات",
  country: "Country|الدولة",
  industries: "Preferred industries|المجالات المفضلة",
  salary: "Salary and currency|الراتب والعملة",
  freelance: "Freelance preferences|تفضيلات العمل الحر",
};
const profileGroups = [
  ["Professional background|الخلفية المهنية", ["fullName", "title", "specialization", "experience", "years", "country", "languages", "links", "github", "interests"]],
  ["Technical skills|المهارات التقنية", ["proficiency", "languagesCode", "frameworks", "databases", "cloud", "ai", "mobile", "backend", "frontend", "devops", "apis", "automation"]],
  ["Work preferences|تفضيلات العمل", ["markets", "industries", "salary", "freelance"]],
] as const;
const project = {
  name: "Project name|اسم المشروع",
  description: "Description|الوصف",
  technologies: "Technologies used|التقنيات",
  responsibilities: "Your responsibilities|مسؤولياتك",
  problems: "Problems solved|المشكلات التي حللتها",
  complexity: "Complexity|الصعوبة",
  screenshots: "Screenshot URL|رابط لقطة الشاشة",
  website: "Website URL|رابط الموقع",
  github: "GitHub URL|رابط جيت هب",
  deployment: "Deployment URL|رابط النشر",
  achievements: "Measurable results|النتائج القابلة للقياس",
  completion: "Completion date|تاريخ الإنجاز",
  industry: "Industry|المجال",
  evidence: "Evidence of your work|أدلة خبرتك",
};
export function Professional({
  ar,
  initial,
  portfolio,
  api,
  reload,
  edge,
}: any) {
  const [info, set] = useState<any>({ versions: [], work: [], ...initial }),
    [note, message] = useState(""),
    [busy, wait] = useState(false);
  const t = (v: string) => v.split("|")[ar ? 1 : 0];
  const patch = (data: any) => {
    set({ ...info, evidenceConfirmed: false, ...data });
    message(t("Unsaved changes|تغييرات غير محفوظة"));
  };
  const change = (group: string, i: number, delta: any) =>
    patch({
      [group]: info[group].map((x: any, n: number) =>
        n === i ? { ...x, ...delta } : x,
      ),
    });
  const remove = (group: string, i: number) =>
    patch({ [group]: info[group].filter((_: any, n: number) => i !== n) });
  async function run(fn: () => Promise<void>) {
    wait(true);
    message("");
    try {
      await fn();
    } catch (e) {
      message(String(e));
    } finally {
      wait(false);
    }
  }
  const [review, reviewed] = useState<any>(null);
  function analyze(text: string, purpose: string, index: number) {
    if (edge) return null;
    return (
      <>
        <button
          type="button"
          disabled={!text.trim()}
          onClick={() =>
            run(async () => {
              reviewed(null);
              const result = await api("professional/review", {
                text,
                purpose,
              });
              reviewed({ ...result, index, text });
            })
          }
        >
          {t(
            "Send first 7,500 characters to selected AI for review|إرسال أول ٧٥٠٠ حرف إلى مزود الذكاء المختار للمراجعة",
          )}
        </button>
        {review?.index === index && review.text === text && (
          <section>
            <h3>
              {t(
                "Review suggestions before adding skills|راجع الاقتراحات قبل إضافة المهارات",
              )}
            </h3>
            <p>
              {review.skills.join(", ") ||
                t("No supported skills found|لم يتم العثور على مهارات مدعومة")}
            </p>
            {review.evidence.map((v: string, n: number) => (
              <p key={n}>{v}</p>
            ))}
          </section>
        )}
      </>
    );
  }
  function fields(
    labels: Record<string, string>,
    record: any,
    update: (d: any) => void,
  ) {
    return (
      <div className="fields">
        {Object.entries(labels).map(([k, v]) => (
          <label key={k}>
            {t(v)}
            <input
              name={k}
              type={
                k === "years"
                  ? "number"
                  : k === "completion"
                    ? "date"
                    : [
                          "screenshots",
                          "website",
                          "github",
                          "deployment",
                        ].includes(k)
                      ? "url"
                      : "text"
              }
              required={k === "name"}
              min={k === "years" ? 0 : undefined}
              max={k === "years" ? 90 : undefined}
              value={record[k] ?? ""}
              onChange={(e) =>
                update({
                  [k]:
                    k === "years" || k === "completion"
                      ? e.target.value || null
                      : e.target.value,
                })
              }
            />
          </label>
        ))}
      </div>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await api("details", info);
          await reload();
          message("");
        });
      }}
    >
      <fieldset disabled={busy}>
        {portfolio ? (
          <>
            <h2>{t("Project evidence|أدلة المشاريع")}</h2>
            <p>
              {t(
                "Add your responsibilities and evidence for project credit. Review suggested technologies before saving.|أضف مسؤولياتك وأدلة عملك لاحتساب المشروع. راجع التقنيات المقترحة قبل الحفظ.",
              )}
            </p>
            {info.work.map((w: any, i: number) => (
              <section key={i}>
                {fields(project, w, (d) => change("work", i, d))}
                <button
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const skills = await api("capabilities", w);
                      change("work", i, {
                        technologies: [
                          ...new Set([
                            ...String(w.technologies || "")
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                            ...skills,
                          ]),
                        ].join(", "),
                      });
                    })
                  }
                >
                  {t(
                    "Suggest technologies from description|اقتراح تقنيات من الوصف",
                  )}
                </button>
                {analyze(
                  [
                    w.description,
                    w.responsibilities,
                    w.problems,
                    w.achievements,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                  "portfolio",
                  i,
                )}
                <button type="button" onClick={() => remove("work", i)}>
                  {t("Remove project|حذف المشروع")}
                </button>
              </section>
            ))}
            <button
              type="button"
              onClick={() => patch({ work: [...info.work, {}] })}
            >
              {t("Add project|إضافة مشروع")}
            </button>
          </>
        ) : (
          <>
            <h2>{t("Matching preferences|تفضيلات المطابقة")}</h2>
            {edge ? profileGroups.map(([title, keys], index) => <details className="professional-group" key={title} open={index === 0}>
              <summary>{t(title)}</summary>
              {fields(Object.fromEntries(keys.map((key) => [key, personal[key]])), info, patch)}
            </details>) : fields(personal, info, patch)}
            <label>
              {t("Can work remotely|إمكانية العمل عن بعد")}
              <select
                name="remote"
                value={info.remote || ""}
                onChange={(e) => patch({ remote: e.target.value })}
              >
                <option value="">—</option>
                <option value="yes">{t("Yes|نعم")}</option>
                <option value="no">{t("No|لا")}</option>
              </select>
            </label>
            <div className="row">
              {["employment", "contract", "freelance"].map((k, i) => {
                const chosen = (info.employment || "")
                  .split(",")
                  .filter(Boolean);
                return (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(k)}
                      onChange={(e) =>
                        patch({
                          employment: (e.target.checked
                            ? [...chosen, k]
                            : chosen.filter((v: string) => v !== k)
                          ).join(","),
                        })
                      }
                    />
                    {t(
                      ["Employment|وظيفة", "Contract|عقد", "Freelance|عمل حر"][
                        i
                      ],
                    )}
                  </label>
                );
              })}
            </div>
            <h2>{t("CV versions|نسخ السيرة الذاتية")}</h2>
            <p>
              {t(
                "Review extracted text and skills. Only the active version contributes skills. Original files are discarded.|راجع النص والمهارات المستخرجة. تستخدم مهارات النسخة النشطة فقط. لا يتم حفظ الملف الأصلي.",
              )}
            </p>
            <input
              aria-label="CV"
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f)
                  void run(async () => {
                    if (f.size > 3000000) throw Error("3 MB");
                    const v = await api("cv", f);
                    patch({
                      versions: [
                        ...info.versions,
                        { ...v, name: f.name, active: false },
                      ],
                    });
                  });
              }}
            />
            {info.versions.map((v: any, i: number) => (
              <section key={i}>
                {fields(
                  {
                    name: "Version|النسخة",
                    skills: "Confirm skills|تأكيد المهارات",
                  },
                  v,
                  (d) => change("versions", i, d),
                )}
                {Object.keys(v.sections || {}).length > 0 && (
                  <details>
                    <summary>
                      {t("Review detected sections|مراجعة الأقسام المكتشفة")}
                    </summary>
                    {Object.keys(v.sections).map((k) => (
                      <label key={k}>
                        {t(
                          (
                            {
                              experience: "Experience|الخبرة",
                              projects: "Projects|المشاريع",
                              education: "Education|التعليم",
                              certifications: "Certifications|الشهادات",
                              languages: "Languages|اللغات",
                              specialization: "Specialization|التخصص",
                              seniority: "Seniority|المستوى الوظيفي",
                              skills: "Skills|المهارات",
                            } as Record<string, string>
                          )[k] || k,
                        )}
                        <textarea
                          value={v.sections[k]}
                          onChange={(e) =>
                            change("versions", i, {
                              sections: { ...v.sections, [k]: e.target.value },
                            })
                          }
                        />
                      </label>
                    ))}
                  </details>
                )}
                {analyze(v.text, "cv", i)}
                <textarea
                  aria-label={t("Extracted text|النص المستخرج")}
                  value={v.text}
                  onChange={(e) =>
                    change("versions", i, { text: e.target.value })
                  }
                />
                <label>
                  <input
                    type="checkbox"
                    checked={v.active}
                    onChange={(e) =>
                      patch({
                        versions: info.versions.map((x: any, n: number) => ({
                          ...x,
                          active: n === i && e.target.checked,
                        })),
                      })
                    }
                  />
                  {t("Active CV|السيرة النشطة")}
                </label>
                <button type="button" onClick={() => remove("versions", i)}>
                  {t("Remove version|حذف النسخة")}
                </button>
              </section>
            ))}
          </>
        )}
        {edge && (
          <label>
            <input
              type="checkbox"
              checked={info.evidenceConfirmed === true}
              onChange={(event) => patch({ evidenceConfirmed: event.target.checked })}
            />
            {t("I confirm my professional title and documented project evidence for matching.|أؤكد مسماي المهني وأدلة مشاريعي لاستخدامها في المطابقة.")}
          </label>
        )}
        <button className="primary">
          {t("Save and rescore|حفظ وإعادة التقييم")}
        </button>
        {note && <p aria-live="polite">{note}</p>}
      </fieldset>
    </form>
  );
}
