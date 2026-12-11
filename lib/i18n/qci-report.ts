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
    dialogTitle: string;
    preview: string;
    privacyNotice: string;
    copy: string;
    download: string;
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
    dialogTitle: 'ما المشكلة التي واجهتها؟',
    preview: 'راجع التقرير قبل مشاركته',
    privacyNotice:
      'يتضمن التقرير معلومات تقنية محدودة، دون ملفاتك أو بيانات معاملاتك.',
    copy: 'انسخ التقرير',
    download: 'نزّل التقرير',
    close: 'أغلق',
  },
  en: {
    errorReport: 'Report this issue',
    resultPrompt: 'Did you notice an issue in the result?',
    reportAction: 'Report an issue',
    wrongMatch: 'Incorrect match',
    missedMatch: 'Missed match',
    balanceIssue: 'Incorrect balance or difference',
    dialogTitle: 'What issue did you encounter?',
    preview: 'Review the report before sharing',
    privacyNotice:
      'This report includes limited technical information, without your files or transaction data.',
    copy: 'Copy report',
    download: 'Download report',
    close: 'Close',
  },
};
