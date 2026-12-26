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

// Beside the feedback, so that nobody takes a copied report for a sent one.
export const qciOpenReporting = {
  ar: 'افتح صفحة البلاغ وألصق التقرير هناك',
  en: 'Open the reporting page and paste the report there',
} as const;

// Copying also opens the approved reporting page. The report itself travels only
// when the user pastes it there and agrees to send it.
export const qciCopyAndOpen = {
  ar: 'نسخ التقرير وفتح صفحة البلاغ',
  en: 'Copy report and open reporting page',
} as const;

// For a report started from a result the accountant objects to. The owner approved
// the notice on 27 December 2026, with the line of the reporting page's privacy text.
export const qciResultKinds = {
  ar: {
    engine_match: 'مطابقة آلية',
    accountant_match: 'تأكيد يدوي',
    accepted_difference: 'مقبول مع فرق',
    amount_difference: 'فرق مبلغ',
    needs_review: 'يحتاج مراجعة',
    no_counterpart: 'بلا مقابل',
    rejected: 'اقتراح مرفوض',
  },
  en: {
    engine_match: 'Automatic match',
    accountant_match: 'Manual confirmation',
    accepted_difference: 'Accepted with a difference',
    amount_difference: 'Amount difference',
    needs_review: 'Needs review',
    no_counterpart: 'No counterpart',
    rejected: 'Rejected suggestion',
  },
} as const;
export const qciResultKindNotice = {
  ar: (kind: string) =>
    `يذكر التقرير نوع النتيجة التي اعترضت عليها فقط: «${kind}». لا يذكر رقم المستند ولا مبلغه ولا صفه.`,
  en: (kind: string) =>
    `The report names only the kind of result you objected to: “${kind}”. It does not name the document, its amount or its row.`,
} as const;
