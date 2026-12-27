// Arabic in the engine and interface source that is deliberately not given an
// English form, by reason. Everything else the engine writes is a message the
// interface can show, and must have an entry in lib/i18n/engine-catalog.ts.
export const NOT_SHOWN: Record<string, string[]> = {
  // AR source grammar: native headings and document-type data, never UI copy.
  arSourceGrammar: [
    'معرف الحركة الفريد',
    'نوع المستند',
    'رقم المستند الأصلي',
    'رقم المستند',
    'تاريخ الترحيل',
    'مبلغ الحركة الأصلي الموقع',
    'الكيان',
    'معرف العميل',
    'الحساب',
    'الفاتورة المرتبطة',
    'إشعار دائن',
  ],
  // The synthetic sample documents are data, like the accountant's own files:
  // their descriptions, headings and party names are never translated.
  sampleData: [
    'التاريخ',
    'المرجع',
    'الوصف',
    'المبلغ',
    'العملة',
    'توريد مواد — مثال',
    'فاتورة خدمات — مثال',
    'دفعة مسجلة لدى الطرفين',
    'إشعار دائن يحتاج متابعة',
    'فاتورة بمبلغ مختلف',
    'فاتورة لم يوجد مقابلها',
    'مرجع مكرر في المصدر',
    'بند مكرر محتمل — لا يحذف',
    'فرق مبلغ يحتاج تحقق',
    'فاتورة مسجلة بالدفتر فقط',
    'أحد المرشحين لمطابقة غامضة',
    'شركة المثال للتوريد (اصطناعية)',
    'شركة التدريب (اصطناعية)',
    'حساب تجريبي 1001',
  ],
  // Headings the engine looks for when it reads a statement. They describe the
  // source file, not the interface, and must match Arabic documents.
  sourceVocabulary: [
    // What was charged and what was paid, as columns of a statement.
    '^(?:amount|invoice amount|amount invoiced|amount charged|invoices?|invoiced|charges?|billed|المبلغ|مبلغ الفاتورة|الفواتير|فواتير|المطالبات|المستحق|مستحق له)${…}$',
    '^(?:payments?|paid|paid amount|payment amount|amount paid|amount received|payments? received|payments?/credits?|receipts?|received|المدفوع|المدفوعات|مدفوعات|المسدد|المبلغ المسدد|المبلغ المدفوع|السداد|سداد|السدادات|الدفعات|دفعات|المقبوضات|مسدد له)${…}$',
    'المورد',
    'اسم المورد',
    'العميل',
    'اسم العميل',
    'الكيان القانوني',
    'المنشأة المشترية',
    'حساب المورد',
    'رقم حساب المورد',
    'حساب العميل',
    'رقم حساب العميل',
    'رمز المورد',
    'حساب مراقبة الموردين',
    'العملة',
    'عملة الكشف',
    'تاريخ القطع',
    'نهاية الفترة',
    'تاريخ نهاية الفترة',
    'حتى تاريخ',
    'من تاريخ',
    'إلى تاريخ',
    'الى تاريخ',
    'الفترة',
    'فترة الكشف',
    'فترة التقرير',
    // A bank statement as printed (bank-statement-native-1): its column
    // headings and its non-movement line labels.
    'تاريخ القيمة',
    'البيان',
    'سحب',
    'إيداع',
    'الرصيد',
    'الرصيد الافتتاحي',
    'رصيد منقول من الصفحة السابقة',
    'رصيد منقول إلى الصفحة التالية',
    'الرصيد الختامي',
    'إجمالي السحب / الإيداع',
    'إجمالي الصفحة سحب / إيداع',
    // A customer statement as printed (ar-statement-pdf-1): its title, header
    // labels, section total and column headings.
    'كشف حساب',
    'صادر عن',
    'رقم العميل',
    'إجمالي القسم',
    'المبلغ المفتوح',
    // Sheets and headings of an exported Tarasuf workpaper, recognised when a
    // workpaper is uploaded again.
    'صف المصدر',
    'عمود ${…}',
    'الرمز',
    'التفسير',
    'حركات المصدر',
    'الحقل',
    'القيمة',
    // Prefixes the engine uses to recognise its own reading notes.
    // These startsWith selectors are not standalone messages emitted to users.
    'صيغة Excel في ',
    'نص يعبر حد عمود',
    'نص يعبر حد عمود؛',
    'خلية مدمجة في ',
  ],
  // The exported workpaper is an Arabic audit record that an independent
  // verifier reads back; its headings are content, not interface.
  workpaper: [
    'Field / الحقل',
    'Value / القيمة',
    'الطرف',
    'سبب الاستبعاد',
    'المحتوى',
    'تحذيرات المورد',
    'تحذيرات الدفتر',
    'حفظ البيانات',
    'تُحفظ البيانات في ملف Excel الذي يختار المستخدم تصديره، ولا تُحفظ على خادم.',
    'صف الاستخراج',
    'صفحة PDF',
    'المحتوى المستخرج',
    'عمود المصدر',
    'نص القارئ',
    'ترتيب الحروف في المصدر',
    'القيمة المستخدمة',
    'قاعدة التحقق',
    'صف العنوان المدمج',
    'سطر العنوان الأصلي',
    'نص العنوان الأصلي',
    'المعرف',
    'الورقة',
    'المرجع الأصلي',
    'المرجع الموحد',
    'المبلغ الموحد',
    'المبلغ الأصلي',
    'صفحة PDF الأصلية',
  ],
  // Questions the optional on-device model is routed to. They select an
  // answer; the reader never sees them.
  assistantRouting: [
    'فرق الأرصدة',
    'ما الذي لم يتم التأكد منه؟',
    'ماذا أراجع الآن؟',
    'شرح',
  ],
  // The note recorded in the audit trail when a comparison runs. It is saved
  // in the session file and the workpaper, which stay in Arabic.
  auditRecord: [
    'تأكيد الإعدادات وتشغيل المقارنة: حتى ${…}، ${…}، فرق الأيام المسموح ${…}',
  ],
};
