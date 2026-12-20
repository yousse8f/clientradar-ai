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

export const translations: Record<string, string> = {
  Reasons: "أسباب التقييم",
  "Incompatible residence requirement": "شرط الإقامة غير متوافق",
  "Remote eligibility unconfirmed": "أهلية العمل عن بعد غير مؤكدة",
  "Role outside technical focus": "وظيفة خارج التخصص التقني",
  "Technical requirements unconfirmed": "المتطلبات التقنية غير مؤكدة",
  "Technical evidence missing": "أدلة المهارات التقنية غير كافية",
  "Below minimum experience": "الخبرة أقل من الحد الأدنى",
  "Outside preferred employment types": "خارج أنماط التوظيف المفضلة",
  "Language requirement unconfirmed": "متطلب اللغة غير مؤكد",
  "No supporting project": "لا يوجد مشروع داعم",
  Technical: "المهارات التقنية",
  Projects: "المشاريع",
  Geography: "الموقع",
  Seniority: "الخبرة",
  Employment: "التوظيف",
  Languages: "اللغات",
  Industry: "المجال",
  Preference: "التفضيل",
  Missing: "متطلبات غير مثبتة",
  Preferred: "مفضلة",
  Supporting: "مشاريع داعمة",
  Category: "النوع",
  Decision: "القرار",
  Qualified: "مؤهل",
  Rejected: "مرفوض",
  employment: "وظيفة",
  freelance: "عمل حر",
  contract: "عقد",
  request: "طلب",
  funding: "تمويل",
  launch: "إطلاق",
  directory: "دليل",
  New: "جديد",
  Reviewing: "قيد المراجعة",
  Shortlisted: "مرشح",
  Contacted: "تم التواصل",
  Replied: "تم الرد",
  "Meeting Scheduled": "تم تحديد اجتماع",
  Negotiating: "قيد التفاوض",
  Won: "تم الاتفاق",
  Lost: "لم يتم الاتفاق",
  Archived: "مؤرشف",
  Published: "منشور",
  Verified: "تم التحقق",
  Uncertain: "غير مؤكد",
  Invalid: "غير صالح",
  "Domain Valid": "النطاق صالح",
  "Restricted / check": "قيود تحتاج مراجعة",
  "Remote / unknown": "عن بُعد بشروط غير معروفة",
  "Worldwide signal": "إشارة للعمل من أي مكان",
  Unknown: "غير معروف",
  High: "مرتفع",
  Low: "منخفض",
  Medium: "متوسط",
  Review: "للمراجعة",
  Listing: "إعلان",
  Secondary: "ثانوي",
  Running: "قيد التشغيل",
  Queued: "في الانتظار",
  Partial: "مكتمل جزئيًا",
  Cancelled: "ملغى",
  Complete: "مكتمل",
  daily: "يومي",
  weekly: "أسبوعي",
  monthly: "شهري",
  analysis: "تحليل",
  test: "اختبار",
  "Access denied": "تعذر تسجيل الدخول",
  "Sign in": "تسجيل الدخول",
  "Select a provider and model": "اختر مزودًا ونموذجًا",
  "Configure AI provider and model": "اضبط مزود الذكاء والنموذج",
  "Already running": "قيد التشغيل بالفعل",
  "Already configured": "المصدر مضاف بالفعل",
  "Enable a source first": "فعّل مصدرًا أولًا",
  "Provider unavailable or response rejected":
    "المزود غير متاح أو الاستجابة مرفوضة",
  "Weights must total 100": "يجب أن يكون مجموع الأوزان 100",
  "Markets must total 100": "يجب أن يكون مجموع الأسواق 100",
  "Invalid input": "بيانات غير صالحة",
  Skills: "المهارات",
  Need: "الحاجة",
  Remote: "العمل عن بعد",
  Growth: "النمو",
  Contact: "التواصل",
  Adjustment: "التعديل",
  Matched: "المهارات المتوافقة",
  Reliable: "قناة موثوقة",
};
