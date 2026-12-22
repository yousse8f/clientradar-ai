import { useState, useEffect } from "react";
import {
  User,
  Shield,
  Link2,
  Palette,
  Bell,
  Radio,
  Lock,
  ChartColumn,
  Download,
  Monitor,
  Trash2,
} from "lucide-react";
import { Modal, Avatar } from "./Studio";
import { resize } from "./Projects";
const sections = [
  ["profile", "Personal profile|الملف الشخصي", User],
  ["security", "Account & security|الحساب والأمان", Shield],
  ["connections", "Connected accounts|الحسابات المرتبطة", Link2],
  ["appearance", "Appearance|المظهر", Palette],
  ["notifications", "Notifications|الإشعارات", Bell],
  ["discovery", "AI & discovery|الذكاء والاكتشاف", Radio],
  ["privacy", "Privacy & data|الخصوصية والبيانات", Lock],
  ["usage", "Plan & usage|الخطة والاستهلاك", ChartColumn],
] as const;
const profileFields = {
  fullName: "Full name|الاسم الكامل",
  title: "Professional title|المسمى الوظيفي",
  country: "Country|الدولة",
  proficiency: "Technical skills|المهارات التقنية",
  bio: "Biography|نبذة شخصية",
};
export function Account({
  data: d,
  api,
  t,
  s,
  section,
  settings,
  profile,
  prefs,
  refresh,
  notify,
  go,
  act,
}: any) {
  const [info, set] = useState<any>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [confirm, ask] = useState<any>(),
    [step, next] = useState(""),
    [target, email] = useState("");
  const p = d.preferences || {},
    login = d.googleOnly,
    method = info?.method === "google";
  async function load() {
    try {
      set(await api("account"));
    } catch {
      warn(
        t(
          "Could not load account. Refresh to retry.|تعذر تحميل الحساب. أعد المحاولة.",
        ),
      );
    }
  }
  useEffect(() => {
    void load();
    warn("");
    next("");
  }, [section]);
  async function run(fn: () => Promise<void>) {
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e: any) {
      warn(
        t(
          e.message === "403"
            ? "Sign in again using the required method before making this change.|سجّل الدخول مجددًا بالطريقة المطلوبة."
            : e.message === "429"
              ? "Too many attempts. Wait a minute.|انتظر دقيقة ثم أعد المحاولة."
              : e.message === "image"
                ? "Choose a JPEG, PNG or WebP up to 3 MB.|اختر صورة حتى ٣ ميغابايت."
                : "Change failed. Check the fields, verification code and provider availability.|تعذر التغيير. تحقق من البيانات والرمز وتوفر الخدمة.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  async function save(path: string, body: any, signout = false) {
    await api("account/" + path, body);
    if (signout) {
      await act("auth/logout", {});
      location.replace("/#login");
      location.reload();
      return;
    }
    notify(t("Changes saved|تم الحفظ"));
    await load();
    refresh();
  }
  function destructive(title: string, fn: () => Promise<void>) {
    ask({ title: t(title), fn });
  }
  const action = (
    <button className="primary" disabled={busy}>
      {t("Save changes|حفظ التغييرات")}
    </button>
  );
  function toggle(k: string, v: string, fallback = true) {
    return (
      <label className="switch" key={k}>
        <span>{t(v)}</span>
        <input
          type="checkbox"
          role="switch"
          checked={p[k] ?? fallback}
          onChange={(e) => prefs({ [k]: e.target.checked })}
        />
      </label>
    );
  }
  function options(k: string, v: string, values: string[][], initial: string) {
    return (
      <label key={k}>
        {t(v)}
        <select
          value={p[k] ?? initial}
          onChange={(e) => prefs({ [k]: e.target.value })}
        >
          {values.map(([key, label]) => (
            <option value={key} key={key}>
              {t(label)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const passwords = login ? "setup" : "password";
  const forms = (kind: string) => {
    const pending = step === kind;
    const isMail = kind === "email";
    return (
      <form
        key={kind}
        onSubmit={(e) => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          void run(async () => {
            if (kind === "password") return save("password", fields, true);
            if (!pending) {
              await api("account/" + kind + "-start", fields);
              next(kind);
              notify(
                t(
                  "Check your inbox for a code.|تحقق من البريد للحصول على الرمز.",
                ),
              );
            } else await save(kind + "-finish", fields, true);
          });
        }}
      >
        <h3>
          {t(
            isMail
              ? "Change email|تغيير البريد"
              : login
                ? "Set a password|إنشاء كلمة مرور"
                : "Change password|تغيير كلمة المرور",
          )}
        </h3>
        {isMail ? (
          <label>
            {t("New email address|البريد الجديد")}
            <input
              type="email"
              required
              name="email"
              value={target}
              readOnly={pending}
              onChange={(e) => email(e.target.value)}
            />
          </label>
        ) : (
          <>
            {!login && (
              <label>
                {t("Current password|كلمة المرور الحالية")}
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  name="currentPassword"
                />
              </label>
            )}
            <label>
              {t(
                "New password · 12 characters minimum|كلمة مرور جديدة من ١٢ حرفًا على الأقل",
              )}
              <input
                required
                type="password"
                autoComplete="new-password"
                name="newPassword"
                minLength={12}
                maxLength={128}
                readOnly={pending}
              />
            </label>
          </>
        )}
        {pending && (
          <label>
            {t("Verification code|رمز التحقق")}
            <input
              required
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
        )}
        <button disabled={busy} className="primary">
          {t(
            kind === "password"
              ? "Change password|تغيير كلمة المرور"
              : pending
                ? "Verify and sign out|تأكيد وتسجيل الخروج"
                : "Send verification code|إرسال رمز التأكيد",
          )}
        </button>
      </form>
    );
  };
  return (
    <div className="accountLayout">
      <nav>
        {sections.map(([k, v, I]) => (
          <button
            key={k}
            aria-current={section === k ? "page" : undefined}
            onClick={() => settings(k)}
          >
            <I />
            {t(v)}
          </button>
        ))}
      </nav>
      <section className="accountBody" key={section}>
        <h2>
          {t(
            sections.find((v) => v[0] === section)?.[1] || "Settings|الإعدادات",
          )}
        </h2>
        {busy && <progress />}
        {error && <p role="alert">{error}</p>}
        {section === "profile" && profile && (
          <>
            <div className="row portrait">
              <Avatar data={d} />
              <label className="upload">
                {t("Change photo|تغيير الصورة")}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file)
                      void run(async () =>
                        save("avatar", { image: await resize(file) }),
                      );
                  }}
                />
              </label>
              {d.avatar && (
                <button
                  className="danger"
                  onClick={() =>
                    destructive("Remove this photo?|حذف الصورة؟", () =>
                      save("avatar", { image: null }),
                    )
                  }
                >
                  <Trash2 />
                  {t("Remove|حذف")}
                </button>
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const { timezone, ...changes } = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                void run(async () => {
                  await api("details", {
                    versions: [],
                    work: [],
                    ...profile,
                    ...changes,
                    evidenceConfirmed:
                      changes.title === undefined || changes.title === profile.title
                        ? profile.evidenceConfirmed
                        : false,
                  });
                  await save("preferences", { timezone });
                });
              }}
            >
              <div className="fields">
                {Object.entries(profileFields).map(([k, v]) => (
                  <label className={k === "bio" ? "full" : ""} key={k}>
                    {t(v)}
                    {k === "bio" ? (
                      <textarea
                        name={k}
                        maxLength={2000}
                        defaultValue={profile[k]}
                      />
                    ) : (
                      <input
                        name={k}
                        defaultValue={profile[k] || ""}
                        maxLength={300}
                      />
                    )}
                  </label>
                ))}
                <label>
                  {t("Time zone|المنطقة الزمنية")}
                  <select
                    name="timezone"
                    defaultValue={
                      p.timezone ||
                      Intl.DateTimeFormat().resolvedOptions().timeZone
                    }
                  >
                    {Array.from(
                      new Set([
                        "UTC",
                        Intl.DateTimeFormat().resolvedOptions().timeZone,
                        ...(Intl as any).supportedValuesOf("timeZone"),
                      ]),
                    ).map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="row">
                {action}
                <button type="button" onClick={() => go(5)}>
                  {t("Professional information|البيانات المهنية")}
                </button>
              </div>
            </form>
          </>
        )}
        {section === "appearance" && (
          <>
            <div className="fields">
              {options(
                "theme",
                "Theme|المظهر",
                [
                  ["system", "System|النظام"],
                  ["light", "Light|فاتح"],
                  ["dark", "Dark|داكن"],
                ],
                "system",
              )}
              {options(
                "density",
                "Interface density|كثافة الواجهة",
                [
                  ["comfortable", "Comfortable|مريح"],
                  ["compact", "Compact|مضغوط"],
                ],
                "comfortable",
              )}
            </div>
            <h3>{t("Accent color|لون التمييز")}</h3>
            <div className="row swatches">
              {[
                ["blue", "Ocean|أزرق"],
                ["teal", "Lagoon|أخضر"],
                ["violet", "Iris|بنفسجي"],
              ].map(([k, v]) => (
                <button
                  key={k}
                  aria-pressed={(p.accent || "blue") === k}
                  onClick={() => prefs({ accent: k })}
                >
                  <i className={k} />
                  {t(v)}
                </button>
              ))}
            </div>
            {toggle("reduce", "Reduce motion|تقليل الحركة", false)}
            {toggle(
              "collapsed",
              "Collapse sidebar on desktop|طي الشريط الجانبي",
              false,
            )}
          </>
        )}
        {section === "notifications" && (
          <>
            <p>
              {t(
                "Choose which updates appear in the in-app notification center.|حدد ما يظهر داخل مركز الإشعارات في التطبيق.",
              )}
            </p>
            {Object.entries({
              startups: "Startup discoveries|الشركات الناشئة",
              qualified: "Qualified opportunities|الفرص المؤهلة",
              replies: "Application replies|ردود الطلبات",
              followups: "Follow-up reminders|تذكيرات المتابعة",
              completed: "Completed discovery runs|اكتمال الاكتشاف",
              security: "Account security activity|نشاط أمان الحساب",
            }).map(([k, v]) => toggle(k, v))}
          </>
        )}
        {section === "security" && info && (
          <>
            <p dir="auto">{d.email}</p>
            {!info.fresh && (
              <p>
                {t(
                  "Sign in again to make security changes.|سجل الدخول مجددًا لتغيير الأمان.",
                )}
              </p>
            )}
            {method && !login ? (
              <p>
                {t(
                  "Sign in by email to change your password or address.|ادخل بالبريد لتغيير كلمة المرور أو العنوان.",
                )}
              </p>
            ) : (
              forms(passwords)
            )}
            {!info.legacy && !login && !d.linked && !method && forms("email")}
            {info.legacy && (
              <p>
                {t(
                  "The owner address is pinned for account recovery.|عنوان المالك محمي للاسترداد.",
                )}
              </p>
            )}
            {!info.legacy && d.linked && (
              <p>
                {t(
                  "Before changing email, establish a password, sign in by email and unlink Google.|قبل تغيير البريد أنشئ كلمة مرور وادخل بالبريد ثم افصل جوجل.",
                )}
              </p>
            )}
            <button
              onClick={() =>
                destructive(
                  "Sign out to recover your password?|الخروج لاسترداد كلمة المرور؟",
                  async () => {
                    await api("auth/logout", {});
                    location.replace("/#recovery");
                    location.reload();
                  },
                )
              }
            >
              {t("Recover password|استرداد كلمة المرور")}
            </button>
            <h3>{t("Active sessions|الجلسات النشطة")}</h3>
            {info.sessions.map((x: any) => (
              <div key={x.id} className="line">
                <Monitor />
                <span>
                  {x.label}
                  <small>{new Date(x.seen).toLocaleString()}</small>
                </span>
                {x.current_device ? (
                  <mark>{t("This device|هذا الجهاز")}</mark>
                ) : (
                  <button
                    className="danger"
                    onClick={() =>
                      destructive("End this session?|إنهاء الجلسة؟", () =>
                        save("revoke", { confirm: "CONFIRM", id: x.id }),
                      )
                    }
                  >
                    {t("End session|إنهاء الجلسة")}
                  </button>
                )}
              </div>
            ))}
            <button
              className="danger"
              onClick={() =>
                destructive(
                  "Sign out all other devices?|تسجيل الخروج من الأجهزة الأخرى؟",
                  () => save("revoke", { confirm: "CONFIRM" }),
                )
              }
            >
              {t("Sign out other devices|الخروج من الأجهزة الأخرى")}
            </button>
            <h3>{t("Security activity|نشاط الأمان")}</h3>
            {info.activity.map((x: any, i: number) => (
              <div key={i} className="line">
                <span>{x.action}</span>
                <small>{new Date(x.created).toLocaleString()}</small>
              </div>
            ))}
          </>
        )}
        {section === "connections" && info && (
          <>
            <p>
              {t(
                "A sign-in within the last 15 minutes is required. Connecting Gmail never enables automatic delivery.|يلزم تسجيل دخول خلال آخر ١٥ دقيقة. لا يتم إرسال رسائل تلقائية.",
              )}
            </p>
            {(
              [
                [
                  "Google",
                  d.linked,
                  "link",
                  "unlink",
                  d.features.google,
                  "Identity and verified email|الهوية والبريد المؤكد",
                ],
                [
                  "Gmail",
                  d.personal?.gmail,
                  "gmail",
                  "disconnect",
                  d.features.integrations,
                  "Mailbox metadata|بيانات الرسائل الوصفية",
                ],
                [
                  "GitHub",
                  info.github,
                  "github",
                  "github-disconnect",
                  info.githubReady,
                  "Read profile|قراءة الملف",
                ],
                ["Outlook", false, "", "", false, "Planned|قريبًا"],
              ] as any[]
            ).map(([k, on, start, end, ready, desc]) => (
              <div className="line" key={k}>
                <span>
                  <b>{k}</b>
                  <small>{t(desc)}</small>
                </span>
                <mark>
                  {t(
                    on
                      ? "Connected|متصل"
                      : ready
                        ? "Not connected|غير متصل"
                        : "Unavailable|غير متاح",
                  )}
                </mark>
                {(on || ready) && (
                  <button
                    disabled={
                      busy || (k === "Google" && on && (login || method))
                    }
                    onClick={() =>
                      on
                        ? destructive(
                            "Disconnect this account?|فصل الحساب؟",
                            async () => {
                              await api("auth/" + end, {});
                              await load();
                              refresh();
                            },
                          )
                        : act("auth/" + start, {})
                    }
                  >
                    {t(on ? "Disconnect|فصل" : "Connect|ربط")}
                  </button>
                )}
              </div>
            ))}
            {d.linked && (login || method) && (
              <p>
                {t(
                  "Sign in by email before unlinking Google. Set a password first if needed.|ادخل بالبريد قبل فصل جوجل وأنشئ كلمة مرور عند الحاجة.",
                )}
              </p>
            )}
          </>
        )}
        {section === "privacy" && (
          <>
            {toggle(
              "privateMode",
              "Hide your account address in the header menu|إخفاء البريد في قائمة الحساب",
              false,
            )}
            {toggle(
              "allowProjectAI",
              "Allow selected project excerpts to be reviewed by Workers AI|السماح بتحليل مقتطفات المشاريع بالذكاء",
              false,
            )}
            <div className="row actions">
              <button onClick={() => go(10, "connections")}>
                {t("Review app permissions|مراجعة الأذونات")}
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    const data = await api("account/export");
                    const url = URL.createObjectURL(
                      new Blob([JSON.stringify(data, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "clientradar-personal.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 5000);
                  })
                }
              >
                <Download />
                {t("Export personal data|تصدير البيانات")}
              </button>
            </div>
            <p>
              {t(
                "Deletion requests are reviewed manually. Your data stays available until review.|تُراجع طلبات الحذف يدويًا. تبقى البيانات حتى المراجعة.",
              )}
            </p>
            <button
              disabled={!!d.requested}
              className="destructive"
              onClick={() =>
                destructive(
                  "Submit an account deletion request?|تقديم طلب حذف الحساب؟",
                  () => save("deletion", { confirm: "CONFIRM" }),
                )
              }
            >
              {t(
                d.requested
                  ? "Deletion requested|تم تقديم الطلب"
                  : "Request account deletion|طلب حذف الحساب",
              )}
            </button>
          </>
        )}
        {section === "discovery" && (
          <>
            <div className="fields">
              {options(
                "frequency",
                "Discovery schedule|جدول الاكتشاف",
                [
                  ["manual", "Manual|يدوي"],
                  ["daily", "Daily|يومي"],
                  ["scheduled", "All permitted times|كل المواعيد المسموحة"],
                ],
                s.enabled ? "scheduled" : "manual",
              )}
              {options(
                "aiMode",
                "AI qualification|التقييم الذكي",
                [
                  ["off", "Off|إيقاف"],
                  [
                    "evidence",
                    "Use matched skills and listing excerpts|تحليل المهارات والمقتطفات",
                  ],
                ],
                s.ai ? "evidence" : "off",
              )}
              {options(
                "category",
                "Opportunity category|نوع الفرص",
                [
                  ["all", "All|الكل"],
                  ["job", "Jobs|وظائف"],
                  ["contract", "Contracts|عقود"],
                  ["freelance", "Freelance|عمل حر"],
                  ["startup", "Startups|ناشئة"],
                ],
                "all",
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const b = Object.fromEntries(new FormData(e.currentTarget));
                void run(() =>
                  save("preferences", { ...b, minimum: Number(b.minimum) }),
                );
              }}
            >
              <div className="fields">
                {Object.entries({
                  countries: "Preferred countries|الدول المفضلة",
                  industries: "Industries|المجالات",
                  specialization: "Specializations|التخصصات",
                  minimum: "Minimum score|أقل تقييم",
                }).map(([k, v]) => (
                  <label key={k}>
                    {t(v)}
                    <input
                      type={k === "minimum" ? "number" : "text"}
                      min={0}
                      max={100}
                      name={k}
                      maxLength={200}
                      defaultValue={p[k] ?? (k === "minimum" ? 0 : "")}
                    />
                  </label>
                ))}
              </div>
              {action}
            </form>
            <p>{d.provider}</p>
          </>
        )}
        {section === "usage" && (
          <>
            <h3>{t("Free plan|الخطة المجانية")}</h3>
            <p>{t("Rolling 24-hour usage|الاستهلاك خلال ٢٤ ساعة")}</p>
            {[
              [s.calls, d.features.aiLimit, "AI calls|طلبات الذكاء"],
              [
                s.slots,
                d.features.discoveryLimit,
                "Discovery runs|مهام الاكتشاف",
              ],
            ].map(([n, max, k]) => (
              <label key={k}>
                {t(k)} · {n} / {max}
                <progress value={n} max={max || 1} />
                <small>
                  {Math.max(0, max - n)} {t("remaining|متبقي")}
                </small>
              </label>
            ))}
            <p>
              {t("Reported tokens|الرموز المسجلة")} {s.tokens ?? "—"}
            </p>
          </>
        )}
      </section>
      {confirm && (
        <Modal title={confirm.title} close={() => ask(null)}>
          <div className="row actions">
            <button
              className="destructive"
              onClick={() => {
                ask(null);
                void run(confirm.fn);
              }}
            >
              {t("Confirm|تأكيد")}
            </button>
            <button onClick={() => ask(null)}>{t("Cancel|إلغاء")}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
