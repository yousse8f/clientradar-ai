import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  Compass,
  PanelLeft,
  Search,
  Plus,
  Bell,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
  ChevronRight,
  Menu,
  LogOut,
  X,
  Languages,
  ArrowUpRight,
  Radio,
  Calendar,
  FileText,
  Check,
  Settings,
  Shield,
  Link2,
  Palette,
  User,
  Globe2,
  RefreshCw,
  Building,
  Layers,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "./studio.css";
export function Brand() {
  return (
    <div className="word">
      <span className="mark">
        <Compass size={24} />
      </span>
      <span>
        ClientRadar <b>AI</b>
      </span>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLInputElement>(".searchBox")?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"studio popup " + (wide ? "wide" : "")}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="row split">
          <h2>{title}</h2>
          <button
            className="icon ghost"
            aria-label={document.dir === "rtl" ? "إغلاق" : "Close"}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Avatar({ data }: any) {
  const name = data.personal?.name || data.email?.split("@")[0] || "U";
  return data.avatar ? (
    <img className="avatar" alt="" src={data.avatar} />
  ) : (
    <span className="avatar">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((x: string) => x[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function useAppearance(p: any) {
  useEffect(() => {
    if (!p) return;
    const root = document.documentElement,
      m = matchMedia("(prefers-color-scheme: dark)");
    const paint = () =>
      root.classList.toggle(
        "dark",
        p.theme === "dark" || ((p.theme || "system") === "system" && m.matches),
      );
    paint();
    m.addEventListener("change", paint);
    root.dataset.accent = p.accent || "blue";
    root.dataset.density = p.density || "comfortable";
    root.dataset.motion = p.reduce ? "reduce" : "auto";
    return () => {
      m.removeEventListener("change", paint);
      delete root.dataset.accent;
      delete root.dataset.density;
      delete root.dataset.motion;
    };
  }, [p]);
}
export function alerts(d: any, t: any) {
  const p = d.preferences || {},
    m = d.metrics,
    x = d.personal || {},
    jobs = d.queue || [];
  return [
    [p.followups !== false && x.due, t("Follow-ups due|متابعات مستحقة"), 7],
    [
      p.qualified !== false && m.jobs + m.leads,
      t("Qualified opportunities|فرص مؤهلة"),
      3,
    ],
    [
      p.startups !== false && x.startups,
      t("Startup discoveries|شركات ناشئة"),
      11,
    ],
    [p.replies !== false && x.received, t("Replies logged|ردود مسجلة"), 14],
    [
      p.completed !== false &&
        jobs.filter((v: any) => v.state === "complete").length,
      t("Completed runs|مهام مكتملة"),
      9,
    ],
    [
      p.security !== false && x.security_count,
      t("Security events · 24h|أحداث الأمان خلال يوم"),
      10,
    ],
  ].filter((v) => v[0]);
}
export function Shell({
  children,
  t,
  pages,
  icons,
  page,
  go,
  data,
  api,
  act,
  lang,
  refresh,
  prefs,
  notify,
  settings,
}: any) {
  const [pop, open] = useState(""),
    [term, search] = useState(""),
    [hits, results] = useState<any[]>([]),
    [status, setStatus] = useState("");
  const top = useRef<HTMLDivElement>(null),
    notice = alerts(data, t);
  const group = [
    [t("Explore|استكشاف"), [0, 1, 11, 2, 3, 4]],
    [t("Workspace|مساحة العمل"), [5, 6, 7, 12, 13, 14]],
    [t("Insights|تحليلات"), [8, 9]],
  ] as [string, number[]][];
  const title = t(pages[page]),
    area = group.find((g) => g[1].includes(page))?.[0] || t("Account|الحساب");
  const close = () => open("");
  function navigate(i: number, k = "profile") {
    close();
    if (i === 10) settings(k);
    go(i);
  }
  function toggle(value: string) {
    open(pop === value ? "" : value);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open("find");
      }
      if (e.key === "Escape") close();
    }
    function click(e: PointerEvent) {
      if (
        !top.current?.contains(e.target as Node) &&
        !["find", "drawer"].includes(pop)
      )
        close();
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", click);
    };
  }, [pop]);
  useEffect(() => {
    let active = true;
    results([]);
    setStatus("");
    if (pop !== "find" || !term.trim()) return;
    setStatus(t("Searching…|جار البحث"));
    const timeout = setTimeout(async () => {
      const q = encodeURIComponent(term.trim()),
        responses = await Promise.allSettled([
          api("companies?q=" + q),
          api("list?view=jobs&q=" + q),
          api("profile"),
          api("items"),
        ]);
      if (!active) return;
      const all = responses
        .flatMap((r, i) =>
          r.status === "fulfilled"
            ? (i === 2 ? r.value.work || [] : r.value).map((item: any) => ({
                text: item.title || item.name || item.body,
                page: [4, 3, 6, 7][i],
                kind: item.kind,
              }))
            : [],
        )
        .filter((x: any) =>
          x.text?.toLowerCase().includes(term.trim().toLowerCase()),
        );
      results(all.slice(0, 15));
      setStatus(
        responses.some((r) => r.status === "rejected")
          ? t("Some sections are unavailable.|بعض الأقسام غير متاحة.")
          : all.length
            ? ""
            : t("No matching records|لا سجلات مطابقة"),
      );
    }, 280);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [term, pop]);
  const pref = data.preferences || {};
  const name = data.personal?.name || data.email?.split("@")[0];
  function nav(i: number) {
    const Icon = icons[i];
    return (
      <button
        key={i}
        data-nav={i}
        title={t(pages[i])}
        aria-label={t(pages[i])}
        aria-current={page === i ? "page" : undefined}
        onClick={() => navigate(i)}
      >
        <Icon />
        <span>{t(pages[i])}</span>
      </button>
    );
  }
  const rail = (
    <>
      <Brand />
      <nav>
        {group.map(([label, entries]) => (
          <div key={label}>
            <small>{label}</small>
            {entries.map(nav)}
          </div>
        ))}
      </nav>
      <footer>
        {nav(10)}
        {data.features?.cv === true && nav(15)}
        <button className="identity" onClick={() => navigate(10)} title={name}>
          <Avatar data={data} />
          <span>
            <b>{name}</b>
            <small>
              {data.personal?.title || t("Personal workspace|مساحة شخصية")}
            </small>
          </span>
        </button>
      </footer>
    </>
  );
  const actions = [
    [5, t("Add a CV|إضافة سيرة"), FileText],
    [6, t("Add project|إضافة مشروع"), Layers],
    [13, t("Track an application|تسجيل طلب"), Calendar],
    [1, t("Discovery|الاكتشاف"), Radio],
  ] as const;
  const sections = [
    ["profile", "My profile|ملفي", User],
    ["settings", "Account settings|إعدادات الحساب", Settings],
    ["security", "Security|الأمان", Shield],
    ["connections", "Connected accounts|الحسابات المرتبطة", Link2],
    ["appearance", "Appearance|المظهر", Palette],
  ] as const;
  return (
    <div className={"shell studio " + (pref.collapsed ? "railSmall" : "")}>
      <a className="skip" href="#content">
        {t("Skip to content|تخطي إلى المحتوى")}
      </a>
      <aside>{rail}</aside>
      <main>
        <header>
          <button
            className="icon ghost railToggle"
            aria-label={t("Toggle sidebar|تبديل الشريط الجانبي")}
            onClick={() => prefs({ collapsed: !pref.collapsed })}
          >
            <PanelLeft />
          </button>
          <button
            className="icon ghost mob"
            aria-label="Menu"
            onClick={() => open("drawer")}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>{area}</span>
            <ChevronRight size={14} />
            <b>{title}</b>
          </div>
          <div className="toolsBar" ref={top}>
            <button
              className="lookup"
              aria-label={t("Global search|بحث شامل")}
              onClick={() => {
                search("");
                open("find");
              }}
            >
              <Search />
              <span>{t("Search workspace|بحث في المساحة")}</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button
              className="icon primary shortcuts"
              aria-expanded={pop === "add"}
              aria-label={t("Quick actions|إجراءات سريعة")}
              onClick={() => toggle("add")}
            >
              <Plus />
            </button>
            <button
              className="icon ghost notify"
              aria-label={t("Notifications|الإشعارات")}
              aria-expanded={pop === "alerts"}
              onClick={() => toggle("alerts")}
            >
              <Bell />
              {!!notice.length && <i />}
            </button>
            <button
              className="ghost locale"
              id="language"
              onClick={lang}
              aria-label={t("العربية|English")}
            >
              <Languages />
              <span>{t("العربية|English")}</span>
            </button>
            <button
              className="icon ghost"
              id="appearance"
              aria-label={t("Appearance|المظهر")}
              aria-expanded={pop === "theme"}
              onClick={() => toggle("theme")}
            >
              <Sun />
            </button>
            <button
              className="ghost accountButton"
              aria-expanded={pop === "user"}
              id="account-menu"
              aria-label={t("My account|حسابي")}
              onClick={() => toggle("user")}
            >
              <Avatar data={data} />
              <ChevronDown />
            </button>
            {pop && !["drawer", "find"].includes(pop) && (
              <div
                className="fly"
                onBlur={(e) => {
                  if (
                    e.relatedTarget &&
                    !top.current?.contains(e.relatedTarget as Node)
                  )
                    close();
                }}
              >
                {pop === "user" && (
                  <>
                    <div className="accountName">
                      <b>{name}</b>
                      {!pref.privateMode && <p>{data.email}</p>}
                    </div>
                    {sections.map(([k, v, Icon]) => (
                      <button
                        key={k}
                        onClick={() =>
                          navigate(10, k === "settings" ? "profile" : k)
                        }
                      >
                        <Icon />
                        {t(v)}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        refresh();
                        close();
                        notify(t("Refreshing…|تحديث"));
                      }}
                    >
                      <RefreshCw />
                      {t("Refresh|تحديث")}
                    </button>
                    <button
                      className="danger"
                      aria-label="Logout"
                      onClick={() => {
                        close();
                        act("auth/logout", {});
                      }}
                    >
                      <LogOut />
                      {t("Sign out|تسجيل الخروج")}
                    </button>
                  </>
                )}
                {pop === "alerts" && (
                  <>
                    <h2>{t("Notifications|الإشعارات")}</h2>
                    {!notice.length && (
                      <p>{t("No current updates|لا تحديثات حالية")}</p>
                    )}
                    {notice.map(([n, k, i]) => (
                      <button key={k} onClick={() => navigate(i, "security")}>
                        <mark>{n}</mark>
                        {k}
                      </button>
                    ))}
                    <button onClick={() => navigate(10, "notifications")}>
                      <Settings />
                      {t("Preferences|التفضيلات")}
                    </button>
                  </>
                )}
                {pop === "theme" &&
                  (
                    [
                      ["light", "Light|فاتح", Sun],
                      ["dark", "Dark|داكن", Moon],
                      ["system", "System|النظام", Monitor],
                    ] as const
                  ).map(([k, v, I]) => (
                    <button
                      key={k}
                      data-theme={k}
                      onClick={() => {
                        prefs({ theme: k });
                        close();
                      }}
                    >
                      <I />
                      {t(v)}
                      {(pref.theme || "system") === k && <Check />}
                    </button>
                  ))}
                {pop === "add" &&
                  actions.map(([i, k, I]) => (
                    <button
                      key={k}
                      onClick={() => {
                        close();
                        go(i, i === 6 ? "create" : "");
                      }}
                    >
                      <I />
                      {k}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </header>
        {pop === "drawer" && (
          <Modal title={t("Navigation|التنقل")} close={close}>
            <div className="drawer">{rail}</div>
          </Modal>
        )}
        {pop === "find" && (
          <Modal
            title={t("Search workspace|البحث في مساحة العمل")}
            close={close}
          >
            <input
              className="searchBox"
              aria-label={t("Search workspace|البحث في مساحة العمل")}
              autoFocus
              type="search"
              value={term}
              placeholder={t(
                "Pages, companies, projects, jobs and notes|الصفحات والشركات والمشاريع والوظائف والملاحظات",
              )}
              onChange={(e) => search(e.target.value)}
            />
            <div className="results">
              {pages.map(
                (key: string, i: number) =>
                  t(key).toLowerCase().includes(term.toLowerCase()) && (
                    <button key={key} onClick={() => navigate(i)}>
                      <Globe2 />
                      {t(key)}
                    </button>
                  ),
              )}
              {hits.map((hit, i) => (
                <button
                  key={i}
                  onClick={() => {
                    close();
                    go(
                      hit.page,
                      hit.page === 7 ? hit.text : hit.text.slice(0, 80),
                    );
                  }}
                >
                  <Building />
                  {hit.text.slice(0, 80)}
                  <small>{t(pages[hit.page])}</small>
                </button>
              ))}
              <p role="status">{status}</p>
            </div>
          </Modal>
        )}
        {children}
      </main>
    </div>
  );
}
export function Overview({ data: d, t, go, date, run, busy, act }: any) {
  const m = d.metrics,
    p = d.personal || {},
    s = d.system;
  const stages = [
    ["Candidate|مرشح", m.candidate, "var(--action)"],
    ["Review|مراجعة", m.review, "var(--aqua)"],
    ["Rejected|مستبعد", m.rejected, "var(--muted)"],
    ["Pending|معلق", m.pending, "var(--faint)"],
  ];
  let sum = 0;
  return (
    <>
      <div className="headline">
        <div>
          <h1>{t("Overview|نظرة عامة")}</h1>
          <p>
            {p.name
              ? t("Welcome back, |مرحبًا، ") + p.name
              : t("Your opportunity pipeline|مسار الفرص الخاص بك")}
          </p>
        </div>
        {run}
      </div>
      <div className="pulse">
        {[
          [3, m.records, "Listings|الفرص"],
          [3, m.jobs, "Qualified jobs|وظائف مؤهلة"],
          [4, m.companies, "Hiring companies|شركات توظف"],
          [2, m.tenders, "Tender buyers|جهات الشراء"],
        ].map(([i, n, k]) => (
          <button key={k} onClick={() => go(i)}>
            <span>
              {t(k)}
              <ArrowUpRight />
            </span>
            <strong>{n ?? "—"}</strong>
          </button>
        ))}
      </div>
      {d.intelligence && (
        <section className="overviewEvidence">
          <div className="row split">
            <h2>{t("Discovery and workspace metrics|مؤشرات الاكتشاف ومساحة العمل")}</h2>
            <small>{t("Updated|آخر تحديث")} · {date(d.intelligence.observed)}</small>
          </div>
          <dl>
            {[
              ["New directory companies · 7 days|شركات جديدة في الدليل · ٧ أيام",d.intelligence.registry_recent],
              ["Employers with checked careers sources|جهات توظيف بمصادر وظائف مراجَعة",d.intelligence.verified_employers],
              ["Listings seen · 7 days|إعلانات مرصودة · ٧ أيام",d.intelligence.active],
              ["Your qualified matches|الفرص المؤهلة لملفك",m.jobs],
              ["Your matches in review|فرصك قيد المراجعة",m.review],
              ["Published contact addresses|عناوين تواصل منشورة",d.intelligence.published_contacts],
              ["Verified mailboxes|صناديق بريد متحقق منها",d.intelligence.verified_mailboxes],
              ["Resume versions|نسخ السير الذاتية",d.intelligence.resumes],
              ["Outreach drafts|مسودات التواصل",d.intelligence.outreach_drafts],
              ["Sent, reported by you|رسائل أبلغت بإرسالها",d.intelligence.reported_sent],
              ["Provider-confirmed sends|إرسال مؤكد من مزود البريد",null],
              ["Replies you logged|الردود التي سجلتها",p.received],
              ["AI successes · 24 hours|طلبات ذكاء اصطناعي ناجحة · ٢٤ ساعة",d.intelligence.ai_success],
              ["AI errors · 24 hours|أخطاء الذكاء الاصطناعي · ٢٤ ساعة",s.errors],
              ["Your remaining AI calls · 24 hours|طلبات الذكاء الاصطناعي المتبقية لك · ٢٤ ساعة",Math.max(0,(d.features?.aiLimit??0)-(s.calls??0))],
              ["Shared AI reservations left · UTC day|الحجوزات المشتركة المتبقية · يوم UTC",Math.max(0,12-(d.intelligence.reserved??0))],
            ].map(([label,value])=>(
              <div key={String(label)}>
                <dt>{t(label)}</dt>
                <dd>{value ?? t("Unavailable|غير متاح")}</dd>
              </div>
            ))}
          </dl>
          <p>{d.intelligence.discovery_updated
            ? t("Last source run|آخر تشغيل للمصادر")+" · "+date(d.intelligence.discovery_updated)
            : t("No source run has been recorded yet.|لم يُسجل تشغيل للمصادر بعد.")}</p>
        </section>
      )}
      <div className="overviewGrid">
        <section className="pipeline">
          <div className="row split">
            <h2>{t("Profile matching|مطابقة الملف")}</h2>
            <button className="ghost" onClick={() => go(5)}>
              {t("Review profile|مراجعة الملف")}
              <ArrowUpRight />
            </button>
          </div>
          <div className="distribution">
            <div className="matchRing">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="51"
                  fill="none"
                  stroke="var(--line)"
                  strokeWidth="11"
                />
                {stages.map(([k, n, c]) => {
                  const width = (100 * (n || 0)) / (m.records || 1),
                    pos = sum;
                  sum += width;
                  return (
                    <circle
                      key={k}
                      cx="60"
                      cy="60"
                      r="51"
                      transform="rotate(-90 60 60)"
                      fill="none"
                      stroke={c}
                      strokeWidth="11"
                      pathLength="100"
                      strokeDasharray={Math.max(0, width - 0.5) + " 100"}
                      strokeDashoffset={-pos}
                    />
                  );
                })}
              </svg>
              <div>
                <strong>
                  {m.records
                    ? Math.round(
                        (100 * (m.records - (m.pending || 0))) / m.records,
                      ) + "%"
                    : "—"}
                </strong>
                <small>{t("Scored|تم تقييمها")}</small>
              </div>
            </div>
            <div>
              {stages.map(([k, n, c]) => (
                <div key={k}>
                  <i style={{ background: c }} />
                  {t(k)}
                  <b>{n ?? "—"}</b>
                </div>
              ))}
            </div>
          </div>
          <div className="row split footnote">
            <span>
              {t("Evidence coverage|تغطية الأدلة")}{" "}
              <bdi dir="ltr">
                {m.documented ?? 0} / {m.records ?? 0}
              </bdi>
            </span>
            {!!m.pending && (
              <button disabled={busy} onClick={() => act("batch", {})}>
                {t("Score next batch|تقييم الدفعة التالية")}
              </button>
            )}
          </div>
        </section>
        <section>
          <div className="row split">
            <h2>{t("Discovery activity|نشاط الاكتشاف")}</h2>
            <button className="ghost" onClick={() => go(9)}>
              {t("View runs|المهام")}
              <ArrowUpRight />
            </button>
          </div>
          {!d.queue.length && (
            <p>
              {t(
                "Queue discovery to start matching your profile.|ابدأ الاكتشاف لمطابقة ملفك.",
              )}
            </p>
          )}
          {d.queue.slice(0, 4).map((j: any) => (
            <div className="runLine" key={j.id}>
              <Radio />
              <div>
                <b>
                  {j.board === "Profile matching"
                    ? t("Profile matching|مطابقة الملف")
                    : j.board}
                </b>
                <small>{date(j.slot)}</small>
              </div>
              <mark>
                {t(
                  (
                    {
                      complete: "Complete|مكتمل",
                      failed: "Failed|فشل",
                      running: "Running|قيد التشغيل",
                      queued: "Queued|بالانتظار",
                      paused: "Paused|متوقف",
                      cancelled: "Cancelled|ملغى",
                    } as any
                  )[j.state] || j.state,
                )}
              </mark>
            </div>
          ))}
          <div className="usage">
            {[
              [s.calls, d.features?.aiLimit, "AI calls|طلبات الذكاء"],
              [
                s.slots,
                d.features?.discoveryLimit,
                "Discovery runs|مهام الاكتشاف",
              ],
            ].map(([n, max, k]) => (
              <label key={k}>
                {t(k)} · {n} / {max}
                <progress max={max || 1} value={n || 0} />
              </label>
            ))}
          </div>
        </section>
      </div>
      <section>
        <h2>{t("Workspace activity|نشاط مساحة العمل")}</h2>
        <div className="ledger">
          {[
            ["startups", "Startups|شركات ناشئة", 11],
            ["saved", "Saved companies|شركات محفوظة", 7],
            ["cvs", "CV versions|السير الذاتية", 5],
            ["projects", "Projects|المشاريع", 6],
            ["drafts", "Drafts|المسودات", 12],
            ["sent", "Sent emails logged|رسائل مرسلة", 12],
            ["received", "Replies logged|ردود مسجلة", 14],
            ["replies", "Replied in CRM|ردود العملاء", 7],
            ["applications", "Applications|طلبات", 13],
            ["upcoming", "Upcoming follow-ups|متابعات قادمة", 7],
            ["due", "Due now|مستحقة الآن", 7],
            ["leads", "Qualified leads|عملاء مؤهلون", 2],
          ].map(([k, v, i]) => (
            <button key={k} onClick={() => go(i)}>
              {t(v)}
              <b>{p[k] ?? m[k] ?? "—"}</b>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
