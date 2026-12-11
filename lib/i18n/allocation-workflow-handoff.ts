import type { Lang } from './language';
const copy = {
  ar: {
    open: 'ابدأ تخصيص دفعات مستقلًا',
    requiresSources:
      'تحتاج الإحالة إلى ملفي مصدر مرفوعين ومحفوظين ببصماتهما. يمكنك الدخول مباشرة إلى تخصيص الدفعات من قائمة المجالات.',
    title: 'سياق إحالة إلى تخصيص مستقل',
    intro:
      'تعرض هذه المعلومات أسماء مصادر المقارنة وبصماتها الرقمية للمراجعة فقط. لم تُنقل إلى سجل التخصيص أي ملفات أو مبالغ أو حركات أو قرارات اعتماد.',
    nextStep:
      'ارفع أصول الدفعات المتاحة والفواتير المفتوحة وإشعار التخصيص، ثم راجع معنى اللقطة والقراءات والنطاق قبل اتخاذ قرار جديد.',
    provenance:
      'قيم النطاق المعروضة تلميحات غير مؤكدة. دفتر الأستاذ فارغ ويتطلب تحديداً مستقلاً. هذه الإحالة لا تثبت مبلغاً متاحاً أو رصيد فاتورة مفتوحاً.',
    cancel: 'إلغاء العملية الجارية',
  },
  en: {
    open: 'Start independent payment allocation',
    requiresSources:
      'This handoff needs two uploaded source files with retained fingerprints. You can open payment allocation directly from the domain menu.',
    title: 'Context for an independent allocation workflow',
    intro:
      'This information shows the names and digital fingerprints of the comparison sources for review only. No files, amounts, movements or approval decisions were transferred to the allocation record.',
    nextStep:
      'Upload the original available payments, open invoices and remittance advice, then review the snapshot meaning, readings and scope before making a new decision.',
    provenance:
      'The displayed scope values are unconfirmed hints. The ledger is blank and requires an independent choice. This handoff establishes no available payment amount or open invoice capacity.',
    cancel: 'Cancel current operation',
  },
};
export const allocationWorkflowHandoffCopy = (lang: Lang) => copy[lang];
