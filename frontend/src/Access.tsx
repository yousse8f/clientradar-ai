import { Brand, DelayedRadar } from "./Studio";
import { useState, useEffect } from "react";
import { Eye, EyeOff, ArrowRight, Sun, Moon } from "lucide-react";
const titles: Record<string, string> = {
  login: "Welcome back|أهلًا بعودتك",
  register: "Create your account|أنشئ حسابك",
  confirm: "Verify your email|تأكيد البريد الإلكتروني",
  code: "Sign in by email|الدخول بالبريد",
  verify: "Check your inbox|تحقق من بريدك",
  recovery: "Recover your account|استرداد حسابك",
  reset: "Choose a new password|اختر كلمة مرور جديدة",
  expired: "Session expired|انتهت الجلسة",
  link: "Link your account|ربط الحساب",
  denied: "Access denied|الوصول غير متاح",
  connected: "Completing sign-in|جار إكمال الدخول",
};
const actions: Record<string, string> = {
  login: "Sign in|تسجيل الدخول",
  register: "Create account|إنشاء حساب",
  confirm: "Verify email|تأكيد البريد",
  code: "Send sign-in code|إرسال رمز الدخول",
  verify: "Verify & sign in|تحقق وادخل",
  recovery: "Send reset code|إرسال رمز الاسترداد",
  reset: "Reset password|تغيير كلمة المرور",
};
export function Theme() {
  const [dark, toggle] = useState(localStorage.theme === "dark");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  return (
    <button type="button" aria-label="Theme" onClick={() => toggle(!dark)}>
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
export function Access({ api, t, lang, expired, refresh }: any) {
  const [screen, query] = location.hash.slice(1).split("?");
  const ref = new URLSearchParams(query).get("ref");
  const [mode, set] = useState(
      expired ? "expired" : Object.hasOwn(titles, screen) ? screen : "login",
    ),
    [options, configure] = useState<any>(),
    [visible, show] = useState(false),
    [email, mail] = useState(""),
    [password, pass] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [msg, say] = useState("");
  useEffect(() => {
    api("auth/options")
      .then(configure)
      .catch(() => warn("Service unavailable|الخدمة غير متاحة"));
  }, []);
  function go(m: string) {
    set(m);
    history.replaceState(null, "", "#" + m);
    show(false);
    pass("");
    warn("");
    say("");
  }
  async function send(action: string, data: any = {}) {
    wait(true);
    warn("");
    say("");
    try {
      const result = await api("auth/" + action, data);
      if (result?.url) {
        location.assign(result.url);
        return;
      }
      if (["verify", "login"].includes(action)) {
        history.replaceState(null, "", "/");
        refresh();
        return;
      }
      const next: any = {
        recovery: "reset",
        code: "verify",
        register: "confirm",
        resend: "confirm",
        confirm: "login",
        reset: "login",
      };
      go(next[action]);
      say(
        next[action] === "login"
          ? "You can now sign in.|يمكنك تسجيل الدخول الآن"
          : "Check your email for a code.|تحقق من الرمز في بريدك",
      );
    } catch (e: any) {
      warn(
        e.message === "429"
          ? "Too many attempts. Wait a minute.|محاولات كثيرة. انتظر دقيقة"
          : e.message === "503"
            ? "Service unavailable. Try again.|الخدمة غير متاحة"
            : "Check your email, password or code.|راجع بريدك وكلمة المرور أو الرمز",
      );
    } finally {
      wait(false);
    }
  }
  const primary = ["register", "login"].includes(mode),
    fresh = ["register", "reset"].includes(mode);
  const strength = Math.min(
    4,
    Number(password.length >= 8) +
      Number(password.length >= 12) +
      Number(password.length >= 16) +
      Number(/\d/.test(password) && /[^a-zA-Z0-9]/.test(password)),
  );
  return (
    <main className="access">
      <div className="signal">
        <Brand />
        <svg className="atlas" viewBox="0 0 520 410" aria-hidden="true">
          <defs>
            <pattern
              id="dots"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="3" cy="3" r="1.65" fill="#91caff" />
            </pattern>
            <clipPath id="world">
              <circle cx="260" cy="205" r="174" />
            </clipPath>
          </defs>
          <g stroke="#4978bc" strokeWidth=".8" fill="none">
            <circle cx="260" cy="205" r="174" fill="#153b79" />
            {[60, 122, 156].map((r) => (
              <ellipse key={r} cx="260" cy="205" rx={r} ry="174" />
            ))}
            <g clipPath="url(#world)">
              {[72, 125, 180, 235, 290, 345].map((y) => (
                <path key={y} d={"M75 " + y + " q185 47 370 0"} />
              ))}
            </g>
            <ellipse
              cx="260"
              cy="205"
              rx="253"
              ry="66"
              transform="rotate(-25 260 205)"
              stroke="#6cd6ef"
            />
          </g>
          <path
            clipPath="url(#world)"
            fill="url(#dots)"
            d="M87 91L143 60 168 90 147 104 174 138 154 159 120 177 143 218 111 196 80 134Z M143 213L174 206 222 248 162 348 161 281 133 242Z M166 52L240 31 226 87 195 118Z M244 170L276 147 264 124 288 93 312 101 297 126 323 118 343 77 440 93 430 233 400 212 386 258 368 211 325 183 309 171 291 181 278 162 262 183Z M244 187L285 179 306 195 340 211 352 244 328 271 313 317 279 341 271 284 258 254 212 244 212 220Z"
          />
          <g stroke="#74f4dc" fill="none">
            <path d="M113 157Q234 7 304 210Q388 91 403 175M304 210Q239 144 182 264" />
            {[
              [113, 157],
              [304, 210],
              [403, 175],
              [182, 264],
            ].map(([x, y]) => (
              <g key={x}>
                <circle cx={x} cy={y} r="12" />
                <circle cx={x} cy={y} r="5" fill="#74f4dc" />
              </g>
            ))}
          </g>
        </svg>
        <div>
          <h1>{t("Find work that fits.|اعثر على فرص تناسبك.")}</h1>
          <p>
            {t(
              "Match real opportunities to the skills and projects you can show.|طابق الفرص الحقيقية مع مهاراتك ومشاريعك الموثقة.",
            )}
          </p>
        </div>
      </div>
      <div className="gate">
        <div className="row tools">
          {lang}
          <Theme />
        </div>
        <form
          key={mode}
          onSubmit={(e) => {
            e.preventDefault();
            void send(mode, Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <Brand />
          <h1>{t(titles[mode])}</h1>
          {mode === "link" && (
            <p>
              {t(
                "Sign in by email first. Open Account & AI, then choose Link Google to verify both methods.|سجّل الدخول بالبريد أولاً، ثم اختر ربط جوجل من إعدادات الحساب لتأكيد الطريقتين.",
              )}
            </p>
          )}
          {mode === "denied" && (
            <p>
              {t(
                "Sign-in could not be completed. Retry with the same account or use an email code.|تعذر إكمال الدخول. أعد المحاولة بنفس الحساب أو استخدم رمز البريد.",
              )}
            </p>
          )}
          {["denied", "link"].includes(mode) &&
            ref &&
            /^[0-9a-f-]{36}$/.test(ref) && (
              <p>
                <small>
                  {t("Support reference|رقم المتابعة")} <bdi>{ref}</bdi>
                </small>
              </p>
            )}
          {primary && (
            <p>
              {mode === "login"
                ? t("New to ClientRadar?|جديد هنا؟")
                : t("Already registered?|لديك حساب؟")}{" "}
              <button
                className="link"
                type="button"
                onClick={() => go(mode === "login" ? "register" : "login")}
              >
                {t(
                  mode === "login"
                    ? "Create account|إنشاء حساب"
                    : "Sign in|تسجيل الدخول",
                )}
              </button>
            </p>
          )}
          {primary && options?.google && (
            <>
              <button
                type="button"
                className="google"
                disabled={busy}
                onClick={() => send("google")}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.614Z"
                  />
                  <path
                    fill="#34A853"
                    d="M9 18c2.43 0 4.467-.806 5.956-2.181l-2.908-2.258c-.806.54-1.837.859-3.048.859-2.344 0-4.328-1.583-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M3.964 10.709A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.709V4.959H.957A9 9 0 0 0 0 9c0 1.452.348 2.827.957 4.041l3.007-2.332Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M9 3.58c1.321 0 2.508.454 3.441 1.346l2.581-2.582C13.463.892 11.426 0 9 0A9 9 0 0 0 .957 4.959l3.007 2.332C4.672 5.163 6.656 3.58 9 3.58Z"
                  />
                </svg>
                {t("Continue with Google|المتابعة باستخدام Google")}
              </button>
              <p className="or">{t("or use email|أو استخدم البريد")}</p>
            </>
          )}
          {actions[mode] && (
            <>
              <label>
                {t("Email address|البريد الإلكتروني")}
                <input
                  name="email"
                  type="email"
                  dir="ltr"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => mail(e.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </label>
              {["reset", "verify", "confirm"].includes(mode) && (
                <label>
                  {t("Email code|رمز البريد")}
                  <input
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                  />
                </label>
              )}
              {(fresh || mode === "login") && (
                <label>
                  {t("Password|كلمة المرور")}
                  <span className="secret">
                    <input
                      name="password"
                      type={visible ? "text" : "password"}
                      autoComplete={fresh ? "new-password" : "current-password"}
                      required
                      minLength={fresh ? 12 : 1}
                      maxLength={128}
                      value={password}
                      onChange={(e) => pass(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={t(
                        visible
                          ? "Hide password|إخفاء كلمة المرور"
                          : "Show password|عرض كلمة المرور",
                      )}
                      aria-pressed={visible}
                      onClick={() => show(!visible)}
                    >
                      {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                  {fresh && (
                    <>
                      <meter
                        aria-label="Password strength"
                        min={0}
                        max={4}
                        value={strength}
                      />
                      <small>
                        {t(
                          "Use at least 12 characters.|استخدم ١٢ حرفاً على الأقل",
                        )}
                      </small>
                    </>
                  )}
                </label>
              )}
              {mode === "login" && (
                <div className="row between">
                  <label className="row">
                    <input type="checkbox" name="remember" />
                    {t("Remember me for 8h|تذكرني ٨ ساعات")}
                  </label>
                  <button
                    className="link"
                    type="button"
                    onClick={() => go("recovery")}
                  >
                    {t("Forgot password?|نسيت كلمة المرور؟")}
                  </button>
                </div>
              )}
              {mode === "register" && options && !options.registration && (
                <p>
                  {t("Registration is currently closed.|التسجيل مغلق حاليًا")}
                </p>
              )}
              <button
                disabled={
                  busy || (mode === "register" && !options?.registration)
                }
                className="primary"
              >
                {busy ? (
                  <DelayedRadar label={t("Loading|جارٍ التحميل")} />
                ) : (
                  <ArrowRight size={18} />
                )}
                {t(actions[mode])}
              </button>
            </>
          )}
          {error && <p role="alert">{t(error)}</p>}
          {msg && <p role="status">{t(msg)}</p>}
          {mode === "confirm" && (
            <button
              className="link"
              type="button"
              onClick={() => send("resend", { email })}
            >
              {t("Resend code|أعد إرسال الرمز")}
            </button>
          )}
          <button
            className="link alternate"
            type="button"
            onClick={() => go(mode === "login" ? "code" : "login")}
          >
            {t(
              mode === "login"
                ? "Sign in with an email code|الدخول برمز البريد"
                : "Back to sign in|العودة للدخول",
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
const fields = [
  ["fullName", "Full name|الاسم الكامل"],
  ["title", "Professional title|المسمى الوظيفي"],
  ["country", "Country|الدولة"],
  ["proficiency", "Technical skills|المهارات التقنية"],
  ["experience", "Experience level|مستوى الخبرة"],
  ["employment", "Employment types|أنواع العمل"],
  ["markets", "Preferred markets|الأسواق المستهدفة"],
  ["links", "Portfolio links|روابط الأعمال"],
  ["github", "GitHub|جيت هب"],
  ["interests", "Professional interests|الاهتمامات المهنية"],
];
export function Onboard({ api, t, done }: any) {
  const [error, warn] = useState(false),
    [busy, wait] = useState(false);
  async function save(form?: FormData) {
    wait(true);
    try {
      const profile = await api("profile"),
        values: any = form ? Object.fromEntries(form) : {};
      const file = values.cv;
      delete values.cv;
      const versions = profile.versions || [];
      if (file?.size)
        versions.push({
          ...(await api("cv", file)),
          name: file.name,
          active: false,
        });
      await api("details", {
        work: [],
        ...profile,
        ...values,
        versions,
        onboarded: true,
      });
      done();
    } catch {
      warn(true);
    } finally {
      wait(false);
    }
  }
  return (
    <article className="intro">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
      >
        <Brand />
        <h1>{t("Set up your workspace|إعداد مساحة العمل")}</h1>
        <p>
          {t(
            "All fields are optional. Review extracted skills before activating a CV.|كل الحقول اختيارية. راجع المهارات قبل تفعيل السيرة.",
          )}
        </p>
        <div className="fields">
          {fields.map(([k, v]) => (
            <label key={k}>
              {t(v)}
              <input name={k} maxLength={400} />
            </label>
          ))}
        </div>
        <label>
          {t("CV · PDF, DOCX, TXT|السيرة الذاتية")}
          <input type="file" name="cv" accept=".pdf,.docx,.txt" />
        </label>
        {error && (
          <p role="alert">
            {t(
              "Could not save. Check the file and try again.|تعذر الحفظ. تحقق من الملف.",
            )}
          </p>
        )}
        <div className="row">
          <button className="primary" disabled={busy}>
            {t("Save profile|حفظ الملف")}
          </button>
          <button type="button" disabled={busy} onClick={() => save()}>
            {t("Skip for now|تخطي الآن")}
          </button>
        </div>
      </form>
    </article>
  );
}
export function Notebook({ api, t, refresh, kind, query }: any) {
  const [items, set] = useState<any[]>([]),
    [error, warn] = useState(false);
  useEffect(() => {
    api("items")
      .then(set)
      .catch(() => warn(true));
  }, []);
  const names: Record<string, string> = {
    draft: "Email draft|مسودة بريد",
    sent: "Sent email log|سجل بريد مرسل",
    application: "Application|طلب",
    reply: "Received reply log|سجل رد مستلم",
    contact: "Contact|جهة اتصال",
    saved: "Company|شركة",
  };
  const types =
    kind === "draft" ? ["draft", "sent"] : kind ? [kind] : Object.keys(names);
  const matches = items.filter(
    (i) =>
      types.includes(i.kind) &&
      (!query ||
        query === "application" ||
        i.body.toLowerCase().includes(query.toLowerCase())),
  );
  const prompts: Record<string, string> = {
    draft:
      "Prepare a draft or record a sent message. Delivery is manual.|حضّر مسودة أو دوّن رسالة أرسلتها يدويًا.",
    application:
      "Track each application with the company, role and next step.|دوّن الشركة والمسمى والخطوة التالية لكل طلب.",
    reply:
      "Log a reply and the action it needs. Mailboxes are not synced.|دوّن ردًا والخطوة التالية. لا تتم مزامنة البريد.",
  };
  return (
    <details className="book" open={!!kind || !!query}>
      <summary>
        {t(
          kind
            ? prompts[kind]
            : "Saved companies, contacts, applications & drafts|الشركات المحفوظة وجهات الاتصال والطلبات والمسودات",
        )}
      </summary>
      <div className="records">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              body = Object.fromEntries(new FormData(form));
            try {
              const row = await api("items", body);
              if (!row) throw Error();
              set([{ ...body, ...row }, ...items]);
              form.reset();
              refresh();
            } catch {
              warn(true);
            }
          }}
        >
          <label>
            {t("Record type|النوع")}
            <select
              name="kind"
              defaultValue={
                kind || (query === "application" && "application") || "draft"
              }
            >
              {types.map((key) => (
                <option value={key} key={key}>
                  {t(names[key])}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Private notes|ملاحظات خاصة")}
            <textarea required name="body" maxLength={5000} />
          </label>
          <button className="primary">{t("Save|حفظ")}</button>
        </form>
        <div>
          <h2>
            {t("Recent records|السجلات الأخيرة")} · {matches.length}
          </h2>
          {!error && !matches.length && (
            <p>
              {t(
                "Your saved entries will appear here.|ستظهر سجلاتك المحفوظة هنا.",
              )}
            </p>
          )}
          {error && (
            <p role="alert">
              {t("Could not load or save.|تعذر التحميل أو الحفظ")}
            </p>
          )}
          {matches.map((i) => (
            <div key={i.id} className="line">
              <mark>{t(names[i.kind])}</mark>
              {i.created && (
                <small>
                  {new Date(i.created).toLocaleDateString(
                    document.documentElement.lang,
                  )}
                </small>
              )}
              <pre>{i.body}</pre>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
