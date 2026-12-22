import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Building2,
  Check,
  CircleAlert,
  FileText,
  Mail,
  MapPin,
  Radar,
  Briefcase,
  ListChecks,
} from "lucide-react";

type Copy = (key: string) => string;
type Route = (page: number, query?: string, state?: string) => void;
type Job = {
  id: number;
  name: string;
  title: string;
  location?: string;
  decision?: string;
  fit?: {
    score?: number;
    eligibility?: string;
    kind?: string;
    have?: string[];
  };
};
type Run = {
  id: number;
  board: string;
  state: string;
  slot: string;
  source?: number;
  result?: { added?: number };
};
type DraftEvent = { opportunity: number; updated: string; title: string };
type Snapshot = { id: number; created: string; jobs: number | string | null };
export type ActivityKind = "resume" | "approval" | "assistant";
export type SessionActivity = { id: string; kind: ActivityKind; at: string };
const activityDetails = {
  resume: {
    title: "Resume version created|تم إنشاء نسخة من السيرة",
    Icon: FileText,
    page: 16,
  },
  approval: {
    title: "Resume version approved|تم اعتماد نسخة من السيرة",
    Icon: Check,
    page: 16,
  },
  assistant: {
    title: "Radar AI response received|تم استلام رد رادار AI",
    Icon: Radar,
    page: null,
  },
};

const stateLabel: Record<string, string> = {
  complete: "Complete|مكتمل",
  failed: "Failed|فشل",
  running: "Running|قيد التشغيل",
  queued: "Queued|في الانتظار",
  paused: "Paused|متوقف",
  cancelled: "Cancelled|ملغى",
};

export function WorkspaceMetrics({
  data,
  t,
  date,
}: {
  data: any;
  t: Copy;
  date: (x: string) => string;
}) {
  const i = data.intelligence || {},
    m = data.metrics || {},
    p = data.personal || {},
    s = data.system || {};
  const groups = [
    [
      "Discovery and matching|الاكتشاف والمطابقة",
      [
        ["Catalog listings|إعلانات الدليل", m.records],
        ["Listings seen in 7 days|إعلانات شوهدت خلال ٧ أيام", i.active],
        [
          "New directory companies in 7 days|شركات جديدة خلال ٧ أيام",
          i.registry_recent,
        ],
        [
          "Employers with checked careers sources|جهات توظيف بمصادر مراجعة",
          i.verified_employers,
        ],
        ["Hiring companies|شركات توظف", m.companies],
        ["Tender buyers|جهات شراء", m.tenders],
        ["Qualified jobs|وظائف مؤهلة", m.jobs],
        ["Qualified leads|عملاء مؤهلون", m.leads],
        ["Candidate|مرشح", m.candidate],
        ["Needs review|تحتاج إلى مراجعة", m.review],
        ["Rejected|مستبعد", m.rejected],
        ["Pending|قيد الانتظار", m.pending],
        ["Documented evidence|أدلة موثقة", m.documented],
      ],
    ],
    [
      "Workspace activity|نشاط مساحة العمل",
      [
        ["Published contacts|جهات اتصال منشورة", i.published_contacts],
        ["Verified mailboxes|صناديق بريد تم التحقق منها", i.verified_mailboxes],
        ["Resume versions|نسخ السير الذاتية", i.resumes],
        ["Outreach drafts|مسودات التواصل", i.outreach_drafts],
        ["Sent, reported by you|رسائل أبلغت بإرسالها", i.reported_sent],
        ["Provider-confirmed sends|إرسال مؤكد من المزود", null],
        ["Replies you logged|الردود المسجلة", p.received],
        ["Replies in CRM|ردود العملاء", p.replies],
        ["Applications|الطلبات", p.applications],
        ["Startups|شركات ناشئة", p.startups],
        ["Saved companies|شركات محفوظة", p.saved],
        ["CV versions|نسخ السيرة", p.cvs],
        ["Projects|المشاريع", p.projects],
        ["Draft notes|ملاحظات المسودات", p.drafts],
        ["Sent notes|ملاحظات الإرسال", p.sent],
        ["Upcoming follow-ups|متابعات قادمة", p.upcoming],
        ["Follow-ups due|متابعات مستحقة", p.due],
      ],
    ],
    [
      "AI usage|استخدام الذكاء الاصطناعي",
      [
        [
          "AI successes in 24 hours|طلبات ذكاء ناجحة خلال ٢٤ ساعة",
          i.ai_success,
        ],
        ["AI errors in 24 hours|أخطاء الذكاء خلال ٢٤ ساعة", s.errors],
        [
          "Your remaining calls in 24 hours|طلباتك المتبقية خلال ٢٤ ساعة",
          s.calls == null || data.features?.aiLimit == null
            ? null
            : Math.max(0, data.features.aiLimit - s.calls),
        ],
        [
          "Shared reservations left today (UTC)|الحجوزات المشتركة المتبقية اليوم (UTC)",
          i.observed ? Math.max(0, 12 - (i.reserved ?? 0)) : null,
        ],
      ],
    ],
  ] as [string, [string, string | number | null | undefined][]][];
  return (
    <section className="activity-metrics">
      <h2>{t("Workspace metrics|مؤشرات مساحة العمل")}</h2>
      {i.observed && (
        <p>
          {t("Updated|آخر تحديث")}{" "}
          <time dateTime={i.observed}>{date(i.observed)}</time>
        </p>
      )}
      {i.discovery_updated && (
        <p>
          {t("Last source run|آخر تشغيل للمصادر")}{" "}
          <time dateTime={i.discovery_updated}>
            {date(i.discovery_updated)}
          </time>
        </p>
      )}
      {groups.map(([title, fields]) => (
        <details key={title}>
          <summary>{t(title)}</summary>
          <dl>
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{t(label)}</dt>
                <dd>{value ?? t("Unavailable|غير متاح")}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </section>
  );
}

function DiscoveryHistory({
  runs,
  snapshots,
  t,
  date,
}: {
  runs: Run[];
  snapshots: Snapshot[];
  t: Copy;
  date: (x: string) => string;
}) {
  const completed = runs
    .filter(
      (r) =>
        r.source != null &&
        r.state === "complete" &&
        Number.isSafeInteger(r.result?.added) &&
        r.result!.added! >= 0,
    )
    .slice(0, 7)
    .reverse();
  const matches = snapshots
    .filter((row) => row.jobs != null && /^\d+$/.test(String(row.jobs)))
    .slice(0, 5)
    .reverse();
  const series = [
    {
      label:
        "Opportunities imported per recorded source run|الفرص المستوردة في كل تشغيل مسجل",
      data: completed.map((row) => ({
        id: row.id,
        name: row.board,
        at: row.slot,
        value: row.result!.added!,
      })),
    },
    {
      label:
        "Qualified jobs in saved snapshots|الوظائف المؤهلة في التقارير المحفوظة",
      data: matches.map((row) => ({
        id: row.id,
        name: "",
        at: row.created,
        value: Number(row.jobs),
      })),
    },
  ].filter(({ data }) => data.length >= 2);
  if (!series.length)
    return (
      <div className="discovery-empty">
        <Radar aria-hidden="true" />
        <div>
          <strong>
            {t("Discovery history will appear here|سيظهر سجل الاكتشاف هنا")}
          </strong>
          <p>
            {t(
              "There aren’t enough recorded source runs or report snapshots to show a trend yet.|لا توجد عمليات تشغيل أو تقارير محفوظة كافية لعرض الاتجاه بعد.",
            )}
          </p>
        </div>
      </div>
    );
  return series.map(({ label, data }) => (
    <figure key={label} className="discovery-bars">
      <figcaption>{t(label)}</figcaption>
      <ol>
        {data.map((row) => (
          <li key={row.id}>
            <span>
              {row.name}
              <small>{date(row.at)}</small>
            </span>
            <meter
              min={0}
              max={Math.max(1, ...data.map((entry) => entry.value))}
              value={row.value}
              aria-label={t(label)}
            />
            <b>{row.value}</b>
          </li>
        ))}
      </ol>
    </figure>
  ));
}

export function Overview({
  data,
  t,
  go,
  date,
  run,
  busy,
  act,
  api,
  activity,
}: {
  data: any;
  t: Copy;
  go: Route;
  date: (x: string) => string;
  run: ReactNode;
  busy: boolean;
  act: (route: string, body: unknown) => unknown;
  api: (route: string) => Promise<any>;
  activity: SessionActivity[];
}) {
  const m = data.metrics || {},
    i = data.intelligence || {},
    p = data.personal || {};
  const runs: Run[] = data.queue || [];
  const [jobs, setJobs] = useState<Job[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [profile, setProfile] = useState<{
    evidenceConfirmed?: boolean;
    title?: string;
  }>();
  const [drafts, setDrafts] = useState<DraftEvent[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  useEffect(() => {
    let current = true;
    if (data.features?.remote !== false)
      void api("list?view=jobs&state=Candidate")
        .then((rows) => {
          if (current)
            setJobs(
              Array.isArray(rows)
                ? rows
                    .filter(
                      (row) =>
                        row.decision === "Candidate" &&
                        row.fit?.eligibility === "pass",
                    )
                    .slice(0, 3)
                : [],
            );
        })
        .catch(() => {
          if (current) setFailed(true);
        });
    else setJobs([]);
    void api("profile")
      .then((result) => {
        if (current && result && !Array.isArray(result)) setProfile(result);
      })
      .catch(() => {});
    void api("reports")
      .then((rows) => {
        if (current && Array.isArray(rows)) setSnapshots(rows);
      })
      .catch(() => {});
    if (data.features?.remote === true && i.outreach_drafts > 0)
      void api("outreach/workspace")
        .then((rows) => {
          if (current && Array.isArray(rows)) setDrafts(rows.slice(0, 4));
        })
        .catch(() => {});
    return () => {
      current = false;
    };
  }, [api, data.features?.remote, i.outreach_drafts, m.jobs, retry]);
  const stats = [
    {
      Icon: Briefcase,
      title: "Active opportunities|الفرص النشطة",
      note: "Seen in the past 7 days|شوهدت خلال آخر ٧ أيام",
      value: i.active,
      page: 3,
    },
    {
      Icon: Building2,
      title: "Discovered companies|الشركات المكتشفة",
      note: "Added in the past 7 days|أُضيفت خلال آخر ٧ أيام",
      value: i.registry_recent,
      page: 11,
    },
    {
      Icon: Check,
      title: "Qualified matches|الفرص المؤهلة",
      note: "Based on your evidence|حسب أدلتك المهنية",
      value: m.jobs,
      page: 3,
      state: "Candidate",
    },
    {
      Icon: Mail,
      title: "Published contacts|جهات الاتصال المنشورة",
      note: "From public sources|من مصادر عامة",
      value: i.published_contacts,
      page: 4,
    },
  ];
  const actions = [
    {
      when: profile && !profile.title,
      Icon: FileText,
      title: "Complete your professional profile|أكمل ملفك المهني",
      detail:
        "Add the role and experience you want matched.|أضف المسمى والخبرة التي تريد مطابقتها.",
      page: 5,
    },
    {
      when: profile && !profile.evidenceConfirmed,
      Icon: ListChecks,
      title: "Review your professional evidence|راجع أدلتك المهنية",
      detail:
        "Confirm the experience and CV claims you want to use.|أكّد الخبرة والبيانات التي تريد استخدامها.",
      page: 5,
    },
    {
      when: m.review > 0,
      Icon: CircleAlert,
      title: "Review opportunity eligibility|راجع أهلية الفرص",
      detail:
        "Waiting for evidence or eligibility checks|بانتظار أدلة أو مراجعة الأهلية",
      page: 3,
      state: "Review",
      count: m.review,
    },
    {
      when: i.outreach_drafts > 0,
      Icon: Mail,
      title: "Review outreach drafts|راجع مسودات التواصل",
      detail:
        "Open saved messages and prepare your next application.|افتح الرسائل المحفوظة وجهّز طلبك التالي.",
      page: 12,
      count: i.outreach_drafts,
    },
    {
      when: i.resumes > 0,
      Icon: FileText,
      title: "Check resume approval status|تحقق من اعتماد السير الذاتية",
      detail:
        "Review versions before attaching a resume.|راجع النسخ قبل إرفاق السيرة الذاتية.",
      page: 16,
    },
  ].filter((action) => action.when);
  const events = [
    ...runs.map((r) => ({
      id: "run-" + r.id,
      Icon: Radar,
      title:
        r.board === "Profile matching"
          ? t("Profile matching|مطابقة الملف")
          : r.board,
      status: t(stateLabel[r.state] || r.state),
      at: r.slot,
      page: 9,
    })),
    ...drafts.map((r) => ({
      id: "draft-" + r.opportunity,
      Icon: Mail,
      title: r.title,
      status: t("Outreach draft updated|تم تحديث مسودة التواصل"),
      at: r.updated,
      page: 12,
    })),
    ...activity.map(({ id, kind, at }) => ({
      ...activityDetails[kind],
      id,
      at,
      title: t(activityDetails[kind].title),
      status: t("This session|هذه الجلسة"),
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 5);
  return (
    <div className="workspace-overview">
      <div className="overview-welcome">
        <div>
          <h1>
            {p.name ? (
              <>
                {t("Welcome back, |مرحبًا بعودتك، ")}
                <bdi>{p.name}</bdi>
              </>
            ) : (
              t("Your workspace|مساحة عملك")
            )}
          </h1>
          <p>
            {profile?.evidenceConfirmed
              ? t(
                  "Your confirmed professional evidence is ready to use.|أدلتك المهنية المؤكدة جاهزة للاستخدام.",
                )
              : t(
                  "Review opportunities and prepare your next application.|راجع الفرص وجهّز طلبك التالي.",
                )}
          </p>
        </div>
        <div className="welcome-actions">
          <button onClick={() => go(5)}>
            {t("Professional profile|الملف المهني")}
          </button>
          {run}
        </div>
        <svg
          viewBox="0 0 260 160"
          className="welcome-signal"
          aria-hidden="true"
        >
          <g fill="none" stroke="currentColor">
            <circle cx="204" cy="94" r="28" />
            <circle cx="204" cy="94" r="52" />
            <circle cx="204" cy="94" r="76" />
            <path
              d="M204 94 253 35M105 94h154M204 0v160"
              strokeDasharray="3 6"
            />
          </g>
          <circle cx="155" cy="77" r="4" fill="currentColor" />
          <circle cx="204" cy="94" r="4" fill="currentColor" />
        </svg>
      </div>
      <div
        className="signal-metrics"
        aria-label={t("Key metrics|المؤشرات الرئيسية")}
      >
        {stats.map(({ Icon, title, note, value, page, state }) => (
          <button
            className="metric-cell"
            onClick={() => go(page, "", state)}
            key={title}
          >
            <span>
              <Icon aria-hidden="true" />
              {t(title)}
            </span>
            <strong>{value ?? "—"}</strong>
            <small>{t(note)}</small>
            <ArrowUpRight className="metric-arrow" aria-hidden="true" />
          </button>
        ))}
      </div>
      <div className="decision-layout">
        <section className="overview-sheet recommendations">
          <div className="sheet-heading">
            <div>
              <h2>{t("Recommended opportunities|الفرص الموصى بها")}</h2>
              <p>
                {t(
                  "Roles that pass the current eligibility checks.|أدوار اجتازت فحوص الأهلية الحالية.",
                )}
              </p>
            </div>
            <button className="ghost" onClick={() => go(3)}>
              {t("View opportunities|عرض الفرص")}
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
          {failed ? (
            <div className="sheet-empty" role="status">
              <CircleAlert aria-hidden="true" />
              <p>{t("Recommendations couldn’t load.|تعذر تحميل التوصيات.")}</p>
              <button
                onClick={() => {
                  setFailed(false);
                  setRetry(retry + 1);
                }}
              >
                {t("Try again|حاول مجددًا")}
              </button>
            </div>
          ) : !jobs ? (
            <p className="skeleton" role="status">
              {t("Loading recommendations…|جارٍ تحميل التوصيات…")}
            </p>
          ) : jobs.length ? (
            <ul className="recommendation-list">
              {jobs.map((row) => (
                <li key={row.id}>
                  <span className="company-initial" aria-hidden="true">
                    {row.name?.trim().slice(0, 2).toUpperCase() || (
                      <Building2 />
                    )}
                  </span>
                  <div className="job-meta">
                    <button
                      className="text-action"
                      onClick={() => go(3, row.title, "Candidate")}
                    >
                      <bdi>{row.title}</bdi>
                    </button>
                    <p>
                      <bdi>{row.name}</bdi>
                      {row.location && (
                        <span>
                          <MapPin aria-hidden="true" />
                          <bdi>{row.location}</bdi>
                        </span>
                      )}
                      {row.fit?.kind && (
                        <span>
                          {t(
                            row.fit.kind === "contract"
                              ? "Contract|عقد"
                              : row.fit.kind === "employment"
                                ? "Employment|توظيف"
                                : row.fit.kind,
                          )}
                        </span>
                      )}
                    </p>
                    {!!row.fit?.have?.length && (
                      <small>
                        {t("Supported skills|المهارات المدعومة")}{" "}
                        <bdi>{row.fit.have.slice(0, 3).join(", ")}</bdi>
                      </small>
                    )}
                  </div>
                  <div className="recommendation-status">
                    <mark data-status="pass">{t("Eligible|مؤهل")}</mark>
                    {row.fit?.score != null && (
                      <small>{row.fit.score}/100</small>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="sheet-empty">
              <Briefcase aria-hidden="true" />
              <h3>{t("No qualified matches yet|لا توجد فرص مؤهلة بعد")}</h3>
              <p>
                {t(
                  "Confirm your professional evidence or review opportunities that need more information.|أكّد أدلتك المهنية أو راجع الفرص التي تتطلب معلومات إضافية.",
                )}
              </p>
              <button
                onClick={() =>
                  go(m.review ? 3 : 5, "", m.review ? "Review" : undefined)
                }
              >
                {t(
                  m.review
                    ? "Review opportunities|راجع الفرص"
                    : "Review profile|راجع الملف",
                )}
              </button>
            </div>
          )}
        </section>
        <section className="overview-sheet next-actions">
          <div className="sheet-heading">
            <h2>{t("Action center|مركز الإجراءات")}</h2>
          </div>
          {actions.length ? (
            <ul>
              {actions.map(({ Icon, title, detail, page, state, count }) => (
                <li key={title}>
                  <button onClick={() => go(page, "", state)}>
                    <Icon aria-hidden="true" />
                    <span>
                      <strong>{t(title)}</strong>
                      <small>{t(detail)}</small>
                    </span>
                    {count != null ? (
                      <mark>{count}</mark>
                    ) : (
                      <ArrowUpRight aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="sheet-empty">
              <Check aria-hidden="true" />
              <p>
                {t(
                  "No actions are flagged in the available workspace data.|لا توجد إجراءات معلّمة في بيانات مساحة العمل المتاحة.",
                )}
              </p>
            </div>
          )}
          {!!m.pending && (
            <button
              className="queue-batch"
              disabled={busy}
              onClick={() => act("batch", {})}
            >
              {t("Score next batch|قيّم الدفعة التالية")}
            </button>
          )}
        </section>
        <section className="overview-sheet">
          <div className="sheet-heading">
            <div>
              <h2>{t("Discovery activity|نشاط الاكتشاف")}</h2>
              {i.discovery_updated && (
                <p>
                  {t("Last source update|آخر تحديث للمصادر")}{" "}
                  <time dateTime={i.discovery_updated}>
                    {date(i.discovery_updated)}
                  </time>
                </p>
              )}
            </div>
            <button className="ghost" onClick={() => go(9)}>
              {t("View runs|عرض المهام")}
              <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
          <DiscoveryHistory
            runs={runs}
            snapshots={snapshots}
            t={t}
            date={date}
          />
        </section>
        <section className="overview-sheet">
          <div className="sheet-heading">
            <h2>{t("Recent activity|النشاط الأخير")}</h2>
          </div>
          {events.length ? (
            <ol className="workspace-timeline">
              {events.map(({ id, Icon, title, status, at, page }) => (
                <li key={id}>
                  <Icon aria-hidden="true" />
                  <div>
                    {page == null ? (
                      <b>{title}</b>
                    ) : (
                      <button className="text-action" onClick={() => go(page)}>
                        {title}
                      </button>
                    )}
                    <small>{status}</small>
                  </div>
                  <time dateTime={at}>{date(at)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sheet-empty">
              {t(
                "Recorded discovery runs and draft updates will appear here.|ستظهر هنا عمليات الاكتشاف وتحديثات المسودات المسجلة.",
              )}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
