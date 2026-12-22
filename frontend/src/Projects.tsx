import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Plus,
  SquarePen,
  Trash2,
  LayoutGrid,
  List,
  Layers,
  ScanLine,
} from "lucide-react";
import { Modal } from "./Studio";
import { skills } from "../../edge/src/match";
const fields = {
  name: "Project name|اسم المشروع",
  description: "Description|الوصف",
  technologies: "Technologies used|التقنيات",
  responsibilities: "Responsibilities|المسؤوليات",
  started: "Start month (YYYY-MM)|شهر البداية (YYYY-MM)",
  ended: "End month (YYYY-MM, blank if current)|شهر النهاية (YYYY-MM، اتركه فارغًا للمشروع الحالي)",
  evidence: "Evidence of your work|أدلة العمل",
  problems: "Problems solved|المشكلات المحلولة",
  achievements: "Outcomes|النتائج",
  industry: "Industry|المجال",
  complexity: "Complexity|التعقيد",
  completion: "Completion date|تاريخ الإكمال",
  website: "Website URL|رابط الموقع",
  github: "GitHub URL|رابط جيت هب",
  deployment: "Live deployment|النشر",
  screenshots: "Screenshot URL|رابط الصورة",
};
const external = ["website", "github", "deployment", "screenshots"];
export async function resize(file: File) {
  if (
    file.size > 3000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("image");
  const image = await createImageBitmap(file),
    canvas = document.createElement("canvas"),
    size = Math.min(image.width, image.height);
  canvas.width = canvas.height = 224;
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      (image.width - size) / 2,
      (image.height - size) / 2,
      size,
      size,
      0,
      0,
      224,
      224,
    );
  image.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
async function fingerprint(w: any) {
  const text = JSON.stringify([
    w.name,
    w.description,
    w.responsibilities,
    w.technologies,
    w.evidence,
  ]);
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
      ),
    ),
  );
}
export function Projects({
  profile,
  api,
  t,
  refresh,
  query,
  notify,
  enabled,
  consent,
}: any) {
  const [list, view] = useState(false),
    [term, filter] = useState(query === "create" ? "" : query),
    [scope, select] = useState(""),
    [order, sort] = useState("new"),
    [index, pick] = useState(query === "create" ? -1 : 0),
    [mode, show] = useState(enabled && query === "create" ? "edit" : ""),
    [draft, change] = useState<any>({}),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [reviews, set] = useState<Record<string, any>>({});
  const work: any[] = profile.work || [];
  useEffect(() => {
    let live = true;
    api("account/reviews")
      .then(async (rows: any[]) => {
        const active = await Promise.all(
          work.map(async (w) => {
            const key = await fingerprint(w);
            return [w.name, rows.find((r) => r.fingerprint === key)];
          }),
        );
        if (live) set(Object.fromEntries(active));
      })
      .catch(() => warn(t("Could not load reviews|تعذر تحميل المراجعات")));
    return () => {
      live = false;
    };
  }, [profile]);
  const complete = (w: any) =>
    !!(w.evidence?.trim() && w.responsibilities?.trim());
  const visible = work
    .map((w, i) => ({ w, i }))
    .filter(
      ({ w }) =>
        (!scope || complete(w) === (scope === "ready")) &&
        [w.name, w.technologies, w.description]
          .join(" ")
          .toLowerCase()
          .includes(term.toLowerCase()),
    )
    .sort((a, b) =>
      order === "name"
        ? a.w.name.localeCompare(b.w.name)
        : String(b.w.updated || "").localeCompare(a.w.updated || ""),
    );
  function open(i: number, m: string) {
    pick(i);
    change(work[i] || {});
    show(m);
    warn("");
  }
  const close = () => {
    if (!busy) {
      show("");
      warn("");
    }
  };
  async function save(remove = false) {
    wait(true);
    warn("");
    try {
      const next = work.slice(),
        value = {
          ...draft,
          name: draft.name?.trim(),
          updated: new Date().toISOString(),
        };
      if (remove) next.splice(index, 1);
      else {
        if (
          !value.name ||
          next.some(
            (w, i) =>
              i !== index && w.name.toLowerCase() === value.name.toLowerCase(),
          )
        )
          throw Error("name");
        if (external.some((k) => value[k] && !/^https:\/\//i.test(value[k])))
          throw Error("link");
        if (index === -1) next.push(value);
        else next[index] = value;
      }
      await api("details", {
        ...profile,
        versions: profile.versions || [],
        evidenceConfirmed: false,
        work: next,
      });
      show("");
      refresh();
      notify(
        t(
          remove
            ? "Project removed|تم الحذف"
            : "Project saved. Scores will refresh within your quota.|تم الحفظ وستُحدّث النتائج ضمن الحصة.",
        ),
      );
    } catch (e: any) {
      warn(
        t(
          e.message === "name"
            ? "Use a unique project name.|استخدم اسمًا فريدًا."
            : e.message === "link"
              ? "Use HTTPS links.|استخدم روابط HTTPS."
              : "Could not save. Check your profile size and try again.|تعذر الحفظ. تحقق من حجم الملف.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  async function analyze() {
    wait(true);
    warn("");
    try {
      const result = await api("account/review", { name: draft.name });
      set({ ...reviews, [draft.name]: result });
      show("details");
      refresh();
    } catch (e: any) {
      warn(
        t(
          e.message === "429"
            ? "Usage limit reached. Wait before retrying.|تم بلوغ حد الاستخدام."
            : e.message === "403"
              ? "Enable project AI in Settings → Privacy and check account permissions.|فعّل تحليل المشاريع من إعدادات الخصوصية."
              : "Review unavailable. Try again later.|تعذرت المراجعة.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <div className="headline">
        <div>
          <h1>{t("Portfolio|المشاريع")}</h1>
          <p>
            {work.filter(complete).length} / {work.length}{" "}
            {t(
              "projects with documented responsibilities|مشاريع بمسؤوليات موثقة",
            )}
          </p>
        </div>
        <button
          className="primary"
          disabled={!enabled}
          onClick={() => open(-1, "edit")}
        >
          <Plus />
          {t("Add project|إضافة مشروع")}
        </button>
      </div>
      <div className="filters">
        <input
          type="search"
          aria-label={t("Search projects|بحث في المشاريع")}
          placeholder={t(
            "Search projects or technologies|ابحث عن مشروع أو تقنية",
          )}
          value={term}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          aria-label={t("Evidence status|حالة الأدلة")}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">{t("All evidence|كل الأدلة")}</option>
          <option value="ready">{t("Documented|موثق")}</option>
          <option value="missing">{t("Needs evidence|ينقصه دليل")}</option>
        </select>
        <select
          aria-label={t("Order|الترتيب")}
          onChange={(e) => sort(e.target.value)}
        >
          <option value="new">{t("Last updated|آخر تحديث")}</option>
          <option value="name">{t("Name|الاسم")}</option>
        </select>
        <div className="segment">
          <button
            aria-label={t("Grid|شبكة")}
            aria-pressed={!list}
            onClick={() => view(false)}
          >
            <LayoutGrid />
          </button>
          <button
            aria-label={t("List|قائمة")}
            aria-pressed={list}
            onClick={() => view(true)}
          >
            <List />
          </button>
        </div>
      </div>
      {!mode && error && <p role="alert">{error}</p>}
      {!visible.length && (
        <section className="empty">
          <Layers />
          <h2>
            {t(
              work.length
                ? "No projects match|لا توجد نتائج"
                : "Show the work behind your skills|اعرض أعمالك ومهاراتك",
            )}
          </h2>
          <p>
            {t(
              work.length
                ? "Try another search or evidence filter.|جرّب بحثًا مختلفًا."
                : "Add a project, explain your contribution and include evidence to improve matching.|أضف مشروعًا ووضح دورك وأرفق الأدلة لتحسين المطابقة.",
            )}
          </p>
        </section>
      )}
      <div className={list ? "projects asList" : "projects"}>
        {visible.map(({ w, i }) => (
          <section key={i}>
            <div className={"thumb pattern" + (i % 3)}>
              {w.thumbnail ? (
                <img src={w.thumbnail} alt="" />
              ) : (
                <span>{w.name.slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <div className="projectInfo">
              <div className="row split">
                <button
                  className="link projectTitle"
                  onClick={() => open(i, "details")}
                >
                  {w.name}
                  <ArrowUpRight />
                </button>
                <button
                  disabled={!enabled}
                  aria-label={t("Edit project|تعديل المشروع")}
                  className="icon ghost"
                  onClick={() => open(i, "edit")}
                >
                  <SquarePen />
                </button>
              </div>
              <p>
                {w.description ||
                  t("Add a project description|أضف وصف المشروع")}
              </p>
              <div className="row">
                {w.technologies
                  ?.split(",")
                  .slice(0, 5)
                  .map((k: string, j: number) => (
                    <small className="tag" key={j}>
                      {k.trim()}
                    </small>
                  ))}
              </div>
              <div className="cardFoot">
                <mark className={complete(w) ? "" : "caution"}>
                  {t(
                    complete(w)
                      ? "Documented|موثّق"
                      : "Needs evidence|ينقصه دليل",
                  )}
                </mark>
                <small>
                  {t(
                    reviews[w.name]?.summary
                      ? "AI reviewed|تم التحليل"
                      : "Not analyzed|لم يُحلّل",
                  )}
                </small>
              </div>
              <small>
                {t("Updated|تحديث")} {w.updated ? w.updated.slice(0, 10) : "—"}
              </small>
            </div>
          </section>
        ))}
      </div>
      {mode && (
        <Modal
          wide={mode === "edit"}
          close={close}
          title={
            mode === "edit"
              ? t(
                  index === -1
                    ? "Add project|إضافة مشروع"
                    : "Edit project|تعديل المشروع",
                )
              : draft.name
          }
        >
          {mode === "edit" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="fields">
                {Object.entries(fields).map(([k, v]) => {
                  const props = {
                    name: k,
                    value: draft[k] || "",
                    onChange: (e: any) =>
                      change({ ...draft, [k]: e.target.value }),
                    maxLength: 3000,
                    required: k === "name",
                  };
                  return (
                    <label key={k}>
                      {t(v)}
                      {[
                        "description",
                        "evidence",
                        "responsibilities",
                        "started",
                        "ended",
                        "problems",
                      ].includes(k) ? (
                        <textarea {...props} />
                      ) : (
                        <input
                          {...props}
                          maxLength={k === "name" ? 200 : 600}
                          type={
                            external.includes(k)
                              ? "url"
                              : k === "completion"
                                ? "date"
                                : "text"
                          }
                        />
                      )}
                    </label>
                  );
                })}
              </div>
              <label>
                {t("Project thumbnail|صورة المشروع")}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    try {
                      if (e.target.files?.[0])
                        change({
                          ...draft,
                          thumbnail: await resize(e.target.files[0]),
                        });
                    } catch {
                      warn(
                        t(
                          "Use a PNG, JPEG or WebP under 3 MB.|اختر صورة أقل من ٣ ميغابايت.",
                        ),
                      );
                    }
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  change({
                    ...draft,
                    technologies: Array.from(
                      new Set(
                        [
                          ...(draft.technologies || "").split(","),
                          ...skills(
                            [
                              draft.description,
                              draft.responsibilities,
                              draft.problems,
                            ].join(" "),
                          ),
                        ]
                          .map((s) => s.trim())
                          .filter(Boolean),
                      ),
                    ).join(", "),
                  })
                }
              >
                {t(
                  "Suggest technologies from description|اقتراح تقنيات من الوصف",
                )}
              </button>
              <div className="row actions">
                <button className="primary" disabled={busy}>
                  {t("Save and rescore|حفظ وإعادة التقييم")}
                </button>
                <button type="button" onClick={close}>
                  {t("Cancel|إلغاء")}
                </button>
                {index !== -1 && (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => show("remove")}
                  >
                    <Trash2 />
                    {t("Remove project|حذف المشروع")}
                  </button>
                )}
              </div>
            </form>
          ) : mode === "remove" ? (
            <>
              <p>
                {t(
                  "Delete this project and remove its evidence from matching?|حذف المشروع وإزالة أدلته من المطابقة؟",
                )}
              </p>
              <div className="row">
                <button
                  disabled={busy}
                  className="destructive"
                  onClick={() => save(true)}
                >
                  {t("Delete project|حذف المشروع")}
                </button>
                <button onClick={close}>{t("Cancel|إلغاء")}</button>
              </div>
            </>
          ) : (
            <>
              {" "}
              <dl className="facts">
                {Object.entries(fields).map(
                  ([k, v]) =>
                    draft[k] && (
                      <div key={k}>
                        <dt>{t(v)}</dt>
                        <dd>
                          {external.includes(k) &&
                          /^https:\/\//i.test(draft[k]) ? (
                            <a href={draft[k]} target="_blank" rel="noreferrer">
                              {draft[k]}
                              <ArrowUpRight />
                            </a>
                          ) : (
                            draft[k]
                          )}
                        </dd>
                      </div>
                    ),
                )}
              </dl>
              <h2>{t("Demonstrated skills|المهارات المثبتة")}</h2>
              <p>
                {complete(draft)
                  ? skills(
                      draft.technologies + " " + draft.responsibilities,
                    ).join(", ") || "—"
                  : t(
                      "Record responsibilities and evidence first.|سجّل المسؤوليات والأدلة أولاً.",
                    )}
              </p>
              {reviews[draft.name]?.summary && (
                <blockquote>{reviews[draft.name].summary}</blockquote>
              )}
              <div className="row">
                <button
                  className="primary"
                  disabled={!enabled}
                  onClick={() => show("edit")}
                >
                  <SquarePen />
                  {t("Edit project|تعديل المشروع")}
                </button>
                <button
                  disabled={busy || !enabled || !consent}
                  onClick={analyze}
                >
                  <ScanLine />
                  {t("Analyze project|تحليل المشروع")}
                </button>
              </div>
            </>
          )}
          {mode === "details" && !consent && (
            <p>
              {t(
                "Enable project analysis in Settings → Privacy first.|فعّل تحليل المشاريع في إعدادات الخصوصية أولاً.",
              )}
            </p>
          )}
          {busy && <progress />}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </>
  );
}
