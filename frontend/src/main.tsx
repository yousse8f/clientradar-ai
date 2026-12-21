import { useState, useEffect, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  Radar,
  Menu,
  Moon,
  LogOut,
  LayoutDashboard,
  Radio,
  Building2,
  BookOpen,
  Mail,
  Briefcase,
  Globe,
  Laptop,
  ChartColumn,
  Star,
  Brain,
  User,
  Folder,
  Handshake,
  Clock,
  FileText,
  Database,
  Cpu,
  Activity,
  Settings,
  X,
  Play,
  RefreshCw,
} from "lucide-react";
import { Score } from "./Score";
import { pages, arabic, statuses, visible, translations } from "./model";
import { Professional } from "./Professional";
import "./style.css";
const icons = [
  LayoutDashboard,
  Radio,
  Building2,
  BookOpen,
  Mail,
  Briefcase,
  Globe,
  Laptop,
  ChartColumn,
  Star,
  Brain,
  User,
  Folder,
  Handshake,
  Clock,
  FileText,
  Database,
  Cpu,
  Activity,
  Settings,
];
function pretty(v: any): React.ReactNode {
  if (v == null || v === "") return "—";
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v))
    return v.length ? v.map((x, n) => <div key={n}>{pretty(x)}</div>) : "—";
  return (
    <dl className="facts">
      {Object.entries(v)
        .filter(([k]) => !["id", "cachekey", "Version"].includes(k))
        .map(([k, x]) => (
          <div key={k}>
            <dt>{k.replaceAll("_", " ")}</dt>
            <dd>{pretty(x)}</dd>
          </div>
        ))}
    </dl>
  );
}
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>);
const list = (a: any[], render: (x: any) => any) =>
  a.map((x) => (
    <div className="py-2 border-b border-slate-400/20" key={x.id}>
      {render(x)}
    </div>
  ));
const form = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
};
const mobile = () => window.innerWidth <= 850;
export function App() {
  const [d, set] = useState<any>(),
    [i, page] = useState(0),
    [id, select] = useState(0),
    [ar, lang] = useState(localStorage.lang === "ar"),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [open, menu] = useState(!mobile()),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [offset, skip] = useState(0),
    [stage, filterStage] = useState(""),
    [region, filterRegion] = useState(""),
    [q, search] = useState(""),
    [proof, show] = useState<any[]>([]),
    [kinds, types] = useState<string[]>([]),
    [health, status] = useState<any>(),
    [chosen, pick] = useState<number[]>([]);
  const t = (en: string, a: string) => (ar ? a : en);
  const tr = (x: string) => (ar ? (translations[x] ?? x) : x);
  const titles = ar ? arabic : pages;
  async function api(path: string, body?: any) {
    const res = await fetch("/api/" + path, {
      method: path.startsWith("contact/") ? "DELETE" : body ? "POST" : "GET",
      headers: {
        "Content-Type":
          body instanceof File
            ? "application/octet-stream"
            : "application/json",
        "X-Radar": "1",
      },
      body: body instanceof File ? body : JSON.stringify(body),
    });
    if (res.status === 401) set(null);
    if (!res.ok) {
      const detail = (await res.json()).detail;
      throw Error(
        typeof detail === "string" ? tr(detail) : "Check input · " + res.status,
      );
    }
    return res.json();
  }
  async function load(target = i) {
    try {
      const data = await api(target === 0 ? "overview" : "state");
      set(data);
      if (data.kinds) types(data.kinds);
    } catch (e) {
      if (String(e) !== "Error: Sign in") tell(String(e));
    }
  }
  async function act(path: string, body: any = {}) {
    wait(true);
    tell("");
    try {
      await api(path, body);
      if (path === "logout") {
        set(null);
        show([]);
        pick([]);
        page(0);
      } else {
        if (path === "run") {
          page(1);
          await load(1);
        } else await load();
        tell(
          path.startsWith("run")
            ? t("Discovery requested", "تم طلب البحث")
            : t("Saved", "تم الحفظ"),
        );
      }
    } catch (e) {
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const resize = () => menu(!mobile());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    void load();
  }, []);
  const running = d?.jobs.some((x: any) =>
    ["Queued", "Running"].includes(x.status),
  );
  useEffect(() => {
    if (!running || d?.external) return;
    let closed = false;
    let timer: number;
    async function poll() {
      if (!document.hidden) {
        try {
          const active = await api("progress");
          if (closed) return;
          if (!active.length) {
            await load();
            return;
          }
          set(
            (prev: any) =>
              prev && {
                ...prev,
                jobs: [
                  ...active,
                  ...prev.jobs.filter(
                    (job: any) => !["Running", "Queued"].includes(job.status),
                  ),
                ],
              },
          );
        } catch (e) {
          tell(String(e));
        }
      }
      if (!closed) timer = window.setTimeout(poll, 6000);
    }
    timer = window.setTimeout(poll, 6000);
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [running, d?.external, i]);
  useEffect(() => {
    document.documentElement.lang = localStorage.lang = ar ? "ar" : "en";
    localStorage.theme = dark ? "dark" : "light";
  }, [ar, dark]);
  function go(n: number) {
    if (n && d?.compact) void load(n);
    skip(0);
    decide("");
    category("");
    order("score");
    filterStage("");
    filterRegion("");
    page(n);
    if (mobile()) menu(false);
    search("");
    tell("");
    show([]);
  }
  const [decision, decide] = useState(""),
    [type, category] = useState(""),
    [sort, order] = useState("score");
  const [focus, focusOn] = useState(0);
  const [statement, attribute] = useState<any>(null);
  useEffect(() => {
    let current = true;
    attribute(null);
    if (i === 3 && id)
      void api("company/" + id + "/description")
        .then((result) => {
          if (current) attribute(result);
        })
        .catch((e) => {
          if (current) tell(String(e));
        });
    return () => {
      current = false;
    };
  }, [id, i]);
  function detail(n: number, oid = 0) {
    focusOn(oid);
    select(n);
    go(3);
  }
  const firms = new Map<number, any>(d?.companies.map((c: any) => [c.id, c]));
  const company = (n: number) => firms.get(n);
  const scores = new Map<number, any>(
    d?.scores.map((x: any) => [x.opportunity, x]),
  );
  const items: any[] =
    d?.opportunities
      .map((o: any) => ({
        ...o,
        score: scores.get(o.id),
        name: company(o.company)?.name,
      }))
      .sort(
        (a: any, b: any) =>
          (sort === "title"
            ? a.title.localeCompare(b.title)
            : sort === "recent"
              ? b.id - a.id
              : b.score.total - a.score.total) ||
          (b.score.breakdown.Preference ?? 0) -
            (a.score.breakdown.Preference ?? 0) ||
          (d.profiles[0].markets[b.market] ?? 0) -
            (d.profiles[0].markets[a.market] ?? 0),
      ) || [];
  const matches = (x: string) => x.toLowerCase().includes(q.toLowerCase());
  const empty = (
    <p className="empty">
      {t("No matching records yet.", "لا توجد نتائج بعد")}
    </p>
  );
  const save = t("Save", "حفظ");
  const run = (
    <button
      className="primary"
      disabled={running || busy}
      onClick={() =>
        d.sources.some((s: any) => s.enabled) ? act("run") : go(16)
      }
    >
      <Play size={15} />
      {d?.sources.some((s: any) => s.enabled)
        ? t("Run discovery", "بدء البحث")
        : t("Add source", "إضافة مصدر")}
    </button>
  );
  const exports = (kind: string) => (
    <div className="row">
      {["csv", "json"].map((ext) => (
        <a
          key={ext}
          href={
            "/api/export/" +
            kind +
            "/" +
            ext +
            (kind === "opportunities" && chosen.length
              ? "?ids=" + chosen.join(",")
              : "")
          }
        >
          {ext.toUpperCase()}
        </a>
      ))}
    </div>
  );
  const batchSize = 50;
  function pager(count: number) {
    return (
      count > batchSize && (
        <div className="row">
          <button
            disabled={offset === 0}
            onClick={() => skip(Math.max(0, offset - batchSize))}
          >
            {t("Previous", "السابق")}
          </button>
          <span>
            {offset + 1}–{Math.min(count, offset + batchSize)} / {count}
          </span>
          <button
            disabled={offset + batchSize >= count}
            onClick={() => skip(offset + batchSize)}
          >
            {t("Next", "التالي")}
          </button>
        </div>
      )
    );
  }
  function table(data: any[]) {
    return data.length ? (
      <>
        {i !== 0 && (
          <p>
            {data.length} {t("results", "نتيجة")} ·{" "}
            {chosen.length
              ? t("Selected for export", "محدد للتصدير") + " " + chosen.length
              : t(
                  "Export includes all opportunities unless rows are selected",
                  "يشمل التصدير كل الفرص ما لم تُحدد صفوف",
                )}
          </p>
        )}
        {pager(data.length)}
        <table>
          <thead>
            <tr>
              {[
                t("Opportunity", "الفرصة"),
                t("Company", "الشركة"),
                t("Market", "السوق"),
                t("Eligibility", "الأهلية"),
                t("Stage", "المرحلة"),
                t("Score", "التقييم"),
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.slice(offset, offset + batchSize).map((o) => (
              <tr key={o.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={o.title}
                    checked={chosen.includes(o.id)}
                    onChange={(e) =>
                      pick(
                        e.target.checked
                          ? [...chosen, o.id]
                          : chosen.filter((n) => n !== o.id),
                      )
                    }
                  />{" "}
                  <button
                    className="link"
                    onClick={() => detail(o.company, o.id)}
                  >
                    {o.title}
                  </button>
                </td>
                <td>{o.name}</td>
                <td>{o.market}</td>
                <td>{tr(o.remote)}</td>
                <td>{tr(o.status)}</td>
                <td>
                  <Score total={o.score.total} />{" "}
                  <small>{tr(o.score.breakdown.Decision)}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    ) : (
      empty
    );
  }
  function contacts(data: any[]) {
    return data.length ? (
      <>
        {pager(data.length)}
        {list(data.slice(offset, offset + batchSize), (x) => (
          <div className="row">
            <b>{company(x.company)?.name}</b>
            <a href={x.url}>{x.channel}</a>
            <mark>{tr(x.status)}</mark>
            {d.verifier && x.status === "Domain Valid" && (
              <button
                onClick={() =>
                  confirm(
                    t(
                      "Send this address to your configured verification service?",
                      "إرسال العنوان للتحقق؟",
                    ),
                  ) && act("verify/" + x.id)
                }
              >
                {t("Verify mailbox", "تحقق من البريد")}
              </button>
            )}
            <small>{x.checked?.slice(0, 10)}</small>
            <button
              onClick={() =>
                navigator.clipboard
                  .writeText(x.channel)
                  .then(() => tell(t("Copied", "تم النسخ")))
              }
            >
              {t("Copy", "نسخ")}
            </button>
            <button
              onClick={() =>
                confirm(t("Delete contact?", "حذف جهة الاتصال؟")) &&
                act("contact/" + x.id, undefined)
              }
            >
              {t("Delete", "حذف")}
            </button>
          </div>
        ))}
      </>
    ) : (
      empty
    );
  }
  const c = d && company(id),
    p = d?.profiles[0],
    s = d?.settings,
    r = d?.today;
  const find = (
    <input
      type="search"
      placeholder={t("Search records", "البحث")}
      value={q}
      onChange={(e) => {
        skip(0);
        search(e.target.value);
      }}
    />
  );
  const refine = (o: any) =>
    (!decision || o.score.breakdown.Decision === decision) &&
    (!type || o.score.breakdown.Category === type);
  const filters = (
    <div className="row">
      <select
        aria-label={t("Match status", "حالة المطابقة")}
        value={decision}
        onChange={(e) => {
          decide(e.target.value);
          skip(0);
          focusOn(0);
        }}
      >
        <option value="">{t("All evaluations", "جميع التقييمات")}</option>
        {["Qualified", "Review", "Rejected"].map((x) => (
          <option key={x} value={x}>
            {tr(x)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("Type", "النوع")}
        value={type}
        onChange={(e) => {
          category(e.target.value);
          skip(0);
          focusOn(0);
        }}
      >
        <option value="">{t("All types", "جميع الأنواع")}</option>
        {[
          "employment",
          "freelance",
          "contract",
          "request",
          "funding",
          "launch",
          "directory",
        ].map((x) => (
          <option key={x} value={x}>
            {tr(x)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("Sort", "ترتيب")}
        value={sort}
        onChange={(e) => {
          order(e.target.value);
          skip(0);
        }}
      >
        <option value="score">{t("Best match", "الأفضل")}</option>
        <option value="recent">{t("Recently added", "الأحدث")}</option>
        <option value="title">{t("Title", "العنوان")}</option>
      </select>
    </div>
  );
  const heading = t("Lead pipeline", "الفرص");
  const controls = (
    <>
      <button
        onClick={() => {
          tell("");
          lang(!ar);
        }}
      >
        {ar ? "EN" : "العربية"}
      </button>
      <button aria-label="Theme" onClick={() => theme(!dark)}>
        <Moon size={17} />
      </button>
    </>
  );
  function content() {
    if (i === 0)
      return (
        <>
          <div className="stats">
            {[
              [t("Candidate companies today", "شركات مرشحة اليوم"), r.relevant],
              [t("New companies", "شركات جديدة"), r.companies],
              [t("Published channels", "قنوات منشورة"), r.published],
              [
                t("High priority", "أولوية عالية"),
                d.high ?? items.filter((o) => o.score.total >= 70).length,
              ],
            ].map(([k, v]) => (
              <section key={k}>
                <p>{k}</p>
                <strong>{v}</strong>
              </section>
            ))}
          </div>
          <section>
            <div className="row justify-between">
              <b>
                {t("Daily target", "الهدف اليومي")} · {r.matching_listings} /{" "}
                {s.target}
              </b>
              <small>Africa/Cairo</small>
            </div>
            <progress value={r.matching_listings} max={s.target} />
          </section>
          <div className="grid md:grid-cols-2 gap-4">
            {[r.markets, r.demand].map((obj, n) => (
              <section key={n}>
                <h2>
                  {n
                    ? t("Skill demand", "المهارات المطلوبة")
                    : t("Markets today", "الأسواق اليوم")}
                </h2>
                {Object.keys(obj).length
                  ? Object.keys(obj)
                      .slice(0, 6)
                      .map((k) => (
                        <div key={k}>
                          {k} · {obj[k]}
                          <progress
                            max={Math.max(...(Object.values(obj) as number[]))}
                            value={obj[k]}
                          />
                        </div>
                      ))
                  : empty}
              </section>
            ))}
          </div>
          <section>
            <h2>{heading}</h2>
            {table(items.slice(0, 8))}
          </section>
        </>
      );
    if (i === 1)
      return (
        <section>
          {d.hosted && (
            <p>
              {t(
                "Local scheduling runs only while the server is awake. External scheduling requires an available runner.",
                "تعمل الجدولة المحلية أثناء تشغيل الخادم فقط. تتطلب الجدولة الخارجية عاملًا متاحًا.",
              )}
            </p>
          )}
          {d.external && (
            <p>
              {t(
                "GitHub Actions processes queued jobs. Refresh for updates.",
                "تتم معالجة المهام عبر GitHub Actions. حدّث الصفحة لعرض النتائج.",
              )}{" "}
              <button onClick={() => void load()}>
                {t("Refresh", "تحديث")}
              </button>
            </p>
          )}
          {d.jobs.length
            ? list(d.jobs, (j) => (
                <>
                  <b>
                    #{j.id} · {tr(j.status)}
                  </b>{" "}
                  {j.created} ·{" "}
                  {Math.round(
                    (Date.parse(j.updated) - Date.parse(j.created)) / 1000,
                  )}
                  s {pretty({ ...j.stats, errors: j.errors })}
                  {["Running", "Queued"].includes(j.status) ? (
                    <button onClick={() => act("cancel/" + j.id)}>
                      {t("Cancel", "إلغاء")}
                    </button>
                  ) : (
                    ["Cancelled", "Partial"].includes(j.status) && (
                      <button onClick={() => act("run?resume=" + j.id)}>
                        {t("Resume", "استئناف")}
                      </button>
                    )
                  )}
                </>
              ))
            : empty}
        </section>
      );
    if (i === 2 || (i === 3 && !c))
      return (
        <section>
          {find}
          {d.companies.length
            ? list(
                d.companies.filter((x: any) => matches(x.name)),
                (x) => (
                  <div className="row">
                    <button className="link" onClick={() => detail(x.id)}>
                      {x.name}
                    </button>
                    <a href={x.website}>{x.website}</a>
                    <small>{x.checked}</small>
                  </div>
                ),
              )
            : empty}
        </section>
      );
    if (i === 4)
      return (
        <section>
          {find}
          {exports("contacts")}
          {contacts(
            d.contacts.filter((x: any) =>
              matches(
                [x.channel, company(x.company)?.name, x.status].join(" "),
              ),
            ),
          )}
        </section>
      );
    if (i === 3)
      return (
        <>
          <section>
            <h2>{c.name}</h2>
            <a href={c.website}>{c.website}</a>
            <p>
              {t("Last successful source check", "آخر فحص ناجح للمصدر")} ·{" "}
              {c.checked || "—"}
            </p>
            <p>
              {t("Recorded listings", "الفرص المسجلة")} ·{" "}
              {items.filter((x) => x.company === id).length} ·{" "}
              {t("Qualified", "مؤهلة")} ·{" "}
              {
                items.filter(
                  (x) =>
                    x.company === id &&
                    x.score.breakdown.Decision === "Qualified",
                ).length
              }
            </p>
            {statement && (
              <section>
                <b>
                  {t(
                    "Employer statement from a listing",
                    "وصف صاحب العمل في إعلان",
                  )}
                </b>
                <p>{statement.description}</p>
                <a href={statement.source}>{t("Source", "المصدر")} ↗</a> ·{" "}
                <bdi>{statement.collected.slice(0, 10)}</bdi>
              </section>
            )}
            {c.facts ? (
              pretty(c.facts)
            ) : (
              <p>
                {t(
                  "No independent company page on file. Add an authorized company source.",
                  "لا توجد معلومات موثقة بعد",
                )}
              </p>
            )}
            {focus ? (
              <button
                onClick={() => {
                  focusOn(0);
                  skip(0);
                }}
              >
                {t("All opportunities", "كل الفرص")}
              </button>
            ) : (
              <>
                {find}
                {filters}
                {table(
                  items.filter(
                    (x) => x.company === id && refine(x) && matches(x.title),
                  ),
                )}
              </>
            )}
            {contacts(
              d.contacts.filter(
                (x: any) =>
                  x.company === id &&
                  (x.channel.includes("@") ||
                    !items.some((o) => o.url === x.channel) ||
                    items.some((o) => o.id === focus && o.url === x.channel)),
              ),
            )}
          </section>
          {items
            .filter(
              (x) => x.company === id && x.id === focus && matches(x.title),
            )

            .map((o) => (
              <section key={o.id}>
                <a href={o.url}>{o.title} ↗</a>
                <p>
                  {o.location} · {tr(o.remote)} · {tr(o.status)}
                  <br />
                  {o.listed === 0
                    ? t("Absent from latest board", "لم يظهر في أحدث فحص")
                    : o.seen
                      ? t("Last seen", "آخر ظهور")
                      : t("Availability unverified", "التوفر غير مؤكد")}{" "}
                  {o.seen && (
                    <bdi>
                      {new Date(o.seen).toLocaleString(ar ? "ar-EG" : "en-US")}
                    </bdi>
                  )}
                </p>
                <mark>{o.score.total} / 100</mark> {tr(o.score.priority)} ·{" "}
                {tr(o.score.confidence)} · {tr(o.score.quality)}
                {pretty(
                  Object.fromEntries(
                    Object.entries(o.score.breakdown).map(([k, v]) => [
                      k === "Reliable"
                        ? t(
                            "Application link recorded",
                            "تم تسجيل رابط التقديم",
                          )
                        : tr(k),
                      k === "Reasons" && Array.isArray(v)
                        ? v.map(tr)
                        : typeof v === "string"
                          ? tr(v)
                          : typeof v === "boolean"
                            ? v
                              ? t("Yes", "نعم")
                              : t("No", "لا")
                            : v,
                    ]),
                  ),
                )}
                <p>
                  {d.signals
                    .filter((x: any) => x.opportunity === o.id)
                    .map((x: any) => tr(x.label) + " (" + tr(x.mode) + ")")
                    .join(" · ")}
                </p>
                <p>
                  {t("Suggested approach", "النهج المقترح")} ·{" "}
                  {o.score.breakdown.Decision === "Qualified"
                    ? t(
                        "Show a relevant project for ",
                        "اعرض مشروعًا ذا صلة بـ ",
                      ) +
                      o.title +
                      " (" +
                      o.score.breakdown.Matched.slice(0, 3).join(", ") +
                      ")"
                    : t("Review fit", "راجع التوافق")}{" "}
                  ·{" "}
                  {t(
                    "Confirm location and work authorization through the published channel.",
                    "تحقق من الموقع وتصريح العمل عبر القناة المنشورة.",
                  )}
                </p>
                <div className="row">
                  <button
                    onClick={() =>
                      api("evidence/" + o.id)
                        .then(show)
                        .catch((e) => tell(String(e)))
                    }
                  >
                    {t("Evidence", "الأدلة")}
                  </button>
                  <button onClick={() => act("research/" + o.id)}>
                    {t("Analyze with AI", "تحليل ذكي")}
                  </button>
                </div>
                {proof
                  .filter((x) => x.opportunity === o.id)
                  .map((x) => (
                    <pre key={x.id}>
                      {x.created} · #{x.source} {x.body}
                    </pre>
                  ))}
                <form
                  onSubmit={(e) => {
                    const f = form(e);
                    act("crm/" + o.id, {
                      ...f,
                      feedback: +f.feedback,
                      adjustment: +f.adjustment,
                    });
                  }}
                >
                  <div className="row">
                    <label>
                      CRM
                      <select name="status" defaultValue={o.status}>
                        {statuses.map((x) => (
                          <option key={x} value={x}>
                            {tr(x)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("Feedback", "الرأي")}
                      <select name="feedback" defaultValue={o.feedback}>
                        {opts(["0", "1", "-1"])}
                      </select>
                    </label>
                    <label>
                      {t("Adjustment", "التعديل")}
                      <input
                        type="number"
                        min="-100"
                        max="100"
                        name="adjustment"
                        defaultValue={o.adjustment}
                      />
                    </label>
                    <label>
                      {t("Follow-up", "متابعة")}
                      <input type="date" name="due" />
                    </label>
                  </div>
                  <label>
                    {t("Tags", "الوسوم")}
                    <input name="tags" />
                  </label>
                  <label>
                    {t("Notes", "ملاحظات")}
                    <textarea name="note" />
                  </label>
                  <button>{save}</button>
                </form>
                {list(
                  d.activities.filter((x: any) => x.opportunity === o.id),
                  (x) => (
                    <p>
                      {x.created} · {tr(x.status)} · {x.tags} · {x.note}
                    </p>
                  ),
                )}
              </section>
            ))}
          <section>
            <h2>{titles[10]}</h2>
            {list(
              d.research.filter((x: any) => x.company === id),
              (x) => pretty(x),
            )}
          </section>
        </>
      );
    if (i === 10)
      return (
        <section>
          {s.provider === "off" && (
            <button onClick={() => go(17)}>
              {t("Configure AI", "تهيئة الذكاء الاصطناعي")}
            </button>
          )}
          {list(d.research, (x) => pretty(x))}
          {table(items)}
        </section>
      );
    if (i === 11 || i === 12)
      return (
        <>
          <Professional
            key={i}
            ar={ar}
            portfolio={i === 12}
            initial={p.details}
            api={api}
            reload={load}
          />
          <form
            onSubmit={(e) => {
              const f = form(e);
              const markets = Object.fromEntries(
                Object.keys(p.markets).map((k) => [
                  k,
                  Number(f["market-" + k]),
                ]),
              );
              act("profile", {
                experience: f.experience,
                portfolio: f.portfolio,
                projects: f.projects,
                availability: f.availability,
                skills: f.skills.split(","),
                markets,
              });
            }}
          >
            {[
              "experience",
              "portfolio",
              "projects",
              "availability",
              "skills",
            ].map((k, n) => (
              <label
                key={k}
                style={{ display: (i === 12) !== (n === 1) ? "none" : "grid" }}
              >
                {ar
                  ? [
                      "الخبرة",
                      "الأعمال",
                      "المشاريع المفضلة",
                      "التفرغ",
                      "المهارات",
                      "الأسواق",
                    ][n]
                  : k}
                <textarea
                  name={k}
                  defaultValue={
                    n === 4
                      ? d.skills
                          .map((x: any) => x.name)
                          .reverse()
                          .join(", ")
                      : p[k] || ""
                  }
                />
              </label>
            ))}
            <fieldset hidden={i === 12}>
              <legend>
                {t(
                  "Market allocation · total 100%",
                  "توزيع الأسواق · المجموع ١٠٠٪",
                )}
              </legend>
              <div className="fields">
                {Object.keys(p.markets).map((k) => (
                  <label key={k}>
                    {tr(k)} %
                    <input
                      type="number"
                      name={"market-" + k}
                      min={0}
                      max={100}
                      defaultValue={p.markets[k]}
                      required
                    />
                  </label>
                ))}
              </div>
            </fieldset>
            <button>{save}</button>
          </form>
        </>
      );
    if (i === 14)
      return (
        <section>
          {d.followups.length
            ? list(d.followups, (x) => {
                const o = items.find((y) => y.id === x.opportunity);
                return (
                  <div className="row">
                    <button
                      className="link"
                      onClick={() => detail(o.company, o.id)}
                    >
                      {o.title}
                    </button>
                    {x.due}{" "}
                    {x.closed ? (
                      "✓"
                    ) : (
                      <button onClick={() => act("close/" + x.id)}>
                        {t("Done", "تم")}
                      </button>
                    )}
                  </div>
                );
              })
            : empty}
        </section>
      );
    if (i === 15)
      return (
        <section>
          <div className="row">
            {["daily", "weekly", "monthly"].map((x, n) => (
              <button key={x} onClick={() => act("reports/" + x)}>
                {ar ? ["يومي", "أسبوعي", "شهري"][n] : x}
              </button>
            ))}
            {exports("reports")}
          </div>
          {list(d.reports, (x) => (
            <details>
              <summary>
                {tr(x.period)} ·{" "}
                <bdi>
                  {new Date(x.created).toLocaleString(ar ? "ar-EG" : "en-US")}
                </bdi>
              </summary>
              {pretty(x.data)}
            </details>
          ))}
        </section>
      );
    if (i === 16)
      return (
        <>
          <section>
            <h2>{t("Public Greenhouse boards", "لوحات Greenhouse العامة")}</h2>
            <p>
              {t(
                "Choose an authorized board to add. Run discovery to import current listings.",
                "اختر لوحة مصرحًا بها ثم شغّل الاكتشاف لاستيراد الفرص الحالية.",
              )}
            </p>
            {[
              ["Stripe", "stripe", "stripe.com"],
              ["Remote", "remotecom", "remote.com"],
              ["Canonical", "canonical", "canonical.com"],
              ["GitLab", "gitlab", "gitlab.com"],
              ["Grafana Labs", "grafanalabs", "grafana.com"],
              ["Elastic", "elastic", "elastic.co"],
            ].map(([name, board, domain]) => (
              <button
                key={board}
                disabled={
                  busy ||
                  d.sources.some(
                    (x: any) => x.kind === "greenhouse" && x.board === board,
                  )
                }
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Confirm permission to read this public board",
                        "تأكيد الإذن بقراءة هذه اللوحة العامة",
                      ),
                    )
                  )
                    void act("sources", {
                      kind: "greenhouse",
                      name,
                      board,
                      website: "https://" + domain,
                    });
                }}
              >
                {name}
              </button>
            ))}
          </section>
          <form onSubmit={(e) => act("sources", form(e))}>
            <label>
              {t("Source", "المصدر")}
              <select name="kind">{opts(kinds)}</select>
            </label>
            <label>
              {t(
                "Board slug, hiring thread ID or approved feed URL",
                "معرف اللوحة أو رابط معتمد",
              )}
              <input required name="board" />
            </label>
            <label>
              {t("Official company name (except HN)", "اسم الشركة باستثناء HN")}
              <input name="name" />
            </label>
            <label>
              {t("Official website", "الموقع الرسمي")}
              <input type="url" name="website" />
            </label>
            <label className="row">
              <input type="checkbox" required />
              {t(
                "I have permission to access this source.",
                "لدي إذن باستخدام المصدر",
              )}
            </label>
            <button>{save}</button>
          </form>
          <section>
            {list(d.sources, (x) => (
              <div className="row">
                {x.kind} · {x.board} {x.error}
                <button onClick={() => act("toggle/" + x.id)}>
                  {x.enabled ? t("Disable", "تعطيل") : t("Enable", "تفعيل")}
                </button>
              </div>
            ))}
          </section>
        </>
      );
    if (i === 18)
      return (
        <section>
          {pretty({
            [t("Last scheduled worker check-in", "آخر اتصال للعامل المجدول")]:
              d.scheduler || t("No check-in recorded", "لم يُسجّل اتصال"),
            database: d.backend,
            redisConfigured: d.queue,
            metrics: r,
            audit: d.audit,
          })}
        </section>
      );
    if (i === 17 || i === 19)
      return (
        <>
          {i === 19 && (
            <form
              onSubmit={(e) => {
                const data = form(e);
                if (data.replacement !== data.repeat) {
                  tell(t("Passwords differ", "كلمتا المرور مختلفتان"));
                  return;
                }
                e.currentTarget.reset();
                void act("account/password", {
                  current: data.current,
                  replacement: data.replacement,
                });
              }}
            >
              <h2>{t("Owner account", "حساب المالك")}</h2>
              <label>
                {t("Current password", "كلمة المرور الحالية")}
                <input
                  autoComplete="current-password"
                  type="password"
                  name="current"
                  required
                />
              </label>
              <label>
                {t(
                  "New password · 20 characters minimum",
                  "كلمة المرور الجديدة · ٢٠ حرفاً على الأقل",
                )}
                <input
                  autoComplete="new-password"
                  type="password"
                  name="replacement"
                  minLength={20}
                  maxLength={256}
                  required
                />
              </label>
              <label>
                {t("Repeat new password", "تأكيد كلمة المرور")}
                <input
                  autoComplete="new-password"
                  type="password"
                  name="repeat"
                  required
                />
              </label>
              <button>
                {t(
                  "Change password and sign out other sessions",
                  "تغيير كلمة المرور وتسجيل الخروج من الجلسات الأخرى",
                )}
              </button>
            </form>
          )}
          <form
            onSubmit={(e) => {
              const f = form(e);
              act("settings", {
                ...s,
                ...(i === 17
                  ? { ...f, automatic: !!f.automatic }
                  : {
                      target: +f.target,
                      company_limit: +f.company_limit,
                      source_limit: +f.source_limit,
                      weights: f.weights.split(",").map(Number),
                      hour: +f.hour,
                      retention: +f.retention,
                      email: !!f.email,
                    }),
              });
            }}
          >
            {i === 17 ? (
              <>
                {["provider", "fallback"].map((k, n) => (
                  <label key={k}>
                    {ar ? ["المزود", "البديل"][n] : k}
                    <select name={k} defaultValue={s[k]}>
                      {opts([
                        "off",
                        ...(d.providers.includes("ollama")
                          ? ["ollama", "llama"]
                          : []),
                        "groq",
                        "openai",
                        "gemini",
                      ])}
                    </select>
                  </label>
                ))}
                <label>
                  {t("Model", "النموذج")}
                  <input
                    placeholder="openai/gpt-oss-20b"
                    name="model"
                    defaultValue={s.model}
                  />
                </label>
                <label className="row">
                  <input
                    type="checkbox"
                    name="automatic"
                    defaultChecked={s.automatic}
                  />
                  {t(
                    "Automatically send up to three candidate listings per run to the selected AI providers",
                    "إرسال ثلاث فرص مرشحة كحد أقصى لكل تشغيل إلى مزودي الذكاء المختارين",
                  )}
                </label>
                <p>
                  {t("Configured providers", "المزودون المهيأون")} ·{" "}
                  {d.providers.join(", ") || t("None", "لا يوجد")}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async (e) => {
                    const f = Object.fromEntries(
                      new FormData(e.currentTarget.form!),
                    );
                    wait(true);
                    status(null);
                    tell("");
                    try {
                      status(
                        await api("providers/test", {
                          ...s,
                          ...f,
                          automatic: !!f.automatic,
                        }),
                      );
                    } catch (err) {
                      tell(String(err));
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  {t("Test inference", "اختبار الاستدلال")}
                </button>
                {health && (
                  <section>
                    <b>
                      {health.error
                        ? t("Test failed", "فشل الاختبار")
                        : t("Inference succeeded", "نجح الاستدلال")}
                    </b>
                    {pretty(health)}
                  </section>
                )}
                <h2>{t("Recent AI requests", "طلبات الذكاء الأخيرة")}</h2>
                {d.ai_history.length
                  ? d.ai_history.map((x: any, index: number) => (
                      <p key={index}>
                        {x.created} · {x.provider} / {x.model} · {tr(x.purpose)}{" "}
                        · {x.error || t("Success", "نجاح")} · {x.tokens ?? "—"}{" "}
                        {t("tokens", "رمز")} · {x.latency_ms ?? "—"} ms
                      </p>
                    ))
                  : empty}
              </>
            ) : (
              <>
                {[
                  "target",
                  "weights",
                  "retention",
                  "hour",
                  "company_limit",
                  "source_limit",
                ].map((k, n) => (
                  <label key={k}>
                    {ar
                      ? [
                          "الهدف",
                          "الأوزان · التقنية، المشاريع، الموقع، الخبرة، التوظيف، اللغة، المجال",
                          "مدة الاحتفاظ بالأيام",
                          "ساعة القاهرة، -1 للتعطيل",
                          "الحد اليومي للترشيحات لكل شركة",
                          "الحد اليومي للترشيحات لكل مصدر",
                        ][n]
                      : [
                          "Daily target",
                          "Weights · technical, projects, geography, seniority, employment, language, industry",
                          "Contact retention (days)",
                          "Discovery hour Cairo (-1 disabled)",
                          "Daily shortlist per company",
                          "Daily shortlist per source",
                        ][n]}
                    <input
                      name={k}
                      defaultValue={String(
                        s[k] ?? (k === "company_limit" ? 10 : 40),
                      )}
                    />
                  </label>
                ))}
                <label className="row">
                  <input
                    type="checkbox"
                    name="email"
                    defaultChecked={s.email}
                  />
                  {t("Email daily report to owner", "إرسال التقرير للمالك")}
                </label>
              </>
            )}
            <button>{save}</button>
          </form>
        </>
      );
    return (
      <section>
        {i === 13 && (
          <div className="row">
            {statuses.map((x) => (
              <button
                key={x}
                onClick={() => {
                  filterStage(x);
                  skip(0);
                }}
              >
                {tr(x)} · {items.filter((o) => o.status === x).length}
              </button>
            ))}
          </div>
        )}
        <div className="row justify-between">
          {find}
          <select
            aria-label={t("Stage", "المرحلة")}
            value={stage}
            onChange={(e) => {
              skip(0);
              filterStage(e.target.value);
            }}
          >
            <option value="">{t("All stages", "كل المراحل")}</option>
            {statuses.map((x) => (
              <option key={x} value={x}>
                {tr(x)}
              </option>
            ))}
          </select>
          <select
            aria-label={t("Market", "السوق")}
            value={region}
            onChange={(e) => {
              skip(0);
              filterRegion(e.target.value);
            }}
          >
            <option value="">{t("All markets", "كل الأسواق")}</option>
            {opts([...new Set<string>(items.map((x) => x.market))].sort())}
          </select>
          {filters}
          {exports("opportunities")}
        </div>
        {table(
          items.filter(
            (o) =>
              refine(o) &&
              (!region || o.market === region) &&
              (!stage || o.status === stage) &&
              visible(i, o) &&
              matches(
                [
                  o.title,
                  o.name,
                  o.status,
                  o.market,
                  o.location,
                  o.remote,
                  ...o.score.breakdown.Matched,
                ].join(" "),
              ),
          ),
        )}
      </section>
    );
  }
  return (
    <div dir={ar ? "rtl" : "ltr"} className={"shell " + (dark ? "dark" : "")}>
      {d && open && (
        <aside>
          <div className="brand">
            <Radar />
            ClientRadar{" "}
            {mobile() && (
              <button aria-label="Close" onClick={() => menu(false)}>
                <X />
              </button>
            )}
          </div>
          {titles.map((x, n) => {
            const Icon = icons[n];
            return (
              <div key={n}>
                {[0, 5, 11, 16].includes(n) && (
                  <small>
                    {
                      (
                        {
                          0: t("WORKSPACE", "مساحة العمل"),
                          5: t("INTELLIGENCE", "التحليل"),
                          11: t("RELATIONSHIPS", "العلاقات"),
                          16: t("SYSTEM", "النظام"),
                        } as any
                      )[n]
                    }
                  </small>
                )}
                <button
                  className={i === n ? "active" : ""}
                  onClick={() => go(n)}
                >
                  <Icon size={16} />
                  {x}
                </button>
              </div>
            );
          })}
        </aside>
      )}
      <main>
        <header>
          {d && (
            <button aria-label="Menu" onClick={() => menu(!open)}>
              <Menu size={17} />
            </button>
          )}
          <b className="flex-1">{d ? "ClientRadar" : "ClientRadar AI"}</b>
          {controls}
          {d && (
            <>
              <button aria-label="Refresh" onClick={() => void load()}>
                <RefreshCw size={17} />
              </button>
              <button aria-label="Logout" onClick={() => act("logout")}>
                <LogOut size={17} />
              </button>
            </>
          )}
        </header>
        {d ? (
          <article key={i}>
            <div className="row justify-between">
              <h1>{titles[i]}</h1>
              {run}
            </div>
            {i && d.compact ? (
              <p>{t("Loading records…", "جارٍ تحميل البيانات…")}</p>
            ) : (
              content()
            )}
          </article>
        ) : d === null ? (
          <article className="max-w-md mx-auto mt-16">
            <form onSubmit={(e) => act("login", form(e))}>
              <Radar size={38} />
              <h1 className="my-5">{t("Owner sign in", "دخول المالك")}</h1>
              <label>
                {t("Password", "كلمة المرور")}
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <button className="primary">{t("Sign in", "دخول")}</button>
            </form>
          </article>
        ) : (
          <p>…</p>
        )}
        {(msg || busy) && (
          <button className="toast" role="status" onClick={() => tell("")}>
            {busy ? "…" : msg}
          </button>
        )}
      </main>
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
if (import.meta.env.MODE === "edge") {
  import("./Workspace").then(({ Workspace }) => root.render(<Workspace />));
} else root.render(<App />);
