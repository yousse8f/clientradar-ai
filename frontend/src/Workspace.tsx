import { Access, Theme, Onboard, Notebook } from "./Access";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Radio,
  Users,
  Briefcase,
  Building,
  FileText,
  Layers,
  Calendar,
  ChartColumn,
  Activity,
  Settings,
  Menu,
  Radar,
  RefreshCw,
  LogOut,
  ArrowUpRight,
} from "lucide-react";
import { Professional } from "./Professional";
import { skills } from "../../edge/src/match";
import "./workspace.css";
const pages = [
  "Overview|نظرة عامة",
  "AI Discovery|الاكتشاف الذكي",
  "Potential Clients|عملاء محتملون",
  "Remote Jobs & Contracts|وظائف وعقود",
  "Companies & Contacts|الشركات وجهات الاتصال",
  "CV & Professional Profile|السيرة والملف المهني",
  "Portfolio|المشاريع",
  "CRM & Follow-ups|العلاقات والمتابعة",
  "Reports|التقارير",
  "Automation & Health|التشغيل وحالة النظام",
  "Account & AI|الحساب والذكاء الاصطناعي",
];
const icons = [
  LayoutDashboard,
  Radio,
  Users,
  Briefcase,
  Building,
  FileText,
  Layers,
  Calendar,
  ChartColumn,
  Activity,
  Settings,
];
const views = ["", "", "tenders", "jobs", "companies", "", "", "crm"];
const labels: Record<string, string> = {
  Candidate: "مرشح",
  Review: "مراجعة",
  Historical: "سابق",
  Rejected: "مستبعد",
  Pending: "معلق",
  contract: "عقد",
  employment: "توظيف",
  freelance: "عمل حر",
  request: "طلب",
  queued: "في الانتظار",
  paused: "متوقف",
  cancelled: "ملغى",
  running: "قيد التشغيل",
  complete: "مكتمل",
  failed: "فشل",
  New: "جديد",
  Reviewing: "مراجعة",
  Shortlisted: "مختار",
  Contacted: "تم التواصل",
  Replied: "رد",
  Archived: "مؤرشف",
  Won: "تم الاتفاق",
  Lost: "خسارة",
  Negotiating: "تفاوض",
  "Meeting Scheduled": "اجتماع محدد",
  "Missing evidence": "دليل ناقص",
  "Outside focus": "خارج التخصص",
  "Check eligibility": "تحقق من الأهلية",
  "Requirements unknown": "متطلبات غير معروفة",
  "No supporting project": "لا يوجد مشروع داعم",
  "Check leadership": "تحقق من الخبرة القيادية",
  "Check seniority": "تحقق من مستوى الخبرة",
  "Check other requirements": "تحقق من المتطلبات الأخرى",
  "Research only": "للبحث فقط",
  "Work preference": "تفضيلات العمل",
  "Check experience": "تحقق من الخبرة",
  Limited: "محدود",
  Documented: "موثق",
};
function link(url: string, title: string) {
  return /^https:\/\//i.test(url) ? (
    <a href={url} target="_blank" rel="noreferrer">
      {title}
      <ArrowUpRight size={14} />
    </a>
  ) : (
    title
  );
}
async function api(route: string, body?: any) {
  if (route === "cv") return (await import("./cv")).extract(body);
  if (route === "capabilities")
    return skills(
      [body.description, body.responsibilities, body.problems].join(" "),
    );
  const r = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "X-Radar": "1", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
function csv(rows: any[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        [
          "created,period,records,leads,jobs",
          ...rows.map((x) =>
            [x.created, x.period, x.records, x.leads, x.jobs]
              .map(
                (v) =>
                  '"' +
                  String(v ?? "")
                    .replace(/^[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          ),
        ].join("\r\n"),
      ],
      { type: "text/csv" },
    ),
  );
  a.download = "radar-reports.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Workspace() {
  const [ar, language] = useState(localStorage.lang === "ar"),
    [page, tab] = useState(0),
    [menu, show] = useState(false),
    [data, set] = useState<any>(),
    [rows, list] = useState<any>(),
    [reload, tick] = useState(0),
    [error, warn] = useState(""),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [q, search] = useState(""),
    [offset, move] = useState(0),
    [state, filter] = useState(""),
    [subset, choose] = useState(""),
    [expired, expire] = useState(false),
    [compact, collapse] = useState(false);
  const t = (v: string) => v.split("|")[ar ? 1 : 0] || v,
    tr = (v: string) => (ar ? labels[v] || v : v);
  const refresh = () => tick((i) => i + 1);
  const date = (v: string) =>
    v ? new Date(v).toLocaleString(ar ? "ar-EG" : "en-GB") : "—";
  const go = (i: number) => {
    show(false);
    tab(i);
    list(undefined);
    search("");
    move(0);
    filter("");
    choose("");
    say("");
    warn("");
    refresh();
  };
  useEffect(() => {
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.documentElement.lang = localStorage.lang = ar ? "ar" : "en";
  }, [ar]);
  const lang = (
    <button onClick={() => language(!ar)}>{ar ? "English" : "العربية"}</button>
  );
  const view = subset || views[page];
  const path =
    page === 5 || page === 6
      ? "profile"
      : page === 8
        ? "reports"
        : view
          ? (view === "tracked"
              ? "tracked"
              : view === "tenders"
                ? "tenders"
                : view === "prospects"
                  ? "prospects"
                  : page === 4
                    ? "companies"
                    : "list") +
            "?" +
            new URLSearchParams({ view, q, offset: String(offset), state })
          : "";
  const failure = (e: any) => {
    const code = e.message;
    if (code === "401") {
      if (data) expire(true);
      set(null);
      list(undefined);
    }
    warn(
      t(
        code === "401"
          ? "Check your email, password or code.|راجع البريد وكلمة المرور أو الرمز"
          : code === "409"
            ? "No available slot or job state changed. Refresh and check the queue.|لا توجد مهمة متاحة أو تغيرت حالتها"
            : code === "429"
              ? "Too many attempts. Try later.|حاول لاحقاً"
              : "Request failed. Retry or check service health.|تعذر الطلب. أعد المحاولة",
      ) +
        " (" +
        code +
        ")",
    );
  };
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      async () => {
        try {
          const [summary, content] = await Promise.all([
            api("summary"),
            path ? api(path) : null,
          ]);
          if (active) {
            set(summary);
            list(content);
            warn("");
          }
        } catch (e: any) {
          if (active) {
            failure(e);
            if (e.message === "401" && data === undefined) warn("");
          }
        }
      },
      q ? 280 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, reload]);
  async function act(route: string, b: any) {
    wait(true);
    warn("");
    say("");
    try {
      const response = await api(route, b);
      if (response?.url) {
        location.assign(response.url);
        return;
      }
      if (route === "auth/logout") {
        set(null);
        list(undefined);
        expire(false);
        history.replaceState(null, "", "/");
        go(0);
      } else {
        say(t("Saved|تم الحفظ"));
        refresh();
      }
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (
      ![1, 9].includes(page) ||
      !data?.queue?.some((j: any) => j.state === "running")
    )
      return;
    const timer = setTimeout(() => {
      if (document.visibilityState === "visible") refresh();
    }, 10000);
    return () => clearTimeout(timer);
  }, [page, data]);
  const alert = (
    <>
      {error && <p role="alert">{error}</p>}
      {msg && (
        <p className="toast" role="status">
          {msg}
        </p>
      )}
    </>
  );
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => say(""), 4000);
    return () => clearTimeout(timer);
  }, [msg]);
  if (data === undefined)
    return (
      <main className="loading">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={refresh}>{t("Retry|إعادة المحاولة")}</button>
          </>
        ) : (
          <Radar className="spin" size={42} />
        )}
      </main>
    );
  if (!data)
    return (
      <Access api={api} t={t} lang={lang} expired={expired} refresh={refresh} />
    );
  if (data.tenant && !data.personal?.onboarded)
    return <Onboard api={api} t={t} done={refresh} />;
  const { metrics: m, system: s, queue, sources } = data;
  const ctrl = (b: any) =>
    act("control", { enabled: s.enabled, ai: s.ai, ...b });
  const assessment =
    page === 5 && rows
      ? skills(
          [
            ...(rows.versions || [])
              .filter((v: any) => v.active)
              .map((v: any) => v.skills),
            ...(rows.work || [])
              .filter(
                (w: any) => w.responsibilities?.trim() && w.evidence?.trim(),
              )
              .map((w: any) => w.technologies + " " + w.responsibilities),
          ].join(" "),
        )
      : [];
  const next = new Date();
  next.setUTCMinutes(0, 0, 0);
  while (
    +next <= Date.now() ||
    !(
      data.features?.hours?.length ? data.features.hours : [1, 7, 13, 19]
    ).includes(next.getUTCHours())
  )
    next.setUTCHours(next.getUTCHours() + 1);
  const run = (
    <button disabled={busy} className="primary" onClick={() => act("run", {})}>
      <Radio size={16} />
      {t("Queue discovery|بدء الاكتشاف")}
    </button>
  );
  const stats = (items: any[]) => (
    <div className="stats">
      {items.map(([k, v]) => (
        <section key={k}>
          <small>{t(k)}</small>
          <strong>{v ?? "—"}</strong>
        </section>
      ))}
    </div>
  );
  return (
    <div
      className={
        "shell v3 " + (compact ? "compact " : "") + (menu ? "shown" : "")
      }
    >
      <aside>
        <div className="brand">
          <Radar />
          <span>ClientRadar AI</span>
        </div>
        {pages.map((name, i) => {
          const Icon = icons[i];
          return (
            <div key={i}>
              {[0, 5, 9].includes(i) && (
                <small>
                  {t(
                    i === 0
                      ? "DISCOVERY|الاكتشاف"
                      : i === 5
                        ? "WORKSPACE|مساحة العمل"
                        : "SYSTEM|النظام",
                  )}
                </small>
              )}
              <button
                aria-label={t(name)}
                title={t(name)}
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon size={17} />
                <span>{t(name)}</span>
              </button>
            </div>
          );
        })}
      </aside>
      <main>
        <header>
          <button
            className="hamb"
            aria-label="Menu"
            onClick={() => show(!menu)}
          >
            <Menu />
          </button>
          <button
            className="collapseNav"
            aria-label="Sidebar"
            onClick={() => collapse(!compact)}
          >
            <Menu size={17} />
          </button>
          <span style={{ flex: 1 }}>{t("Workspace|مساحة العمل")}</span>
          <Theme />
          {lang}
          <button aria-label="Refresh" onClick={refresh}>
            <RefreshCw size={16} />
          </button>
          <button aria-label="Logout" onClick={() => act("auth/logout", {})}>
            <LogOut size={16} />
          </button>
        </header>
        <article key={page}>
          {data.features?.announcement && (
            <blockquote>{data.features.announcement}</blockquote>
          )}
          <h1>
            {page === 0 && data.personal?.name
              ? data.personal.name + " · "
              : ""}
            {t(pages[page])}
          </h1>
          {page === 5 && rows && (
            <section>
              <h2>{t("Professional assessment|التقييم المهني")}</h2>
              <p>
                {t(
                  "Matching uses confirmed CV skills and documented project responsibilities.|تستند المطابقة إلى مهارات السيرة المؤكدة ومسؤوليات المشاريع الموثقة.",
                )}
              </p>
              <div className="row">
                {assessment.length
                  ? assessment.map((x) => <mark key={x}>{x}</mark>)
                  : t("No confirmed skills yet.|لا مهارات مؤكدة بعد")}
              </div>
            </section>
          )}
          {page === 7 && <Notebook api={api} t={t} refresh={refresh} />}
          {alert}
          {page === 0 && (
            <>
              {!!data.personal?.due && (
                <button onClick={() => go(7)}>
                  {t("Follow-ups due today or overdue|متابعات اليوم والمتأخرة")}{" "}
                  · {data.personal.due}
                </button>
              )}
              <section className="hero">
                <Radar size={52} />
                <div>
                  <h2>{t("Evidence first|الأدلة أولاً")}</h2>
                  <p>
                    {t(
                      "Only current, AI-supported candidates count as qualified. Add project evidence to improve matching.|نحسب المرشحين الحاليين المدعومين بالذكاء فقط. أضف أدلة مشاريعك لتحسين المطابقة.",
                    )}
                  </p>
                </div>
                <button onClick={() => go(6)}>
                  {t("Review portfolio|مراجعة المشاريع")}
                </button>
              </section>
              {stats([
                ["Qualified leads|عملاء مؤهلون", m.leads],
                ["Relevant jobs|وظائف مناسبة", m.jobs],
                ["Hiring companies|شركات التوظيف", m.companies],
                ["Tender buyers|جهات الشراء", m.tenders],
                ["Listings|الفرص", m.records],
              ])}
              {data.personal && (
                <div className="ledger">
                  {[
                    ["startups", "Startups|شركات ناشئة"],
                    ["saved", "Saved companies|شركات محفوظة"],
                    ["cvs", "CV versions|السير الذاتية"],
                    ["projects", "Projects|المشاريع"],
                    ["drafts", "Drafts|المسودات"],
                    ["sent", "Sent emails logged|رسائل مرسلة مسجلة"],
                    ["received", "Replies logged|ردود مسجلة"],
                    ["replies", "Replied in CRM|ردود مسجلة"],
                    ["applications", "Applications|طلبات"],
                    ["upcoming", "Follow-ups|متابعات"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      {t(v)}
                      <b>{data.personal[k]}</b>
                    </div>
                  ))}
                  <div>
                    {t("AI calls · 24h|طلبات الذكاء")}
                    <b>{s.calls}</b>
                  </div>
                  <div>
                    {t("Discovery · 24h|اكتشاف")}
                    <b>{s.slots}</b>
                  </div>
                </div>
              )}
              <section>
                <h2>
                  {t("Evidence coverage|تغطية الأدلة")} · {m.documented} /{" "}
                  {m.records}
                </h2>
                <progress
                  aria-label={t("Evidence coverage|تغطية الأدلة")}
                  max={m.records || 1}
                  value={m.documented}
                />
                {m.records > 0 && m.candidate != null && (
                  <div className="breakdown">
                    {[
                      ["Candidate|مرشح", m.candidate],
                      ["Review|مراجعة", m.review],
                      ["Rejected|مستبعد", m.rejected],
                      ["Pending|معلق", m.pending],
                    ].map(([k, n]) => (
                      <div key={k}>
                        <span>{t(k)}</span>
                        <div>
                          <i style={{ width: (100 * n) / m.records + "%" }} />
                        </div>
                        <b>{n}</b>
                      </div>
                    ))}
                  </div>
                )}
                <p>
                  {m.pending} {t("awaiting scoring|بانتظار التقييم")} ·{" "}
                  {m.rejected} {t("outside focus|خارج التخصص")}
                </p>
                {m.pending > 0 && (
                  <button disabled={busy} onClick={() => act("batch", {})}>
                    {t("Score next batch|تقييم الدفعة التالية")}
                  </button>
                )}
              </section>
              {run}
            </>
          )}
          {[1, 9].includes(page) && (
            <>
              <section>
                <div className="row">
                  {run}
                  <button
                    disabled={busy}
                    onClick={() => ctrl({ enabled: !s.enabled })}
                  >
                    {t(
                      s.enabled
                        ? "Stop scheduling|إيقاف الجدولة"
                        : "Enable schedule|تفعيل الجدولة",
                    )}
                  </button>
                </div>
                <p>
                  {t("Next scheduled intake|التشغيل التالي")} ·{" "}
                  {s.enabled &&
                  data.features?.scheduled !== false &&
                  data.features?.hours?.length !== 0
                    ? date(next.toISOString())
                    : "—"}
                </p>
                <p>
                  {t("Worker heartbeat|آخر تشغيل")} · {date(s.heartbeat)}
                </p>
                <p>
                  {t(
                    data.tenant
                      ? "Each run scores up to six public listings against your profile.|تقيّم كل دفعة حتى ست فرص عامة حسب ملفك."
                      : "Hourly queue processing • up to 3 additions per company per day|معالجة كل ساعة وحتى ٣ إضافات للشركة يومياً",
                  )}
                </p>
              </section>
              {stats([
                [
                  "AI calls / 24h|طلبات الذكاء",
                  s.calls + " / " + (data.features?.aiLimit ?? 12),
                ],
                ["Reported tokens|الرموز المسجلة", s.tokens],
                [
                  "Intake / 24h|مهام اليوم",
                  s.slots + " / " + (data.features?.discoveryLimit ?? 24),
                ],
                [
                  "Duplicates / 24h|نسبة التكرار",
                  s.duplicate_percent == null ? "—" : s.duplicate_percent + "%",
                ],
                ["Failed jobs / 24h|المهام الفاشلة", s.failed],
                ["AI errors|أخطاء الذكاء", s.errors],
                ["Provider remaining|المتبقي لدى المزود", s.remaining],
              ])}
              <section>
                {s.failure && (
                  <p role="alert">
                    {t("Last AI error|آخر خطأ")} · {s.failure}
                  </p>
                )}
                <h2>{t("Recent runs|آخر المهام")}</h2>
                {!queue.length && t("Queue empty|لا توجد مهام")}
                {queue.map((j: any) => (
                  <div className="line" key={j.id}>
                    <b>{j.board}</b> <mark>{tr(j.state)}</mark>
                    <small>
                      {date(j.slot)} · {j.attempt}/3
                    </small>
                    {j.result?.error && <span>{j.result.error}</span>}
                    {j.result && !j.result.error && (
                      <span>
                        {j.result.received} {t("received|مستلمة")} ·{" "}
                        {j.result.added} {t("new|جديدة")} ·{" "}
                        {j.result.duplicates} / {j.result.eligible ?? "?"}{" "}
                        {t("duplicates|مكررة")}
                      </span>
                    )}
                    {["queued", "running", "paused", "failed"].includes(
                      j.state,
                    ) && (
                      <>
                        <button
                          disabled={busy}
                          onClick={() =>
                            act("job", {
                              id: j.id,
                              state: ["failed", "paused"].includes(j.state)
                                ? "queued"
                                : "paused",
                            })
                          }
                        >
                          {t(
                            ["failed", "paused"].includes(j.state)
                              ? "Resume|استئناف"
                              : "Pause|تعليق",
                          )}
                        </button>
                        {j.state !== "failed" && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              act("job", { id: j.id, state: "cancelled" })
                            }
                          >
                            {t("Cancel|إلغاء")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </section>
              <section>
                <h2>Greenhouse</h2>
                {sources.map((x: any) => (
                  <p key={x.board}>
                    {x.board} · {date(x.checked)}
                  </p>
                ))}
              </section>
            </>
          )}

          {page === 10 && (
            <section>
              <h2>{data.email}</h2>
              <p>
                {t(
                  "Sign in again before changing connected accounts. Gmail uses mailbox metadata only.|سجل دخولك مجددًا قبل تغيير الحسابات المتصلة. نطلب بيانات الرسائل الوصفية فقط.",
                )}
              </p>
              <div className="row">
                <button onClick={() => act("auth/logout", {})}>
                  {t("Sign out to recover password|اخرج لاسترداد كلمة المرور")}
                </button>
                <button
                  disabled={
                    data.googleOnly ||
                    (!data.features?.google && !data.linked) ||
                    busy
                  }
                  onClick={() =>
                    act(data.linked ? "auth/unlink" : "auth/link", {})
                  }
                >
                  {t(
                    data.linked
                      ? "Unlink Google|إلغاء ربط جوجل"
                      : "Link Google|ربط جوجل",
                  )}
                </button>
                <button
                  disabled={
                    (!data.features?.integrations && !data.personal?.gmail) ||
                    busy
                  }
                  onClick={() =>
                    act(
                      data.personal?.gmail ? "auth/disconnect" : "auth/gmail",
                      {},
                    )
                  }
                >
                  {t(
                    data.personal?.gmail
                      ? "Revoke Gmail|إلغاء الوصول للبريد"
                      : "Connect Gmail|ربط البريد",
                  )}
                </button>
              </div>
              <h2>{data.provider}</h2>
              <p>
                {t(
                  "Qualification shares matched skill names and listing excerpts. No CV files, portfolio text or automatic outreach.|نشارك أسماء المهارات المطابقة ومقتطفات الفرص فقط. لا ترسل السيرة أو المشاريع أو رسائل تلقائية.",
                )}
              </p>
              <button disabled={busy} onClick={() => ctrl({ ai: !s.ai })}>
                {t(s.ai ? "Disable AI|إيقاف الذكاء" : "Enable AI|تشغيل الذكاء")}
              </button>
            </section>
          )}
          {path && !rows && (
            <p className="skeleton">{t("Loading…|جار التحميل")}</p>
          )}
          {(page === 5 || page === 6) && rows && (
            <Professional
              key={page}
              edge
              ar={ar}
              initial={rows}
              portfolio={page === 6}
              api={api}
              reload={refresh}
            />
          )}
          {page === 8 && rows && (
            <section>
              <div className="row">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => act("report", {})}
                >
                  {t("Save snapshot|حفظ التقرير")}
                </button>
                <button disabled={!rows.length} onClick={() => csv(rows)}>
                  CSV
                </button>
              </div>
              <table>
                <thead>
                  <tr>
                    {[
                      "Period|الفترة",
                      "Date|التاريخ",
                      "Listings|الفرص",
                      "Qualified leads|العملاء المؤهلون",
                      "Jobs|الوظائف",
                    ].map((x) => (
                      <th key={x}>{t(x)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x: any) => (
                    <tr key={x.id}>
                      <td>{x.period}</td>
                      <td>{date(x.created)}</td>
                      <td>{x.records ?? "—"}</td>
                      <td>{x.leads ?? "—"}</td>
                      <td>{x.jobs ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          {view === "tenders" && (
            <section>
              <b>{t("Public procurement • TED |المشتريات العامة • TED")}</b>
              <p>
                {t(
                  "Review each notice for supplier eligibility, submission time and language. These are buyer requests, not verified freelance engagements.|تحقق من شروط التقديم واللغة والوقت المحدد في الإعلان. هذه طلبات شراء ولا تؤكد قبول المستقلين.",
                )}
              </p>
            </section>
          )}
          {view === "prospects" && (
            <section>
              <b>{t("Research prospects only|للبحث فقط")}</b>
              <p>
                {t(
                  "These companies advertise technical roles. The postings document hiring activity. Interest in outside services is unknown.|هذه الشركات تعلن عن وظائف تقنية. لا يوجد دليل على رغبتها في الاستعانة بمستقلين.",
                )}
              </p>
            </section>
          )}
          {view && (
            <>
              <div className="row my-4">
                <input
                  type="search"
                  placeholder={t("Search…|بحث")}
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    move(0);
                  }}
                />
                {page === 7 && (
                  <select
                    aria-label={t("Record type|نوع السجل")}
                    value={subset}
                    onChange={(e) => {
                      choose(e.target.value);
                      move(0);
                      filter("");
                    }}
                  >
                    <option value="">{t("Opportunities|الفرص")}</option>
                    <option value="tracked">
                      {t("Tracked tenders|المناقصات المتابعة")}
                    </option>
                  </select>
                )}
                {(page === 2 || page === 3) && (
                  <select
                    value={subset}
                    onChange={(e) => {
                      choose(e.target.value);
                      filter("");
                      move(0);
                    }}
                  >
                    <option value="">
                      {t(
                        page === 2
                          ? "EU tenders|المناقصات الأوروبية"
                          : "Jobs & contracts|وظائف وعقود",
                      )}
                    </option>
                    {page === 2 && (
                      <>
                        <option value="prospects">
                          {t("Hiring signals|مؤشرات التوظيف")}
                        </option>
                        <option value="clients">
                          {t("Client requests|طلبات العملاء")}
                        </option>
                        <option value="freelance">
                          {t("Freelance projects|مشاريع مستقلة")}
                        </option>
                      </>
                    )}
                    <option value={page === 2 ? "intel" : "contracts"}>
                      {t(
                        page === 2
                          ? "Business intelligence|أخبار الشركات"
                          : "Contracts|عقود",
                      )}
                    </option>
                  </select>
                )}
                {view !== "tracked" &&
                  view !== "tenders" &&
                  view !== "prospects" &&
                  page !== 4 && (
                    <select
                      value={state}
                      onChange={(e) => {
                        filter(e.target.value);
                        move(0);
                      }}
                    >
                      <option value="">
                        {t(
                          page === 7
                            ? "All tracked|كل المتابعات"
                            : "Active review|مراجعة نشطة",
                        )}
                      </option>
                      {[
                        "Candidate",
                        "Review",
                        "Rejected",
                        "Pending",
                        "Historical",
                      ].map((x) => (
                        <option value={x} key={x}>
                          {tr(x)}
                        </option>
                      ))}
                    </select>
                  )}
              </div>
              {rows && !rows.length && (
                <section className="empty">
                  {t(
                    "No records match these filters.|لا توجد نتائج لهذه الفلاتر",
                  )}
                </section>
              )}
              {Array.isArray(rows) &&
                rows.slice(0, 12).map((x: any) =>
                  view === "tenders" || view === "tracked" ? (
                    <section key={x.id}>
                      <div className="row">
                        <mark>{x.country || "—"}</mark>
                        {link(x.website, x.name)}
                        <small>
                          {t("Checked|آخر تحقق")} · {date(x.checked)}
                        </small>
                      </div>
                      <h2>
                        {link(
                          "https://ted.europa.eu/en/notice/-/detail/" + x.id,
                          x.title,
                        )}
                      </h2>
                      <blockquote dir="auto">{x.excerpt}</blockquote>
                      {x.analysis && (
                        <details>
                          <summary>
                            {t("AI interpretation|قراءة الذكاء الاصطناعي")} ·{" "}
                            {x.analysis.scope} · {x.analysis.provider}
                          </summary>
                          <p dir="auto">{x.analysis.quote}</p>
                        </details>
                      )}
                      <details>
                        <summary>
                          {x.due || t("Manage follow-up|إدارة المتابعة")}
                        </summary>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void act("tender-note", {
                              id: x.id,
                              ...Object.fromEntries(
                                new FormData(e.currentTarget),
                              ),
                            });
                          }}
                        >
                          <label>
                            {t("Note|ملاحظة")}
                            <textarea
                              name="note"
                              defaultValue={x.note}
                              maxLength={3000}
                            />
                          </label>
                          <label>
                            {t("Next follow-up|المتابعة التالية")}
                            <input
                              name="due"
                              type="date"
                              defaultValue={x.due}
                            />
                          </label>
                          <button disabled={busy}>{t("Save|حفظ")}</button>
                        </form>
                      </details>
                      <p>
                        TED · {x.id} · {t("Published|نشر")} {x.published} ·{" "}
                        <b>
                          {t("Earliest deadline|أقرب موعد")} {x.deadline}
                        </b>
                      </p>
                    </section>
                  ) : view === "prospects" || page === 4 ? (
                    <section key={x.id}>
                      <h2>{link(x.website, x.name)}</h2>
                      <p>
                        {x.country || "—"} · {x.industry || "—"} ·{" "}
                        {date(x.collected || x.checked)}
                      </p>
                      <p>
                        {x.description ||
                          t("No attributed description|لا يوجد وصف موثق")}
                      </p>
                      {x.source && link(x.source, t("Source|المصدر"))}
                      {x.listings?.map((j: any) => (
                        <div key={j.url}>
                          {link(j.url, j.title)}
                          {j.excerpt && <blockquote>{j.excerpt}?</blockquote>}
                          {!!j.projects?.length && (
                            <p>
                              {t("Discuss how you used|وضّح كيف استخدمت")}{" "}
                              {j.have.join(", ")} {t("in|في")}{" "}
                              {j.projects.join(", ")}.
                            </p>
                          )}
                        </div>
                      ))}
                      {x.channels?.map((c: any) => (
                        <div key={c.channel}>
                          {link(
                            c.url,
                            c.channel === c.url
                              ? t("Application page|صفحة التقديم")
                              : c.channel,
                          )}{" "}
                          · {c.status} · {date(c.checked)}
                        </div>
                      ))}
                    </section>
                  ) : (
                    <section key={x.id}>
                      <div className="row">
                        <mark>{tr(x.decision)}</mark>
                        <b>{x.name}</b>
                        <small>
                          {tr(x.fit?.kind || x.category)} · {x.location} ·{" "}
                          {date(x.seen)}
                        </small>
                      </div>
                      <h2>
                        {link(x.url, x.title)} · {x.fit?.score ?? "—"}
                      </h2>
                      {x.fit && (
                        <>
                          <p>
                            {t("Evidence|الأدلة")} · {tr(x.fit.confidence)} ·{" "}
                            {x.fit.have.join(", ") || "—"}
                          </p>
                          <p>
                            {x.fit.reasons.map(tr).join(" · ")}{" "}
                            {x.fit.missing.join(", ")}
                          </p>
                          {x.analysis && (
                            <blockquote>
                              {x.analysis.provider} · {x.analysis.decision} —{" "}
                              {x.analysis.quote}
                            </blockquote>
                          )}
                          {!!x.fit.projects.length && (
                            <p>
                              {t(
                                "Mention your contribution to|اذكر مساهمتك في",
                              )}{" "}
                              {x.fit.projects.join(", ")} ·{" "}
                              {x.fit.have.join(", ")}
                            </p>
                          )}
                        </>
                      )}
                      <details>
                        <summary>
                          {tr(x.status)} ·{" "}
                          {x.due || t("Manage follow-up|إدارة المتابعة")}
                        </summary>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void act("crm", {
                              id: x.id,
                              ...Object.fromEntries(
                                new FormData(e.currentTarget),
                              ),
                            });
                          }}
                        >
                          <label>
                            {t("Stage|المرحلة")}
                            <select name="status" defaultValue={x.status}>
                              {[
                                "New",
                                "Reviewing",
                                "Shortlisted",
                                "Contacted",
                                "Replied",
                                "Meeting Scheduled",
                                "Negotiating",
                                "Won",
                                "Lost",
                                "Archived",
                              ].map((v) => (
                                <option key={v} value={v}>
                                  {tr(v)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            {t("Note|ملاحظة")}
                            <textarea
                              name="note"
                              defaultValue={x.note}
                              maxLength={3000}
                            />
                          </label>
                          <label>
                            {t("Next follow-up|المتابعة التالية")}
                            <input
                              name="due"
                              type="date"
                              defaultValue={x.due?.slice(0, 10)}
                            />
                          </label>
                          <button disabled={busy}>{t("Save|حفظ")}</button>
                        </form>
                      </details>
                    </section>
                  ),
                )}
              <div className="row">
                <button disabled={!offset} onClick={() => move(offset - 12)}>
                  {t("Previous|السابق")}
                </button>
                {offset / 12 + 1}
                <button
                  disabled={!(rows?.length > 12)}
                  onClick={() => move(offset + 12)}
                >
                  {t("Next|التالي")}
                </button>
              </div>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
