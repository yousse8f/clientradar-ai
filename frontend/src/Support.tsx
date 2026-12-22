import { useEffect, useState } from "react";
type Props = {
  api: (route: string, body?: any) => Promise<any>;
  t: (copy: string) => string;
  email?: string;
  go: (index: number, section?: string) => void;
};
export function Support({ api, t, email, go }: Props) {
  const [status, show] = useState("");
  const [busy, wait] = useState(false);
  const [requests, store] = useState<
    { id: string; kind: string; created: string }[]
  >([]);
  const load = () => api("support").then(store);
  useEffect(() => {
    void load().catch(() =>
      show(t("Could not load support requests.|تعذر تحميل طلبات الدعم.")),
    );
  }, []);
  return (
    <div className="support-layout">
      <section>
        <h2>{t("Getting started|البدء")}</h2>
        <p>
          {t(
            "Save a master CV, confirm evidence, then review opportunity eligibility before preparing a resume or email.|احفظ سيرة أساسية وأكد الأدلة ثم راجع الأهلية قبل إعداد سيرة أو رسالة.",
          )}
        </p>
        <button onClick={() => go(5)}>
          {t("Open CV & assessment|فتح السيرة والتقييم")}
        </button>
      </section>
      <section>
        <h2>
          {t("FAQ and troubleshooting|الأسئلة الشائعة واستكشاف المشكلات")}
        </h2>
        <details>
          <summary>
            {t("Why is a match under review?|لماذا تخضع المطابقة للمراجعة؟")}
          </summary>
          <p>
            {t(
              "Some mandatory requirements lack sufficient evidence. Open the eligibility breakdown to see the reason.|بعض المتطلبات الإلزامية لا تدعمها أدلة كافية. افتح تفاصيل الأهلية لمعرفة السبب.",
            )}
          </p>
        </details>
        <details>
          <summary>
            {t(
              "What can I do when AI is unavailable?|ماذا أفعل عندما لا يتوفر الذكاء الاصطناعي؟",
            )}
          </summary>
          <p>
            {t(
              "Use manual claim confirmation, workspace help and the draft editor. Request limits may require trying later.|استخدم التأكيد اليدوي والمساعدة ومحرر المسودات. قد تتطلب حدود الطلبات المحاولة لاحقًا.",
            )}
          </p>
        </details>
      </section>
      <section>
        <h2>{t("Privacy and account data|الخصوصية وبيانات الحساب")}</h2>
        <p>
          {t(
            "Settings lets you export workspace data, revoke sessions and request account deletion. Avoid including passwords or CV content in a support request.|تيح الإعدادات تصدير البيانات وإلغاء الجلسات وطلب حذف الحساب. تجنب تضمين كلمات المرور أو محتوى السيرة في طلب الدعم.",
          )}
        </p>
        <button onClick={() => go(10, "privacy")}>
          {t("Open account settings|فتح إعدادات الحساب")}
        </button>
      </section>
      <section className="support-request">
        <h2>{t("Contact support|التواصل مع الدعم")}</h2>
        {email && (
          <p>
            <a href={"mailto:" + email}>{t("Email support|مراسلة الدعم")}</a>
          </p>
        )}
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            wait(true);
            show("");
            try {
              await api("support", data);
              form.reset();
              await load();
            } catch {
              show(
                t(
                  "Could not submit the request. Please check your input and try again later.|تعذر إرسال الطلب. راجع الإدخال وحاول لاحقًا.",
                ),
              );
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            {t("Request type|نوع الطلب")}
            <select name="kind">
              <option value="problem">
                {t("Report a problem|الإبلاغ عن مشكلة")}
              </option>
              <option value="feature">
                {t("Request a feature|اقتراح ميزة")}
              </option>
            </select>
          </label>
          <label>
            {t("Description|الوصف")}
            <textarea name="message" required minLength={10} maxLength={2000} />
          </label>
          <button disabled={busy}>{t("Submit request|إرسال الطلب")}</button>
        </form>
        {status && <p role="alert">{status}</p>}
        {requests.length > 0 && (
          <ul>
            {requests.map((request) => (
              <li key={request.id}>
                <bdi>{request.id}</bdi> ·{" "}
                {new Date(request.created).toLocaleDateString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
