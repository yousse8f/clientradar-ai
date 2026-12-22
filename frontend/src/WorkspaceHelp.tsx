import { createPortal } from "react-dom";
import { useFloatingMascot } from "./useFloatingMascot";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Mic,
  MicOff,
  Minus,
  Square,
  Volume2,
  X,
} from "lucide-react";

type Recognition = {
  lang: string;
  onstart: (() => void) | null;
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
  api: (route: string, body?: unknown, signal?: AbortSignal) => Promise<any>;
  ar: boolean;
  t: (copy: string) => string;
  go: (page: number, query?: string) => void;
  supportEmail?: string;
  onActivity?: (kind: "assistant") => void;
};

export function RadarMascot({ state = "idle" }: { state?: string }) {
  return (
    <svg
      className="radar-mascot"
      data-state={state}
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        className="radar-shadow"
        cx="44"
        cy="76"
        rx="22"
        ry="4"
        fill="#113f39"
        opacity=".16"
      />
      <g className="radar-body">
        <path
          d="M44 24V14m-5 0h10"
          stroke="#dff7ec"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <circle
          className="radar-beacon"
          cx="44"
          cy="11"
          r="4"
          fill="#98edc7"
          stroke="#133f39"
          strokeWidth="1.6"
        />
        <path
          d="M24 29h-5a7 7 0 0 0-7 7v14a7 7 0 0 0 7 7h6m39-28h5a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7h-6"
          fill="#79b6a3"
          stroke="#0d433b"
          strokeWidth="2"
        />
        <rect
          x="20"
          y="23"
          width="48"
          height="42"
          rx="15"
          fill="#e9faf0"
          stroke="#0d433b"
          strokeWidth="2.2"
        />
        <path
          d="M24 52a15 15 0 0 0 13 11h14a15 15 0 0 0 13-11"
          fill="#afddcc"
        />
        <path
          d="M31 31h26a8 8 0 0 1 8 8v8a8 8 0 0 1-8 8H31a8 8 0 0 1-8-8v-8a8 8 0 0 1 8-8Z"
          fill="#153d38"
        />
        <g
          className="radar-eyes"
          stroke="#abf8d1"
          strokeWidth="3"
          strokeLinecap="round"
        >
          <path d="M34 43v-4m20 4v-4" />
        </g>
        <path
          className="radar-mouth"
          d="M40 48q4 4 8 0"
          stroke="#abf8d1"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M36 61h16"
          stroke="#528e7b"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function WorkspaceHelp({
  api,
  ar,
  t,
  go,
  supportEmail,
  onActivity,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useFloatingMascot(opener);
  const voice = useRef<Recognition | null>(null);
  const active = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const [query, type] = useState("");
  const [answer, setAnswer] = useState("");
  const [question, setQuestion] = useState("");
  const [previous, setPrevious] = useState<
    { question: string; answer: string }[]
  >([]);
  const [problem, setProblem] = useState("");
  const [unread, setUnread] = useState(false);
  const [speaking, setSpeaking] = useState(false);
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
  useEffect(
    () => () => {
      voice.current?.abort();
      active.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [answer, busy, problem]);
  async function ask(input: string) {
    const next = input.trim();
    if (!next || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    if (question && answer)
      setPrevious((turns) => [...turns, { question, answer }].slice(-12));
    setQuestion(next);
    type("");
    setAnswer("");
    setProblem("");
    wait(true);
    setRecords([]);
    const show = (text: string) => {
      if (controller.signal.aborted) return;
      setAnswer(text);
      setUnread(!dialog.current?.open);
    };
    try {
      if (useAI) {
        try {
          const result = await api(
            "assistant",
            {
              question: next,
              language: locale,
              topic,
              consent: true,
              history,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (typeof result.answer !== "string") throw Error("answer");
          show(result.answer);
          onActivity?.("assistant");
          setRecords(Array.isArray(result.records) ? result.records : []);
          remember(
            [...history, { question: next, answer: result.answer }].slice(-3),
          );
        } catch (error) {
          if (controller.signal.aborted) return;
          setProblem(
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
      if (/\b(cv|resume|profile|portfolio)\b|سيرة|ملف|مشاريع/i.test(next)) {
        const profile = await api("profile", undefined, controller.signal);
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
          next,
        )
      ) {
        const matches = await api(
          "list?view=jobs&state=Candidate",
          undefined,
          controller.signal,
        );
        show(
          matches.length
            ? matches
                .slice(0, 3)
                .map(
                  (item: any) =>
                    item.title +
                    (item.fit?.score == null
                      ? ""
                      : " · " + item.fit.score + "/100"),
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
      if (!controller.signal.aborted)
        setProblem(
          t(
            "Could not read workspace data. Please try again.|تعذر قراءة بيانات مساحة العمل. حاول مجددًا.",
          ),
        );
    } finally {
      if (active.current === controller) {
        active.current = null;
        wait(false);
      }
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
    recognition.onstart = () => listen(true);
    recognition.onresult = (event) =>
      type(event.results[0]?.[0]?.transcript || "");
    recognition.onerror = () =>
      setProblem(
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
    } catch {
      recognition.onerror();
    }
  }
  function openPage(page: number, query?: string) {
    dialog.current?.close();
    go(page, query);
  }
  function stop() {
    active.current?.abort();
    active.current = null;
    wait(false);
    setProblem(
      t("Response stopped on this device.|تم إيقاف عرض الرد على هذا الجهاز."),
    );
  }
  function playback() {
    if (!("speechSynthesis" in window) || !answer) return;
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(answer);
    utterance.lang = ar ? "ar-EG" : "en-US";
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    utterance.onstart = () => setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }
  const topics = [
    ["help", "Workspace help|مساعدة مساحة العمل"],
    ["profile", "Professional profile|الملف المهني"],
    ["opportunities", "Matched opportunities|الفرص المطابقة"],
    ["history", "Application activity|نشاط الطلبات"],
    ["portfolio", "Portfolio|المشاريع"],
    ["companies", "Company research|البحث عن الشركات"],
    ["outreach", "Email preparation|إعداد البريد"],
  ];
  const suggestions = [
    ["What is missing from my profile?|ما الذي ينقص ملفي المهني؟", "profile"],
    [
      "Which jobs match my evidence?|ما الوظائف التي تطابق أدلتي؟",
      "opportunities",
    ],
    ["How do I prepare an application?|كيف أجهز طلبًا؟", "outreach"],
  ];
  const visual = problem
    ? "error"
    : listening
      ? "listening"
      : speaking
        ? "speaking"
        : busy
          ? "thinking"
          : unread
            ? "message"
            : "idle";
  return (
    <>
      {createPortal(<div className="studio mascot-portal"><button
        ref={opener}
        type="button"
        className="radar-launcher"
        aria-haspopup="dialog"
        aria-label={t("Open Radar AI|افتح رادار AI")}
        onClick={() => {
          setUnread(false);
          dialog.current?.showModal();
        }}
      >
        <RadarMascot state={visual} />
        {unread && <i aria-label={t("New message|رسالة جديدة")} />}
      </button></div>, document.body)}
      <dialog
        ref={dialog}
        className="studio radar-panel"
        aria-labelledby="workspace-help-title"
        onClose={() => {
          voice.current?.abort();
          window.speechSynthesis?.cancel();
          setSpeaking(false);
          opener.current?.focus();
        }}
      >
        <div className="radar-panel-shell">
          <div className="radar-panel-header">
            <RadarMascot state={visual} />
            <div>
              <h2 id="workspace-help-title">Radar AI</h2>
              <p role="status">
                <i aria-hidden="true" data-problem={!!problem} />
                {problem
                  ? t("Check response status|راجع حالة الرد")
                  : busy
                    ? t("Waiting for a response|بانتظار الرد")
                    : listening
                      ? t("Listening|أستمع")
                      : speaking
                        ? t("Reading aloud|قراءة صوتية")
                        : useAI
                          ? t(
                              "AI mode enabled for this session|وضع الذكاء مفعّل لهذه الجلسة",
                            )
                          : t("Workspace help|مساعدة مساحة العمل")}
              </p>
            </div>
            <div className="radar-window">
              <button
                type="button"
                className="icon ghost"
                aria-label={t("Minimize Radar AI|تصغير رادار AI")}
                onClick={() => dialog.current?.close()}
              >
                <Minus />
              </button>
              <button
                type="button"
                className="icon ghost"
                aria-label={t("Close Radar AI|إغلاق رادار AI")}
                onClick={() => {
                  active.current?.abort();
                  active.current = null;
                  wait(false);
                  dialog.current?.close();
                }}
              >
                <X />
              </button>
            </div>
          </div>
          <div className="radar-permissions">
            <label>
              <input
                type="checkbox"
                checked={useAI}
                onChange={(e) => {
                  consent(e.target.checked);
                  remember([]);
                }}
              />
              {t(
                "Use Workers AI with my question and selected workspace context|استخدم Workers AI مع سؤالي وسياق مساحة العمل المحدد",
              )}
            </label>
            {useAI && (
              <label className="radar-context">
                {t("Context|السياق")}
                <select
                  value={topic}
                  onChange={(event) => {
                    chooseTopic(event.target.value);
                    remember([]);
                  }}
                >
                  {topics.map(([id, label]) => (
                    <option value={id} key={id}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div
            className="radar-thread"
            ref={log}
            role="log"
            aria-label={t("Conversation|المحادثة")}
          >
            {!question && (
              <div className="radar-start">
                <p>
                  {t(
                    "Ask about your professional evidence, suitable opportunities or an application you’re preparing.|اسأل عن أدلتك المهنية أو الفرص المناسبة أو طلب تعمل على تجهيزه.",
                  )}
                </p>
                <ul>
                  {suggestions.map(([copy, context]) => (
                    <li key={context}>
                      <button
                        type="button"
                        onClick={() => {
                          type(t(copy));
                          if (topic !== context) {
                            chooseTopic(context);
                            remember([]);
                          }
                        }}
                      >
                        {t(copy)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {previous.map((turn, index) => (
              <div className="radar-turn" key={index}>
                <p className="question" dir="auto">
                  {turn.question}
                </p>
                <p className="response" dir="auto">
                  {turn.answer}
                </p>
              </div>
            ))}
            {question && (
              <div className="radar-turn">
                <p className="question" dir="auto">
                  {question}
                </p>
                {busy && (
                  <p className="response pending">
                    {t(
                      "Reading the selected context…|جارٍ قراءة السياق المحدد…",
                    )}
                  </p>
                )}
                {answer && (
                  <p className="response" dir="auto">
                    {answer}
                  </p>
                )}
                {records.length > 0 && (
                  <ul className="radar-records">
                    {records.map((record, index) => (
                      <li key={index}>
                        <button
                          type="button"
                          onClick={() => openPage(record.page, record.query)}
                        >
                          {record.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {problem && (
              <p className="radar-problem" role="status">
                {problem}
              </p>
            )}
          </div>
          <form
            className="radar-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(query);
            }}
          >
            <label className="visually-hidden" htmlFor="radar-question">
              {t("Ask Radar AI|اسأل رادار AI")}
            </label>
            <textarea
              id="radar-question"
              autoFocus
              dir="auto"
              rows={2}
              maxLength={500}
              required
              value={query}
              placeholder={t("Ask a question…|اكتب سؤالك…")}
              onChange={(event) => type(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void ask(query);
                }
              }}
            />
            <div className="radar-compose-actions">
              {engine ? (
                <button
                  type="button"
                  className="icon ghost"
                  aria-label={t(
                    listening
                      ? "Stop microphone|إيقاف الميكروفون"
                      : "Enable microphone|تشغيل الميكروفون",
                  )}
                  onClick={() => {
                    if (
                      listening ||
                      window.confirm(
                        t(
                          "Your browser may send audio to its speech service. Enable the microphone?|قد يرسل متصفحك الصوت إلى خدمة التعرف الخاصة به. هل تريد تشغيل الميكروفون؟",
                        ),
                      )
                    )
                      microphone();
                  }}
                >
                  {listening ? <MicOff /> : <Mic />}
                </button>
              ) : (
                <small>
                  {t(
                    "Voice input unavailable in this browser|الإدخال الصوتي غير متاح في هذا المتصفح",
                  )}
                </small>
              )}
              {answer && "speechSynthesis" in window && (
                <button
                  type="button"
                  className="icon ghost"
                  aria-label={t(
                    speaking
                      ? "Stop reading|إيقاف القراءة"
                      : "Read aloud|اقرأ بصوت عالٍ",
                  )}
                  onClick={playback}
                >
                  {speaking ? <Square /> : <Volume2 />}
                </button>
              )}
              {busy ? (
                <button
                  className="icon ghost radar-send"
                  type="button"
                  aria-label={t("Stop waiting for answer|أوقف انتظار الرد")}
                  onClick={stop}
                >
                  <Square />
                </button>
              ) : (
                <button
                  className="icon primary radar-send"
                  type="submit"
                  aria-label={t("Send question|أرسل السؤال")}
                  disabled={!query.trim()}
                >
                  <ArrowUp />
                </button>
              )}
            </div>
          </form>
          <div className="radar-panel-links">
            <button
              type="button"
              className="text-action"
              onClick={() => openPage(5)}
            >
              {t("CV & assessment|السيرة والتقييم")}
            </button>
            <button
              type="button"
              className="text-action"
              onClick={() => openPage(3)}
            >
              {t("Jobs & contracts|الوظائف والعقود")}
            </button>
            <button
              type="button"
              className="text-action"
              onClick={() => openPage(10)}
            >
              {t("Account settings|إعدادات الحساب")}
            </button>
            <button
              type="button"
              className="text-action"
              onClick={() => openPage(15)}
            >
              {t("Support|الدعم")}
            </button>
            {supportEmail && (
              <a href={"mailto:" + supportEmail}>
                {t("Contact support|تواصل مع الدعم")}
              </a>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
