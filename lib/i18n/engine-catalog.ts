// Engine message catalogue: canonical Arabic message -> English.
//
// Keys are the engine's own text as written in lib/reconciliation, with each
// template slot written ${…}. In English, {0}, {1}… are the same slots in the
// same order, and the prefix says what the slot holds:
//   {0}   user data (a file, sheet or column name, a reference, an amount):
//         shown exactly as it is, never translated;
//   {e0}  a word the engine chose (a side, "empty"): translated only when it
//         is exactly a catalogue entry;
//   {t0}  text the engine composed (a nested reason or description):
//         translated as a message in its own right.
// tests/i18n-engine-catalog.test.ts scans the engine and fails when a message
// has no English, when an entry no longer exists in the engine, or when the
// slots do not correspond.
export const engineCatalog: Record<string, string> = {
  'XLSX_NATIVE_DISPLAY: ${…}: ورقة مخفية؛ لا يمكن اعتماد عرض المصدر الأصلي.':
    'XLSX_NATIVE_DISPLAY: {0}: hidden sheet; the original source display cannot be verified.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: ارتفاع صف صفري أو صف غير ظاهر افتراضيًا.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: zero row height or a row hidden by default.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: عمود مخفي أو عرض صفري.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: hidden column or zero width.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: خط أو خلفية لا يتيحان قراءة الخلية.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: the font or background prevents reading the cell.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: نص منسق غير ظاهر.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: invisible rich text.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: قيمة صفرية غير ظاهرة.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: a zero value is hidden.',
  'XLSX_NATIVE_DISPLAY: ${…}!${…}: تنسيق شرطي قد يخفي الخلية.':
    'XLSX_NATIVE_DISPLAY: {0}!{1}: conditional formatting may hide the cell.',
  'حد الخلية غير مدعوم': 'Unsupported cell text limit',
  'تعذر التحقق من مصدر الصورة المراجع أو تغير سياقه. راجع العناوين والقيم والنطاق.':
    'The reviewed image source could not be verified or its context changed. Check the headers, values and scope.',
  'صف صورة غير مقروء: ${…}': 'Unreadable image row: {0}',
  'تعذرت قراءة قيمة من الصورة أو خالفت الصيغة المحددة (${…})':
    'An image value could not be read or does not agree with the chosen format ({0})',
  'صف صورة غير مقروء': 'Unreadable image row',
  'القيم من صورة مراجعة يدويًا وتخص مقارنة الحركات فقط. لم تُثبت تسوية الأرصدة أو اكتمال الفترة.':
    'Values are manually reviewed from an image and support transaction comparison only. Balance reconciliation and period completeness have not been proven.',
  'الدليل المحفوظ لا يطابق بنية سجل المحرك؛ أعد التسوية':
    'The retained evidence does not match the engine record structure; run the comparison again.',
  'لا أستطيع شرح هذه النتيجة لأن بياناتها غير مكتملة أو غير متسقة مع سجل المحرك. أعد المقارنة من الملفات الأصلية.':
    'I cannot explain this result because its data is incomplete or inconsistent with the engine record. Run the comparison again from the original files.',
  'دليل محفوظ «${…}» من عمود «${…}». حفظه للتدقيق لا يجعله وحده إثباتًا للمطابقة.':
    'Retained evidence «{0}» from column «{1}». Keeping it for audit does not make it sufficient proof of a match.',
  'رقم الفاتورة المرتبطة لا يثبت هوية هذا المستند. يلزم رقم المستند أو مرجع دفعة صريح.':
    'The related invoice number does not identify this document. An own-document number or an explicit payment reference is needed.',
  'الفاتورتان المرتبطتان بالإشعار الدائن مختلفتان: ${…} / ${…}':
    'The credit notes name different related invoices: {0} / {1}',
  'أرقام الفواتير المرتبطة بالإشعار الدائن مختلفة. راجع الأصل قبل الربط.':
    'The credit notes name different related invoices. Review the source before linking them.',
  'الفاتورة المرتبطة «${…}» من عمود «${…}». هذا الرقم لا يثبت هوية الإشعار أو الدفعة أو القيد.':
    'Related invoice “{0}” from column “{1}”. This number does not identify the credit note, payment or journal.',
  'غير متحقق': 'Unverified',
  'نتيجة جزئية: الحركات المعالجة ${…}؛ الصفوف التي تحتاج مراجعة القراءة ${…}؛ ملاحظات الأرصدة ${…}؛ ملاحظات المصدر أو النطاق ${…}. الأرقام تخص الحركات المقروءة فقط ولا تثبت اكتمال التسوية.':
    'Partial result: processed transactions {0}; rows needing reading review {1}; balance issues {2}; source or scope issues {3}. Figures cover readable transactions only and do not establish a complete reconciliation.',
  'راجع ملاحظات القراءة أولًا. لم تُحوّل القيم غير المقروءة إلى أصفار أو حركات مالية.':
    'Review the reading issues first. Unread values were not converted to zeros or financial transactions.',
  '${…}: صفحة PDF ${…}، صف ${…} — ${…}': '{e0}: PDF page {1}, row {2} — {t3}',
  '${…}: صف ${…} — ${…}': '{e0}: row {1} — {t2}',
  '${…}: الأرصدة المدخلة — ${…}': '{e0}: entered balances — {t1}',
  '${…}: المصدر أو النطاق — ${…}': '{e0}: source or scope — {t1}',
  'تجد جميع الملاحظات والقيم الأصلية في تفاصيل ملاحظات القراءة وورقة العمل.':
    'All issues and original values are available in the reading issue details and the workpaper.',
  '${…}: توجد ${…} مشكلة قراءة محفوظة للمراجعة. المصالحة الكاملة للأرصدة غير متحققة. ${…}':
    '{e0}: {1} reading issues are retained for review. A complete balance reconciliation has not been established. {t2}',
  'يوجد صف مستبعد لم تتضح هويته؛ أُوقف الاعتماد الآلي حتى تتضح القراءة.':
    'An excluded row has no verified identity. Automatic approval is paused until its reading is clarified.',
  'الصفوف المستبعدة محفوظة كدليل منافسة؛ لا تُعتمد آليًا الحركات التي تتداخل هويتها معها.':
    'Excluded rows remain competing evidence. Transactions with overlapping identities are not approved automatically.',
  '${…}: ${…} لم يُثبت اكتمال تسوية الأرصدة.':
    '{e0}: {t1} Full balance reconciliation has not been established.',
  '${…}: توجد هوية متداخلة مع صف خارج الفترة؛ يلزم مراجعتها قبل اعتماد المطابقة.':
    '{e0}: an identity overlaps a row outside the period. Review it before approving the match.',
  'تتداخل هوية الاقتراح مع صف مستبعد أو غير مقروء؛ راجع اكتمال المجموعة أولًا.':
    'The proposal overlaps an excluded or unread row. Review the complete group first.',
  'لم تكتمل قراءة هوية المجموعة في المصدر؛ راجع الصفوف المستبعدة وملاحظات القراءة قبل اعتماد الربط.':
    'Source membership has not been fully verified. Review excluded rows and reading issues before approving the link.',
  'أُوقفت المطابقات الآلية لأن نطاق تأثير أحد الأخطاء غير معلوم.':
    'Automatic matches were stopped because the scope of one error is unknown.',
  'يمكن اعتماد الحركات المثبتة خارج المراجع المتأثرة فقط؛ بقيت الحركات المتأثرة للمراجعة.':
    'Only proven transactions outside the affected references can be matched; affected transactions remain for review.',
  'لا توجد قيم مقروءة للتحقق من صيغة ${…}. راجع الصفوف المشار إليها.':
    'There are no readable values to verify the {e0} format. Review the indicated rows.',
  'توجد صيغ صحيحة لكنها متعارضة في ${…}. لا يمكن اختيار صيغة واحدة لهذا العمود. راجع المصدر.':
    'The {e0} contain valid but conflicting formats. A single format cannot be selected for this column. Review the source.',
  'تفسير متفق للقيم المقروءة في ${…} (${…} قيمة). تبقى القيم التي تعذرت قراءتها ظاهرة للمراجعة.':
    'The readable {e0} have a consistent interpretation ({1} values). Unreadable values remain visible for review.',
  '${…}: الصيغة المختارة لا توافق القيم المقروءة في ${…}. استخدم الصيغة المتحققة من المصدر قبل المقارنة.':
    '{0}: the selected format does not agree with the readable {e1}. Use the format established from the source before comparing.',
  'قيمة مرجعية تحتاج مراجعة: ${…}، صف ${…}. تشبه صيغة أو خطأ جدول بيانات؛ احتُفظ بنصها ولم تُعتمد دليلًا للمطابقة.':
    'Reference needs review: {0}, row {1}. It resembles a spreadsheet formula or error; its literal text was retained and not accepted as matching evidence.',
  'توجد قيمة مرجعية تشبه صيغة أو خطأ جدول بيانات. يلزم الرجوع إلى المصدر قبل اعتماد المطابقة آليًا.':
    'A reference resembles a spreadsheet formula or error. Check the source before accepting an automatic match.',
  'رقم المستند ${…} متكرر، لكن المرجع المختار ${…} يميز هذا الصف وحده داخل المستند في كل طرف. يتطابق المرجعان بنصهما الأصلي والمبلغ بإشارته، وفرق التاريخ ${…} يوم.':
    'Document number {0} is repeated, but chosen reference {1} identifies this row uniquely within that document on each side. Both references match their original text, the signed amounts agree, and the dates are {2} days apart.',
  // Words the engine puts inside other messages.
  المورد: 'Supplier',
  التاريخ: 'date',
  // assistant.ts
  'سجل قرارات المراجعة غير صالح؛ أعد التسوية':
    'The review decision log is invalid; run the reconciliation again',
  'نطاق النتيجة غير صالح؛ أعد التسوية':
    'The result scope is invalid; run the reconciliation again',
  'قراءة المصدر غير مكتملة. صحح أخطاء القراءة قبل فحص اقتراح الذكاء الاصطناعي.':
    'Reading of the source is incomplete. Correct the reading errors before checking the AI suggestion.',
  'توجد بيانات غير متسقة في معرّف حركة المصدر أو تاريخها أو مبلغها. أعد التسوية.':
    'There is inconsistent data in a source transaction’s ID, date, or amount. Run the reconciliation again.',
  'عملة حركة المصدر لا تطابق نطاق النتيجة':
    'A source transaction’s currency does not match the result scope',
  'إجمالي المصدر لا يطابق حركاته الحالية؛ أعد التسوية':
    'The source total does not match its current transactions; run the reconciliation again',
  'توجد حالة تسوية غير صالحة أو مكررة. أعد التسوية.':
    'There is an invalid or duplicate reconciliation case. Run the reconciliation again.',
  'سجل مصدر الحالة غير مكتمل؛ أعد التسوية':
    'The case source record is incomplete; run the reconciliation again',
  'إحدى حركات الحالة غائبة أو مكررة أو لا تطابق المصدر الحالي. أعد التسوية.':
    'A case transaction is missing, duplicated, or does not match the current source. Run the reconciliation again.',
  'بيانات تتبّع صف المصدر لا تطابق حركات الحالة. أعد التسوية.':
    'The source row trace does not match the case transactions. Run the reconciliation again.',
  'أرقام الحالة لا تطابق حركات المصدر الحالية؛ أعد التسوية':
    'The case figures do not match the current source transactions; run the reconciliation again',
  'لا تظهر جميع حركات المصدر مرة واحدة في النتيجة الحالية':
    'Not every source transaction appears exactly once in the current result',
  'سجل المطابقات لا يطابق حالات النتيجة الحالية':
    'The match log does not match the cases in the current result',
  'سجل المطابقات غير مكتمل؛ أعد التسوية':
    'The match log is incomplete; run the reconciliation again',
  'بنية اقتراح غير صالحة': 'Invalid suggestion structure',
  'يقبل الاقتراح معرّفات حركات المصدر فقط، دون مبالغ أو أوامر أو نصوص لاعتماد المطابقة.':
    'A suggestion may contain only source transaction IDs, without amounts, instructions, or text to approve a match.',
  'اختر من حركة واحدة إلى عشر حركات لكل طرف.':
    'Choose from one to ten transactions for each side.',
  'حركة مكررة في الاقتراح': 'Duplicate transaction in the suggestion',
  'بنية النتيجة الحالية غير صالحة؛ أعد التسوية':
    'The structure of the current result is invalid; run the reconciliation again',
  'إحدى الحركات غير موجودة أو مستخدمة في مطابقة أخرى. أعد التحقق من النتيجة الحالية.':
    'A transaction does not exist or is used in another match. Check the current result again.',
  'الرابط مرفوض من المراجع': 'The link was rejected by the reviewer',
  'دليل المرجع أو نوع المستند غير متحقق. راجع صفوف المصدر قبل فحص الاقتراح.':
    'The reference evidence or document type is not verified. Review the source rows before checking the suggestion.',
  'أنواع المستندات متعارضة. تساوي المبلغ وحده لا يثبت صحة الربط.':
    'The document types conflict. Equal amounts alone do not prove the link is correct.',
  'أرقام أوامر الشراء المذكورة صراحةً مختلفة. يلزم مستند خارجي يفسر هذا الاختلاف.':
    'The purchase order numbers stated explicitly are different. An external document is needed to explain the difference.',
  'تختلف إشارات المبالغ أو توجد حركة بمبلغ صفر. لا يمكن إثبات الربط بمقاصة هذه الحركات.':
    'The amount signs differ, or a transaction has a zero amount. The link cannot be proven by offsetting these transactions.',
  'فارق تواريخ الحركات يتجاوز فرق الأيام المسموح للمطابقة.':
    'The difference between the transaction dates exceeds the allowed date difference for matching.',
  'المرجع مكرر. لا يمكن اختيار جزء من مجموعة ملتبسة وتجاهل بقية حركاتها.':
    'The reference is duplicated. Part of an ambiguous group cannot be chosen while its other transactions are ignored.',
  'فرق الاقتراح يتجاوز حدود الحساب الآمن، لذلك لا يمكن للمحرك التحقق منه.':
    'The suggestion’s difference exceeds the limits of safe arithmetic, so the engine cannot verify it.',
  'تحقق تساوي مجموع المبالغ مع إشاراتها فقط. هذا لا يثبت علاقة المستندات، والاقتراح لا ينشئ مطابقة.':
    'Only the equality of the signed amounts was verified. This does not prove the documents are related, and the suggestion does not create a match.',
  'المبالغ لا تتساوى عند احتساب إشاراتها. لا يمكن اعتماد مطابقة.':
    'The amounts are not equal when their signs are taken into account. No match can be approved.',
  'قد يشير الوصف إلى دفعة': 'The description may indicate a payment',
  'قد يشير الوصف إلى إشعار دائن': 'The description may indicate a credit note',
  'قد يشير الوصف إلى مبلغ محتجز':
    'The description may indicate a retained amount',
  '${…}. هذا تفسير محتمل للوصف، ولم يُثبت. لا يغيّر إشارة المبلغ أو تصنيف الحركة.':
    '{t0}. This is a possible reading of the description and has not been proven. It does not change the amount’s sign or the transaction’s classification.',
  'لم أستطع تحديد قيمة فرق واحدة دون التباس. اكتب مبلغًا واحدًا بفواصل واضحة مع إشارته، أو اكتب مرجع الحالة. لن أختار فرقًا آخر بدلًا منه.':
    'I could not identify a single difference amount without ambiguity. Write one amount with clear separators and its sign, or write the case reference. I will not pick a different difference instead.',
  'عملة المبلغ المطلوب تختلف عن عملة النتيجة الحالية. لن أحوّل العملة أو أختار فرقًا بعملة أخرى.':
    'The currency of the requested amount differs from the currency of the current result. I will not convert currencies or pick a difference in another currency.',
  'اختصر السؤال إلى 500 حرف.': 'Shorten the question to 500 characters.',
  'لم أجد المرجع المطلوب كاملًا في النتيجة الحالية. اختر الحركة من الجدول أو تحقق من كتابة المرجع. لن أستبدله بمرجع مشابه.':
    'I could not find the full reference you asked about in the current result. Choose the transaction from the table or check how the reference is written. I will not replace it with a similar reference.',
  '${…}: ${…}، صف ${…}، مرجع «${…}»، ${…}، ${…}':
    '{e0}: {1}, row {2}, reference “{e3}”, {4}, {5}',
  الدفتر: 'AP ledger',
  'بلا مرجع': 'No reference',
  'الحركة غير موجودة في النتيجة الحالية. اخترها من المراجعة.':
    'The transaction is not in the current result. Choose it from the review.',
  'حالة ${…}: ${…} — ${…}.': 'Case {0}: {1} — {2}.',
  'مجموع المورد ${…}؛ مجموع الدفتر ${…}؛ الفرق ${…}؛ أثر الجسر ${…}.':
    'Supplier total {0}; AP ledger total {1}; difference {2}; bridge effect {3}.',
  'عضو الحالة: ${…}': 'Case member: {t0}',
  'مطابقة بقواعد المحرك': 'Match under the engine’s rules',
  'رقم المستند القصير ونوعه مذكوران صراحة في الملفين. الرقم مطابق بكل رموزه وغير مكرر، والتاريخ والمبلغ بإشارته متطابقان. فُحصت الحركات الخاطئة والمستبعدة قبل اعتماد المطابقة.':
    'Both files explicitly state the short document number and its type. The literal number is identical and unique, and the date and signed amount agree. Unread and excluded movements were checked before approval.',
  'المرجع وحده لا يستوفي شروط المطابقة الآلية. المرجع القصير يحتاج رقم مستند ونوع فاتورة أو إشعار دائن صريحين في الملفين، مع تاريخ مطابق ودون حركة منافسة.':
    'The reference alone does not meet the automatic matching rules. A short reference needs an explicit document number and invoice or credit-note type in both files, with the same date and no competing movement.',
  'قرار يدوي للمحاسب': 'Accountant’s manual decision',
  'المقابل: ${…}': 'Counterpart: {t0}',
  'هذه الحركة تحتاج إلى مراجعة، ولا توجد لها مطابقة معتمدة.':
    'This transaction needs review and has no approved match.',
  'لا يطابق المحرك تلقائيًا حركة مبلغها صفر.':
    'The engine does not automatically match a transaction with a zero amount.',
  'فكّ المراجع أحد الروابط لهذه الحركة، ولن يعيده المحرك تلقائيًا.':
    'The reviewer unlinked one of this transaction’s links, and the engine will not restore it automatically.',
  'مرشح للمراجعة: ${…}. ${…}${…}': 'Candidate for review: {t0}. {t1}{t2}',
  ' الفرق (المورد ناقص الدفتر): ${…}.':
    ' Difference (supplier minus AP ledger): {0}.',
  'يرتبط بهذا المرجع أكثر من عشر حركات. اختر صفًا محددًا من صفحة المراجعة.':
    'More than ten transactions are linked to this reference. Choose a specific row from the review page.',
  'لا أستطيع نسبة المبلغ إلى حالة موثقة لأن النتيجة الحالية غير مكتملة أو غير متسقة مع المصدر. صحح القراءة وأعد التسوية أولًا.':
    'I cannot attribute the amount to a documented case because the current result is incomplete or inconsistent with the source. Correct the reading and run the reconciliation again first.',
  'لا توجد حالة فرق معلّقة بهذه القيمة وإشارتها في النتيجة الحالية. لن أستبدلها بحالة تحمل مبلغًا آخر.':
    'There is no open difference case with this value and sign in the current result. I will not replace it with a case that carries a different amount.',
  'الحالات التالية تحمل فرق الحركات المطلوب، محسوبًا بطرح الدفتر من المورد. هذا مستقل عن فرق الأرصدة الختامية. أثر الجسر يعرض أثر الحالة على الانتقال من رصيد المورد إلى رصيد الدفتر، بإشارة معاكسة.':
    'The following cases carry the requested transaction difference, calculated by subtracting the AP ledger from the supplier. This is separate from the difference in closing balances. The bridge effect shows the case’s effect on moving from the supplier balance to the AP ledger balance, with the opposite sign.',
  'حالة ${…}: ${…} — ${…}. مجموع المورد ${…}؛ مجموع الدفتر ${…}؛ فرق الحركات ${…}؛ أثر الجسر ${…}.':
    'Case {0}: {1} — {2}. Supplier total {3}; AP ledger total {4}; transaction difference {5}; bridge effect {6}.',
  'المصدر: ${…}${…}.': 'Source: {t0}{t1}.',
  '، صفحة ${…}': ', page {0}',
  'تطابق قيمة الفرق يحدد حالات للفحص فقط. لا يثبت أن الحالة سبب فرق الأرصدة، ولا يثبت السبب الاقتصادي. راجع مستندات هذه الحالات. لم تُنشأ مطابقة ولم يُخفَ أي فرق.':
    'A matching difference value only identifies cases to examine. It does not prove that the case caused the balance difference, nor does it establish the economic cause. Review the documents for these cases. No match was created and no difference was hidden.',
  'لا أستطيع إثبات فرق أرصدة مشترك: اتساق الأرصدة أو تغطية الفترات غير متحقق. المتاح مقارنة الحركات فقط.':
    'I cannot establish a comparable balance difference: balance consistency or period coverage is not verified. Only a comparison of transactions is available.',
  'فرق الأرصدة الفعلي (المورد ناقص الدفتر): ${…}. هذا الرقم من النتيجة الفعلية، وليس من المبلغ المذكور في السؤال.':
    'Actual balance difference (supplier minus AP ledger): {0}. This figure comes from the actual result, not from the amount mentioned in the question.',
  'رصيد المورد ${…}؛ رصيد الدفتر ${…}.':
    'Supplier balance {0}; AP ledger balance {1}.',
  'حساب الانتقال من رصيد المورد إلى رصيد الدفتر: ${…} + (${…} فرق الافتتاح) + (${…} صافي آثار الحالات) = ${…}.':
    'Bridge from the supplier balance to the AP ledger balance: {0} + ({1} opening difference) + ({2} net case effects) = {3}.',
  'الفرق المتبقي حسابيًا: ${…}. عدد الحركات دون مقابل: ${…}. الصفر لا يثبت أسباب الفروق أو اكتمال التسوية.':
    'Remaining arithmetic difference: {0}. Unmatched transactions: {1}. A zero remaining difference does not establish the causes of the differences or that the reconciliation is complete.',
  'عدد الحالات التي تحتاج إلى مراجعة: ${…}. ${…}':
    'Cases that need review: {0}. {t1}',
  'تغطية الفترة مؤكدة من المستخدم.':
    'Period coverage is confirmed by the user.',
  'معادلة الأرصدة متحققة، لكن المستخدم لم يؤكد بعد اكتمال تغطية الفترة.':
    'The balance equation is verified, but the user has not yet confirmed complete period coverage.',
  'راجع فروق المبالغ والحركات التي لا مقابل لها. يبقى اقتراح ربط الدفعة للمراجعة حتى إن كان أثره الحسابي صفرًا.':
    'Review the amount differences and the transactions with no counterpart. A payment link suggestion stays under review even if its arithmetic effect is zero.',
  'ابدأ بمراجعة تحذيرات المصادر ثم التكرارات المحتملة، إن وُجدت. عدد التحذيرات: ${…}. عدد الحركات المحتمل تكرارها: ${…}.':
    'Start by reviewing the source warnings, then any possible duplicates. Warnings: {0}. Transactions that may be duplicated: {1}.',
  'عدد الحالات التي تحتاج إلى مراجعة: ${…}. عدد الحالات غير المطابقة: ${…}.':
    'Cases that need review: {0}. Unmatched cases: {1}.',
  'افتح «تفاصيل الحالة» للاطلاع على صف المصدر وإشارة المبلغ والمرجع وأسباب عدم المطابقة. تحقق من المستندات الخارجية قبل اتخاذ أي قرار يدوي.':
    'Open “Case details” to see the source row, the amount’s sign, the reference, and the reasons it was not matched. Check external documents before making any manual decision.',
  'عدد حركات المورد المستخدمة: ${…}. عدد حركات الدفتر المستخدمة: ${…}. عدد الصفوف المستبعدة مع توثيق السبب: ${…} (يشمل العناوين والصفوف الفارغة).':
    'Supplier transactions used: {0}. AP ledger transactions used: {1}. Rows excluded with a documented reason: {2} (including headings and empty rows).',
  'عدد حالات المطابقة الآلية، الفردية أو التجميعية: ${…}. قواعدها تعتمد على المرجع والمبلغ بإشارته والتاريخ. عدد صفوف المصدر الداخلة في المطابقات: ${…}.':
    'Automatic matched cases, single or grouped: {0}. Their rules rely on the reference, the signed amount, and the date. Source rows included in matches: {1}.',
  'عدد القرارات اليدوية: ${…}. تأكيد المستخدم ليس إثباتًا من المحرك.':
    'Manual decisions: {0}. A user’s confirmation is not proof from the engine.',
  'لم يتحقق النظام من أصالة المستندات أو شمول الملفين للنظام المحاسبي أو السبب الاقتصادي للفروق. تأكيد النطاق والتغطية مصدره المستخدم.':
    'The system has not verified the authenticity of the documents, whether the two files cover the whole accounting system, or the economic cause of the differences. Confirmation of the scope and coverage comes from the user.',
  'لم أجد في النتيجة ما يتيح الإجابة عن هذا السؤال. يمكنك السؤال عن فرق الأرصدة، أو ما لم يُتحقق منه، أو ما ينبغي مراجعته الآن. للسؤال عن فاتورة، اختر «اشرح هذه الحركة» أو اكتب مرجعها الأصلي. يعمل هذا المساعد محليًا بقواعد محددة، وليس نموذج ذكاء اصطناعي توليديًا، ولا يقدم رأيًا محاسبيًا عامًا.':
    'I could not find anything in the result that answers this question. You can ask about the balance difference, what has not been verified, or what to review next. To ask about an invoice, choose “Explain this transaction” or type its original reference. This assistant runs locally with defined rules; it is not a generative AI model and does not give general accounting advice.',
  // cases.ts
  'المبلغ ${…} ${…} واحد في الطرفين ولا يتكرر في أي منهما، وفرق التاريخ ${…} يوم. الرقم واحد في المرجعين ${…} / ${…}، لكن بقية المستندات لا تتبع هذا الترقيم، فقد يكون التشابه صدفة؛ راجع أصل المستند.':
    'The amount {0} {1} is the same on both sides and appears once on each, with a date difference of {2} days. References {3} / {4} hold one number, but the other documents do not follow it, so the likeness may be chance; check the original document.',
  'المرجعان ${…} / ${…} يحملان الرقم نفسه بكتابتين مختلفتين، ولا يحمله مستند آخر من النوع نفسه في أي طرف.':
    'References {0} / {1} hold the same number written in two forms, and no other document of the same kind holds it on either side.',
  'الفرق بين رقمي المرجعين ${…} / ${…} هو ${…}، وهو الفرق الثابت بين ترقيم الطرفين.':
    'The numbers in references {0} / {1} are {2} apart, which is the steady distance between the numbering of the two sides.',
  'مرجع الدفتر ${…} يحمل آخر ${…} خانات من رقم المورد ${…}، ولا ينتهي بها مستند آخر من النوع نفسه.':
    'Ledger reference {0} holds the last {1} digits of supplier number {2}, and no other document of the same kind ends with them.',
  'مرجع المورد ${…} يحمل آخر ${…} خانات من رقم الدفتر ${…}، ولا ينتهي بها مستند آخر من النوع نفسه.':
    'Supplier reference {0} holds the last {1} digits of ledger number {2}, and no other document of the same kind ends with them.',
  'مرجع الدفتر ${…} مكتوب بشكل يخالف بقية المراجع، لكنه يحمل الرقم المتوقع لمرجع المورد ${…}، والمبلغ واحد.':
    'Ledger reference {0} is written unlike the others, but it holds the number expected for supplier reference {1}, and the amount is the same.',
  'ظهرت هذه العلاقة في ${…} من ${…} مستندًا قورن ترقيمها في الطرفين، مثل ${…} / ${…}. تعلمها المحرك من ملفيك ولم يعتمد بها شيئًا؛ أكّد الربط أو ارفضه. فرق التاريخ ${…} يوم.':
    'This relation was seen in {0} of {1} documents whose numbering was compared on both sides, for example {2} / {3}. The engine learned it from your two files and approved nothing by it; confirm the link or reject it. Date difference: {4} days.',
  'المبلغ ${…} ${…} واحد في الطرفين ولا يتكرر في أي منهما، وفرق التاريخ ${…} يوم. لم تثبت علاقة بين الرقمين ${…} / ${…}، والمبلغ والتاريخ وحدهما لا يثبتان أنهما مستند واحد؛ راجع أصل المستند.':
    'The amount {0} {1} is the same on both sides and appears once on each, with a date difference of {2} days. No relation was established between numbers {3} / {4}, and an amount and a date alone do not prove one document; check the original document.',
  'اعتماد بشري كامل لمكوّن الفواتير يثبت تكافؤ المجموعة؛ لا توزيع زوجي للمبالغ.':
    'A human review of the complete invoice component establishes group equivalence; it does not allocate amounts between individual rows.',
  'المراجع: ${…}؛ ${…}': 'Reviewer: {0}; {1}',
  'دليل التجميع المعتمد لا يطابق العضوية والقرار الحاليين.':
    'The reviewed group evidence does not match the current members and decision.',
  'دليل التجميع في سجل المطابقات لا يطابق الحالة الحالية.':
    'The group evidence in the match log does not match the current case.',
  'نوعا المستند مختلفان: ${…} / ${…}': 'The document types differ: {0} / {1}',
  'أمرا الشراء مختلفان: ${…} / ${…}': 'The purchase orders differ: {0} / {1}',
  'تعارض هوية الدفعة (${…}): ${…} / ${…}':
    'Payment identity conflict ({0}): {1} / {2}',
  'توجد تسميات صريحة متعارضة لنوع المستند في الحقول أو بداية الوصف. الوصف لا يثبت المطابقة، لكن التعارض يمنع اعتمادها آليًا.':
    'There are explicit, conflicting document-type labels in the fields or at the start of the description. The description does not prove a match, but the conflict prevents automatic approval.',
  'معرف صف المصدر مكرر': 'Duplicate source row ID',
  'صف المصدر مستخدم في أكثر من حالة':
    'A source row is used in more than one case',
  'رفض المراجع هذا الربط في سجل قرارات الجلسة':
    'The reviewer rejected this link in the session’s decision log',
  'تربط مراجع الدفعة مجموعات مختلفة أو تترك عضوًا محتملًا بلا دليل. لم تُعتمد أي مجموعة تلقائيًا؛ تساوي أحد المجاميع لا يحسم العلاقة.':
    'The payment references connect different groups or leave a possible member without evidence. No group was matched automatically; equality of one set of totals does not establish the relationship.',
  'يوجد صف مستبعد يحمل إحدى هويات الدفعة؛ لم يثبت اكتمال المجموعة.':
    'An excluded row carries one of the payment identities; the group has not been proven complete.',
  'هوية ${…}: ${…}؛ صفوف المورد ${…}؛ صفوف الدفتر ${…}.':
    'Identity {0}: {1}; supplier rows {2}; AP ledger rows {3}.',
  'فُحصت ${…} هوية في هذا المكوّن؛ يعرض الملخص أول 8 هويات، وتبقى كل الصفوف وأدلتها في التفاصيل.':
    '{0} identities were checked in this connected group; the summary shows the first 8 identities, and all rows and their evidence remain in the details.',
  'قرار يدوي استخدم بعض أعضاء المكوّن. بقيت عضويتهم الأصلية ضمن فحص المنافسين؛ لا يثبت استهلاكهم تفرد الباقي.':
    'A manual decision used some members of the connected group. Their original membership remained part of the check for competing members; using them does not prove that the remainder is unique.',
  'قراءة المصدر غير مكتملة؛ لا يمكن إثبات عضوية المجموعة.':
    'The source reading is incomplete; group membership cannot be proven.',
  'لم تثبت هوية بنكية أو هوية إيصال صريحة مشتركة لكل أعضاء المجموعة.':
    'An explicit bank or receipt identity shared by every group member has not been proven.',
  'حجم المجموعة يتجاوز حد الاعتماد الآلي (${…} حركة لكل طرف). لم يكتمل فحص اعتماد المجموعة؛ بقيت كل الصفوف للمراجعة.':
    'The group exceeds the automatic matching limit ({0} transactions per side). The check for approving the group was not completed; all rows remain for review.',
  'نوع الدفعة أو دليلها المرجعي غير متحقق في أحد الأعضاء.':
    'A member’s payment type or reference evidence has not been verified.',
  'العملة أو الإشارة أو المبلغ الصفري يمنع إثبات مجموعة دفعة واحدة.':
    'The currency, amount sign, or a zero amount prevents proof of a single payment group.',
  'مدى تواريخ المجموعة يتجاوز فرق الأيام المسموح أو يحتوي تاريخًا غير صالح.':
    'The group’s date span exceeds the allowed date difference or includes an invalid date.',
  'توجد قيود متكررة داخل أحد الطرفين؛ لم يثبت أنها حركات مستقلة.':
    'One side contains duplicate postings; they have not been proven to be separate transactions.',
  'مجموعا الدفعة بإشارتهما مختلفان؛ لم تُعتمد المطابقة.':
    'The signed payment totals differ; the match was not approved.',
  'رفض المراجع رابطًا داخل المجموعة؛ أُوقف اعتماد المجموعة كاملة.':
    'The reviewer rejected a link within the group; approval of the whole group was stopped.',
  'مطابقة مجموعتين كاملتين بهوية ${…}: ${…}؛ ${…} حركة مورد و${…} حركة دفتر؛ إجمالي كل طرف ${…} ${…}.':
    'Two complete groups matched by identity {0}: {1}; supplier transactions: {2}; AP ledger transactions: {3}; each side totals {4} {5}.',
  'هذه النتيجة تثبت تكافؤ مجموعتي الدفعة، ولا تثبت مقابلة كل صف بصف معين أو تخصيص الدفعة لفواتير. استُخدم جميع أعضاء الهوية في المصدرين، وفُحصت الهويات المتداخلة قبل الاعتماد، دون البحث عن مجموعات جزئية.':
    'This result proves that the two payment groups are equivalent. It does not establish individual row-to-row pairings or allocate the payment to invoices. Every member of the identity in both sources was included, and overlapping identities were checked before approval, without searching for partial groups.',
  'تحدد هوية المستند ${…} والمرجع المختار ${…} جميع أعضاء هذه المجموعة داخل المستند. فُحصت المراجع الأصلية قبل استهلاك أي صف؛ تساوي المبالغ وحده لم يحدد الأعضاء.':
    'Document identity {0} and chosen reference {1} identify every member of this group within the document. The original references were checked before any row was used; equality of amounts alone did not determine membership.',
  'توجد هويات بنكية أو إيصالات أو أوامر شراء متعارضة داخل المجموعة.':
    'The group contains conflicting bank identities, receipts, or purchase orders.',
  'لم تثبت هوية دفعة واحدة من عمود مرجع بنكي أو رقم إيصال صريح ومشترك في جميع الحركات. المرجع العام وتساوي المجموع لا يثبتان أن الصفوف أجزاء دفعة واحدة.':
    'No single payment identity is established from a bank-reference column or an explicit receipt number shared by all the transactions. A general reference and equal totals do not prove that the rows are parts of one payment.',
  'توجد مراجع بنكية أو أرقام إيصالات صريحة متعارضة داخل المجموعة.':
    'There are explicit, conflicting bank references or receipt numbers within the group.',
  'توجد أسطر متساوية في المبلغ والتاريخ وهوية القيد؛ اختلاف الوصف وحده لا يثبت أنها أسطر مستقلة.':
    'There are lines with the same amount, date, and entry identity; a different description alone does not prove they are separate lines.',
  'حركات الطرف المجمع ليست في تاريخ واحد؛ لم تثبت وحدة المجموعة.':
    'The grouped side’s transactions are not on a single date; the group’s unity is not established.',
  'يوجد صف مستبعد يحمل هوية المجموعة نفسها؛ يلزم التحقق من اكتمال أجزائها.':
    'An excluded row carries the same group identity; the group’s parts must be checked for completeness.',
  'مطابقة تجميعية مثبتة: المرجع ${…} مطابق؛ ${…} حركة مورد و${…} حركة دفتر؛ إجمالي كل طرف ${…} ${…}.':
    'Proven group match: reference {0} matches; supplier transactions: {1}; AP ledger transactions: {2}; each side totals {3} {4}.',
  'مطابقة دفعة بين الكشفين وليست تخصيصًا لفواتير. هوية ${…} ${…} واردة في عمود صريح لكل عضو. نوع المستند دفعة في الطرفين، وحركات الطرف المجمع في تاريخ واحد ضمن فرق الأيام المسموح، والإشارة والعملة متسقتان. شملت المقارنة كامل مجموعة الهوية دون صف مستبعد أو هوية منافسة؛ لم يُبحث عن مجموعات جزئية.':
    'A payment match between the two statements, not an allocation to invoices. The {e0} identity {1} appears in an explicit column for every member. The document type is a payment on both sides, the grouped side’s transactions share one date within the allowed date difference, and the sign and currency are consistent. The comparison covered the entire identity group with no excluded row or competing identity; no partial groups were searched for.',
  'مطابقة دفعة بين الكشفين وليست تخصيصًا لفواتير. هوية ${…} ${…} واردة في عمود صريح لكل عضو ولا يحملها أي صف آخر. نوع المستند دفعة في الطرفين، وحركات الطرف المجمع موزعة على تواريخ لا يتجاوز مداها ${…} يوم ضمن فرق الأيام المسموح، والإشارة والعملة متسقتان. شملت المقارنة كامل مجموعة الهوية دون صف مستبعد أو هوية منافسة؛ لم يُبحث عن مجموعات جزئية.':
    'A payment match between the two statements, not an allocation to invoices. The {e0} identity {1} appears in an explicit column for every member and on no other row. The document type is a payment on both sides, the grouped side’s transactions span dates no more than {2} days apart, within the allowed date difference, and the sign and currency are consistent. The comparison covered the entire identity group with no excluded row or competing identity; no partial groups were searched for.',
  'مصادر المقارنة وإعدادات قراءتها وأدوارها غير متطابقة في العدد أو غير صالحة.':
    'The comparison’s sources, their reading settings and their roles do not correspond in number or are not valid.',
  'الطرفان يقرآن نطاق البيانات نفسه من المصدر نفسه (الملف والورقة والصفوف). هذه مقارنة تشخيصية للمصدر بنفسه، ولا تُعتمد منها أي مطابقة ولا تُعد تسوية مكتملة.':
    'Both sides read the same data range from the same source (file, sheet and rows). This is a diagnostic comparison of a source with itself: no match from it is approved, and it is not a completed reconciliation.',
  'لم يُختر عمود المرجع، ولا يحمل الصف رقم مستند أو مرجعًا بنكيًا أو رقم إيصال صريحًا؛ لا تُعتمد مطابقة آلية.':
    'No reference column has been chosen, and the row carries no explicit document number, bank reference or receipt number; no automatic match is approved.',
  'العمود المختار مرجعًا هو رقم دفعة (Batch)، ولا يثبت هوية المستند.':
    'The column chosen as the reference is a batch number, which does not identify a document.',
  'المرجعان المختاران مختلفان: ${…} / ${…}':
    'The chosen references differ: {0} / {1}',
  'قيم عمود المرجع مختلفة: ${…} / ${…}':
    'The values in the reference columns differ: {0} / {1}',
  'تذكر حركات المجموعة أوامر شراء مختلفة؛ لا يثبت ذلك أنها مستند واحد.':
    'The group’s transactions name different purchase orders; that does not show they are one document.',
  'المرجع والمبلغ والتاريخ متطابقة، لكن دليل المستند غير متحقق. لم تُعتمد المطابقة.':
    'The reference, amount and date agree, but the document evidence is not verified. The match was not approved.',
  'مرشح دفعة مجزأة للمراجعة، لا مطابقة: المرجع العام ${…} يجمع ${…} حركة في الطرف الآخر بلا مرجع بنكي أو رقم إيصال صريح، وهوية ${…} ${…} واردة في عمود صريح للحركة المفردة ولا يحملها أي صف آخر. المجموعان متساويان ${…} ${…}، والإشارة والعملة متسقتان والتواريخ ضمن فرق الأيام المسموح، ولا توجد دفعة أخرى بالمبلغ كله.':
    'A split payment for review, not a match: the general reference {0} groups {1} transactions on the other side with no explicit bank reference or receipt number, and the {e2} identity {3} appears in an explicit column for the single transaction and on no other row. The totals are equal at {4} {5}, the sign and currency are consistent, the dates are within the allowed date difference, and no other payment carries the whole amount.',
  'التحويل البنكي': 'bank transfer',
  الإيصال: 'receipt',
  'نوع المستند ${…} متسق، وجميع حركات المجموعة في تاريخ واحد ضمن فرق الأيام المسموح للمطابقة؛ ${…}${…}${…}. المجموعة كاملة وفريدة، ولم يُبحث عن مجموعات جزئية.':
    'Document type {0} is consistent, and all the group’s transactions share one date within the allowed date difference for matching; {t1}{t2}{t3}. The group is complete and unique, and no partial groups were searched for.',
  'أمر شراء مشترك ${…}': 'shared purchase order {0}',
  '؛ ': '; ',
  'سند المجموعة ${…}': 'group voucher {0}',
  'المرجع متطابق، لكن أدلة المستند متعارضة. لم تُعتمد المطابقة.':
    'The reference matches, but the document evidence conflicts. The match was not approved.',
  'مقابل محدد بالمرجع ${…} والتاريخ؛ فرق المبلغ ${…} ${…}. يلزم تفسير الفرق وإرفاق ما يدعمه من مستندات. لم تُعتمد مطابقة.':
    'Counterpart identified by reference {0} and date; amount difference {1} {2}. The difference must be explained, with supporting documents attached. No match was approved.',
  'رقم المستند ${…} مكتوب في الطرفين بصيغتين مختلفتين: ${…} / ${…}. لا يحمله صف آخر مقروء في أي طرف. فرق التاريخ ${…} يوم. لم تُعتمد المطابقة؛ أكّد أنهما المستند نفسه.':
    'Both sides carry document number {0}, written differently: {1} / {2}. No other row that was read carries it on either side. The date difference in days is {3}. The match was not approved; confirm that they are the same document.',
  'رقم المستند ${…} واحد في الطرفين وإن اختلفت كتابته: ${…} / ${…}. لا يحمله صف آخر في أي طرف. المبلغ وإشارته متطابقان، وفرق التاريخ ${…} يوم.':
    'Document number {0} is the same on both sides, though written differently: {1} / {2}. No other row carries it on either side. The amount and its sign match, and the date difference in days is {3}.',
  'المبلغ ${…} ${…} واحد في الطرفين ولا يتكرر في أي منهما، وفرق التاريخ ${…} يوم. الرقمان مختلفان: ${…} / ${…}. لم تُعتمد المطابقة؛ تحقق من إشعار السداد أو الخصم.':
    'Amount {0} {1} is the same on both sides and repeats on neither, and the date difference in days is {2}. The numbers differ: {3} / {4}. The match was not approved; check the payment or discount advice.',
  'الرقمان ${…} / ${…} يختلفان في خانة واحدة أو في ترتيب خانتين، والمبلغان متقاربان، وفرق التاريخ ${…} يوم. قد يكون خطأ كتابة؛ راجع أصل المستند.':
    'Numbers {0} / {1} differ in one digit or in the order of two, the amounts are close, and the date difference in days is {2}. It may be a typing mistake; check the original document.',
  'ينتهي الرقمان ${…} / ${…} بالتسلسل نفسه، ولا يحمله مستند آخر في أي طرف. المبلغان متقاربان بعد حساب المرتجعات التي تذكره، وفرق التاريخ ${…} يوم. قد يكون الرقم كُتب مختصرًا؛ راجع أصل المستند.':
    'Numbers {0} / {1} end in the same serial, and no other document on either side carries it. The amounts are close once the returns that name it are counted, and the date difference in days is {2}. The number may have been written short; check the original document.',
  'ينتهي الرقمان ${…} / ${…} بالتسلسل نفسه، ولا يحمله مستند آخر في أي طرف. المبلغان متقاربان، وفرق التاريخ ${…} يوم. قد يكون الرقم كُتب مختصرًا؛ راجع أصل المستند.':
    'Numbers {0} / {1} end in the same serial, and no other document on either side carries it. The amounts are close, and the date difference in days is {2}. The number may have been written short; check the original document.',
  'حركات بلا مقابل تذكر رقم هذا المستند أو تحمل رقم التخصيص نفسه، ومجموعها ${…} ${…}: ${…}. بعد حسابها يصير الفرق ${…} ${…} (${…}).':
    'Transactions without a counterpart name this document or share its assignment number, and they total {0} {1}: {2}. With them counted, the difference becomes {3} {4} ({5}).',
  'تاريخ هذه الحركة أقدم من بداية كشف الطرف الآخر (${…}). قد تكون ضمن رصيده الافتتاحي؛ راجعه قبل أن تعدها ناقصة.':
    'This transaction is dated before the other statement begins ({0}). It may be part of its opening balance; check there before you treat it as missing.',
  'اتجاه المدين والدائن متحقق حسابيًا من ${…} حركة: كل حركة تغيّر عمود «${…}» بمبلغها، وأنواع المستندات توافق هذا الاتجاه. فرق الرصيد = ${…}.':
    'The debit and credit direction is verified from {0} transactions: each one moves the “{1}” column by its amount, and the document types agree with this direction. Balance change = {2}.',
  'رقم المستند ${…} وارد مرة واحدة في كل طرف، وفرق التاريخ ${…} يوم. لم تُعتمد المطابقة؛ أكّد أنهما مستند واحد قبل اعتماد الربط.':
    'Document number {0} appears once on each side, and the date difference in days is {1}. The match was not approved; confirm that they are one document before approving the link.',
  'يوجد صف مستبعد يحمل الرقم نفسه؛ راجعه قبل اعتماد الربط.':
    'An excluded row carries the same number; review it before approving the link.',
  'فرق المبلغ ${…} ${…}. يلزم تفسيره قبل اعتماد الربط.':
    'Amount difference {0} {1}. It must be explained before the link is approved.',
  'اقتراح ربط دفعة: المبلغ بإشارته ${…} ${…} فريد بين الحركات في كل طرف، ونوع المستند دفعة (Payment) في الطرفين، وفارق التاريخ ${…} يوم.':
    'Payment link suggestion: the signed amount {0} {1} is unique among the transactions on each side, the document type is a payment on both sides, and the date difference in days is {2}.',
  'يشير الوصف في الطرفين إلى تحويل بنكي، لكن المراجع مختلفة ولا يوجد مرجع مشترك. تساوي المبلغ لا يثبت صحة الربط، ويلزم اعتماد المراجع.':
    'The description on both sides indicates a bank transfer, but the references differ and there is no shared reference. Equal amounts do not prove the link is correct; the references must be confirmed.',
  'حجم المجموعة يتجاوز حد الاعتماد الآلي (${…} حركة في الطرف المجمع). لم يكتمل تقييم اعتماد هذه المجموعة؛ بقيت كل صفوفها للمراجعة.':
    'The group exceeds the size limit for automatic approval (transactions on the grouped side: {0}). The assessment of this group was not completed; all its rows remain for review.',
  'المرجع متكرر، والمجموعة الكاملة لا تستوفي أدلة المطابقة التجميعية الفريدة. لن يختار المحرك مجموعة جزئية تلقائيًا.':
    'The reference is repeated, and the complete group does not meet the evidence required for a unique group match. The engine will not choose a partial group automatically.',
  'المجموع متساوٍ، لكنه لا يثبت هوية الحركات ضمن المجموعة.':
    'The totals are equal, but that does not establish the identity of the transactions within the group.',
  'مجموع الطرفين مختلف. راجع حركات المجموعة ومبالغها.':
    'The totals of the two sides differ. Review the group’s transactions and amounts.',
  'رفض المراجع هذا الربط. لا تُعتمد المطابقة رغم تساوي المبلغ.':
    'The reviewer rejected this link. The match is not approved even though the amounts are equal.',
  'مستند المورد ${…} بمبلغ ${…} ${…}: لا يوجد مقابل دفتر يستوفي قواعد المطابقة أو حالة مراجعة مثبتة.':
    'Supplier document {t0} for {1} {2}: there is no AP ledger counterpart that meets the matching rules, and no proven review case.',
  'صف ${…}': 'row {0}',
  'مستند الدفتر ${…} بمبلغ ${…} ${…}: لا يوجد مقابل مورد يستوفي قواعد المطابقة أو حالة مراجعة مثبتة.':
    'AP ledger document {t0} for {1} {2}: there is no supplier counterpart that meets the matching rules, and no proven review case.',
  'لم تُحفظ جميع صفوف المصدر داخل حالات التسوية':
    'Not all source rows were kept within the reconciliation cases',
  // core.ts
  'عدد المنازل العشرية للعملة غير مدعوم':
    'The currency’s number of decimal places is not supported',
  'مبلغ فارغ': 'Empty amount',
  'إشارة المبلغ مزدوجة: لا تجمع الأقواس مع علامة موجب أو سالب.':
    'Double sign on the amount: do not combine parentheses with a plus or minus sign.',
  'فواصل المبلغ غير صحيحة': 'Incorrect amount separators',
  'مواضع فواصل الآلاف غير صحيحة':
    'Incorrect positions of the thousands separators',
  'المبلغ غير صالح أو يتجاوز عدد المنازل العشرية للعملة':
    'The amount is invalid or exceeds the currency’s number of decimal places',
  'مبلغ يتجاوز الحد الآمن': 'The amount exceeds the safe limit',
  'قيمة غير صحيحة في الإجمالي': 'Invalid value in the total',
  'الإجمالي يتجاوز الحد الآمن': 'The total exceeds the safe limit',
  'الرصيد يزيد مع بعض المبالغ وينقص مع بعضها (الصفوف ${…})، وإشارة المبلغ لا تبيّن ذلك. لم تُفترض إشارة. ضع سالبًا أمام ما ينقص الرصيد أو أضف عمود «مدين/دائن»، ثم أعد رفع الملف.':
    'The balance rises with some amounts and falls with others (rows {0}), and the sign of the amount does not say so. No sign was assumed. Put a minus before what lowers the balance, or add a "Debit/Credit" column, and upload the file again.',
  'المبالغ كلها موجبة، وفيها فواتير ومعها سداد أو إشعارات (الصفوف ${…})، ولا يبيّن الملف أيها ينقص المستحق. لم تُفترض إشارة. ضع سالبًا أمام ما ينقصه أو أضف عمود «مدين/دائن»، ثم أعد رفع الملف.':
    'All amounts are positive, among them invoices with payments or credit notes (rows {0}), and the file does not say which of them lower what is due. No sign was assumed. Put a minus before those that do, or add a "Debit/Credit" column, and upload the file again.',
  'الصف ${…} سداد أو إشعار ومبلغه موجب مثل الفواتير، فقُرئ كأنه يزيد المستحق مثلها. إن كان ينقصه فضع سالبًا أمامه في الملف ثم أعد رفعه.':
    'Row {0} is a payment or a credit note with a positive amount like the invoices, so it was read as raising what is due, as they do. If it lowers it, put a minus before it in the file and upload it again.',
  'إشارة المبالغ في الملف لا تبيّن اتجاهها، فأُخذ اتجاه كل مبلغ من الرصيد المكتوب بجانبه. الصفوف ${…} تنقص الرصيد. راجعها.':
    'The sign of the amounts in the file does not say which way they go, so the way of each was taken from the balance printed beside it. Rows {0} lower the balance. Check them.',
  'عناوين الأعمدة تغيّرت في الصف ${…}، فصار في عمود المدين أو الدائن أو المبلغ رقم آخر. لم يُقرأ ما بعده بالترتيب الأول. وحّد ترتيب الأعمدة في الملف ثم أعد رفعه.':
    'The column headings change at row {0}, so another figure stands in the debit, credit or amount column. What follows was not read by the first order. Put the columns in one order in the file and upload it again.',
  'خلية التاريخ فارغة في هذا السطر. إن كان تاريخه هو المكتوب في سطر فوقه فاكتبه في الملف، وإن لم يكن حركة فاستبعده مع توضيح السبب.':
    'The date cell of this line is empty. If its date is the one written on a line above it, write it in the file; if the line is not a movement, exclude it and say why.',
  'الصفوف ${…} تاريخها قبل بداية الفترة المكتوبة في الكشف نفسه (${…})، فلم تدخل في المقارنة. راجع تواريخها في الملف.':
    'Rows {0} are dated before the start of the period the statement itself states ({1}), so they were left out of the comparison. Check their dates in the file.',
  'سطر رصيد لا توصل إليه الحركات المقروءة، فلم يُقرأ. راجع الحركات قبله، ثم استبعده إن كان رصيدًا.':
    'A balance line that the movements read do not lead to, so it was not read. Check the movements before it, then exclude it if it is a balance.',
  'هذا الصف عنوان جدول آخر تحت الكشف. لا يُستبعد ما بعده تلقائيًا، فراجع كل صف تحته واستبعد ما ليس من حركات الكشف.':
    'This row is the heading of another table under the statement. Nothing after it is excluded automatically, so check each row below it and exclude what is not a movement of the statement.',
  'التاريخ غير صالح. حدد ترتيب اليوم والشهر والسنة.':
    'The date is invalid. Specify the order of day, month, and year.',
  'تاريخ خارج النطاق أو صيغة غير صحيحة':
    'The date is out of range or in an incorrect format',
  'اليوم المحدد غير موجود في التقويم':
    'The specified day does not exist in the calendar',
  'إعدادات نطاق التسوية أو تأكيداته غير صالحة. راجع إعدادات القراءة وأكد النطاق.':
    'The reconciliation scope settings or confirmations are invalid. Review the reading settings and confirm the scope.',
  'نطاق غير متحقق في عمود ${…}: توجد قيم ناقصة أو متعارضة أو أكثر من نطاق. افصل نطاق المورد والجهة والحساب والعملة قبل المطابقة.':
    'Unverified scope in column {0}: there are missing or conflicting values, or more than one scope. Separate the supplier, entity, account, and currency scope before matching.',
  'هوية المورد أو الجهة أو الحساب متعارضة داخل المصدر. لا يمكن اعتماد نطاق موحد.':
    'The supplier, entity, or account identity conflicts within the source. A single scope cannot be established.',
  'عملة المصدر المعلنة غير صالحة؛ لا يجوز استبدالها بعملة النطاق دون تحقق.':
    'The source’s declared currency is invalid; it may not be replaced with the scope currency without verification.',
  'عملة رصيد المصدر لا تطابق نطاق المقارنة؛ إدخال رصيد يدوي لا يلغي هذا التعارض.':
    'The currency of the source balance does not match the comparison scope; entering a balance manually does not remove this conflict.',
  'إعدادات القراءة غير صالحة': 'Invalid reading settings',
  'ورقة غير صالحة': 'Invalid sheet',
  'ورقة غير موجودة': 'Sheet not found',
  'تعذر استبعاد الصف. اختر صفًا موجودًا واكتب سببًا واضحًا للاستبعاد.':
    'The row could not be excluded. Choose an existing row and write a clear reason for excluding it.',
  'صف العناوين غير صالح': 'Invalid header row',
  'العمود المختار خارج نطاق صف العناوين':
    'The selected column is outside the header row',
  'معنى عمود المبلغ لا يوافق نوع التقرير: أصل المستند والمتبقي والمدفوع والرصيد الجاري حقول مختلفة. حدد حقل المبلغ الموافق لنوع التقرير.':
    'The meaning of the amount column does not fit the report type: the original document amount, the remaining amount, the amount paid, and the running balance are different fields. Select the amount field that fits the report type.',
  'راجع الصفوف المستخرجة من PDF مع الملف الأصلي، ثم أكد اكتمال المراجعة.':
    'Review the rows extracted from the PDF against the original file, then confirm that the review is complete.',
  'لا يمكن تعيين العمود نفسه لأكثر من حقل':
    'The same column cannot be assigned to more than one field',
  'حدد أعمدة التاريخ والمبلغ أو المدين والدائن':
    'Select the date and amount columns, or the debit and credit columns',
  'عملة تنسيق خلية المبلغ تخالف عملة المقارنة. تحقّق من المصدر قبل المطابقة.':
    'The amount cell displays a different currency. Check the original file before matching.',
  'رمز العملة': 'Currency code',
  'عملة عنوان المبلغ لا تطابق العملة المؤكدة':
    'The currency in the amount heading does not match the confirmed currency',
  'بداية الفترة تأتي بعد تاريخ المقارنة':
    'The period start is after the cut-off date',
  'أكثر من عمود يحدد أساس المبلغ. يلزم توضيح معنى المبالغ قبل المقارنة.':
    'More than one column defines the basis of the amount. The meaning of the amounts must be clarified before comparing.',
  'صف العناوين المؤكد': 'Confirmed header row',
  'قبل صف العناوين': 'Before the header row',
  'توجد قيم إضافية خارج أعمدة العناوين. تحقق من فاصل CSV وترتيب بيانات الصف.':
    'There are extra values outside the header columns. Check the CSV separator and the order of the row’s data.',
  'بيانات رأس صفحة متكررة حرفيًا قبل عنوان الجدول المطابق — محفوظة في المصدر':
    'Page header data repeated verbatim before the matching table heading — kept in the source',
  'صف إجمالي أو رصيد — استُبعد تلقائيًا («${…}»)':
    'Total or balance row — excluded automatically (“{0}”)',
  'تذييل نصي أو ترقيم صفحة مستقل بلا بيانات حركة — استُبعد تلقائيًا':
    'Text footer or standalone page number with no transaction data — excluded automatically',
  'صف عناوين مُكرر — استُبعد تلقائيًا':
    'Repeated header row — excluded automatically',
  'الصف يحتوي معادلة. استخدم نسخة موثوقة بقيم ثابتة، أو استبعد الصف مع توضيح السبب.':
    'The row contains a formula. Use a reliable copy with fixed values, or exclude the row with a reason.',
  'صف فارغ': 'Empty row',
  'الصف ${…} مخفي في المصدر وأُدرج في المقارنة':
    'Row {0} is hidden in the source and was included in the comparison',
  'بعد تاريخ المقارنة': 'After the cut-off date',
  'قبل بداية الفترة المؤكدة': 'Before the confirmed period start',
  'عملة الصف لا تطابق العملة المؤكدة':
    'The row’s currency does not match the confirmed currency',
  'عملة المصدر المعلنة لا تطابق العملة المؤكدة. لم تُحوّل مبالغ المصدر إلى عملة أخرى.':
    'The source’s declared currency does not match the confirmed currency. The source amounts were not converted to another currency.',
  'تعذر التحقق من أساس مبلغ الصف من المصدر':
    'The basis of the row’s amount could not be verified from the source',
  'أساس مبلغ الصف لا يوافق نوع التقرير أو لم يُفهم: ${…}':
    'The basis of the row’s amount does not fit the report type or was not understood: {e0}',
  فارغ: 'empty',
  'الخلية تحتوي نسبة مئوية وليست مبلغًا. حدد العمود الذي يحتوي قيمة المبلغ.':
    'The cell contains a percentage, not an amount. Select the column that contains the amount.',
  'المدين والدائن فارغان': 'Debit and credit are both empty',
  'إشارة المبالغ معكوسة بين الملفين: ${…} من المراجع المشتركة لها المبلغ نفسه بإشارة معاكسة. اعكس اتجاه المبالغ في بطاقة أحد الملفين، ثم أعد المقارنة.':
    'The amounts have opposite signs in the two files: {0} shared references have the same amount with the opposite sign. Reverse the amount direction in one of the file cards, then compare again.',
  'سطر من ترويسة الصفحة تكرر حرفيًا قبل صف العناوين المكرر.':
    'A page heading line repeated word for word before the repeated header row.',
  'عنوان وحيد قبل أول حركة، بلا تاريخ ولا مرجع ولا مبلغ: «${…}». تأكد أنه يخص هذا المورد.':
    'The only heading before the first movement, with no date, reference or amount: "{0}". Make sure it names this supplier.',
  'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.':
    'A text line after the last movement, with no date, reference or amount.',
  'تفصيل للمستند في الصف ${…}: مجموع سطور التفصيل يساوي مبلغه، والرصيد الجاري لا يتحرك معها.':
    'Items of the document in row {0}: they add up to its amount, and the running balance does not move with them.',
  'مجموع مثبت حسابيًا: يساوي مجموع الحركات المقروءة.':
    'Total proven by arithmetic: it equals the sum of the movements read.',
  'مجموع مثبت حسابيًا: يساوي مجموع المبالغ كما كُتبت، قبل طرح السداد.':
    'Total proven by arithmetic: it equals the sum of the amounts as printed, before payments are subtracted.',
  'سطر موازنة مثبت حسابيًا: جانباه يساويان الجانب الأكبر من الحركات.':
    'Balancing line proven by arithmetic: both sides equal the larger side of the movements.',
  'رصيد مثبت حسابيًا: الحركات توصل من الرصيد الافتتاحي المكتوب إلى الرصيد الختامي المكتوب.':
    'Balance proven by arithmetic: the movements lead from the written opening balance to the written closing balance.',
  'رصيد ختامي: الرصيد المكتوب بجانبه هو نفسه بعد أقرب حركة، فمبالغ السطر مجاميع وليست حركة.':
    'Closing balance: the balance beside it is the same as after the nearest movement, so the amounts of the line are totals and not a movement.',
  'رصيد ختامي مثبت حسابيًا: يساوي صافي الحركات المقروءة.':
    'Closing balance proven by arithmetic: it equals the net of the movements read.',
  'ترتيب اليوم والشهر في الصفوف ${…} يخالف تسلسل بقية الكشف، ويوافقه لو عُكس. راجع تواريخها في الملف.':
    'The day and month in rows {0} step out of the order of the rest of the statement, and would keep it the other way round. Check their dates in the file.',
  'تاريخ الصفوف ${…} قديم جدًا (${…}). غالبًا خطأ كتابة، فراجعه في الملف.':
    'The date in rows {0} is very old ({1}). It is most likely a typing error, so check it in the file.',
  'عمود التاريخ بلا عنوان في الملف، ولا يوجد عمود آخر لتاريخ المستند. تأكد أنه هو.':
    'The date column has no heading in the file, and no other column holds the document date. Check that this is it.',
  'الصفوف ${…} مكتوب فيها مجموع، ومبلغها يساوي مجموع ما قبلها أو لا يتحرك معه الرصيد الجاري، وقُرئت كحركات. إن كانت مجاميع فاستبعدها.':
    'Rows {0} say total, and their amount equals the sum of the rows before them or the running balance does not move with it. They were read as movements. If they are totals, exclude them.',
  'الصفوف ${…} لها مبلغ ولا رصيد بجانبها، والرصيد الجاري متصل من دونها، وقُرئت كحركات. إن كانت تفصيلًا لمستند قبلها فاستبعدها.':
    'Rows {0} have an amount and no balance beside them, and the running balance goes on without them, but they were read as movements. If they are items of a document before them, exclude them.',
  'الصفوف ${…} مكتوب فيها رصيد افتتاحي أو سابق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.':
    'Rows {0} say opening or previous balance, and were read as movements because the arithmetic did not prove otherwise. If they are balances, exclude them.',
  'الرصيد المكتوب بجانب الصفوف ${…} لا يتحرك بمقدار مبلغها كما يتحرك مع بقية الصفوف. قد يكون المبلغ غير محسوب في الرصيد، أو سقط قبله سطر، أو في الملف خطأ. راجعها.':
    'The balance written beside rows {0} does not move by their amount, as it does with the other rows. The amount may not be counted in the balance, a line may be missing before it, or the file may hold a mistake. Check them.',
  'الصفوف ${…} مكتوبة بعد آخر رصيد في الكشف، ولها مبلغ بلا رصيد بجانبها، وقُرئت كحركات. إن كانت ملاحظة أو لم تُقيّد بعد فاستبعدها.':
    'Rows {0} are written after the last balance of the statement, with an amount and no balance beside them, and were read as movements. If they are a note or not posted yet, exclude them.',
  'الصفوف ${…} قُرئ مبلغها صفرًا، وبجانبها أرقام في العمود «${…}» لم تُقرأ. راجع اختيار أعمدة المبالغ.':
    'Rows {0} were read with an amount of zero, and the column “{1}” beside them holds figures that were not read. Check the choice of the amount columns.',
  'الصفوف ${…} مكتوبة تحت سطر المجموع، وقُرئت كحركات. إن كانت ملاحظة أو لم تُقيّد بعد فاستبعدها.':
    'Rows {0} are written below the total line, and were read as movements. If they are a note or not posted yet, exclude them.',
  'رقم المستند «${…}» في الصف ${…} يشبه رمز رصيد افتتاحي، وقُرئ الصف حركة. إن كان رصيدًا فاستبعده.':
    'The document number “{0}” in row {1} looks like the code of an opening balance, and the row was read as a movement. If it is a balance, exclude it.',
  'الصفوف ${…} مكتوب فيها رصيد ختامي أو مستحق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.':
    'Rows {0} say closing balance or balance due, and were read as movements because the arithmetic did not prove otherwise. If they are balances, exclude them.',
  'رصيد مثبت حسابيًا: الافتتاحي والختامي مكتوبان كسطرين، وبهما يتساوى مجموع المدين ومجموع الدائن.':
    'Balance proven by arithmetic: the opening and the closing balance are written as two lines, and with them the total of debits equals the total of credits.',
  'رصيد افتتاحي مثبت حسابيًا: هو الرصيد المكتوب بجانبه، ومنه تبدأ أول حركة.':
    'Opening balance proven by arithmetic: it is the balance written beside it, and the first movement starts from it.',
  'سطر بلا تاريخ ولا مبلغ، والرصيد الجاري متصل حسابيًا قبله وبعده.':
    'A line with no date and no amount, and the running balance is unbroken from before it to after it.',
  'مجموع مثبت حسابيًا: له مبلغ ولا يتحرك معه الرصيد الجاري.':
    'Total proven by arithmetic: it has an amount, and the running balance does not move with it.',
  'سطر رصيد بلا مبلغ: الرصيد المكتوب بجانبه هو نفسه بعد الحركة التي قبله.':
    'Balance line without an amount: the balance beside it is the one after the movement before it.',
  'ملاحظة بلا تاريخ ولا مرجع ولا مبلغ: «${…}».':
    'A note without a date, a reference or an amount: "{0}".',
  'الصفوف ${…} فوق صف العناوين ولها تاريخ ومبلغ، فلم تُقرأ. إن كانت حركات فاختر صف العناوين الذي فوقها.':
    'Rows {0} are above the heading row and have a date and an amount, so they were not read. If they are movements, choose the heading row above them.',
  'الصفوف ${…} مكتوب فيها مجموع ولا رقم مستند لها، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت مجاميع فاستبعدها.':
    'Rows {0} name a total and have no document number, and were read as movements because the arithmetic did not prove otherwise. If they are totals, exclude them.',
  'عمود رقم المستند «${…}» عُرف من محتواه، لا من عنوانه. تأكد أنه هو.':
    'The document number column "{0}" was recognised from what it holds, not from its heading. Check that it is the right one.',
  'أعمدة المبالغ «${…}» عُرفت من حركة الرصيد، لا من عناوينها. تأكد أنها هي.':
    'The amount columns "{0}" were recognised from the movement of the balance, not from their headings. Check that they are the right ones.',
  'بجانب عمود المبلغ المختار «${…}» عمود آخر «${…}» بأرقام مختلفة، ولا يبيّن الملف أيهما الذي يُحسب في الرصيد. تأكد من اختيارك.':
    'Beside the chosen amount column "{0}" there is another, "{1}", with different figures, and the file does not say which of them counts in the balance. Check your choice.',
  'الرصيد يتحرك أيضًا بالعمود «${…}» في الصفوف ${…}، ولم يُقرأ مع مبالغها. إن كان خصمًا أو ضريبة مستقطعة من الحساب فأضفه إلى المبلغ في الملف ثم أعد رفعه.':
    'The balance also moves by the column "{0}" in rows {1}, which was not read with their amounts. If it is a discount or a tax withheld from the account, add it to the amount in the file and upload it again.',
  'في العمود «${…}» أرقام بجانب الصفوف ${…}، ولا يبيّن الملف هل هي محسوبة في مبالغها. إن كانت تنقص الحساب فوق المبلغ فأضفها إليه في الملف ثم أعد رفعه.':
    'The column "{0}" has figures beside rows {1}, and the file does not say whether their amounts count them. If they lower the account on top of the amount, add them to it in the file and upload it again.',
  'الرصيد ينقص بمبالغ الصفوف ${…} وهي مكتوبة موجبة، ولا يبيّن الملف هل الصف ${…} يزيده أو ينقصه. إن كان يزيده فضع سالبًا أمام المبالغ التي تنقصه ثم أعد رفع الملف.':
    'The balance goes down by the amounts in rows {0}, which are written as positive, and the file does not say whether row {1} raises it or lowers it. If it raises it, put a minus before the amounts that lower it, then upload the file again.',
  'المجموع المكتوب في الصف ${…} لا يساوي مجموع ما قُرئ في العمود «${…}». قد يكون في الكشف سطر ناقص أو مبلغ مكتوب خطأ، فراجعه.':
    'The total written in row {0} is not the sum of what was read in the column "{1}". A line may be missing from the statement or an amount typed wrongly, so check it.',
  'عمود الرصيد «${…}» لا يتحرك بمقدار المبالغ المقروءة، فلا يثبتها. راجع اختيار أعمدة المبالغ، وهل السداد مكتوب بالسالب.':
    'The balance column "{0}" does not move by the amounts read, so it does not prove them. Check the choice of amount columns, and whether payments are written with a minus.',
  'الصفوف ${…} قد تكون سدادًا أو إشعارات، من وصفها أو رقمها، ومبالغها موجبة مثل الفواتير، فقُرئت كأنها تزيد المستحق. إن كانت تنقصه فضع سالبًا أمامها في الملف ثم أعد رفعه.':
    'Rows {0} may be payments or credit notes, by their description or number. Their amounts are positive like the invoices, so they were read as raising what is owed. If they lower it, put a minus before them in the file and upload it again.',
  'أعمار المستحق مثبتة حسابيًا: مجموعها يساوي آخر رصيد.':
    'Ages of what is owed, proven by arithmetic: they add up to the last balance.',
  'بجانب عمود المبلغ المختار عمودان «${…}» و«${…}» يفصلان بين ما يزيد الرصيد وما ينقصه، والصفوف ${…} قُرئت بعكس ما فيهما. راجع اختيار أعمدة المبالغ.':
    'Beside the chosen amount column, "{0}" and "{1}" separate what raises the balance from what lowers it, and rows {2} were read the opposite way. Check the choice of amount columns.',
  'رصيد ختامي مثبت حسابيًا: يساوي الرصيد الجاري بعد آخر حركة.':
    'Closing balance proven by arithmetic: it equals the running balance after the last movement.',
  'أكثر من عمود يحدد المدين والدائن: «${…}» و«${…}». أبقِ العمود الذي يخص المبلغ وحده.':
    'More than one column states debit or credit: "{0}" and "{1}". Keep only the one that belongs to the amount.',
  'يبدو أن العمود «${…}» يحدد المدين والدائن للمبلغ، وعنوانه لا يصرّح بذلك. إن كان كذلك فسمِّه «مدين/دائن»، وإلا فاحذفه من نسخة الملف.':
    'The column "{0}" appears to state the debit or credit side of the amount, but its heading does not say so. If it does, name it "Debit/Credit"; otherwise remove it from your copy of the file.',
  'العمود «${…}» يلي الرصيد، فلا يُعرف أهو لجهة الرصيد أم لجهة المبلغ. استخدم تقريرًا يوضح جهة كل مبلغ.':
    'The column "{0}" follows the balance, so it may state the side of the balance and not of the amount. Use a report that shows the side of each amount.',
  'تعذرت قراءة عنوان عمود المدين والدائن بثقة.':
    'The heading of the debit/credit column could not be read reliably.',
  'تعذرت قراءة جهة المبلغ (مدين أو دائن) بثقة.':
    'The side of the amount (debit or credit) could not be read reliably.',
  'علامة جهة المبلغ غير معروفة: ${…}. لم تُفترض إشارة للمبلغ.':
    'Unknown debit/credit mark: {0}. No sign was assumed for the amount.',
  'لا توجد علامة مدين أو دائن لهذا المبلغ. لم تُفترض إشارة له.':
    'This amount has no debit or credit mark. No sign was assumed for it.',
  'العلامة بعد المبلغ تخالف عمود المدين والدائن.':
    'The mark after the amount contradicts the debit/credit column.',
  'المبلغ سالب ومعه علامة مدين أو دائن، فلا تتضح إشارته. راجع الصف في المصدر.':
    'The amount is negative and also has a debit or credit mark, so its sign is unclear. Check the row in the source.',
  'عملة المبلغ المكتوبة بجانبه (${…}) لا تطابق العملة المؤكدة.':
    'The currency printed beside the amount ({0}) does not match the confirmed currency.',
  'توجد قيمة سالبة في عمود المدين أو الدائن. يلزم مصدر يوضح إشارات المبالغ.':
    'There is a negative value in the debit or credit column. A source that shows the amount signs is needed.',
  'يحتوي الصف نفسه مبلغًا غير صفري في كل من المدين والدائن':
    'The same row has a non-zero amount in both debit and credit',
  'تاريخ لقطة البنود المفتوحة لا يطابق تاريخ القطع أو لم يُقرأ بثقة. لا يمكن إعادة بناء المتبقي التاريخي بحذف المستندات الأحدث.':
    'The date of the open-items snapshot does not match the cut-off date or was not read reliably. The historical remaining balance cannot be rebuilt by removing newer documents.',
  'عملة الكشف تتعارض مع العملة المؤكدة أو مع عملة أخرى مذكورة في الملف. راجع نطاق التسوية والمصدر.':
    'The statement currency conflicts with the confirmed currency or with another currency stated in the file. Review the reconciliation scope and the source.',
  'الأرصدة: ${…}': 'Balances: {t0}',
  'عدم اتساق الرصيد: المحسوب ${…}؛ المدخل ${…}؛ الفرق ${…}. راجع تغطية الفترة وإشارات المبالغ والصفوف المستبعدة.':
    'Balance inconsistency: calculated {0}; entered {1}; difference {2}. Review the period coverage, the amount signs, and the excluded rows.',
  'أكد نطاق الملفين والعملة. عند طلب تسوية الأرصدة، أدخل أيضًا اسم المورد والجهة والحساب.':
    'Confirm the scope of both files and the currency. When reconciling balances, also enter the supplier, entity, and account names.',
  'استخدم رمز عملة من ثلاثة أحرف لاتينية':
    'Use a three-letter Latin currency code',
  'يجب أن يكون فرق الأيام المسموح للمطابقة من 0 إلى 7 أيام.':
    'The allowed date difference for matching must be from 0 to 7 days.',
  'لا يمكن مقارنة نوعين مختلفين من التقارير. اختر تقريرين من النوع نفسه.':
    'Two different report types cannot be compared. Choose two reports of the same type.',
  'تعارض هوية نطاق الملفين (${…}). تحقق من المورد والجهة والحساب والعملة قبل المطابقة.':
    'Scope identity conflict between the two files ({0}). Check the supplier, entity, account, and currency before matching.',
  'لا يمكن تجاوز خطأ منهجي في القراءة أو النطاق بقرار مطابقة يدوي. صحح معنى المبلغ أو نطاق المصدر أولًا.':
    'A systematic reading or scope error cannot be overridden by a manual matching decision. Correct the meaning of the amount or the source scope first.',
  'لا توجد حركات كافية في أحد الطرفين':
    'There are not enough transactions on one of the sides',
  'عملة إحدى الحركات لا تطابق عملة نطاق المقارنة. صحح النطاق وأعد قراءة الملف.':
    'A transaction’s currency does not match the comparison scope currency. Correct the scope and read the file again.',
  'تعذر اعتماد المطابقة اليدوية. يجب أن تتساوى المبالغ، وأن تكون الحركات غير مستخدمة، مع كتابة سبب القرار.':
    'The manual match could not be approved. The amounts must be equal and the transactions unused, and a reason for the decision must be written.',
  'تعارض صريح في أدلة المستند يمنع اعتماد هذا الربط يدويًا. صحح المصدر أو تفسيره وأعد القراءة قبل اتخاذ القرار.':
    'An explicit conflict in the document evidence prevents approving this link manually. Correct the source or its interpretation and read it again before deciding.',
  'لا ينطبق قبول الفرق على هذين المبلغين. إما أن أحدهما تغيّر بعد القبول، أو أنهما متساويان أو متعاكسا الإشارة. راجع المستند ثم قرر من جديد.':
    'The accepted difference does not apply to these two amounts. Either one of them changed after it was accepted, or they are equal or have opposite signs. Review the document, then decide again.',
  'قبل المحاسب هذا المستند مع فرق ${…} ${…}: المورد ${…} والدفتر ${…}. يبقى الفرق ضمن فرق الرصيدين، وقبوله لا يثبت سببه.':
    'The accountant accepted this document with a difference of {0} {1}: supplier {2}, ledger {3}. The difference stays in the difference between the balances, and accepting it does not prove its cause.',
  'أكد المحاسب هذا الربط. تأكيده لا يثبت صحة المستند أو سبب الفرق.':
    'The accountant confirmed this link. The confirmation does not prove the document is valid or explain the difference.',
  'المرجع الأصلي مطابق بكل رموزه، وغير مكرر في أي طرف. المبلغ وإشارته متطابقان، وفرق التاريخ ${…} يوم.':
    'The original reference matches in every character and is not repeated on either side. The amount and its sign match, and the date difference in days is {0}.',
  'معادلة الرصيد متحققة من الرصيد الافتتاحي والحركات والرصيد الختامي.':
    'The balance equation is verified from the opening balance, the transactions, and the closing balance.',
  'لا يذكر هذا الملف رصيدًا افتتاحيًا أو ختاميًا، فلا معادلة رصيد تُختبر. مطابقة الحركات لا تتأثر بذلك.':
    'This file states no opening or closing balance, so there is no balance equation to test. Transaction matching is not affected.',
  'لم يُستخرج رصيد كافٍ لاختبار المعادلة.':
    'Not enough balance information was extracted to test the equation.',
  'لم تتحقق معادلة الرصيد. راجع المصدر وإشارات المبالغ والفترة.':
    'The balance equation was not verified. Review the source, the amount signs, and the period.',
  '${…}: الفترة المعلنة ${…} إلى ${…}.': '{e0}: declared period {1} to {2}.',
  '${…}: لم يؤكد المستخدم بعد اكتمال تغطية الفترة. هذا لا يغيّر نتيجة اختبار معادلة الرصيد.':
    '{e0}: the user has not yet confirmed complete period coverage. This does not change the result of the balance equation test.',
  'المرجع متكرر. تساوي المبالغ أو ترتيب الصفوف لا يكفي لحسم هذا التكرار.':
    'The reference is repeated. Equal amounts or row order are not enough to resolve the duplication.',
  'يوجد مرجع متشابه ومبلغ بالقيمة نفسها لكن بإشارة معاكسة. لا يغيّر المحرك إشارة المبلغ تلقائيًا.':
    'There is a similar reference with the same amount but the opposite sign. The engine does not change an amount’s sign automatically.',
  'يتشابه المرجعان بعد توحيد كتابتهما فقط. اختلاف الرموز أو الحروف يحتاج إلى مراجعة.':
    'The two references are similar only after normalizing how they are written. Different symbols or letters need review.',
  'توجد حركة بمرجع متشابه، لكن مبلغها بإشارته مختلف.':
    'There is a transaction with a similar reference, but its signed amount differs.',
  'فرق التاريخ يتجاوز فرق الأيام المسموح للمطابقة.':
    'The date difference exceeds the allowed date difference for matching.',
  'لا يوجد مرجع مقابل في الملف المقدم. هذا لا يثبت غياب المستند عن النظام المحاسبي.':
    'There is no matching reference in the file provided. This does not prove the document is missing from the accounting system.',
  'لم يُعثر في الملفات المقدمة على حركة مورد تصلح مقابلًا لهذه الحركة.':
    'No supplier transaction in the files provided qualifies as a counterpart to this transaction.',
  'مرجع الدفتر متكرر ولم تثبت مجموعة مطابقة فريدة.':
    'The AP ledger reference is repeated, and no unique matching group was established.',
  // format-inference.ts
  'لا توجد قيم كافية للتحقق من ${…}.':
    'There are not enough {e0} values to verify the format.',
  'يمكن قراءة قيم ${…} بأكثر من طريقة. اختر الصيغة التي تطابق المصدر.':
    'The {e0} values can be read in more than one way. Choose the format that matches the source.',
  'تفسير واحد لجميع قيم ${…} (${…} قيمة).':
    'All {e0} values have a single interpretation (values checked: {1}).',
  'حدد عمود التاريخ أولًا.': 'Select the date column first.',
  'حدد عمود المبلغ أو المدين والدائن أولًا.':
    'Select the amount column, or the debit and credit columns, first.',
  'عدد الصفوف يتجاوز حد القراءة.':
    'The number of rows exceeds the reading limit.',
  'عدد المنازل العشرية للعملة غير مدعوم.':
    'The currency’s number of decimal places is not supported.',
  المبالغ: 'amount',
  'قيم Excel الرقمية الأصلية لا تعتمد على شكل الفواصل المعروض (${…} قيمة).':
    'Native Excel numeric values do not depend on how the separators are displayed (values checked: {0}).',
  // import-proposals.ts
  'الصف يحتوي معادلة. يلزم إجراء فحص القراءة الأصلي.':
    'The row contains a formula. The original reading check is required.',
  'صف مخفي في المصدر.': 'Hidden row in the source.',
  'لا يتوفر مصدر وصف عناوين يمكن التحقق منهما لاقتراح الأعمدة. راجع إعدادات الملف.':
    'There are no header or description sources that can be verified to suggest columns. Review the file settings.',
  'الاقتراح لا يطابق بنية تعيين الأعمدة المسموح بها.':
    'The suggestion does not match the allowed column-mapping structure.',
  'تغيّر المصدر أو تغيّرت إعدادات قراءته. اطلب اقتراحًا جديدًا.':
    'The source or its reading settings have changed. Request a new suggestion.',
  'لا يسمح الاقتراح إلا بأعمدة غير محددة من القائمة المعتمدة.':
    'A suggestion may only fill unselected columns from the approved list.',
  'لا يمكن للاقتراح استبدال عمود محدد سابقًا.':
    'A suggestion cannot replace a column that is already selected.',
  'الاقتراح يشير إلى عمود غير موجود.':
    'The suggestion refers to a column that does not exist.',
  'توجد مشكلة في قراءة عنوان العمود المقترح، لذلك لا يمكن الاعتماد عليه دليلًا.':
    'There is a problem reading the suggested column’s heading, so it cannot be relied on as evidence.',
  'لا يمكن تعيين العمود نفسه لأكثر من حقل.':
    'The same column cannot be assigned to more than one field.',
  'توجد صفوف بيانات مخفية. راجع تعيين الأعمدة يدويًا مع المصدر.':
    'There are hidden data rows. Review the column mapping manually against the source.',
  'اقتراح الأعمدة يحتاج إلى مراجعتك. قابلية قراءة الأرقام لا تثبت أن العمود يمثل مبلغًا محاسبيًا أو أن تفسير معناه صحيح.':
    'The column suggestion needs your review. Numbers being readable does not prove that the column is an accounting amount or that its meaning has been interpreted correctly.',
  'هذا الفحص لا يعتمد قراءة الحركات أو إشارات المبالغ أو الأرصدة أو المطابقات. بعد تطبيق الاقتراح، تبقى فحوص المحرك ومراجعة PDF مطلوبة.':
    'This check does not approve the reading of transactions, amount signs, balances, or matches. After the suggestion is applied, the engine’s checks and the PDF review are still required.',
  'توجد ملاحظات قراءة في الأعمدة المقترحة. لم تُحذف هذه الملاحظات ولم يتجاوزها الاقتراح.':
    'There are reading notes in the suggested columns. These notes were not removed, and the suggestion did not bypass them.',
  // import-selection.ts
  'هذا ملف عمل مصدَّر من تراصف. اخترنا ورقة ${…}. لم تُستعد قرارات المطابقة ولا الأرصدة ولا تأكيدات النطاق السابقة.':
    'This is a workpaper exported from Tarasuf. We chose sheet {0}. Previous matching decisions, balances, and scope confirmations were not restored.',
  'قُرئ الملف من ورقة ${…}. راجع الأعمدة في بطاقة الملف.':
    'The file was read from sheet {0}. Review the columns in the file card.',
  'قُرئ الملف. راجع صف العناوين والأعمدة في بطاقة الملف.':
    'The file was read. Review the header row and the columns in the file card.',
  'توجد جداول محتملة في أكثر من ورقة. اختر ورقة المصدر المقصودة.':
    'There are possible tables on more than one sheet. Choose the intended source sheet.',
  'لم نجد جدولًا واضحًا. اختر ورقة المصدر ثم صف العناوين.':
    'We did not find a clear table. Choose the source sheet, then the header row.',
  // input-readiness.ts
  التواريخ: 'date',
  '${…}: تعذر التحقق من صيغة ${…}. صحح قراءة الأعمدة أو الصفوف المشار إليها قبل المقارنة. ${…}':
    '{0}: The {e1} format could not be verified. Correct how the indicated columns or rows are read before comparing. {t2}',
  '${…}: صيغة ${…} تحتمل أكثر من قراءة بنتائج مختلفة. اختر الصيغة الصحيحة لهذا المصدر قبل المقارنة. ${…}':
    '{0}: The {e1} format can be read in more than one way, with different results. Choose the correct format for this source before comparing. {t2}',
  // io.ts
  'النص يحتوي محارف تحكم أو ترميز Unicode غير صالح لملف Excel. صحح المصدر؛ لن تُحذف هذه المحارف تلقائيًا.':
    'The text contains control characters or Unicode that is invalid for an Excel file. Correct the source; these characters will not be removed automatically.',
  'ترميز CSV غير مدعوم. استخدم UTF-8': 'Unsupported CSV encoding. Use UTF-8',
  'نص إحدى الخلايا يتجاوز الحد المسموح':
    'The text of a cell exceeds the allowed limit',
  'الحد 100 عمود': 'The limit is 100 columns',
  'الحد ${…} حركة تقريبًا مع صفوف العناوين':
    'The limit is about {0} transactions, including header rows',
  'علامات اقتباس CSV غير صحيحة': 'Incorrect CSV quotation marks',
  'نص بعد إغلاق اقتباس CSV': 'Text after a closing CSV quote',
  'اقتباس CSV غير مغلق': 'Unclosed CSV quote',
  'لم نتمكن من فصل CSV إلى أعمدة. استخدم فاصلة أو فاصلة منقوطة أو Tab بين الأعمدة، مع ترميز UTF-8.':
    'We could not split the CSV into columns. Use a comma, semicolon, or tab between columns, with UTF-8 encoding.',
  'تعذر تحديد فاصل الأعمدة في CSV. أعد حفظ الملف بفاصل واضح، وضع القيم التي تحتوي فواصل بين علامتي اقتباس.':
    'The CSV column separator could not be determined. Save the file again with a clear separator, and put values that contain separators between quotation marks.',
  'ملف XLSX غير صالح أو مشفر': 'The XLSX file is invalid or encrypted',
  'أرشيف XLSX غير مكتمل': 'The XLSX archive is incomplete',
  'ملف XLSX أكثر تعقيدًا من الحد المدعوم':
    'The XLSX file is more complex than the supported limit',
  'فهرس XLSX غير صالح': 'Invalid XLSX index',
  'محتوى XLSX بعد فك الضغط يتجاوز 32 MB':
    'The XLSX content exceeds 32 MB after decompression',
  'وحدات الماكرو والروابط الخارجية غير مدعومة':
    'Macros and external links are not supported',
  'حجم الملف يتجاوز 8 MB': 'The file size exceeds 8 MB',
  'استخدم CSV بترميز UTF-8': 'Use a UTF-8 encoded CSV',
  'نص إحدى خلايا PDF يتجاوز الحد المسموح. تحقق من حدود الأعمدة.':
    'The text of a PDF cell exceeds the allowed limit. Check the column boundaries.',
  'اختر ملف XLSX أو CSV أو TXT أو PDF نصيًا.':
    'Choose an XLSX, CSV, TXT, or text-based PDF file.',
  'الحد ${…} ورقة في الملف': 'The limit is {0} sheets per file',
  'الحد ${…} ورقة في الملف، وعدد أوراق هذا الملف ${…}، منها ${…} مخفية. انسخ ورقة الكشف إلى ملف جديد ثم ارفعه.':
    'The limit is {0} sheets per file. This file has {1}, of which {2} are hidden. Copy the statement sheet to a new file and upload that.',
  'ورقة ${…} أكبر من الحد: ${…} صف و100 عمود ومليون خلية في الورقة. انسخ جدول الحركات وحده إلى ملف جديد ثم ارفعه.':
    'Sheet {0} is over the limit of {1} rows, 100 columns, and one million cells per sheet. Copy just the transactions table to a new file and upload that.',
  'لم تُقرأ ورقة ${…} لأنها أكبر من الحد. اختر ورقة الكشف مما قُرئ. وإن كانت هي الكشف، فانسخ جدولها وحده إلى ملف جديد ثم ارفعه.':
    'Sheet {0} was not read because it is over the size limit. Choose the statement sheet from the ones that were read. If it is the statement, copy just its table to a new file and upload that.',
  'إجمالي خلايا المصنف يتجاوز مليون خلية':
    'The workbook has more than one million cells in total',
  'إحداثيات القيمة الرقمية الأصلية غير مدعومة':
    'The coordinates of the original numeric value are not supported',
  'دقة القيمة الأصلية في ${…} تتغير عند قراءتها رقميًا. راجع المصدر وثبّت المبلغ وفق المنازل العشرية للعملة قبل اعتماده.':
    'The precision of the original value in {0} changes when it is read as a number. Check the source and set the amount to the currency’s decimal places before relying on it.',
  'الورقة تتجاوز حدود الصفوف أو الأعمدة':
    'The sheet exceeds the row or column limits',
  'تنسيق النص في ${…} قد يخفي محتوى الخلية أو يغيّر عرضه. استخدم نصًا ظاهرًا بتنسيق عام.':
    'The text format in {0} may hide the cell’s content or change how it is displayed. Use visible text with the General format.',
  'خلية مدمجة في ${…}؛ استخدم جدولًا دون دمج في الأعمدة المختارة':
    'Merged cell in {0}; use a table without merged cells in the selected columns',
  'تنسيق أرقام شرطي في ${…} قد يغيّر عرض القيمة. استخدم تنسيق أرقام ثابتًا وموثوقًا لهذه الخلية.':
    'Conditional number formatting in {0} may change how the value is displayed. Use a fixed, reliable number format for this cell.',
  'تنسيق المرجع الرقمي في ${…} قد يغيّر كتابة المعرّف. احفظ المرجع كما يظهر في المصدر كنص صريح قبل المطابقة.':
    'The numeric reference format in {0} may change how the identifier is written. Save the reference exactly as it appears in the source, as explicit text, before matching.',
  'تنسيق Excel في ${…} قد يغيّر عرض الإشارة أو القيمة أو المرجع. استخدم قيمة صريحة بتنسيق موثوق.':
    'The Excel format in {0} may change how the sign, value, or reference is displayed. Use an explicit value with a reliable format.',
  'قيمة رقمية قد تفقد الدقة في ${…}؛ احفظ المراجع الطويلة كنص':
    'A numeric value in {0} may lose precision; save long references as text',
  'تاريخ Excel غير صالح': 'Invalid Excel date',
  'تاريخ ${…} يحمل وقتًا؛ قُرئ اليوم ${…} دون الوقت':
    'The date in {0} includes a time; the day {1} was read without the time',
  'صيغة Excel في ${…}؛ استخدم قيمة ثابتة موثوقة في العمود المختار أو استبعد الصف مع سبب':
    'Excel formula in {0}; use a reliable fixed value in the selected column, or exclude the row with a reason',
  'خطأ Excel في ${…}: ${…}': 'Excel error in {0}: {1}',
  'الملف لا يحتوي أوراقًا': 'The file contains no sheets',
  'إعدادات قراءة المصدر غير صالحة': 'Invalid source reading settings',
  'دليل اتجاه المدين والدائن لا يطابق المصدر. أعد التحقق من اتجاه المبالغ.':
    'The debit and credit direction evidence does not match the source. Check the amount direction again.',
  'بصمة الملف لا تطابق الأصل': 'The file fingerprint does not match the original',
  'النتيجة لا تطابق إعادة الحساب من المصدر. أعد المقارنة قبل التصدير.':
    'The result does not match a recalculation from the source. Run the comparison again before exporting.',
  // local-ai.ts
  'اقتراح الذكاء الاصطناعي بعد فحص المحرك: ${…}':
    'AI suggestion after the engine’s check: {t0}',
  'استُخدم نموذج محلي لفهم السؤال. الشرح التالي مستند إلى أدلة المحرك.':
    'An on-device model was used to understand the question. The explanation below is based on the engine’s evidence.',
  // mapping-template.ts
  'قالب الأعمدة غير صالح': 'Invalid column template',
  // pdf-paint-order.ts
  'تعذر التحقق من ترتيب رسم نص PDF':
    'The drawing order of the PDF text could not be verified',
  'ترميز رسم PDF غير قابل للتحقق':
    'The PDF drawing encoding cannot be verified',
  'نص PDF المستخرج لا يطابق ترتيب الرسم':
    'The extracted PDF text does not match the drawing order',
  'نص PDF لم يُربط بالكامل بمصدره المرئي':
    'The PDF text is not fully linked to its visible source',
  // pdf-stream-integrity.ts
  'تعذر التحقق من نص أحد خطوط PDF؛ اطلب نسخة سليمة أو Excel':
    'The text of a PDF font could not be verified; request a valid copy or Excel.',
  'تعذر التحقق من اكتمال تعليمات عرض PDF؛ اطلب نسخة سليمة أو Excel':
    'The completeness of the PDF display instructions could not be verified; request an intact copy or Excel',
  // pdf.ts
  'تعذر التحقق من حدود حروف PDF. اطلب نسخة Excel.':
    'The PDF character boundaries could not be verified. Request an Excel copy.',
  'تحويل رسم PDF غير صالح': 'Invalid PDF drawing transformation',
  'تعذر تفسير إعدادات عرض PDF. اطلب PDF نصيًا بسيطًا أو Excel.':
    'The PDF display settings could not be interpreted. Request a simple text-based PDF or Excel.',
  'تعذر تفسير إعدادات عرض PDF. اطلب Excel.':
    'The PDF display settings could not be interpreted. Request Excel.',
  'يحتوي PDF نصًا مخفيًا أو طبقة نص مستخرجة من الصور (OCR). اطلب كشفًا نصيًا أصليًا أو Excel.':
    'The PDF contains hidden text or a text layer extracted from images (OCR). Request an original text-based statement or Excel.',
  'يحتوي PDF نصًا مقصوصًا أو طريقة قص غير مدعومة. اطلب نسخة نصية بسيطة أو Excel.':
    'The PDF contains clipped text or an unsupported clipping method. Request a simple text-based copy or Excel.',
  'تؤثر شفافية PDF أو إعدادات إظهار محتواه في النص، ولا يمكن التحقق من ظهوره. اطلب Excel.':
    'The PDF’s transparency or content visibility settings affect the text, so its visibility cannot be verified. Request Excel.',
  'يحتوي PDF نصًا أبيض أو ضعيف التباين، ولا يمكن التحقق من ظهوره على الخلفية. اطلب نسخة نصية بسيطة أو Excel.':
    'The PDF contains white or low-contrast text, so its visibility against the background cannot be verified. Request a simple text-based copy or Excel.',
  'قد يغطي أحد رسوم PDF النص، وتعذر التحقق من حدود الرسم. اطلب نسخة نصية بسيطة أو Excel.':
    'A PDF graphic may cover the text, and the graphic’s boundaries could not be verified. Request a simple text-based copy or Excel.',
  'إعدادات حدود أحد رسوم PDF غير صالحة. اطلب نسخة نصية بسيطة أو Excel.':
    'The boundary settings of a PDF graphic are invalid. Request a simple text-based copy or Excel.',
  'يغطي أحد رسوم PDF نصًا تحته، لذلك لا يمكن اعتماد القراءة.':
    'A PDF graphic covers text beneath it, so the reading cannot be relied on.',
  'يتداخل أحد رسوم PDF مع النص وقد يغطي رقمًا. راجع الملف الأصلي واطلب نسخة نصية بسيطة أو Excel.':
    'A PDF graphic overlaps the text and may hide a number. Check the original file and request a simple text-based copy or Excel.',
  'يحتوي PDF صورة قد تضم بيانات لا تُقرأ نصيًا، حتى لو كانت صغيرة. أرقام القراءة البصرية (OCR) لا تدخل التسوية حاليًا. اطلب PDF نصيًا أو Excel.':
    'The PDF contains an image that may hold data that cannot be read as text, even if it is small. Figures from image reading (OCR) are not currently used in the reconciliation. Request a text-based PDF or Excel.',
  'أدخل حدود أعمدة PDF بترتيب تصاعدي كنسب بين 0 و100، وبحد أقصى 19 حدًا.':
    'Enter the PDF column boundaries in ascending order, as percentages between 0 and 100, with at most 19 boundaries.',
  'عرض صفحة PDF غير صالح': 'Invalid PDF page width',
  'تعذر التحقق من ترميز نص PDF أو موضعه. اطلب نسخة Excel.':
    'The encoding or position of the PDF text could not be verified. Request an Excel copy.',
  'تداخل نصوص PDF كثيف ويتجاوز حدود التحقق. اطلب نسخة أبسط أو Excel.':
    'The PDF text overlaps too densely and exceeds the verification limits. Request a simpler copy or Excel.',
  'تتداخل نصوص من صفوف متجاورة، لذلك لا يمكن التحقق من صحة القراءة.':
    'Text from adjacent rows overlaps, so the reading cannot be verified.',
  'نص خارج حدود الصفحة': 'Text outside the page boundaries',
  'نص يعبر حد عمود؛ عدّل حدود أعمدة PDF دون تقسيم الرقم أو المرجع':
    'Text crosses a column boundary; adjust the PDF column boundaries without splitting the number or reference',
  'توجد نصوص متداخلة، لذلك لا يمكن التحقق من صحة القراءة.':
    'There is overlapping text, so the reading cannot be verified.',
  'محتوى الملف ليس PDF صالحًا': 'The file content is not a valid PDF',
  'الحد الحالي لملف PDF النصي هو 100 صفحة. استخدم Excel للملفات الأكبر؛ لن تُقرأ نسخة جزئية.':
    'The current text-based PDF limit is 100 pages. Use Excel for larger files; a partial copy will not be read.',
  'تعذرت قراءة صفحة PDF ${…}: ${…}': 'Could not read PDF page {0}: {t1}',
  'تعذر قراءة الصفحة': 'Could not read the page',
  'ملف PDF المحمي غير مدعوم. اطلب من المورد نسخة غير محمية.':
    'Protected PDF files are not supported. Ask the supplier for an unprotected copy.',
  'يحتوي PDF طبقات عرض. اطلب نسخة مسطحة تظهر كل البيانات أو Excel.':
    'The PDF contains display layers. Request a flattened copy that shows all the data, or Excel.',
  'الصفحة ${…} مدوّرة. اطلب PDF باتجاه صحيح أو Excel.':
    'Page {0} is rotated. Request a correctly oriented PDF or Excel.',
  'نماذج PDF التفاعلية غير مدعومة. اطلب نسخة مسطحة تظهر كل البيانات.':
    'Interactive PDF forms are not supported. Request a flattened copy that shows all the data.',
  'نص PDF يتجاوز حدود المعالجة الآمنة':
    'The PDF text exceeds the safe processing limits',
  'نص مائل أو معكوس في الصفحة ${…}. اطلب Excel.':
    'Slanted or mirrored text on page {0}. Request Excel.',
  'نص مقصوص عند حافة الصفحة ${…}. لا يمكن التحقق من القراءة. اطلب نسخة كاملة أو Excel.':
    'Text is cut off at the edge of page {0}. The reading cannot be verified. Request a complete copy or Excel.',
  'الصفحة ${…} مصورة أو بلا نص قابل للتحقق. استخدم PDF نصيًا أو Excel للتسوية. القراءة البصرية (OCR) تنتج مسودة غير متحققة.':
    'Page {0} is a scanned image or has no verifiable text. Use a text-based PDF or Excel for the reconciliation. Image reading (OCR) produces an unverified draft.',
  'الحد 20,000 صف مستخرج': 'The limit is 20,000 extracted rows',
  // protocol.ts
  'لم يُرجع قارئ الملفات جدولًا صالحًا، وأُعيد تجهيزه. أعد اختيار الملف.':
    'The file reader did not return a valid table and has been reset. Choose the file again.',
  'استجابة المعالجة المحلية غير مكتملة. أعد اختيار الملف.':
    'The local processing response is incomplete. Choose the file again.',
  'إصدار قارئ الملفات لا يطابق إصدار الصفحة. أعد فتح الموقع.':
    'The file reader version does not match the page version. Open the site again.',
  'استجابة قارئ الملفات لا تطابق الملف المرفوع. أعد اختيار الملف.':
    'The file reader’s response does not match the uploaded file. Choose the file again.',
  // report-scope.ts
  'هذا تقرير أعمار ديون وليس كشف حركات أو بنود مفتوحة قابلًا للمقارنة بهذه الإعدادات. استخدم كشف الحركات أو تقرير البنود المفتوحة التفصيلي.':
    'This is an aging report, not a transaction statement or open-items report that can be compared with these settings. Use the transaction statement or the detailed open-items report.',
  'رقم الحساب في المصدر يحتاج توضيحًا: يوجد تعارض أو أكثر من حساب، أو أنه يختلف عن الحساب المؤكد. لا نفترض أن حساب العميل لدى المورد هو رمز المورد في دفاترك.':
    'The account number in the source needs clarification: there is a conflict, more than one account, or it differs from the confirmed account. We do not assume that your customer account with the supplier is the supplier code in your books.',
  'رقما الحساب في الملفين مختلفان ودورهما غير محدد. وضّح نطاق الحساب قبل المطابقة؛ فقد يكون أحدهما حساب العميل والآخر رمز المورد.':
    'The account numbers in the two files differ and their roles are not specified. Clarify the account scope before matching; one may be your customer account and the other the supplier code.',
  // scope-inference.ts
  'تعذر تفسير ${…} في ${…}، ${…}، صف ${…}.':
    'The value labeled “{0}” could not be interpreted in {1}, {2}, row {3}.',
  'عمود العملة غير مكتمل أو يتضمن قيمة غير موثوقة في ${…}، ${…}.':
    'The currency column is incomplete or includes an unreliable value in {0}, {1}.',
  'نطاق دمج Excel غير صالح': 'Invalid Excel merge range',
  'دليل عناوين Excel يحتاج الملف الأصلي لإعادة التحقق':
    'The original Excel file is needed to verify its header evidence',
  // session.ts
  'حجم أو ترميز مصدر الجلسة غير صالح':
    'Invalid size or encoding of the session source',
  'سجل الجلسة كبير. صدّر ورقة العمل للاحتفاظ بالنتائج.':
    'The session log is large. Export the workpaper to keep the results.',
  'حجم الجلسة يتجاوز 30 MB': 'The session size exceeds 30 MB',
  'إصدار ملف الجلسة غير متوافق. استخدم ملفات المصدر الأصلية.':
    'The session file version is not compatible. Use the original source files.',
  'بنية الجلسة غير صالحة': 'Invalid session structure',
  'مصدر الجلسة غير صالح': 'Invalid session source',
  'بصمة مصدر الجلسة غير مطابقة':
    'The session source fingerprint does not match',
  'مراجعة الجلسة غير صالحة': 'Invalid session review',
  'حدث مراجعة غير صالح': 'Invalid review event',
  // source-boundary.ts
  'المسودة البصرية غير متحققة ولا تصلح مصدرًا للمقارنة أو التصدير المحاسبي.':
    'The image draft is unverified and cannot be used as a source for comparison or accounting export.',
  // statement-direction.ts
  'اتجاه المدين والدائن متحقق حسابيًا من الرصيد الافتتاحي وجميع الحركات (${…} حركة، منها ${…} غير صفرية) مقابل عمود «${…}»: فرق الرصيد = ${…}.':
    'The debit and credit direction is arithmetically verified from the opening balance and all transactions (transactions: {0}; non-zero: {1}) against the “{2}” column: balance change = {e3}.',
  'اتجاه المبالغ متحقق من العناوين ومن الرصيد (${…} حركة): عمود «${…}» يزيد الرصيد، وعمود «${…}» ينقصه.':
    'The direction of the amounts is verified from the headings and the balance (transactions: {0}): the “{1}” column raises the balance and the “{2}” column lowers it.',
  'تأكيدك السابق عن صفوف هذا الملف لا يوافق قراءته الآن. راجع السؤال في بطاقة الملف وأجب من جديد.':
    'Your earlier confirmation about rows of this file no longer agrees with how it is read. Review the question on the file card and answer again.',
  'في الورقة جدولان متجاوران، والأعمدة المختارة من الاثنين معًا. اختر أعمدة جدول واحد.':
    'The sheet has two tables beside each other, and the chosen columns come from both. Choose the columns of one table.',
  'في الورقة جدولان متجاوران، وقُرئ الجدول المختار وحده. تأكد أن الآخر لا يخص هذه المطابقة.':
    'The sheet has two tables beside each other, and only the chosen one was read. Make sure the other is not part of this reconciliation.',
  'الصفوف ${…} مكتوبة بلا تاريخ، فأخذت التاريخ المكتوب فوقها بتأكيدك.':
    'Rows {0} have no date of their own and took the date printed above them, as you confirmed.',
  'الصفوف ${…} سداد أو إشعارات مكتوبة دون سالب، فطُرحت بتأكيدك.':
    'Rows {0} are payments or credit notes printed without a minus and were subtracted, as you confirmed.',
  'المدين − الدائن': 'debit − credit',
  'الدائن − المدين': 'credit − debit',
  // statement-metadata.ts
  'خلية رصيد غير موثوقة': 'Unreliable balance cell',
  'BALANCE_CURRENCY_MISMATCH: ${…}، صف ${…}: ${…} / ${…}':
    'BALANCE_CURRENCY_MISMATCH: {0}, row {1}: {2} / {3}',
  'عملة الرصيد لا تطابق النطاق': 'The balance currency does not match the scope',
  'الرصيد الافتتاحي المكتوب في الصف ${…} لم يثبت من الحركات بعده، فتُرك فارغًا في ملخص الأرصدة. راجعه في الملف.':
    'The opening balance printed in row {0} is not proven by the lines after it, so it is left blank in the summary of balances. Check it in the file.',
  'الرصيد الختامي المكتوب في الصف ${…} لم يثبت من الحركات قبله، فتُرك فارغًا في ملخص الأرصدة. راجعه في الملف.':
    'The closing balance printed in row {0} is not proven by the lines before it, so it is left blank in the summary of balances. Check it in the file.',
  'BALANCE_VALUE_UNVERIFIED: ${…}، صف ${…}: ${…}':
    'BALANCE_VALUE_UNVERIFIED: {0}, row {1}: {t2}',
  'تعذر التحقق': 'Could not be verified',
  'تاريخ فترة ملتبس أو غير صالح': 'Ambiguous or invalid period date',
  'فترة غير صريحة': 'The period is not explicit',
  'بداية الفترة بعد نهايتها': 'The period start is after its end',
  'PERIOD_INVALID: ${…}، صف ${…}': 'PERIOD_INVALID: {0}, row {1}',
  'CURRENCY_INVALID: ${…}، صف ${…}': 'CURRENCY_INVALID: {0}, row {1}',
  'العملة المكتوبة فوق الجدول في الصف ${…} اسم لأكثر من عملة، مثل «ريال». اعتُمدت عملة النطاق ${…}، فتأكد منها.':
    'The currency written above the table in row {0} is a name that several currencies share, such as “riyal”. The scope currency {1} was used, so check it.',
  'BALANCE_CURRENCY_MISMATCH: ${…}، صف ${…}، عمود ${…}: ${…} / ${…}':
    'BALANCE_CURRENCY_MISMATCH: {0}, row {1}, column {2}: {3} / {4}',
  'عملة عمود الرصيد لا تطابق العملة المؤكدة':
    'The balance column currency does not match the confirmed currency',
  'صيغة دورية أو تتجاوز حد التحقق':
    'Circular formula, or one that exceeds the verification limit',
  'مرجع صيغة خارج الجدول': 'Formula reference outside the table',
  'خلية مبلغ غير موثوقة': 'Unreliable amount cell',
  'الصيغة لا تستند إلى خلية رقمية أصلية':
    'The formula is not based on an original numeric cell',
  'صيغة الرصيد خارج قواعد الجمع والطرح المدعومة':
    'The balance formula is outside the supported addition and subtraction rules',
  'FORMULA_CACHE_MISMATCH: نتيجة الصيغة المخزنة تخالف إعادة الحساب':
    'FORMULA_CACHE_MISMATCH: the stored formula result differs from the recalculation',
  'خلية الرصيد غير موثوقة': 'The balance cell is unreliable',
  'نسبة مئوية ليست رصيدًا': 'A percentage is not a balance',
  'أكثر من قيمة محتملة في صف الإقفال':
    'More than one possible value in the closing row',
  // transaction-references.ts
  'عنوان دليل مرجعي مكرر: ${…}': 'Duplicate reference-evidence heading: {0}',
  'دليل غير مقروء بثقة: ${…}، صف ${…}':
    'Evidence not read reliably: {0}, row {1}',
  'قد يكون مرجع الصف ${…} ملتفًا: السطر ${…} من PDF يحمل «${…}» في عمود المرجع بلا تاريخ ولا مبلغ، وقد يكون بقية هذا المرجع أو مرجع الصف المجاور. لم يُضم النص، ولم يُعتمد المرجع دليلًا للمطابقة؛ راجعه في الملف الأصلي.':
    'The reference in row {0} may be wrapped: PDF line {1} holds «{2}» in the reference column with no date or amount, and may be the rest of this reference or of the neighbouring row’s. The text was not joined, and the reference was not accepted as matching evidence; check it in the original file.',
  'نوع مستند غير متحقق: ${…}': 'Unverified document type: {0}',
  'يوجد رقم إشعار دائن «${…}» ولم يتضح نوع المستند. راجع دور الأرقام قبل المطابقة.':
    'Credit note number «{0}» is present, but the document type is unclear. Review the roles of the numbers before matching.',
  'أمر الشراء وحده لا يثبت هوية الفاتورة':
    'A purchase order alone does not establish the invoice’s identity',
  // visual-draft.ts
  'المعاينة البصرية يجب أن تكون صورة PNG محلية.':
    'The image preview must be a local PNG image.',
  'ترميز المعاينة البصرية غير صالح.': 'Invalid image preview encoding.',
  'أبعاد المعاينة لا تطابق الصفحة المستخرجة.':
    'The preview dimensions do not match the extracted page.',
  'هوية مصدر المسودة البصرية غير صالحة.':
    'Invalid image draft source identity.',
  'بصمة المسودة البصرية لا تطابق المصدر الحالي.':
    'The image draft fingerprint does not match the current source.',
  'إعدادات محرك القراءة البصرية غير معتمدة.':
    'The image reading engine settings are not approved.',
  'بصمات أصول القراءة البصرية غير صالحة.':
    'Invalid fingerprints for the image reading assets.',
  'يجب إرفاق كل صفحات المسودة، بحد أقصى خمس صفحات.':
    'All draft pages must be attached, up to five pages.',
  'لم يُرجع محرك القراءة بنية كلمات كاملة وصالحة.':
    'The reading engine did not return a complete, valid word structure.',
  'بنية الكلمات تتجاوز حد المعالجة البصرية.':
    'The word structure exceeds the image processing limit.',
  'ترتيب صفحات المسودة أو أبعادها غير صالح.':
    'Invalid draft page order or dimensions.',
  'دقة صفحة المسودة تتجاوز حد المعالجة البصرية.':
    'The draft page resolution exceeds the image processing limit.',
  'المعاينة البصرية غير صالحة.': 'Invalid image preview.',
  'حجم المعاينات يتجاوز حد المسودة البصرية.':
    'The previews exceed the image draft size limit.',
  'عدد الكلمات يتجاوز حد المسودة البصرية.':
    'The number of words exceeds the image draft limit.',
  'إحدى كلمات القراءة البصرية أو بياناتها غير صالحة.':
    'An image-reading word or its data is invalid.',
  'النص يتجاوز حد المسودة البصرية.': 'The text exceeds the image draft limit.',
  'موضع كلمة القراءة البصرية خارج حدود الصفحة.':
    'The position of an image-reading word is outside the page boundaries.',
  // visual-image.ts
  'أبعاد الصورة تتجاوز حد القراءة المحلية: 8 ملايين بكسل و4096 بكسل لكل ضلع.':
    'The image dimensions exceed the local reading limit: 8 million pixels and 4,096 pixels per side.',
  'الحد الأقصى لحجم الصورة هو 8 MB.': 'The maximum image size is 8 MB.',
  'بيانات تعريف ملف PNG غير صالحة.': 'Invalid PNG file metadata.',
  'بنية PNG غير مكتملة.': 'Incomplete PNG structure.',
  'الصورة متحركة أو بيانات PNG غير مكتملة.':
    'The image is animated, or the PNG data is incomplete.',
  'بيانات نهاية ملف PNG غير مكتملة.': 'The PNG end-of-file data is incomplete.',
  'بيانات نهاية ملف JPEG غير مكتملة.':
    'The JPEG end-of-file data is incomplete.',
  'صيغة JPEG غير مدعومة للقراءة البصرية.':
    'This JPEG format is not supported for image reading.',
  'تعذر التحقق من أبعاد صورة JPEG قبل قراءتها.':
    'The JPEG image dimensions could not be verified before reading.',
  'قراءة الصور تقبل PNG أو JPEG فقط. اختر ملف الصورة الأصلي.':
    'Image reading accepts only PNG or JPEG. Choose the original image file.',
  'أبعاد الصورة المقروءة لا تطابق أبعادها المسجلة في بيانات الملف.':
    'The dimensions of the image read do not match those recorded in the file data.',
  'لا يدعم المتصفح معاينة الصور.':
    'This browser does not support image previews.',
  'تعذر إنشاء معاينة الصورة.': 'The image preview could not be created.',
  // visual-ocr-client.ts
  'تجهيز قارئ الصور على جهازك': 'Preparing the image reader on your device',
  'تجهيز القراءة بالعربية والإنجليزية': 'Preparing to read Arabic and English',
  'تجهيز محرك القراءة البصرية': 'Preparing the image reading engine',
  'قراءة الصفحة على جهازك': 'Reading the page on your device',
  'أُوقفت القراءة البصرية المحلية.': 'Local image reading was stopped.',
  'استغرقت القراءة البصرية وقتًا أطول من المهلة المحددة. أُوقفت القراءة وحُررت الذاكرة المستخدمة.':
    'Image reading took longer than the time limit. Reading was stopped and the memory used was released.',
  'استجابة قارئ الصور غير صالحة. لم تُعتمد بيانات الصفحة.':
    'The image reader’s response is invalid. The page data was not accepted.',
  'تعذر تشغيل قارئ الصور على جهازك. لم تُعتمد بيانات الصفحة.':
    'The image reader could not start on your device. The page data was not accepted.',
  'مهلة القراءة البصرية غير صالحة.': 'Invalid image reading time limit.',
  'يجب أن تكون أصول القراءة البصرية ثابتة ومن نفس موقع التطبيق دون بيانات دخول أو معاملات URL.':
    'Image reading assets must be static and come from the app’s own site, without credentials or URL parameters.',
  'توجد صفحة قيد القراءة. انتظر اكتمال قراءتها قبل بدء صفحة أخرى.':
    'A page is being read. Wait for it to finish before starting another page.',
  'صورة الصفحة غير صالحة أو تتجاوز حد القراءة البصرية.':
    'The page image is invalid or exceeds the image reading limit.',
  // visual-renderer.ts
  'تعذر إعداد المعاينة البصرية المحلية: ${…}':
    'The local image preview could not be prepared: {t0}',
  'أُلغيت العملية': 'The operation was cancelled',
  'استغرق عرض الصفحة أكثر من 15 ثانية':
    'Rendering the page took more than 15 seconds',
  'الحد الأقصى لحجم كل PDF هو 8 MB': 'The maximum size for each PDF is 8 MB',
  'الملف ليس PDF': 'The file is not a PDF',
  'الملف يحتاج موارد خطوط أو صور غير متاحة محليًا':
    'The file needs font or image resources that are not available locally',
  'تتطلب الصفحة ذاكرة تتجاوز الحد المسموح للمعاينة':
    'The page needs more memory than the preview limit allows',
  'الرسم المحلي غير متاح في هذا المتصفح':
    'Local rendering is not available in this browser',
  'أحد الخطوط أو الموارد المطلوبة مفقود. لا يمكن اعتماد صورة تستخدم خطًا بديلًا.':
    'A required font or resource is missing. An image that uses a substitute font cannot be relied on.',
  'يتطلب الرسم ذاكرة تتجاوز الحد المسموح للمعاينة':
    'Rendering needs more memory than the preview limit allows',
  'الحد التجريبي لقراءة الصور هو 5 صفحات PDF':
    'The experimental limit for image reading is 5 PDF pages',
  'PDF المحمي أو التفاعلي غير مدعوم':
    'Protected or interactive PDF files are not supported',
  'يحتوي PDF طبقات عرض. استخدم نسخة مسطحة تظهر كل البيانات.':
    'The PDF contains display layers. Use a flattened copy that shows all the data.',
  'يحتوي PDF تعليقات أو نماذج تفاعلية. استخدم نسخة مسطحة تظهر كل البيانات.':
    'The PDF contains comments or interactive forms. Use a flattened copy that shows all the data.',
  'اتجاه الصفحة غير مدعوم': 'Unsupported page orientation',
  'حدود الصفحة غير صالحة': 'Invalid page boundaries',
  'حجم الصفحة يتجاوز دقة العرض الآمنة. لم تُخفّض دقتها تلقائيًا.':
    'The page size exceeds the safe rendering resolution. Its resolution was not reduced automatically.',
  'تحويل إحداثيات الصفحة غير صالح': 'Invalid page coordinate transformation',
  'تعذر حفظ المعاينة بصيغة PNG': 'The preview could not be saved as PNG',
  'تعليمات الصفحة تتجاوز الحدود المدعومة':
    'The page instructions exceed the supported limits',
  'تعذر فك صورة داخل PDF بالكامل':
    'An image inside the PDF could not be fully decoded',
  'الصور المفكوكة تتجاوز الحدود الآمنة':
    'The decoded images exceed the safe limits',
  'مرجع خط غير صالح': 'Invalid font reference',
  'أحد الخطوط مفقود. لا يمكن تخمين شكل الأرقام.':
    'A font is missing. The shape of the digits cannot be guessed.',
  'مرجع صورة غير صالح': 'Invalid image reference',
  'مجموعة صور غير صالحة': 'Invalid image group',
  // worker-client.ts
  'انتظر انتهاء العملية الحالية': 'Wait for the current operation to finish',
  'تعذر قراءة الملف. أُعيد تجهيز القارئ لتتمكن من المحاولة مجددًا.':
    'The file could not be read. The reader was reset so you can try again.',
  'تجاوزت العملية مهلة ${…} ثانية. قلل حجم الملف أو راجع بنيته.':
    'The operation exceeded its {0}-second time limit. Reduce the file size or check its structure.',
  'تعارضت النتيجة مع أدلتها. لم نعتمد الحالات المتأثرة.':
    'The result conflicts with its evidence. Affected cases were not approved.',
  'تعذّر التحقق من النتيجة. لم نعتمد الحالات المتأثرة.':
    'The result could not be verified. Affected cases were not approved.',
  'استجابة قارئ الملفات غير صالحة. أُعيد تجهيز القارئ لتتمكن من المحاولة مجددًا.':
    'The file reader’s response is invalid. The reader was reset so you can try again.',
  'توقفت المعالجة المحلية وأُعيد تجهيز القارئ. أعد اختيار الملف.':
    'Local processing stopped and the reader was reset. Choose the file again.',
  'تعذر استلام بيانات القارئ المحلي. أعد اختيار الملف.':
    'The local reader’s data could not be received. Choose the file again.',
  // worker.ts
  'عملية غير معروفة': 'Unknown operation',
  'تعذر إكمال العملية محليًا': 'The operation could not be completed locally',
  // xlsx-namespaces.ts
  'جزء XML في Excel يتجاوز الحد المدعوم':
    'An XML part in the Excel file exceeds the supported limit',
  'XML المتوافق يتجاوز الحد المدعوم':
    'The compatible XML exceeds the supported limit',
  'XML داخل ملف Excel غير صالح؛ لم تُغيَّر البيانات':
    'The XML inside the Excel file is invalid; the data was not changed',
  'تعريفات DTD داخل Excel غير مدعومة':
    'DTD definitions inside Excel files are not supported',
  'مساحة أسماء XML في Excel غير مدعومة؛ يلزم ملف XLSX قياسي':
    'The XML namespace in the Excel file is not supported; a standard XLSX file is required',
  'تداخل XML داخل Excel يتجاوز الحد المدعوم':
    'XML nesting inside the Excel file exceeds the supported limit',
  'وسم بيانات Excel يستخدم مساحة أسماء غير صحيحة؛ لا يمكن الوثوق بقراءته':
    'An Excel data tag uses an incorrect namespace; its reading cannot be trusted',
  'بنية Excel متعارضة أو مكررة؛ لا يمكن إسقاط ورقة أو تغيير تفسير قيمة':
    'The Excel structure conflicts or is duplicated; a sheet cannot be dropped or a value’s interpretation changed',
  'نصوص الخلايا ناقصة في ملف Excel؛ لا يمكن قراءة الجدول دونها. احفظ الملف من جديد ثم ارفعه.':
    'The Excel file is missing the text of its cells, so the table cannot be read without it. Save the file again, then upload it.',
  'بنية جدول Excel غير صالحة؛ لا يمكن إسقاط بيانات خارج موضعها':
    'Invalid Excel table structure; data cannot be dropped outside its position',
  'جدول sheetData مكرر في ورقة Excel؛ لا يمكن اختيار جدول وإسقاط الآخر':
    'Duplicate sheetData table in an Excel sheet; one table cannot be chosen and the other dropped',
  'معرّف تنسيق Excel مكرر أو غير صالح؛ لا يمكن تغيير معنى الرقم أو التاريخ':
    'Duplicate or invalid Excel format ID; the meaning of a number or date cannot be changed',
  'معرّف أو اسم ورقة Excel مكرر أو غير صالح؛ لا يمكن إسقاط إحدى الأوراق':
    'Duplicate or invalid Excel sheet ID or name; one of the sheets cannot be dropped',
  'رابط جزء Excel مكرر أو غير صالح؛ لا يمكن اختيار مصدر ضمني':
    'Duplicate or invalid Excel part link; an implicit source cannot be chosen',
  'إحداثيات صف Excel غير صالحة أو تتجاوز حد الصفوف':
    'Excel row coordinates are invalid or exceed the row limit',
  'صف Excel مكرر داخل XML (${…})؛ لا يمكن إسقاط إحدى النسختين':
    'Duplicate Excel row inside the XML ({0}); one of the copies cannot be dropped',
  'موضع خلية Excel غير صالح؛ لا يمكن إسقاط الخلية':
    'Invalid Excel cell position; the cell cannot be dropped',
  'موضع خلية Excel غير محدد أو يتجاوز حد الأعمدة':
    'The Excel cell position is not specified or exceeds the column limit',
  'خلية Excel مكررة داخل XML (${…})؛ لا يمكن اختيار إحدى القيمتين':
    'Duplicate Excel cell inside the XML ({0}); one of the two values cannot be chosen',
  'موضع خلية Excel ${…} لا يطابق صف المصدر ${…}':
    'The position of Excel cell {0} does not match source row {1}',
  'نوع خلية Excel ${…} غير صالح؛ لا يمكن تحويله إلى رقم افتراضي':
    'The type of Excel cell {0} is invalid; it cannot be converted to a default number',
  'خلية Excel ${…} تحتوي بنية نص/قيمة متعارضة':
    'Excel cell {0} contains a conflicting text/value structure',
  'خلية Excel ${…} تحتوي أكثر من صيغة أو بنية متعارضة':
    'Excel cell {0} contains more than one formula or a conflicting structure',
  'خلية Excel ${…} تحتوي أكثر من قيمة XML':
    'Excel cell {0} contains more than one XML value',
  'فهرس نص Excel غير صالح في ${…}؛ لم يُقبل جزء منه كمعرف':
    'Invalid Excel text index in {0}; no part of it was accepted as an identifier',
  'قيمة رقمية غير صالحة في XML للخلية ${…}؛ لم يُقبل جزء منها كرقم':
    'Invalid numeric value in the XML for cell {0}; no part of it was accepted as a number',
  'جزء XML في Excel غير مكتمل': 'An XML part in the Excel file is incomplete',
  'رابط ورقة Excel ناقص أو غير مدعوم؛ لا يمكن إسقاط الورقة':
    'An Excel sheet link is missing or unsupported; the sheet cannot be dropped',
  'رابط ورقة Excel خارج المصنف':
    'An Excel sheet link points outside the workbook',
  'رابط ورقة Excel مكرر؛ لا يمكن إعادة تسمية المصدر أو إسقاط ورقة':
    'Duplicate Excel sheet link; the source cannot be renamed or a sheet dropped',
  'جزء ورقة Excel ناقص أو غير مدعوم؛ لا يمكن قبول مصنف جزئي':
    'An Excel sheet part is missing or unsupported; a partial workbook cannot be accepted',
  'لم تُقرأ جميع أوراق Excel بأسمائها وترتيبها الأصلي؛ لا يمكن قبول مصنف جزئي':
    'Not all Excel worksheets were read with their original names and order; a partial workbook cannot be accepted',
  'رابط ورقة Excel خارجي أو نمطه غير صالح؛ لا يمكن اعتباره جزءًا داخليًا':
    'The Excel worksheet relationship is external or has an invalid mode; it cannot be treated as an internal part',
  // zip.ts
  'فهرس XLSX تالف أو أرشيف غير مدعوم':
    'Corrupt XLSX index or unsupported archive',
  'محتوى XLSX الفعلي يتجاوز حجم الفك المسموح أو الحجم المعلن':
    'The actual XLSX content exceeds the allowed decompressed size or the declared size',
};
