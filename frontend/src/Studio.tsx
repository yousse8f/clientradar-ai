import { useOperationPending } from "./operationPending";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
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
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "./studio.css";
import "./identity.css";
export function RadarMark() {
  return (<svg viewBox="0 0 40 40" aria-hidden="true" width="32" height="32" fill="none">
          <g stroke="currentColor" strokeWidth="1">
            <circle cx="20" cy="20" r="15" opacity=".65" />
            <circle cx="20" cy="20" r="10" opacity=".45" />
            <circle cx="20" cy="20" r="5" opacity=".35" />
          </g>
          <g className="brand-sweep">
            <path d="M20 20V5a15 15 0 0 0-10.6 4.4Z" fill="#a5f2d1" opacity=".26"/>
            <path d="M20 20V5" stroke="#d8ffec" strokeWidth="1.5" strokeLinecap="round"/>
          </g>
          <circle cx="27" cy="13" r="1.8" fill="#dcffec"/>
          <circle className="brand-ping" cx="27" cy="13" r="2.8" stroke="#bdffdc"/>
          <circle cx="13" cy="25" r="1.3" fill="#92eac1"/>
          <circle cx="20" cy="20" r="1.5" fill="white"/>
        </svg>);
}
export function DelayedRadar({ label }: { label: string }) {
  const [visible, show] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => show(true), 400);
    return () => window.clearTimeout(timer);
  }, []);
  return <span className="inline-radar" role={visible ? "status" : undefined} aria-label={visible ? label : undefined}>{visible && <RadarMark />}</span>;
}
export function Brand() {
  return (
    <div className="word radar-brand" dir="ltr" title="ClientRadar AI">
      <span className="mark" aria-hidden="true">
        <RadarMark />
      </span>
      <span className="brand-type">Client<wbr/>Radar <b>AI</b></span>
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
    root.dataset.density = p.density || "comfortable";
    root.dataset.motion = p.reduce ? "reduce" : "auto";
    return () => {
      m.removeEventListener("change", paint);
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
  settings,
}: any) {
  const operationPending = useOperationPending();
  const [pop, open] = useState(""),
    [term, search] = useState(""),
    [hits, results] = useState<any[]>([]),
    [status, setStatus] = useState("");
  const top = useRef<HTMLDivElement>(null),
    notice = alerts(data, t);
  const group = [
    [t("Workspace|مساحة العمل"), [0, 1, 4, 3, 2, 11]],
    [t("Career|المسار المهني"), [5, 6, ...(data.features?.cv === true ? [16] : [])]],
    [t("Outreach|التواصل"), [12, 13, 7, 14]],
    [t("Activity|النشاط"), [8, 9]],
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
      <nav aria-label={t("Workspace navigation|التنقل في مساحة العمل")}>
        {group.map(([label, entries]) => (
          <div key={label}>
            <small>{label}</small>
            {entries.map(nav)}
          </div>
        ))}
      </nav>

    </>
  );
  const actions = [
    [5, t("Add a CV|إضافة سيرة"), FileText],
    [6, t("Add project|إضافة مشروع"), Layers],
    [13, t("Track an application|تسجيل طلب"), Calendar],
    [1, t("Discovery|الاكتشاف"), Radio],
  ] as const;
  const contextualActions = [...actions].sort(([a], [b]) => Number(b === page) - Number(a === page));
  const sections = [
    ["professional", "Professional profile|الملف المهني", User],
    ["settings", "Account settings|إعدادات الحساب", Settings],
    ["security", "Security|الأمان", Shield],
    ["connections", "Connected accounts|الحسابات المرتبطة", Link2],
    ["appearance", "Appearance|المظهر", Palette],
    ["notifications", "Preferences|التفضيلات", Bell],
  ] as const;
  return (
    <div className={"shell studio " + (pref.collapsed ? "railSmall" : "")}>
      <a className="skip" href="#content">
        {t("Skip to content|تخطي إلى المحتوى")}
      </a>
      <aside>{rail}</aside>
      <main>
        <header>
          {operationPending && <span className="operation-radar" role="status" aria-label={t("Loading|جارٍ التحميل")}><RadarMark /></span>}
          <button
            className="icon ghost railToggle"
            aria-label={t("Toggle sidebar|تبديل الشريط الجانبي")}
            aria-expanded={!pref.collapsed}
            onClick={() => prefs({ collapsed: !pref.collapsed })}
          >
            <PanelLeft />
          </button>
          <button
            className="icon ghost mob"
            aria-label={t("Menu|القائمة")}
            onClick={() => open("drawer")}
          >
            <Menu />
          </button>
          <div className="crumb" aria-label={t("Current page|الصفحة الحالية")}>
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
              <kbd>{/Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd>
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
              {pref.theme === "dark" ? <Moon /> : pref.theme === "light" ? <Sun /> : <Monitor />}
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
                          k === "professional" ? navigate(5) : navigate(10, k === "settings" ? "profile" : k)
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
                  contextualActions.map(([i, k, I]) => (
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
                  (i !== 16 || data.features?.cv === true) &&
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
export { Overview, WorkspaceMetrics } from "./Overview";
