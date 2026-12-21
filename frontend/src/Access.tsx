import { useState, useEffect } from "react";
import {
  Radar,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
  Sun,
  Moon,
} from "lucide-react";
const titles: Record<string, string> = {
  login: "Welcome back|أهلًا بعودتك",
  register: "Create your account|أنشئ حسابك",
  confirm: "Verify your email|تأكيد البريد الإلكتروني",
  code: "Sign in by email|الدخول بالبريد",
  verify: "Check your inbox|تحقق من بريدك",
  recovery: "Recover your account|استرداد حسابك",
  reset: "Choose a new password|اختر كلمة مرور جديدة",
  expired: "Session expired|انتهت الجلسة",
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
  const [mode, set] = useState(
      expired
        ? "expired"
        : Object.hasOwn(titles, location.hash.slice(1))
          ? location.hash.slice(1)
          : "login",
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
        <div className="word">
          <Radar size={30} /> ClientRadar AI
        </div>
        <svg className="orbit" viewBox="0 0 520 440" aria-hidden="true">
          <defs>
            <pattern
              id="grid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="2" cy="2" r="1" fill="#67b9ac" opacity=".35" />
            </pattern>
            <linearGradient id="sweep">
              <stop stopColor="#5ff5cd" stopOpacity=".05" />
              <stop offset="1" stopColor="#5ff5cd" stopOpacity=".42" />
            </linearGradient>
          </defs>
          <rect width="520" height="440" fill="url(#grid)" />
          <g fill="none" stroke="#6cdac3" strokeOpacity=".28">
            {[54, 105, 158, 206].map((r) => (
              <circle key={r} cx="260" cy="220" r={r} />
            ))}
            <path d="M30 220H490M260 0V440M115 75L405 365M115 365L405 75" />
          </g>
          <g className="sweep">
            <path
              d="M260 220L260 14A206 206 0 0 1 448 136Z"
              fill="url(#sweep)"
            />
            <path d="M260 220L448 136" stroke="#86ffda" strokeWidth="2" />
          </g>
          {[
            [260, 220],
            [354, 177],
            [147, 111],
            [212, 314],
            [407, 279],
          ].map(([x, y]) => (
            <g key={x} fill="#82ffda">
              <circle cx={x} cy={y} r="15" opacity=".16" />
              <circle cx={x} cy={y} r="5" />
            </g>
          ))}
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
          <div className="word">
            <Radar />
            ClientRadar AI
          </div>
          <h1>{t(titles[mode])}</h1>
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
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path
                    fill="#FFC107"
                    d="M44 24a20 20 0 1 1-5-13l-6 6a12 12 0 1 0 2 12H24v-9h20Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M6.3 15A20 20 0 0 1 39 11l-6 6a12 12 0 0 0-19.5 1.5Z"
                  />
                  <path
                    fill="#34A853"
                    d="M6 33A20 20 0 0 0 39 38l-7-6a12 12 0 0 1-18-3Z"
                  />
                  <path fill="#4285F4" d="M44 20H24v9h11l-3 4 7 5q6-6 5-18" />
                </svg>
                {t("Sign in with Google|تسجيل الدخول باستخدام Google")}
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
                      aria-label={t("Show password|عرض كلمة المرور")}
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
                  <LoaderCircle className="spin" />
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
        <Radar />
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
export function Notebook({ api, t, refresh }: any) {
  const [items, set] = useState<any[]>([]),
    [error, warn] = useState(false);
  useEffect(() => {
    api("items")
      .then(set)
      .catch(() => warn(true));
  }, []);
  return (
    <details className="book">
      <summary>
        {t(
          "Saved companies, contacts, applications & drafts|الشركات المحفوظة وجهات الاتصال والطلبات والمسودات",
        )}
      </summary>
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
          <select name="kind">
            <option value="draft">{t("Email draft|مسودة بريد")}</option>
            <option value="application">{t("Application|طلب")}</option>
            <option value="saved">{t("Company|شركة")}</option>
            <option value="contact">{t("Contact|جهة اتصال")}</option>
          </select>
        </label>
        <label>
          {t("Private notes|ملاحظات خاصة")}
          <textarea required name="body" maxLength={5000} />
        </label>
        <button className="primary">{t("Save|حفظ")}</button>
      </form>
      {error && (
        <p role="alert">{t("Could not load or save.|تعذر التحميل أو الحفظ")}</p>
      )}
      {items.map((i) => (
        <div key={i.id} className="line">
          <mark>{i.kind}</mark>
          <pre>{i.body}</pre>
        </div>
      ))}
    </details>
  );
}
