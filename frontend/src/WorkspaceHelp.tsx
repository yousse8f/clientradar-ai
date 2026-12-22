import { useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type Browser = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
type Props = {
  api: (route: string, body?: unknown) => Promise<any>;
  ar: boolean;
  t: (copy: string) => string;
  go: (page: number, query?: string) => void;
  supportEmail?: string;
};

export function WorkspaceHelp({ api, ar, t, go, supportEmail }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const voice = useRef<Recognition | null>(null);
  const [query, type] = useState("");
  const [answer, show] = useState("");
  const [listening, listen] = useState(false);
  const [busy, wait] = useState(false);
  const [useAI, consent] = useState(false);
  const [topic, chooseTopic] = useState("help");
  const [records, setRecords] = useState<
    { page: number; label: string; query: string }[]
  >([]);
  const [history, remember] = useState<{ question: string; answer: string }[]>(
    [],
  );
  const browser = window as Browser;
  const engine = browser.SpeechRecognition || browser.webkitSpeechRecognition;
  const locale = ar ? "ar" : "en";
  useEffect(() => () => voice.current?.abort(), []);
  async function ask(question: string) {
    wait(true);
    setRecords([]);
    try {
      if (useAI) {
        try {
          const result = await api("assistant", {
            question,
            language: locale,
            topic,
            consent: true,
            history,
          });
          if (typeof result.answer !== "string") throw Error("answer");
          show(result.answer);
          setRecords(Array.isArray(result.records) ? result.records : []);
          remember([...history, { question, answer: result.answer }].slice(-3));
        } catch (error) {
          show(
            error instanceof Error && error.message === "429"
              ? t(
                  "The AI quota is exhausted. You can still use workspace help.|استُنفدت حصة الذكاء الاصطناعي. ما زالت المساعدة متاحة.",
                )
              : t(
                  "AI is unavailable. You can still use workspace help.|الذكاء الاصطناعي غير متاح. ما زالت المساعدة متاحة.",
                ),
          );
        }
        return;
      }
      if (/\b(cv|resume|profile|portfolio)\b|سيرة|ملف|مشاريع/i.test(question)) {
        const profile = await api("profile");
        show(
          profile.evidenceConfirmed && profile.title
            ? t("Confirmed professional title|المسمى المهني المؤكد") +
                " · " +
                profile.title
            : t(
                "Add your title and project responsibilities with evidence, then confirm them in CV & assessment.|أضف مسماك ومسؤولياتك في المشاريع مع أدلتها، ثم أكدها في السيرة والتقييم.",
              ),
        );
      } else if (
        /\b(match|matches|score|job|jobs|opportunit\w*)\b|مطابق|وظيف|فرص|درج/i.test(
          question,
        )
      ) {
        const matches = await api("list?view=jobs&state=Candidate");
        show(
          matches.length
            ? matches
                .slice(0, 3)
                .map(
                  (item: any) => item.title + " · " + item.fit.score + "/100",
                )
                .join("\n") +
                "\n" +
                t(
                  "Open Jobs & contracts to review the evidence and eligibility.|افتح الوظائف والعقود لمراجعة الأدلة والأهلية.",
                )
            : t(
                "There are no confirmed matches on the current scoring revision. Check your confirmed evidence and the Review list.|لا توجد مطابقات مؤكدة في إصدار التقييم الحالي. راجع أدلتك وقائمة المراجعة.",
              ),
        );
      } else {
        show(
          t(
            "Ask about your profile or matching. Use the links below for account settings and troubleshooting.|اسأل عن ملفك أو المطابقة. استخدم الروابط أدناه للإعدادات والمساعدة.",
          ),
        );
      }
    } catch {
      show(
        t(
          "Could not read workspace data. Please try again.|تعذر قراءة بيانات مساحة العمل. حاول مجددًا.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  function microphone() {
    if (!engine) return;
    if (voice.current) {
      voice.current.abort();
      return;
    }
    const recognition = new engine();
    recognition.lang = locale;
    recognition.onresult = (event) =>
      type(event.results[0]?.[0]?.transcript || "");
    recognition.onerror = () =>
      show(
        t(
          "Voice input unavailable. You can type instead.|الإدخال الصوتي غير متاح. يمكنك الكتابة.",
        ),
      );
    recognition.onend = () => {
      voice.current = null;
      listen(false);
    };
    try {
      recognition.start();
      voice.current = recognition;
      listen(true);
    } catch {
      recognition.onerror();
    }
  }
  function openPage(page: number) {
    dialog.current?.close();
    go(page);
  }
  return (
    <>
      <button
        ref={opener}
        type="button"
        className="workspace-help"
        onClick={() => dialog.current?.showModal()}
      >
        {t("Workspace help|مساعدة مساحة العمل")}
      </button>
      <dialog
        ref={dialog}
        className="studio popup"
        aria-labelledby="workspace-help-title"
        onClose={() => {
          voice.current?.abort();
          window.speechSynthesis?.cancel();
          opener.current?.focus();
        }}
      >
        <div>
          <h2 id="workspace-help-title">
            {t("Workspace help|مساعدة مساحة العمل")}
          </h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void ask(query);
            }}
          >
            <label>
              <input
                type="checkbox"
                checked={useAI}
                onChange={(event) => consent(event.target.checked)}
              />
              {t(
                "Use Workers AI with my question and selected workspace context|استخدام Workers AI مع سؤالي وسياق مساحة العمل المحدد",
              )}
            </label>
            {useAI && (
              <label>
                {t("Context|السياق")}
                <select
                  value={topic}
                  onChange={(event) => {
                    chooseTopic(event.target.value);
                    remember([]);
                  }}
                >
                  <option value="help">
                    {t("Workspace help|مساعدة مساحة العمل")}
                  </option>
                  <option value="profile">
                    {t("Professional profile|الملف المهني")}
                  </option>
                  <option value="opportunities">
                    {t("Matched opportunities|الفرص المطابقة")}
                  </option>
                  <option value="history">
                    {t("Application activity|نشاط الطلبات")}
                  </option>
                  <option value="portfolio">{t("Portfolio|المشاريع")}</option>
                  <option value="companies">
                    {t("Company research|البحث عن الشركات")}
                  </option>
                  <option value="outreach">
                    {t("Email preparation|إعداد البريد")}
                  </option>
                </select>
              </label>
            )}
            <label>
              {t("Ask about your profile or matches|اسأل عن ملفك أو مطابقاتك")}
              <input
                autoFocus
                dir="auto"
                maxLength={500}
                required
                value={query}
                onChange={(event) => type(event.target.value)}
              />
            </label>
            <button disabled={busy}>{t("Ask|اسأل")}</button>
          </form>
          {engine && (
            <details>
              <summary>{t("Voice input|الإدخال الصوتي")}</summary>
              <p>
                {t(
                  "Your browser may send audio to a speech service. Review the transcript before submitting.|قد يرسل متصفحك الصوت إلى خدمة تعرف صوتي. راجع النص قبل إرساله.",
                )}
              </p>
              <button type="button" onClick={microphone}>
                {listening
                  ? t("Stop microphone|إيقاف الميكروفون")
                  : t("Enable microphone|تشغيل الميكروفون")}
              </button>
            </details>
          )}
          {answer && (
            <>
              <p role="status" dir="auto" style={{ whiteSpace: "pre-line" }}>
                {answer}
              </p>
              {records.length > 0 && (
                <ul>
                  {records.map((record, index) => (
                    <li key={index}>
                      <button
                        type="button"
                        onClick={() => {
                          dialog.current?.close();
                          go(record.page, record.query);
                        }}
                      >
                        {record.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {"speechSynthesis" in window && (
                <button
                  type="button"
                  onClick={() => {
                    window.speechSynthesis.cancel();
                    const utterance = new SpeechSynthesisUtterance(answer);
                    utterance.lang = locale;
                    window.speechSynthesis.speak(utterance);
                  }}
                >
                  {t("Read aloud|قراءة بصوت عالٍ")}
                </button>
              )}
            </>
          )}
          <details>
            <summary>
              {t("Getting started and account help|البدء ومساعدة الحساب")}
            </summary>
            <p>
              {t(
                "Confirm your title and project evidence, then open Jobs & contracts. Check Settings to export data or request account deletion.|أكد مسماك المهني وأدلة مشاريعك ثم افتح الوظائف والعقود. من الإعدادات يمكنك تصدير البيانات أو طلب حذف الحساب.",
              )}
            </p>
            {supportEmail && (
              <a href={"mailto:" + supportEmail}>
                {t("Contact support|تواصل مع الدعم")}
              </a>
            )}
          </details>
          <div className="row">
            <button type="button" onClick={() => openPage(5)}>
              {t("CV & assessment|السيرة والتقييم")}
            </button>
            <button type="button" onClick={() => openPage(3)}>
              {t("Jobs & contracts|الوظائف والعقود")}
            </button>
            <button type="button" onClick={() => openPage(10)}>
              {t("Account settings|إعدادات الحساب")}
            </button>
            <button type="button" onClick={() => dialog.current?.close()}>
              {t("Close|إغلاق")}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
