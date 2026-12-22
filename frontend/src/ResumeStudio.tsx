import { useEffect, useState } from "react";
import { downloadResume, printResume } from "./resumeExport";
import { extract } from "./cv";
type Claim = { id: string; kind: string; evidence: string };
type Version = {
  id: string;
  title: string;
  facts: Claim[];
  assessment: {
    known: boolean;
    required: string[];
    covered: string[];
    missing: string[];
  };
  created: string;
  approved?: string;
  current: boolean;
};
type Studio = {
  job: { title: string; url: string; requirements: string };
  versions: Version[];
};
type Props = {
  opportunity: number;
  api: (route: string, body?: any) => Promise<any>;
  ar: boolean;
  t: (copy: string) => string;
  onActivity?: (kind: "resume" | "approval") => void;
};

export function ResumeStudio({ opportunity, api, ar, t, onActivity }: Props) {
  const path = "resumes/" + opportunity;
  const [open, toggle] = useState(false);
  const [data, show] = useState<Studio>();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [chosen, choose] = useState<string[]>([]);
  const [current, select] = useState("");
  const [status, message] = useState("");
  const [busy, wait] = useState(false);
  async function load() {
    const [next, confirmed] = await Promise.all([api(path), api("cv/claims")]);
    show(next);
    setClaims(confirmed);
  }
  async function run(fn: () => Promise<void>) {
    wait(true);
    message("");
    try {
      await fn();
    } catch {
      message(
        t(
          "Could not complete the resume action. Check your confirmed claims and try again.|تعذر تنفيذ إجراء السيرة. راجع المعلومات المؤكدة وحاول مجددًا.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (open) void run(load);
  }, [open, opportunity]);
  const version =
    data?.versions.find((item) => item.id === current) || data?.versions[0];
  const lines = version?.facts.map((fact) => fact.evidence.trim()) || [];
  return (
    <details onToggle={(event) => toggle(event.currentTarget.open)}>
      <summary>{t("Resume Studio|استوديو السيرة الذاتية")}</summary>
      <fieldset disabled={busy}>
        {data?.job.requirements && (
          <details>
            <summary>
              {t("Listing requirements and description|متطلبات الوظيفة ووصفها")}
            </summary>
            <p dir="auto">{data.job.requirements}</p>
          </details>
        )}
        <p>
          {t(
            "Choose confirmed facts in the order you want them to appear. Each edit creates a new version.|اختر المعلومات المؤكدة بالترتيب المطلوب. ينشئ كل تعديل نسخة جديدة.",
          )}
        </p>
        <button
          type="button"
          onClick={() => {
            if (
              !window.confirm(
                t(
                  "Share selected workspace excerpts with Workers AI to rank resume facts?|مشاركة مقتطفات مختارة مع Workers AI لترتيب معلومات السيرة؟",
                ),
              )
            )
              return;
            void run(async () => {
              const result = await api(path, {
                action: "suggest",
                consent: true,
              });
              choose(result.claims);
              message(
                t(
                  "Review the suggested selection before creating a version.|راجع الاختيارات المقترحة قبل إنشاء نسخة.",
                ),
              );
            });
          }}
        >
          {t("Suggest relevant confirmed facts|اقتراح معلومات مؤكدة ذات صلة")}
        </button>
        {claims.map((claim) => (
          <label key={claim.id} dir="auto">
            <input
              type="checkbox"
              checked={chosen.includes(claim.id)}
              onChange={(event) =>
                choose(
                  event.target.checked
                    ? [...chosen, claim.id]
                    : chosen.filter((id) => id !== claim.id),
                )
              }
            />
            {claim.evidence}
          </label>
        ))}
        <button
          disabled={!chosen.length || chosen.length > 40}
          type="button"
          onClick={() =>
            void run(async () => {
              const made = await api(path, {
                action: "create",
                claims: chosen,
              });
              await load();
              select(made.id);
              onActivity?.("resume");
            })
          }
        >
          {t(
            "Create version from selected facts|إنشاء نسخة من المعلومات المختارة",
          )}
        </button>
        {version && (
          <>
            <label>
              {t("Version history|سجل النسخ")}
              <select
                value={version.id}
                onChange={(event) => select(event.target.value)}
              >
                {data?.versions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {new Date(item.created).toLocaleString(ar ? "ar" : "en")} ·{" "}
                    {item.approved ? t("Approved|معتمدة") : t("Draft|مسودة")}
                  </option>
                ))}
              </select>
            </label>
            <h4>{t("Attachment preview|معاينة المرفق")}</h4>
            <div>
              {lines.map((line, index) => (
                <p key={index} dir="auto">
                  {line}
                </p>
              ))}
            </div>
            <p>
              {version.assessment.known
                ? t(
                    "Recognized mandatory terms covered|تغطية المصطلحات الإلزامية المعروفة",
                  ) +
                  " · " +
                  version.assessment.covered.length +
                  "/" +
                  version.assessment.required.length
                : t(
                    "Coverage unavailable because no mandatory terms were recognized.|التغطية غير متاحة لعدم التعرف على مصطلحات إلزامية.",
                  )}
            </p>
            {version.assessment.missing.length > 0 && (
              <p>
                {t("Missing from this selection|غير موجودة في هذه النسخة")} ·{" "}
                {version.assessment.missing.join(", ")}
              </p>
            )}
            {!version.current && (
              <p role="status">
                {t(
                  "A confirmed claim was removed. Create a new version before exporting.|أُزيلت معلومة مؤكدة. أنشئ نسخة جديدة قبل التصدير.",
                )}
              </p>
            )}
            {!version.approved && version.current && (
              <button
                type="button"
                onClick={() =>
                  void run(async () => {
                    await api(path, { action: "approve", id: version.id });
                    onActivity?.("approval");
                    await load();
                    message(t("Version approved.|تم اعتماد النسخة."));
                  })
                }
              >
                {t("Approve reviewed version|اعتماد النسخة المراجعة")}
              </button>
            )}
            {version.approved && version.current && (
              <div className="row">
                <button
                  type="button"
                  onClick={() => void run(() => downloadResume(lines, ar))}
                >
                  {t("Download DOCX|تنزيل DOCX")}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printResume(lines, ar, () =>
                      message(
                        t("Print preview was blocked.|حُظرت معاينة الطباعة."),
                      ),
                    )
                  }
                >
                  {t("Print or save as PDF|طباعة أو حفظ PDF")}
                </button>
                <label>
                  {t("Verify saved PDF|التحقق من PDF محفوظ")}
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      void run(async () => {
                        const content = await extract(file);
                        const norm = (text: string) =>
                          text.normalize("NFC").replace(/\s+/g, " ").trim();
                        if (norm(content.text) !== norm(lines.join(" ")))
                          throw Error("content");
                        message(
                          t(
                            "PDF text matches approved facts.|نص PDF يطابق المعلومات المعتمدة.",
                          ),
                        );
                      });
                    }}
                  />
                </label>
              </div>
            )}
          </>
        )}
      </fieldset>
      <p role="status">{status}</p>
    </details>
  );
}
