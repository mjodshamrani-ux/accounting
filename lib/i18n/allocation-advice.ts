const en = {
  title: 'Remittance advice line review',
  intro:
    'Review the remittance advice lines and whether the amounts still available cover their allocation to invoices.',
  detail: [
    'The review uses the same files, scope and decisions as the allocation workflow. It shows the status of each line, whether what remains on its payment and invoice covers it, and whether open lines compete for the amounts available. It also shows lines that share a payment, invoice and amount but have different line numbers.',
  ],
  limits:
    'This is a review only: it does not select, drop or merge advice lines, and it records no allocation decisions. Decisions, the session and the Excel export stay in the main allocation workflow. A line can be approved in the main allocation workflow if its amount is within what remains of its payment and its invoice. Open advice lines reserve no amounts. Any error in the sources stops the review and also blocks allocation decisions.',
  check: 'Review the advice lines',
  refused: 'Refused: nothing was reviewed',
  refusals: {
    SOURCE_ERRORS:
      'A row of a file cannot be read; the allocation refuses every decision',
    SOURCE: 'A file could not be read as a CSV or XLSX snapshot',
    SOURCE_HASH: 'A file changed while it was read',
    ROWS: 'A sheet holds more lines than the reader admits',
    READING: 'A reading is incomplete',
    SCOPE: 'The scope is incomplete or not confirmed',
    COLUMNS: 'A file does not have the family columns',
    EVENT: 'A decision does not belong to these files',
    OVER_AVAILABLE: 'A decision takes more than a payment or an invoice holds',
    PROOF: 'A decision uses an advice line it cannot use',
  } as Record<string, string>,
  summary: (lines: number, fits: number, review: number, allocated: number) =>
    `Advice lines: ${lines} — within the available amount: ${fits} — need review: ${review} — allocated: ${allocated}.`,
  byReason: 'Lines to review, by reason',
  linesTitle: 'Advice lines',
  lineHeaders: [
    'Row',
    'Line',
    'Payment → invoice',
    'Amount',
    'Status',
    'Reasons',
    'Competes with',
    'Twins',
  ],
  itemsTitle: 'Payments and invoices',
  itemHeaders: [
    'Kind',
    'Reference',
    'Available',
    'Allocated',
    'Left',
    'Open advice',
    'Excess',
  ],
  sides: ['Payment', 'Invoice'],
  rows: (rows: number[]) =>
    rows.length > 10
      ? `${rows.length} lines: rows ${rows.slice(0, 10).join(', ')}, …`
      : rows.length
        ? `rows ${rows.join(', ')}`
        : '—',
  status: {
    allocated: 'Allocated',
    fits: 'Fits',
    review: 'To review',
  } as Record<string, string>,
  reasons: {
    OVER_PAYMENT: 'Exceeds what is left on its payment',
    OVER_INVOICE: 'Exceeds what is left on its invoice',
    COMPETES_PAYMENT:
      'Fits its payment alone, but the open lines on the payment exceed what is left',
    COMPETES_INVOICE:
      'Fits its invoice alone, but the open lines on the invoice exceed what is left',
    TWIN: 'Another line has the same payment, invoice and amount',
  } as Record<string, string>,
};

const ar: typeof en = {
  title: 'مراجعة أسطر الحوالة',
  intro: 'راجع أسطر الحوالة ومدى كفاية المبالغ المتاحة لتخصيصها على الفواتير.',
  detail: [
    'تستخدم المراجعة الملفات والنطاق والقرارات نفسها في مسار التخصيص. وتوضح حالة كل سطر، ومدى كفاية المتبقي من الدفعة والفاتورة له، وما إذا كانت الأسطر المفتوحة تتنافس على المبالغ المتاحة. كما تعرض الأسطر التي تتطابق في الدفعة والفاتورة والمبلغ وتختلف في رقم السطر.',
  ],
  limits:
    'هذه مراجعة فقط؛ لا تختار أسطر الحوالة أو تحذفها أو تدمجها، ولا تسجل قرارات التخصيص. تبقى القرارات والجلسة وتصدير Excel في مسار التخصيص الرئيسي. يمكن اعتماد السطر في مسار التخصيص الرئيسي إذا كان مبلغه ضمن المتبقي من دفعته وفاتورته. ولا تحجز أسطر الحوالة المفتوحة مبالغ لها. ويوقف أي خطأ في المصادر المراجعة، كما يمنع اتخاذ قرارات التخصيص.',
  check: 'راجع أسطر الحوالة',
  refused: 'مرفوضة: لم يُراجع شيء',
  refusals: {
    SOURCE_ERRORS: 'صف في أحد الملفات لا يُقرأ، والتخصيص يرفض كل قرار',
    SOURCE: 'تعذرت قراءة ملف لقطة CSV أو XLSX',
    SOURCE_HASH: 'تغير ملف أثناء قراءته',
    ROWS: 'في ورقة أسطر أكثر مما يقبله القارئ',
    READING: 'قراءة غير مكتملة',
    SCOPE: 'النطاق غير مكتمل أو غير مؤكد',
    COLUMNS: 'ملف بلا أعمدة العائلة',
    EVENT: 'قرار لا ينتمي إلى هذه الملفات',
    OVER_AVAILABLE: 'قرار يأخذ أكثر مما في دفعة أو فاتورة',
    PROOF: 'قرار يستعمل سطر حوالة لا يجوز له',
  },
  summary: (lines, fits, review, allocated) =>
    `أسطر الحوالة: ${lines} — ضمن المبلغ المتاح: ${fits} — تحتاج إلى مراجعة: ${review} — مخصصة: ${allocated}.`,
  byReason: 'الأسطر التي للمراجعة حسب السبب',
  linesTitle: 'أسطر الحوالة',
  lineHeaders: [
    'الصف',
    'السطر',
    'الدفعة ← الفاتورة',
    'المبلغ',
    'الحالة',
    'الأسباب',
    'يتنافس مع',
    'التوائم',
  ],
  itemsTitle: 'الدفعات والفواتير',
  itemHeaders: [
    'النوع',
    'المرجع',
    'المتاح',
    'المخصص',
    'الباقي',
    'المنصوح به',
    'الزيادة',
  ],
  sides: ['دفعة', 'فاتورة'],
  rows: (rows) =>
    rows.length > 10
      ? `${rows.length} سطرًا: الصفوف ${rows.slice(0, 10).join('، ')}، …`
      : rows.length
        ? `الصفوف ${rows.join('، ')}`
        : '—',
  status: { allocated: 'مخصص', fits: 'يسع', review: 'للمراجعة' },
  reasons: {
    OVER_PAYMENT: 'يتجاوز ما بقي في دفعته',
    OVER_INVOICE: 'يتجاوز ما بقي في فاتورته',
    COMPETES_PAYMENT:
      'يسع دفعته وحده، لكن الأسطر المفتوحة على الدفعة تتجاوز ما بقي فيها',
    COMPETES_INVOICE:
      'يسع فاتورته وحده، لكن الأسطر المفتوحة على الفاتورة تتجاوز ما بقي فيها',
    TWIN: 'سطر آخر بالدفعة والفاتورة والمبلغ أنفسها',
  },
};

export const allocationAdviceCopy = { en, ar };
