// Strictly owner-approved Arabic strings for QCI-1 (plus existing approved
// imperative close label from lib/i18n/locales/ar.ts). Do not author unapproved
// Arabic UI strings here.
export const qciReportCopy: Record<
  'ar' | 'en',
  {
    errorReport: string;
    resultPrompt: string;
    reportAction: string;
    wrongMatch: string;
    missedMatch: string;
    balanceIssue: string;
    reasonFileRead: string;
    reasonColumnMapping: string;
    reasonSaveExport: string;
    reasonSlowOrTimeout: string;
    reasonOther: string;
    dialogTitle: string;
    preview: string;
    allDetails: string;
    privacyNotice: string;
    copy: string;
    download: string;
    copied: string;
    downloaded: string;
    copyFailed: string;
    close: string;
  }
> = {
  ar: {
    errorReport: 'أبلغ عن هذه المشكلة',
    resultPrompt: 'هل لاحظت مشكلة في النتيجة؟',
    reportAction: 'أبلغ عن مشكلة',
    wrongMatch: 'مطابقة غير صحيحة',
    missedMatch: 'مطابقة لم يكتشفها المحرك',
    balanceIssue: 'فرق أو رصيد غير صحيح',
    reasonFileRead: 'مشكلة في قراءة الملف',
    reasonColumnMapping: 'مشكلة في تحديد الأعمدة',
    reasonSaveExport: 'مشكلة في الحفظ أو التصدير',
    reasonSlowOrTimeout: 'بطء أو توقف أثناء المعالجة',
    reasonOther: 'مشكلة أخرى',
    dialogTitle: 'ما المشكلة التي واجهتها؟',
    preview: 'راجع التقرير قبل مشاركته',
    allDetails: 'اعرض كل ما سيُرسل في التقرير',
    privacyNotice:
      'يتضمن التقرير معلومات تقنية محدودة، دون ملفاتك أو بيانات معاملاتك.',
    copy: 'انسخ التقرير',
    download: 'نزّل التقرير',
    copied: 'تم نسخ التقرير.',
    downloaded: 'بدأ تنزيل التقرير.',
    copyFailed: 'تعذر نسخ التقرير. يمكنك تنزيله بدلًا من ذلك.',
    close: 'أغلق',
  },
  en: {
    errorReport: 'Report this issue',
    resultPrompt: 'Did you notice an issue in the result?',
    reportAction: 'Report an issue',
    wrongMatch: 'Incorrect match',
    missedMatch: 'Missed match',
    balanceIssue: 'Incorrect balance or difference',
    reasonFileRead: 'File reading issue',
    reasonColumnMapping: 'Column mapping issue',
    reasonSaveExport: 'Save or export issue',
    reasonSlowOrTimeout: 'Slow processing or timeout',
    reasonOther: 'Other issue',
    dialogTitle: 'What issue did you encounter?',
    preview: 'Review the report before sharing',
    allDetails: 'Show the complete report to be sent',
    privacyNotice:
      'This report includes limited technical information, without your files or transaction data.',
    copy: 'Copy report',
    download: 'Download report',
    copied: 'Report copied.',
    downloaded: 'Report download started.',
    copyFailed: 'Could not copy the report. You can download it instead.',
    close: 'Close',
  },
};

// Shown while no reporting origin is approved, so that nobody takes a copied
// report for a sent one.
export const qciIntakeClosed = {
  ar: 'لم نفتح استقبال البلاغات بعد. انسخ التقرير أو نزّله واحتفظ به على جهازك.',
  en: 'We are not receiving reports yet. Copy or download the report and keep it on your device.',
} as const;

// QCI-2 roadmap wording, separate from the active QCI-1 catalogue.
// The action is unavailable until a reporting origin is approved.
export const qciCopyAndOpen = {
  ar: 'نسخ التقرير وفتح صفحة البلاغ',
  en: 'Copy report and open reporting page',
} as const;
