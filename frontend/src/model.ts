export const pages =
  "Overview|Live Discovery|Companies|Company Details|Contacts|Opportunities|Remote Jobs|Freelance Projects|Funding Tracker|High Priority Leads|AI Research|Professional Profile|Portfolio|Outreach CRM|Follow-ups|Daily Reports|Data Sources|AI Control Center|System Monitoring|Settings".split(
    "|",
  );
export const arabic =
  "نظرة عامة|الاكتشاف المباشر|الشركات|تفاصيل الشركة|جهات الاتصال|الفرص|وظائف عن بعد|عمل حر|متابعة التمويل|أولوية عالية|بحث ذكي|الملف المهني|الأعمال|إدارة التواصل|المتابعات|التقارير اليومية|مصادر البيانات|التحكم بالذكاء الاصطناعي|مراقبة النظام|الإعدادات".split(
    "|",
  );
export const statuses =
  "New|Reviewing|Shortlisted|Contacted|Replied|Meeting Scheduled|Negotiating|Won|Lost|Archived".split(
    "|",
  );
export function visible(i: number, o: any) {
  switch (i) {
    case 6:
      return o.category === "job" && o.remote !== "Unknown";
    case 7:
      return o.category === "freelance";
    case 8:
      return o.category === "funding";
    case 9:
      return o.score.priority === "High";
    default:
      return true;
  }
}
