import { useState } from "react";

type Draft = {
  subject: string;
  body: string;
  revision: number;
  opened?: string;
  self_reported_sent?: string;
  approvedResume?: string;
  gmailReady?: boolean;
};
type Props = {
  opportunity: {
    id: number;
    title: string;
    name: string;
    url?: string;
    contact?: {
      address: string;
      role: string;
      source: string;
      checked: string;
    };
    fit?: { projects?: string[] };
  };
  api: (route: string, body?: any) => Promise<any>;
  t: (copy: string) => string;
  ar: boolean;
};

export function OutreachDraft({ opportunity, api, t, ar }: Props) {
  const [draft, set] = useState<Draft>();
  const [dirty, edit] = useState(false);
  const [busy, wait] = useState(false);
  const [status, message] = useState("");
  const [recipient, useRecipient] = useState(false);
  const path = "outreach/" + opportunity.id;
  async function run(callback: () => Promise<void>) {
    wait(true);
    message("");
    try {
      await callback();
    } catch {
      message(
        t(
          "Could not update the draft. Reload before retrying.|تعذر تحديث المسودة. أعد تحميلها قبل المحاولة.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  function load() {
    void run(async () => {
      const existing = await api(path);
      set(
        existing || {
          subject: ar
            ? `بخصوص وظيفة ${opportunity.title}`
            : `Regarding the ${opportunity.title} role`,
          body: ar
            ? `مرحبًا،\n\nأود معرفة المزيد عن وظيفة ${opportunity.title} لدى ${opportunity.name}.\n\nمع التحية،`
            : `Hello,\n\nI’d like to learn more about the ${opportunity.title} role at ${opportunity.name}.\n\nBest regards,`,
          revision: 0,
        },
      );
      edit(false);
    });
  }
  if (!draft)
    return (
      <>
        <button type="button" onClick={load} disabled={busy}>
          {t("Prepare outreach draft|إعداد مسودة تواصل")}
        </button>
        <p role="status">{status}</p>
      </>
    );
  const ready = draft.revision > 0 && !dirty && !busy;
  const compose = new URL("https://mail.google.com/mail/");
  compose.search = new URLSearchParams({
    view: "cm",
    fs: "1",
    su: draft.subject,
    body: draft.body,
    ...(recipient && opportunity.contact
      ? { to: opportunity.contact.address }
      : {}),
  }).toString();
  function record(action: "opened" | "self_reported_sent") {
    const current = draft;
    if (current)
      void run(async () =>
        set({
          ...current,
          ...(await api(path, { action, revision: current.revision })),
        }),
      );
  }
  return (
    <div>
      <h3>{t("Outreach draft|مسودة التواصل")}</h3>
      {opportunity.contact ? (
        <p>
          <label>
            <input
              type="checkbox"
              checked={recipient}
              onChange={(event) => useRecipient(event.target.checked)}
            />
            {t(
              "Use published recruitment mailbox|استخدام بريد التوظيف المنشور",
            )}{" "}
            <bdi>{opportunity.contact.address}</bdi>
          </label>
          <a href={opportunity.contact.source} target="_blank" rel="noreferrer">
            {t("Official listing source|مصدر الإعلان الرسمي")}
          </a>
        </p>
      ) : (
        opportunity.url?.startsWith("https://") && (
          <p>
            <a href={opportunity.url} target="_blank" rel="noreferrer">
              {t("Official application channel|قناة التقديم الرسمية")}
            </a>
          </p>
        )
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (
            !window.confirm(
              t(
                "Send selected facts from your approved resume to Workers AI for a draft suggestion?|إرسال معلومات مختارة من السيرة المعتمدة إلى Workers AI لاقتراح مسودة؟",
              ),
            )
          )
            return;
          void run(async () => {
            const result = await api(path, {
              action: "suggest",
              language: ar ? "ar" : "en",
              consent: true,
            });
            set({ ...draft, subject: result.subject, body: result.body });
            edit(true);
            message(
              t(
                "Review the suggested draft before saving.|راجع المسودة المقترحة قبل حفظها.",
              ),
            );
          });
        }}
      >
        {t(
          "Suggest draft from approved resume|اقتراح مسودة من السيرة المعتمدة",
        )}
      </button>
      <p>
        {t(
          "Add a recipient from an official source in Gmail. Attach your approved resume manually. The draft text is included in the Gmail link.|أضف مستلمًا من مصدر رسمي في Gmail وأرفق سيرتك المعتمدة يدويًا. يحتوي رابط Gmail على نص المسودة.",
        )}
      </p>
      {!!opportunity.fit?.projects?.length && (
        <p dir="auto">
          {t("Projects to consider|مشاريع يمكنك ذكرها")} ·{" "}
          {opportunity.fit.projects.join(", ")}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const saved = await api(path, {
              action: "save",
              revision: draft.revision,
              subject: draft.subject,
              body: draft.body,
            });
            const current = await api(path).catch(() => null);
            set({
              ...draft,
              ...saved,
              opened: undefined,
              self_reported_sent: undefined,
              ...current,
            });
            edit(false);
            message(t("Draft saved.|تم حفظ المسودة."));
          });
        }}
      >
        <label>
          {t("Subject|الموضوع")}
          <input
            required
            maxLength={300}
            dir="auto"
            value={draft.subject}
            onChange={(event) => {
              set({ ...draft, subject: event.target.value });
              edit(true);
            }}
          />
        </label>
        <label>
          {t("Message|الرسالة")}
          <textarea
            required
            maxLength={5000}
            dir="auto"
            value={draft.body}
            onChange={(event) => {
              set({ ...draft, body: event.target.value });
              edit(true);
            }}
          />
        </label>
        <button disabled={busy || ready}>{t("Save draft|حفظ المسودة")}</button>
      </form>
      {ready && (
        <div className="row">
          <a
            href={compose.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => record("opened")}
          >
            {t("Open Gmail compose|فتح نافذة الإنشاء في Gmail")}
          </a>
          {draft.gmailReady &&
            draft.approvedResume &&
            recipient &&
            opportunity.contact && (
              <button
                type="button"
                onClick={() =>
                  void run(async () => {
                    if (
                      !window.confirm(
                        t(
                          "Create a Gmail draft with your latest approved resume attached? You will review and send it manually.|إنشاء مسودة Gmail وإرفاق آخر سيرة معتمدة؟ ستراجع الرسالة وترسلها يدويًا.",
                        ),
                      )
                    )
                      return;
                    await api("outreach/gmail-draft", {
                      opportunity: opportunity.id,
                      revision: draft.revision,
                      resume: draft.approvedResume,
                      recipient: opportunity.contact!.address,
                      approved: true,
                    });
                    message(
                      t(
                        "Draft created. Open your Gmail Drafts folder to review it.|أُنشئت المسودة. افتح مجلد المسودات في Gmail لمراجعتها.",
                      ),
                    );
                  })
                }
              >
                {t(
                  "Create Gmail draft with attachment|إنشاء مسودة Gmail مع مرفق",
                )}
              </button>
            )}
          <button type="button" onClick={() => record("self_reported_sent")}>
            {t("Record that I sent it|تسجيل أنني أرسلت الرسالة")}
          </button>
        </div>
      )}
      <p>
        {draft.self_reported_sent
          ? t("Sent, reported by you.|تم الإرسال حسب تسجيلك.")
          : draft.opened
            ? t("Gmail compose opened.|تم فتح نافذة الإنشاء في Gmail.")
            : ""}
      </p>
      <p role="status">{status}</p>
    </div>
  );
}
