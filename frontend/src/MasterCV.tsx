import { useEffect, useState } from "react";
import { downloadResume, printResume } from "./resumeExport";
import { extract } from "./cv";
import { skills } from "../../edge/src/match";

type Revision = { id: string; filename: string; document: string };
type Claim = { id: string; revision: string; evidence: string; kind: string };
type Props = {
  api: (path: string, body?: any) => Promise<any>;
  t: (copy: string) => string;
  ar: boolean;
};

const kinds = {
  employment: "Employment|العمل",
  education: "Education|التعليم",
  certification: "Certification|الشهادات",
  project: "Project|مشروع",
  skill: "Skill|مهارة",
  freelance: "Freelance work|عمل مستقل",
  responsibility: "Responsibility|مسؤولية",
  achievement: "Achievement|إنجاز",
  language: "Language|لغة",
  eligibility: "Work eligibility|أهلية العمل",
  preference: "Professional preference|تفضيل مهني",
};

export function MasterCV({ api, t, ar }: Props) {
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [active, select] = useState("");
  const [chosen, choose] = useState<string[]>([]);
  const [message, notify] = useState("");
  const [busy, pending] = useState(false);
  const [requirements, setRequirements] = useState("");
  const [suggestions, propose] = useState<
    { start: number; length: number; text: string; kind: keyof typeof kinds }[]
  >([]);
  const revision = revisions.find((item) => item.id === active) || revisions[0];

  async function refresh() {
    const [docs, confirmed] = await Promise.all([
      api("cv/revisions"),
      api("cv/claims"),
    ]);
    setRevisions(docs);
    setClaims(confirmed);
  }
  useEffect(() => {
    void refresh().catch(() =>
      notify(t("Could not load CV history.|تعذر تحميل سجل السير الذاتية.")),
    );
  }, [ar]);
  async function run(action: () => Promise<void>, success: string) {
    pending(true);
    notify("");
    try {
      await action();
      notify(t(success));
    } catch {
      notify(
        t(
          "Could not complete this action. Check the input and try again.|تعذر إكمال الإجراء. تحقق من الإدخال وأعد المحاولة.",
        ),
      );
    } finally {
      pending(false);
    }
  }
  const lines: { text: string; start: number; length: number }[] = [];
  let offset = 1;
  for (const text of revision?.document.split("\n") ?? []) {
    const length = Array.from(text).length;
    if (text.trim() && length <= 1000)
      lines.push({ text, start: offset, length });
    offset += length + 1;
  }
  const selected = claims.filter(
    (claim) => chosen.includes(claim.id) && claim.revision === revision?.id,
  );
  const exported = selected.map((item) => item.evidence.trim());
  const terms = skills(requirements);
  const evidencedTerms = skills(exported.join("\n"));
  const missingTerms = terms.filter((term) => !evidencedTerms.includes(term));

  return (
    <section>
      <h2>
        {t(
          "Master CV and confirmed claims|السيرة الذاتية الأساسية والمعلومات المؤكدة",
        )}
      </h2>
      <fieldset disabled={busy}>
        <label>
          {t(
            "Save a master revision (PDF, DOCX or TXT)|حفظ نسخة أساسية (PDF أو DOCX أو TXT)",
          )}
          <input
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              void run(async () => {
                const parsed = await extract(file);
                const saved = await api("cv/revisions", {
                  filename: file.name,
                  text: parsed.text,
                });
                await refresh();
                select(saved.id);
                choose([]);
                input.value = "";
              }, "Master revision saved.|تم حفظ النسخة الأساسية.");
            }}
          />
        </label>
        {revision && (
          <>
            <label>
              {t("Master revision|النسخة الأساسية")}
              <select
                value={revision.id}
                onChange={(event) => {
                  select(event.target.value);
                  choose([]);
                  propose([]);
                }}
              >
                {revisions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.filename}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                if (
                  !window.confirm(
                    t(
                      "Allow Workers AI to classify excerpts from this CV? Review every suggestion before confirming.|السماح لـ Workers AI بتصنيف مقتطفات من هذه السيرة؟ راجع كل اقتراح قبل تأكيده.",
                    ),
                  )
                )
                  return;
                void run(
                  async () =>
                    propose(
                      await api("cv/suggest", {
                        revision: revision.id,
                        consent: true,
                      }),
                    ),
                  "Review each suggested claim.|راجع كل معلومة مقترحة.",
                );
              }}
            >
              {t(
                "Suggest claims using AI|اقتراح معلومات باستخدام الذكاء الاصطناعي",
              )}
            </button>
            {suggestions.map((suggestion, index) => (
              <div key={index} className="row">
                <span dir="auto">{suggestion.text}</span>
                <button
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      await api("cv/claims", {
                        revision: revision.id,
                        start: suggestion.start,
                        length: suggestion.length,
                        kind: suggestion.kind,
                      });
                      await refresh();
                      propose(suggestions.filter((_, i) => i !== index));
                    }, "Claim confirmed.|تم تأكيد المعلومة.")
                  }
                >
                  {t("Confirm|تأكيد")} · {t(kinds[suggestion.kind])}
                </button>
              </div>
            ))}
            {lines.length > 0 && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const values = new FormData(event.currentTarget);
                  const line = lines[Number(values.get("line"))];
                  if (!line) return;
                  void run(async () => {
                    await api("cv/claims", {
                      revision: revision.id,
                      start: line.start,
                      length: line.length,
                      kind: values.get("kind"),
                    });
                    await refresh();
                  }, "Claim confirmed.|تم تأكيد المعلومة.");
                }}
              >
                <label>
                  {t("Evidence from this CV|الدليل من هذه السيرة الذاتية")}
                  <select name="line">
                    {lines.map((line, index) => (
                      <option key={line.start} value={index}>
                        {line.text}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Claim type|نوع المعلومة")}
                  <select name="kind">
                    {Object.entries(kinds).map(([key, label]) => (
                      <option key={key} value={key}>
                        {t(label)}
                      </option>
                    ))}
                  </select>
                </label>
                <button>{t("Confirm this claim|تأكيد هذه المعلومة")}</button>
              </form>
            )}
            <h3>
              {t(
                "Select confirmed claims for a resume|اختر المعلومات المؤكدة لإعداد سيرة ذاتية",
              )}
            </h3>
            {claims
              .filter((item) => item.revision === revision.id)
              .map((claim) => (
                <div key={claim.id} className="row">
                  <label>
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
                    <span dir="auto">{claim.evidence}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      void run(async () => {
                        await api("cv/revoke", { id: claim.id });
                        choose(chosen.filter((id) => id !== claim.id));
                        await refresh();
                      }, "Confirmation removed.|تم إلغاء التأكيد.")
                    }
                  >
                    {t("Remove confirmation|إلغاء التأكيد")}
                  </button>
                </div>
              ))}
            <button
              type="button"
              disabled={!selected.length}
              onClick={() =>
                void run(
                  () => downloadResume(exported, ar),
                  "DOCX downloaded. Text extraction verified.|تم تنزيل DOCX والتحقق من استخراج النص.",
                )
              }
            >
              {t(
                "Download reviewed selection as DOCX|تنزيل المعلومات المختارة بصيغة DOCX",
              )}
            </button>
            <label>
              {t(
                "Paste the job's required skills for a keyword check|ألصق المهارات المطلوبة لفحص الكلمات",
              )}
              <textarea
                dir="auto"
                maxLength={4000}
                value={requirements}
                onChange={(event) => setRequirements(event.target.value)}
              />
            </label>
            {terms.length > 0 && exported.length > 0 ? (
              <p>
                {t("Recognized terms present|المصطلحات المعروفة الموجودة")} ·{" "}
                {terms.length - missingTerms.length}/{terms.length}
                {missingTerms.length > 0 && (
                  <>
                    {" "}
                    · {t("Missing|غير موجودة")} · {missingTerms.join(", ")}
                  </>
                )}
              </p>
            ) : (
              <p>
                {t(
                  "Select claims and enter recognizable requirements to check coverage.|اختر المعلومات وأدخل متطلبات معروفة لفحص التغطية.",
                )}
              </p>
            )}
            <button
              type="button"
              disabled={!selected.length}
              onClick={() =>
                printResume(exported, ar, () =>
                  notify(
                    t("Print preview was blocked.|حظر المتصفح معاينة الطباعة."),
                  ),
                )
              }
            >
              {t(
                "Print selection or save as PDF|طباعة المعلومات المختارة أو حفظها بصيغة PDF",
              )}
            </button>
            <label>
              {t("Verify text in a saved PDF|التحقق من النص في ملف PDF محفوظ")}
              <input
                type="file"
                accept=".pdf"
                disabled={!selected.length}
                onChange={(event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  if (!file || !/\.pdf$/i.test(file.name)) return;
                  const normalize = (text: string) =>
                    text.normalize("NFC").replace(/\s+/g, " ").trim();
                  void run(async () => {
                    const parsed = await extract(file);
                    if (
                      normalize(parsed.text) !== normalize(exported.join(" "))
                    )
                      throw Error("pdf text");
                    input.value = "";
                  }, "PDF text matches the reviewed selection.|نص ملف PDF يطابق المعلومات التي راجعتها.");
                }}
              />
            </label>
          </>
        )}
      </fieldset>
      <p role="status">{message}</p>
    </section>
  );
}
