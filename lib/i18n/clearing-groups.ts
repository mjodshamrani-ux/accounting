const en = {
  title: 'Clearing group review',
  intro:
    'Review movements by clearing reference, and identify the balanced groups and the groups that need review.',
  detail: [
    'The review uses the same file and scope as the main clearing workflow. Each group holds every movement with the same clearing reference, and each movement without a reference forms a group of its own.',
    'The effect of a line with an error can be contained when its reading identifies the groups it affects. Its reference must be readable, and the line must not be hidden, a heading row or a total, or contain formulas or cells beyond the last defined column. Every cell on that line is treated as a possible reference.',
    'If the effect of the error cannot be contained, checking stops for all groups.',
  ],
  limits:
    'For reading and review only; no decisions are recorded. Decisions, the session and the Excel export stay in the main clearing workflow. A posting number may repeat on different lines, but lines identical in every selected cell stop the check of their group without removing any of them. A group is cleared when it has an explicit clearing reference and meets the check rules; this is not an audit opinion.',
  check: 'Show the clearing groups',
  failed:
    'The clearing groups could not be computed. Review the file, the reading and the scope; nothing was shown.',
  refused: 'Refused: nothing was grouped',
  refusals: {
    SOURCE: 'The file could not be read as a CSV or XLSX extract',
    SOURCE_HASH: 'The file changed while it was read',
    ROWS: 'The sheet holds more lines than the reader admits',
    READING: 'The reading is incomplete',
    SCOPE: 'The scope is incomplete or not confirmed',
    COLUMNS: 'A selected column is missing, repeated or hidden',
    EVENTS: 'The request carries decisions',
    IDENTITY: 'The scope account is not a plain identity',
    TOTAL: 'The groups do not add up to the movements',
    OWNERSHIP: 'A movement is not in exactly one group',
  } as Record<string, string>,
  summary: (
    groups: number,
    cleared: number,
    faulty: number,
    isolated: number,
  ) =>
    `Clearing groups: ${groups} — meeting the clearing conditions: ${cleared} — need review: ${groups - cleared}. Lines with errors: ${faulty} — isolated: ${isolated}.`,
  byReason: 'Groups to review, by reason',
  groupsTitle: 'Groups',
  groupHeaders: ['Reference', 'Members', 'Net', 'Status', 'Reasons', 'Held by'],
  noReference: 'No reference',
  member: (row: number, posting: string) => `row ${row} · ${posting}`,
  heldBy: (row: number, code: string) => `row ${row} (${code})`,
  duplicates: (rows: number[]) => `rows ${rows.join(', ')} are equal`,
  status: { cleared: 'Cleared', review: 'To review' } as Record<string, string>,
  reasons: {
    UNISOLATED_ERROR:
      'A faulty line in the file cannot be isolated, so it may belong here',
    CONNECTED_ERROR:
      'A faulty line names this reference or a member posting number',
    DUPLICATE_MEMBER: 'Two members are equal in every selected cell',
    GROUP_LIMIT: 'More than 100 members',
    MISSING_REFERENCE: 'No clearing reference: one movement on its own',
    UNVERIFIED_REFERENCE_ROLE:
      'The reference column is not headed as a clearing reference',
    RESIDUAL: 'The net is not zero, or there is no debit or no credit',
  } as Record<string, string>,
  faultyTitle: 'Faulty lines',
  faultyHeaders: ['Row', 'Problem', 'Isolated', 'Cells'],
  isolated: { true: 'Isolated', false: 'Not isolated' } as Record<
    string,
    string
  >,
  codes: {
    CELL: 'Hidden, a formula or an unreadable cell',
    IDENTITY: 'An identity cell is not plain text',
    POSTING: 'No posting number',
    ROW_SCOPE: 'Another account or currency',
    DATE: 'The date is not a calendar date in YYYY-MM-DD',
    PERIOD: 'Outside the period',
    AMOUNT_FORMAT: 'The amount is not an exact plain number',
    SPLIT: 'Debit and credit together, or a negative side',
  } as Record<string, string>,
  noFaulty: 'No faulty line.',
  blank: (rows: number[]) => `Blank lines: ${rows.join(', ')}`,
};

const ar: typeof en = {
  title: 'مراجعة مجموعات المقاصة',
  intro:
    'راجع الحركات بحسب مرجع المقاصة، وحدد المجموعات المتعادلة والمجموعات التي تحتاج إلى مراجعة.',
  detail: [
    'تستخدم المراجعة الملف والنطاق نفسيهما في مسار المقاصة الرئيسي. تشمل كل مجموعة جميع الحركات المرتبطة بمرجع المقاصة نفسه، وتُعرض كل حركة بلا مرجع في مجموعة مستقلة.',
    'يمكن حصر أثر السطر الذي يحتوي على خطأ عندما تسمح قراءته بتحديد المجموعات المتأثرة. ويشترط لذلك أن يكون مرجعه مقروءًا، وألا يكون السطر مخفيًا أو سطر عناوين أو إجماليًا، وألا يتضمن صيغًا أو خلايا تتجاوز آخر عمود معرف. وتُعامل كل خلية فيه بوصفها مرجعًا محتملًا.',
    'إذا تعذر حصر أثر الخطأ، يتوقف فحص جميع المجموعات.',
  ],
  limits:
    'للقراءة والمراجعة فقط، دون تسجيل قرارات. تبقى القرارات والجلسة وتصدير Excel في مسار المقاصة الرئيسي. يجوز تكرار رقم القيد في أسطر مختلفة، لكن تطابق الأسطر في جميع الخلايا المحددة يوقف فحص مجموعتها دون حذف أي منها. وتعني تصفية المجموعة توفر مرجع مقاصة صريح واستيفاء قواعد الفحص، ولا تمثل رأيًا تدقيقيًا.',
  check: 'اعرض مجموعات المقاصة',
  failed:
    'تعذر حساب مجموعات المقاصة. راجع الملف والقراءة والنطاق؛ لم يُعرض شيء.',
  refused: 'مرفوض: لم يُجمع شيء',
  refusals: {
    SOURCE: 'تعذرت قراءة الملف مستخرجًا CSV أو XLSX',
    SOURCE_HASH: 'تغير الملف أثناء قراءته',
    ROWS: 'في الورقة أسطر أكثر مما يقبله القارئ',
    READING: 'القراءة ناقصة',
    SCOPE: 'النطاق ناقص أو غير مؤكد',
    COLUMNS: 'عمود مختار غائب أو مكرر أو مخفي',
    EVENTS: 'الطلب يحمل قرارات',
    IDENTITY: 'حساب النطاق ليس هوية نصية صريحة',
    TOTAL: 'المجموعات لا تساوي مجموع الحركات',
    OWNERSHIP: 'حركة ليست في مجموعة واحدة بالضبط',
  },
  summary: (groups, cleared, faulty, isolated) =>
    `مجموعات المقاصة: ${groups} — مستوفية لشروط المقاصة: ${cleared} — تحتاج إلى مراجعة: ${groups - cleared}. الأسطر التي تحتوي على أخطاء: ${faulty} — المعزولة منها: ${isolated}.`,
  byReason: 'المجموعات التي للمراجعة، حسب السبب',
  groupsTitle: 'المجموعات',
  groupHeaders: ['المرجع', 'الأعضاء', 'الصافي', 'الحالة', 'الأسباب', 'يوقفها'],
  noReference: 'بلا مرجع',
  member: (row, posting) => `الصف ${row} · ${posting}`,
  heldBy: (row, code) => `الصف ${row} (${code})`,
  duplicates: (rows) => `الصفوف ${rows.join('، ')} متساوية`,
  status: { cleared: 'تُصفّى', review: 'للمراجعة' },
  reasons: {
    UNISOLATED_ERROR: 'في الملف سطر معيب لا يُعزل، فقد يكون منها',
    CONNECTED_ERROR: 'سطر معيب يسمي هذا المرجع أو رقم قيد عضو فيها',
    DUPLICATE_MEMBER: 'عضوان متساويان في كل خلية مختارة',
    GROUP_LIMIT: 'أكثر من مئة عضو',
    MISSING_REFERENCE: 'بلا مرجع مقاصة: حركة وحدها',
    UNVERIFIED_REFERENCE_ROLE: 'عنوان عمود المرجع ليس عنوان مرجع مقاصة',
    RESIDUAL: 'الصافي ليس صفرًا، أو لا مدين فيها أو لا دائن',
  },
  faultyTitle: 'الأسطر المعيبة',
  faultyHeaders: ['الصف', 'المشكلة', 'معزول', 'الخلايا'],
  isolated: { true: 'معزول', false: 'غير معزول' },
  codes: {
    CELL: 'مخفي أو فيه صيغة أو خلية لا تُقرأ',
    IDENTITY: 'خلية هوية ليست نصًا صريحًا',
    POSTING: 'بلا رقم قيد',
    ROW_SCOPE: 'حساب أو عملة أخرى',
    DATE: 'التاريخ ليس تاريخًا في التقويم بصيغة YYYY-MM-DD',
    PERIOD: 'خارج الفترة',
    AMOUNT_FORMAT: 'المبلغ ليس رقمًا صريحًا دقيقًا',
    SPLIT: 'مدين ودائن معًا، أو جانب سالب',
  },
  noFaulty: 'لا سطر معيب.',
  blank: (rows) => `أسطر فارغة: ${rows.join('، ')}`,
};

export const clearingGroupsCopy = { en, ar };
