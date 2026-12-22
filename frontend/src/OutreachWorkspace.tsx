import { useEffect, useState } from "react";
import { OutreachDraft } from "./OutreachDraft";
import { ResumeStudio } from "./ResumeStudio";

type Item = {
  opportunity: number;
  subject: string;
  updated: string;
  opened?: string;
  self_reported_sent?: string;
  title: string;
  name: string;
  url: string;
};
export function OutreachWorkspace({
  api,
  ar,
  t,
  onActivity,
}: {
  api: (route: string, body?: any) => Promise<any>;
  ar: boolean;
  t: (copy: string) => string;
  onActivity?: (kind: "resume" | "approval") => void;
}) {
  const [items, show] = useState<Item[]>([]);
  const [error, notify] = useState(false);
  useEffect(() => {
    api("outreach/workspace")
      .then(show)
      .catch(() => notify(true));
  }, [api]);
  return (
    <section className="outreach-workspace">
      <h2>{t("Opportunity drafts|مسودات الفرص")}</h2>
      {error && (
        <p role="alert">
          {t("Could not load saved drafts.|تعذر تحميل المسودات.")}
        </p>
      )}
      {!error && items.length === 0 && (
        <p>
          {t(
            "Open an eligible opportunity to prepare a draft and review its resume.|افتح فرصة مؤهلة لإعداد مسودة ومراجعة سيرتها.",
          )}
        </p>
      )}
      {items.map((item) => (
        <details key={item.opportunity}>
          <summary dir="auto">
            {item.title} · {item.name}
          </summary>
          <p dir="auto">{item.subject}</p>
          <p>
            {item.self_reported_sent
              ? t("Sent, reported by you|تم الإرسال حسب تسجيلك")
              : item.opened
                ? t("Compose opened|فُتحت نافذة الإنشاء")
                : t("Draft saved|مسودة محفوظة")}
          </p>
          <OutreachDraft
            opportunity={{ ...item, id: item.opportunity }}
            api={api}
            ar={ar}
            t={t}
          />
          <ResumeStudio
            opportunity={item.opportunity}
            api={api}
            ar={ar}
            t={t}
            onActivity={onActivity}
          />
        </details>
      ))}
    </section>
  );
}
