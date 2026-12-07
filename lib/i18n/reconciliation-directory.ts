export type ReconciliationDomain =
  | 'supplier'
  | 'clearing'
  | 'ar'
  | 'gl-tb'
  | 'allocation'
  | 'bank'
  | 'tb-financial'
  | 'intercompany'
  | 'gateway'
  | 'stock'
  | 'assets'
  | 'payroll';

export const reconciliationDirectoryCopy = {
  ar: {
    eyebrow: 'مساحات العمل',
    title: 'اختر نوع التسوية',
    supplierTitle: 'تسوية الموردين',
    intro:
      'من أول مستند إلى ورقة العمل. مسارات مرتبة حول حساباتك، لتبدأ بما تريد مراجعته.',
    localNote: 'مصادرك ونتائجك تبقى على جهازك',
    limits: 'حدود التسوية',
    current: 'تعمل الآن على',
    switch: 'غيّر المسار',
    close: 'أغلق المسارات',
    groups: {
      relationships: [
        'الأطراف والأرصدة',
        'الموردون والعملاء والحسابات بين الشركات',
      ],
      money: ['النقدية والمدفوعات', 'حركات الحسابات وتسوية الدفعات وتخصيصها'],
      books: ['الدفاتر والقوائم', 'من تفاصيل الأستاذ إلى عرض الأرصدة'],
      operations: ['السجلات التشغيلية', 'المخزون والأصول والرواتب مع أدلتها'],
    },
    boundary:
      'المسارات متاحة ضمن عقود مصادر محددة. النتيجة لا تثبت أصالة المصدر أو اكتمال السجلات، والمساعد لا يمنح اعتمادًا ماليًا.',
    // Why the selector is closed, by its cause (UX-3): each fits the line
    // of a path's description, so the card keeps its height when it opens.
    waitingTools: 'نجهّز أدوات العمل قبل فتح المسار.',
    waitingWork: 'انتظر انتهاء العملية الحالية قبل فتح مسار.',
    supplier: [
      'قارن كشف المورد بسجلاتك، وراجع المطابقات والفروق ومصادرها.',
      'تساوي المبالغ وحده لا يثبت تطابق المستندات. تخصيص الدفعات الجزئية له مسار مستقل.',
    ],
    clearing: [
      'راجع حركات الحساب الواحد وفق مراجعها والقرارات الموثقة.',
      'وصول صافي الحساب إلى صفر لا يثبت اكتمال المقاصة.',
    ],
    ar: [
      'قارن سجل ذمم العملاء بكشف الشركة البائعة.',
      'لا يشمل هذا المسار تخصيص المقبوضات على الفواتير، ولا يعكس إشارات تسوية الموردين.',
    ],
    'gl-tb': [
      'قارن الأرصدة الافتتاحية والحركات والأرصدة الختامية بمكوناتها المدينة والدائنة.',
      'تُجرى المقارنة وفق الحساب والأبعاد والفترة وطبقة الترحيل والعملة المحددة، دون اختزال المكونات المدينة والدائنة في صافي واحد.',
    ],
    allocation: [
      'راجع القيمة الأصلية والمبلغ المتاح والمخصص والمتبقي.',
      'لا ينفذ تراصف تحويلات أو قيودًا محاسبية، ولا ينقل قرارات تسوية الموردين إلى هذا المسار.',
    ],
    bank: [
      'قارن كشف البنك بدفتر النقدية، وراجع الأرصدة وبنود التسوية.',
      'لا ينشئ تراصف بندًا موازنًا لتغطية الفرق، ولا يتحقق من أصالة كشف البنك.',
    ],
    'tb-financial': [
      'افحص اتساق ميزان المراجعة مع قائمة المركز المالي المقدمة.',
      'لا يمثل الفحص رأيًا في عدالة عرض القوائم المالية أو اكتمالها.',
    ],
    intercompany: [
      'قارن المعاملات المتبادلة وفق هوية كل طرف ونطاق المعاملة.',
      'تساوي إجمالي الطرفين وحده لا يكفي لاعتماد المعاملات.',
    ],
    gateway: [
      'راجع إجمالي دفعة بوابة الدفع وصافيها ورسومها وفق الأدلة المقدمة.',
      'لا يفترض تراصف رسومًا غير مثبتة، ولا يعتمد دفعة ناقصة.',
    ],
    stock: [
      'قارن سجل المخزون المرحّل بحساباته في دفتر الأستاذ.',
      'لا يحسب تراصف تكلفة المخزون أو يطبق طريقة الوارد أولًا صادر أولًا، ولا يثبت ملكية المخزون.',
    ],
    assets: [
      'قارن مكونات الأصول الثابتة المرحلة بحساباتها في دفتر الأستاذ.',
      'لا يحدد تراصف سياسة الإهلاك ولا يحسب الإهلاك بدلًا من المصدر.',
    ],
    payroll: [
      'قارن مسير الرواتب المرحّل ومكوناته بالأستاذ وأدلة الصرف البنكي.',
      'لا يحسب تراصف الضرائب أو ينفذ التحويلات البنكية أو يثبت استلام الموظفين لرواتبهم.',
    ],
  },
  en: {
    eyebrow: 'Your workspaces',
    title: 'Choose a reconciliation type',
    supplierTitle: 'Supplier reconciliation',
    intro:
      'From the first document to the workpaper. Workflows organized around your accounts, so you can start with what matters.',
    localNote: 'Your sources and results stay on your device',
    limits: 'Reconciliation limits',
    current: 'Current workspace',
    switch: 'Change workflow',
    close: 'Close workflows',
    groups: {
      relationships: [
        'Parties & balances',
        'Suppliers, customers and intercompany accounts',
      ],
      money: [
        'Cash & payments',
        'Account movements, settlement and allocation',
      ],
      books: ['Books & statements', 'From ledger detail to reported balances'],
      operations: [
        'Operating records',
        'Inventory, assets and payroll with their evidence',
      ],
    },
    boundary:
      'Workflows support specific source contracts. Results do not prove source authenticity or record completeness, and the assistant grants no financial approval.',
    waitingTools: 'Preparing the work tools before a workflow opens.',
    waitingWork:
      'Wait for the current operation to finish before opening a workflow.',
    supplier: [
      'Compare the supplier statement with your records, and review the matches, differences and their sources.',
      'Equal amounts alone do not prove that documents match. Partial payment allocation has its own workflow.',
    ],
    clearing: [
      'Review one account’s movements by their references and documented decisions.',
      'An account net of zero does not prove that clearing is complete.',
    ],
    ar: [
      'Compare the customer receivables ledger with the selling company’s statement.',
      'This workflow does not allocate receipts to invoices, and does not reverse the signs of supplier reconciliation.',
    ],
    'gl-tb': [
      'Compare opening balances, movements and closing balances by their debit and credit components.',
      'The comparison follows the specified account, dimensions, period, posting layer and currency, without reducing the debit and credit components to one net figure.',
    ],
    allocation: [
      'Review the original value, the available amount, the allocated amount and the remainder.',
      'Tarasuf does not execute transfers or accounting entries, and does not carry supplier reconciliation decisions into this workflow.',
    ],
    bank: [
      'Compare the bank statement with the cashbook, and review the balances and reconciling items.',
      'Tarasuf does not create a balancing item to cover a difference, and does not verify the authenticity of the bank statement.',
    ],
    'tb-financial': [
      'Check that the trial balance is consistent with the supplied statement of financial position.',
      'The check is not an opinion on the fairness or completeness of the financial statements.',
    ],
    intercompany: [
      'Compare reciprocal transactions by each party’s identity and the transaction scope.',
      'Equal totals on both sides are not enough to approve the transactions.',
    ],
    gateway: [
      'Review a payment gateway batch’s gross, net and fees against the supplied evidence.',
      'Tarasuf does not assume fees that are not evidenced, and does not approve an incomplete batch.',
    ],
    stock: [
      'Compare the posted inventory register with its accounts in the general ledger.',
      'Tarasuf does not calculate inventory cost or apply first-in, first-out, and does not prove ownership of inventory.',
    ],
    assets: [
      'Compare posted fixed-asset components with their accounts in the general ledger.',
      'Tarasuf does not set a depreciation policy or calculate depreciation in place of the source.',
    ],
    payroll: [
      'Compare the posted payroll register and its components with the general ledger and bank payout evidence.',
      'Tarasuf does not calculate taxes, execute bank transfers, or prove that employees received their pay.',
    ],
  },
};
