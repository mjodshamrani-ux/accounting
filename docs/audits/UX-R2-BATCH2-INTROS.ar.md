# R2، الدفعة 2، الدفعة الفرعية 1: جرد المقدمات للمراجعة التحريرية

**الحالة:** جرد مُعد لمراجعة صاحب المشروع. طُبق منه ما في [الدفعة 2A](UX-R2-BATCH2A.ar.md) و[الدفعة 2B](UX-R2-BATCH2B.ar.md)، والتصرف النهائي في كل صف في ملف الجرد (عمودا `disposition` و`b2b_note`). لم أكتب نصًا عربيًا بديلًا، ولم يُنفذ شيء من الدفعة 2، ولم يبدأ R3. النصوص كما هي في الشيفرة على فرع `claude/ux-r2-batch1` بعد إغلاق الدفعة 1.

## ما يشمله

الصفوف الستة والتسعون من [جرد الدفعة 2](ux-r2/batch2-review.csv): مقدمات أقسام المراجعة (H) 47، ومقدمات المساحات (C) 49. ومع كل مقدمة ما يلزم لقراءتها: العنوان، والتفصيل الداعم، والحدود الإلزامية التي تُعرض معها، وحد المساحة في الدليل، وأدوار المصادر، ومتى تظهر. هذه الصفوف المرافقة للسياق فقط، وعليها علامة «related» في الملف مع فئتها ودفعتها. المجموع 191 صفًا في [batch2-intros.csv](ux-r2/batch2-intros.csv)، وفيه عمود `owner_ar` فارغ لنص صاحب المشروع.

المعرفات ثابتة (CP-…) كما في جرد الاكتشاف، والعربية والإنجليزية بنصهما الحالي. «متى تظهر» مأخوذ من موضع التركيب في الشيفرة، ولم يُشغَّل كل شرط في متصفح لهذا الجرد؛ والمقدمات الأساسية للمساحات تُرى في كل فتح للمساحة، وقد تحقق ذلك فحص الدخول الموحد.

## أدوار الصفوف الستة والتسعين

| الدور | العدد |
|---|---|
| المقدمة الأساسية | 19 |
| مقدمة مشروطة | 17 |
| تعليمة مساعدة (زر) | 13 |
| تفصيل داعم (في «تفاصيل النطاق») | 11 |
| عنوان القسم | 9 |
| حد إلزامي للقسم | 9 |
| ليست مقدمة (تسمية حقل أو دور أو بطاقة) | 7 |
| عبارة النتيجة (بعد الفحص) | 6 |
| المقدمة الأساسية لخطوة | 4 |
| عنوان (صيغة ثانية) | 1 |

- **المقدمة الأساسية:** السطر الذي يُقرأ أولًا ويُرى دون فتح شيء. في المساحات هو `intro` في `WorkspaceIntro` (سطران عند 390 بكسل، UX-5)، وفي الموردين سطر كل خطوة من الخطوات الأربع.
- **التفصيل الداعم:** `introDetail`، داخل «تفاصيل النطاق» المطوية، ومعه الحدود الإلزامية للمساحة.
- **التعليمات المساعدة:** أزرار الفحص والتشغيل في الأقسام؛ ليست مقدمة وإن صُنفت معها.
- **المعلومات المكررة:** عبارات من أربع كلمات تتكرر في ثلاث مساحات أو أكثر، تُعلَّم آليًا في عمود الملاحظات. التكرار وحده لا يعني خطأ؛ هو موضع قرار واحد بدل قرارات متفرقة.

## ما لاحظته (للقرار، دون نص بديل)

1. **مقدمات الأقسام التسعة طويلة وتبدأ بمعرّف هندسي.** طولها بين 38 و76 كلمة، وكلها تبدأ باسم العائلة أو المراجعة المقترحة (مثل `clearing-groups-1`) ثم تشرح القراءة والقيود في الفقرة نفسها. أي أن المقدمة الأساسية والتفصيل الداعم في نص واحد؛ والفصل بينهما يحتاج نص صاحب المشروع.
2. **حدود الأقسام بصيغتين متكررتين:** «للقراءة والمراجعة فقط. لا قرار هنا، و… أعلاه قراراتها وجلستها وExcel» في ثلاثة أقسام، و«للمراجعة فقط. لا قرار/قرارات ولا جلسة ولا Excel لهذه العائلة بعد» في خمسة. هي حدود إلزامية تبقى؛ والسؤال صياغة واحدة لها أم صياغات بحسب القسم.
3. **مقدمات المساحات الإحدى عشرة قصيرة** (32 إلى 77 حرفًا)، والتفصيل الداعم أطول من المقدمة في ست منها: الذمم والبنك والبوابة والأستاذ والميزان والأصول والرواتب. وفي الأستاذ والميزان والمركز المالي وبين المنشآت يكرر الحد عبارة «أصالة المصدر أو اكتمال…».
4. **صيغ الملفات في `family`** للمخزون والأصول والرواتب تكرر قائمة العملات «SAR / JPY / KWD».
5. **سبعة صفوف ليست مقدمات:** «الوصف» و«البيان» تسميات حقول أو أدوار، ووصفا بطاقتي الرفع في الموردين. صُنفت مقدمات من اسم المفتاح في الاكتشاف؛ تبقى في الجرد بعلامة، ولم تُحذف.
6. **المقدمات المشروطة السبع عشرة** تظهر في ظرف محدد (وضع الكشف المطبوع في البنك، أو رفض صف العناوين، أو مساعد الصور التجريبي، أو خطوات الموردين). أولويتها بعد المقدمات الأساسية، لأن قلة من القراء يرونها.

## الجرد بالمجموعات

### مقدمة مساحة: supplier (`W-supplier`)

**المكون:** `app/page.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Each step shows its own line above the step: upload (0), review data (1), compare and review (2), export (3).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-8D4BBF62 | المقدمة الأساسية لخطوة | نعم | `*.app.shell.stepIntro.0` | أضف كشف المورد وتقرير حساباتك لمقارنة الحركات ومراجعة الفروق. | Add the supplier statement and your AP report to compare transactions and review the differences. | 9 |   |
| CP-91C4EA5E | المقدمة الأساسية لخطوة | نعم | `*.app.shell.stepIntro.1` | راجع البيانات المستخرجة من الملفين وأكمل ما يحتاج تأكيدك. | Review the data extracted from both files and complete anything that needs your confirmation. | 9 |   |
| CP-C7B0B8CF | المقدمة الأساسية لخطوة | نعم | `*.app.shell.stepIntro.2` | راجع الحركات ومصادرها وتأكد من سبب كل مطابقة. | Review the transactions and their sources, and check the reason for each match. | 8 |   |
| CP-420854BD | المقدمة الأساسية لخطوة | نعم | `*.app.shell.stepIntro.3` | نزّل ملف Excel يجمع النتائج ومصادرها وملاحظات المراجعة. | Download an Excel file with the results, their sources, and the review notes. | 8 |   |
| CP-4D441623 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.supplier.1` | تساوي المبالغ وحده لا يثبت تطابق المستندات. تخصيص الدفعات الجزئية له مسار مستقل. | Equal amounts alone do not prove that documents match. Partial payment allocation has its own workflow. | 13 |   |
| CP-3F21521B | دور مصدر | سياق | `*.app.sides.0` | كشف المورد | Supplier statement | 2 |   |
| CP-44516674 | دور مصدر | سياق | `*.app.sides.1` | تقرير الحسابات الدائنة | Accounts payable report | 3 |   |

### مقدمة مساحة: ar (`W-ar`)

**المكون:** `components/ar-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-E5546BB8 | عنوان (الدفعة 1، للمرجع) | سياق | `*.arDocuments.title` | تسوية العملاء | Customer reconciliation | 2 |   |
| CP-0E81E046 | المقدمة الأساسية | نعم | `*.arDocuments.intro` | قارن سجل ذمم العملاء بكشف العميل الصادر عن الشركة نفسها. | Compare a company AR ledger with its company-issued customer statement. | 10 |   |
| CP-6ADFDEFE | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.arDocuments.introDetail` | تُقرأ المقارنة من منظور ذمة البائع. تبقى الملفات محلية؛ لا تنشأ قيود أو تخصيصات دفعات. | The comparison takes the seller receivable perspective. Files stay local; no postings or payment allocations are created. | 15 | over slot budget |
| CP-01A851B8 | حد إلزامي يُعرض مع المقدمة | سياق | `*.arDocuments.limits` | مصدران أصليان؛ إما نطاق مكرر في الحركات أو رأس نطاق واحد وتفاصيل مرتبطة به صراحة. تقارن الحركات الأصلية الموقعة لا الأرصدة المفتوحة. الفاتورة موجبة والقبض والإشعار الدائن سالبان. التاريخ مثل 2026-09-15 والمبلغ عشري دون فواصل آلاف. كيان ودفتر وعميل وحساب وعملة وفترة واحدة. كشف دفاتر المشتري خارج هذه السياسة. تشترط عائلة المصدر الأولى عنوان دور واحدًا لكل حقل معروض؛ الفاتورة المرتبطة أو المرجع العام ليسا رقم المستند الأصلي. | Two CSV/XLSX tables with a header in the first row. Compare original signed movements, not open balances. Invoice is positive; receipt and credit note are negative. ISO dates and plain decimals without thousands separators. One entity, ledger, customer, account, currency and period. Buyer-side AP statements are outside this policy. This first source family requires one matching role header for each field shown below; a related invoice or generic reference is not an own document number. | 68 | long (67 AR words) |
| CP-5D9C09A7 | حد إلزامي يُعرض مع المقدمة | سياق | `*.arDocuments.pdfLimits` | يمكن أن يكون كشف العميل ملف PDF الذي تطبعه الشركة، نصًا يُقرأ قسمًا قسمًا. يُقارن القسم الذي يساوي رأسه النطاق المؤكد وحده، وتبقى أقسام العملاء الآخرين في الجرد. أي خطأ في أي موضع من الكشف يوقف كل مطابقة آلية. | The customer statement may instead be the PDF the company prints: a text PDF read section by section. Only the section whose header equals the confirmed scope is compared; sections of other customers stay in the inventory. Any error anywhere in the statement holds every automatic match. | 39 | long (38 AR words) |
| CP-180B083F | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.ar.1` | لا يشمل هذا المسار تخصيص المقبوضات على الفواتير، ولا يعكس إشارات تسوية الموردين. | This workflow does not allocate receipts to invoices, and does not reverse the signs of supplier reconciliation. | 13 |   |
| CP-03461165 | دور مصدر | سياق | `*.arDocuments.sides.0` | سجل ذمم العملاء | Company AR ledger | 3 |   |
| CP-18C90D1B | دور مصدر | سياق | `*.arDocuments.sides.1` | كشف العميل الصادر عن الشركة | Company-issued customer statement | 5 |   |

### مقدمة مساحة: intercompany (`W-intercompany`)

**المكون:** `components/intercompany-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-34C6000A | عنوان (الدفعة 1، للمرجع) | سياق | `intercompanyCopy.*.title` | المعاملات بين المنشآت | Intercompany transactions | 3 |   |
| CP-FF01E65A | المقدمة الأساسية | نعم | `intercompanyCopy.*.intro` | قارن دفترَي منشأتين منفصلتين بمعرفات معاملات متبادلة وأدلة علاقة مستقلة. | Compare two separate entities by reciprocal IDs and independent relationship evidence. | 10 |   |
| CP-65BD777C | تفصيل داعم (في «تفاصيل النطاق») | نعم | `intercompanyCopy.*.introDetail` | راجع كل معاملة مورّدة، بما فيها المبالغ الصفرية. | Review every supplied transaction, including zero amounts. | 8 |   |
| CP-73AC5F6D | حد إلزامي يُعرض مع المقدمة | سياق | `intercompanyCopy.*.claim` | النتيجة اتساق ضمن الأدلة المورّدة والمؤكدة فقط؛ لا ترحيل قيود ولا حذف ولا توحيد ولا رأي في أصالة المصدر أو اكتمال ERP. | Consistency within supplied confirmed evidence only. No posting, elimination, consolidation, source authenticity or ERP completeness opinion. | 22 | Repeats wording found in 3+ workspaces: «أصالة المصدر أو اكتمال» |
| CP-3A2BA0A6 | حد إلزامي يُعرض مع المقدمة | سياق | `intercompanyCopy.*.family` | أربعة أصول CSV/XLSX، جدول واحد لكل أصل، حساب وأبعاد كاملة لكل منشأة، وعملة وظيفية مشتركة دون تحويل. يتطلب XLSX نمط العرض البسيط المعلن ومنزلتين عشريتين. | Four CSV/XLSX originals, one table per original, one account and complete dimensions per entity, the same functional currency, no conversion. Native XLSX uses the declared simple display profile and two decimal places. | 25 |   |
| CP-92271DD5 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.intercompany.1` | تساوي إجمالي الطرفين وحده لا يكفي لاعتماد المعاملات. | Equal totals on both sides are not enough to approve the transactions. | 8 |   |
| CP-4BF8945C | دور مصدر | سياق | `intercompanyCopy.*.roles.0` | دفتر المنشأة اليسرى | Left entity ledger | 3 |   |
| CP-28175DEE | دور مصدر | سياق | `intercompanyCopy.*.roles.1` | دفتر المنشأة اليمنى | Right entity ledger | 3 |   |
| CP-A0FDD149 | دور مصدر | سياق | `intercompanyCopy.*.roles.2` | أدلة العلاقة المستقلة | Independent relationship evidence | 3 |   |
| CP-8443A3DF | دور مصدر | سياق | `intercompanyCopy.*.roles.3` | أدلة التوقيت المستقلة | Independent timing evidence | 3 |   |

### مقدمة مساحة: bank (`W-bank`)

**المكون:** `components/bank-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-AA66ED2E | عنوان (الدفعة 1، للمرجع) | سياق | `*.bank.title` | التسوية البنكية | Bank reconciliation | 2 |   |
| CP-F99D498C | المقدمة الأساسية | نعم | `*.bank.intro` | قارن حساب بنك واحدًا بعملة وفترة واحدة مع دفتر نقدية مالك الحساب. | Compare one bank account in one currency and period with the owner’s cashbook. | 12 |   |
| CP-9C6522E8 | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.bank.introDetail` | يلزم دليل هوية المصدر والأدوار المالية الصريحة، وتبقى الملفات محلية. | Local source identities and explicit financial roles are required. | 10 |   |
| CP-9468450E | حد إلزامي يُعرض مع المقدمة | سياق | `*.bank.limits` | CSV أو XLSX بمبلغ واتجاه صريحين أو بعمودي السحب والإيداع، وأسماء الأدوار الإنجليزية المحددة. الدخول والخروج بمنظور نقد الشركة على الطرفين؛ البنك مقيد والنقدية مرحلة وفق المصدر. لا رسوم أو نسبة ضريبة مفترضة ولا صرف أو عكس جزئي أو جزء من هوية تسوية المصدر. | CSV/XLSX with an amount and explicit direction, or withdrawal and deposit columns, and the specified English role headers. Inflow and outflow use the company’s cash perspective on both sides. Bank rows are booked; cashbook rows are posted. No inferred fees or tax rates, currency conversion, partial reversal or subset of a source settlement. | 44 | long (42 AR words) |
| CP-3FBA49CC | حد إلزامي يُعرض مع المقدمة | سياق | `*.bank.claim` | هذه مقارنة حركات فقط. الافتتاح والختام وجسر الأرصدة وأصالة المصدر واكتمال الفترة أدلة منفصلة. مطابقة الحركة تبقي بند تاريخ القيمة خارج الفترة ظاهرًا. | This compares movements only. Opening and closing balances, a balance bridge, source authenticity and period completeness remain separate. Matching a movement keeps its outside-period value-date item. | 23 |   |
| CP-F08DE850 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.bank.1` | لا ينشئ تراصف بندًا موازنًا لتغطية الفرق، ولا يتحقق من أصالة كشف البنك. | Tarasuf does not create a balancing item to cover a difference, and does not verify the authenticity of the bank statement. | 13 |   |
| CP-C0978CC0 | دور مصدر | سياق | `*.bank.sides.0` | كشف البنك | Bank statement | 2 |   |
| CP-6A9A794B | دور مصدر | سياق | `*.bank.sides.1` | دفتر النقدية | Cashbook | 2 |   |

### مقدمة مساحة: gateway (`W-gateway`)

**المكون:** `components/payment-gateway-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-49BBE31C | عنوان (الدفعة 1، للمرجع) | سياق | `gatewayCopy.*.title` | تسوية بوابات الدفع | Payment gateway reconciliation | 3 |   |
| CP-CBD190DC | المقدمة الأساسية | نعم | `gatewayCopy.*.intro` | راجع دفعة تسوية واحدة من المبيعات والمرتجعات إلى الإيداع في البنك. | Review one settlement batch from sales and refunds to its bank credit. | 11 |   |
| CP-A3777F7A | تفصيل داعم (في «تفاصيل النطاق») | نعم | `gatewayCopy.*.introDetail` | تُقرأ معها تفاصيل رسوم مستقلة وملخص البوابة، وتبقى جميع السجلات الأصلية ظاهرة. | Independent fee detail and the gateway summary are read with it; every original record stays visible. | 12 |   |
| CP-1DA38F60 | حد إلزامي يُعرض مع المقدمة | سياق | `gatewayCopy.*.claim` | اتساق ضمن الأدلة المورّدة والمؤكدة فقط؛ لا قيد أو اعتراف بالإيراد أو إثبات مشروعية الرسم أو أصالة المصدر أو اكتماله. | Consistency within supplied confirmed evidence only. No posting, revenue recognition, fee legitimacy, source authenticity or completeness opinion. | 20 |   |
| CP-29695ADB | حد إلزامي يُعرض مع المقدمة | سياق | `gatewayCopy.*.family` | راجع الأصول الأربعة بعناوين الأدوار الدقيقة الموضحة في الأمثلة، واختر صيغة مبلغ المعاملات الموقّعة أو غير الموقّعة صراحة. جدول لكل أصل ودفعة واحدة وعملة وظيفية واحدة. يدعم CSV العملات SAR وJPY وKWD؛ يستخدم Excel المدعوم عملة SAR بمنزلتين عشريتين وخلايا بسيطة ظاهرة. الضرائب وعمليات الاعتراض على الدفع وتحويل العملات تحتاج نطاقًا مستقلًا. | Review four originals with the exact role headers shown in the examples. Choose the signed or unsigned transaction amount format explicitly. Each original contains one table, with one batch and one functional currency. CSV supports SAR, JPY and KWD; supported native XLSX uses SAR with two decimal places and plain visible cells. Taxes, chargebacks and currency conversion require a separate scope. | 52 | long (49 AR words) |
| CP-37BFD665 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.gateway.1` | لا يفترض تراصف رسومًا غير مثبتة، ولا يعتمد دفعة ناقصة. | Tarasuf does not assume fees that are not evidenced, and does not approve an incomplete batch. | 10 |   |
| CP-FEE8A3C0 | دور مصدر | سياق | `gatewayCopy.*.roles.0` | مبيعات ومرتجعات البوابة | Gateway sales and refunds | 3 |   |
| CP-55F28161 | دور مصدر | سياق | `gatewayCopy.*.roles.1` | أدلة الرسوم المستقلة | Independent fee evidence | 3 |   |
| CP-A0949B5E | دور مصدر | سياق | `gatewayCopy.*.roles.2` | ملخص تسوية البوابة | Gateway settlement summary | 3 |   |
| CP-6211B672 | دور مصدر | سياق | `gatewayCopy.*.roles.3` | أدلة الإيداع البنكي | Bank credit evidence | 3 |   |

### مقدمة مساحة: allocation (`W-allocation`)

**المكون:** `components/allocation-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-1B84BEAF | عنوان (الدفعة 1، للمرجع) | سياق | `*.allocation.paymentAllocation` | تخصيص الدفعات | Payment allocation | 2 |   |
| CP-8D42153D | المقدمة الأساسية | نعم | `*.allocation.intro` | وزع القيمة المتاحة على الفواتير بدليل أو قرار بشري. | Allocate available value to invoices with explicit evidence or human review. | 9 |   |
| CP-65570172 | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.allocation.introDetail` | المخصص + المتبقي = المتاح لكل طرف. | Allocated + remaining = available for each side. | 7 |   |
| CP-C6D2253A | حد إلزامي يُعرض مع المقدمة | سياق | `*.allocation.limits` | لقطة قبل التخصيص المقترح؛ لا تستخدم إشعارًا نُفذ بالفعل وخفض المتاح. لا ترحيل في نظامك المحاسبي. تغيير المصدر أو النطاق يمسح قرارات هذه الجلسة. | Use a snapshot before the proposed allocations; exclude advice already applied to these capacities. No accounting-system posting. Changing a source or scope clears this session’s decisions. | 24 |   |
| CP-EB88CC4A | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.allocation.1` | لا ينفذ تراصف تحويلات أو قيودًا محاسبية، ولا ينقل قرارات تسوية الموردين إلى هذا المسار. | Tarasuf does not execute transfers or accounting entries, and does not carry supplier reconciliation decisions into this workflow. | 15 |   |
| CP-74A49D8D | دور مصدر | سياق | `*.allocation.sides.0` | الدفعات المتاحة | Available payments | 2 |   |
| CP-AA1E251D | دور مصدر | سياق | `*.allocation.sides.1` | الفواتير المفتوحة | Open invoices | 2 |   |
| CP-64CAA809 | دور مصدر | سياق | `*.allocation.sides.2` | إشعار التخصيص المقترح | Proposed remittance | 3 |   |

### مقدمة مساحة: clearing (`W-clearing`)

**المكون:** `components/clearing-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3498EA50 | عنوان (الدفعة 1، للمرجع) | سياق | `*.clearing.title` | المقاصة داخل حساب واحد | Single-account clearing | 4 |   |
| CP-FFD25A26 | المقدمة الأساسية | نعم | `*.clearing.intro` | اربط الحركات المتعادلة بمرجع مقاصة صريح أو قرار مراجعة موثق. | Clear offsetting movements by an explicit clearing reference or a review decision. | 10 |   |
| CP-94F6217B | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.clearing.introDetail` | تبقى الملفات محلية؛ لا ينشئ النظام قيودًا. | Files stay local; no postings are created. | 7 |   |
| CP-2AB06BDE | حد إلزامي يُعرض مع المقدمة | سياق | `*.clearing.limits` | جدول حركات واحد CSV أو XLSX. تاريخ سنة-شهر-يوم مثل 2026-09-01 ومبالغ عشرية دون فواصل آلاف. رقم حركة فريد، وحساب وعملة لكل صف. هذه مقارنة حركات، ولا تثبت اكتمال فترة الحساب. | One CSV or XLSX movement table. ISO dates and plain decimal amounts without thousands separators. Unique posting IDs and an account and currency on every row. This checks movements; it does not prove period completeness. | 30 |   |
| CP-8BA58868 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.clearing.1` | وصول صافي الحساب إلى صفر لا يثبت اكتمال المقاصة. | An account net of zero does not prove that clearing is complete. | 9 |   |
| CP-4363EE0D | دور مصدر | سياق | `*.clearing.upload` | ملف حركات المقاصة | Clearing movements file | 3 |   |

### مقدمة مساحة: gl-tb (`W-gl-tb`)

**المكون:** `components/gl-tb-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-7043A2DA | عنوان (الدفعة 1، للمرجع) | سياق | `*.glTb.title` | الأستاذ وميزان المراجعة | GL and trial balance | 3 |   |
| CP-A18015FE | المقدمة الأساسية | نعم | `*.glTb.intro` | تحقق من حساب واحد ضمن نطاق معلن. | Verify one account in a declared scope. | 7 |   |
| CP-5CD8364B | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.glTb.introDetail` | يبقى الافتتاح ومدين ودائن الفترة والختام منفصلين في كل مصدر. الملفات محلية. | Opening balances, period debit and credit, and closing balances remain separate in each source. Files stay local. | 12 |   |
| CP-EB00F288 | حد إلزامي يُعرض مع المقدمة | سياق | `*.glTb.limits` | مصادر CSV/XLSX بعناوين الأدوار الإنجليزية الدقيقة. للأستاذ سجلات افتتاح وحركة وختام. اختر شكل الميزان: ستة أعمدة أرصدة، أو ثلاثة صفوف افتتاح وفترة وختام بمعرف لقطة واحد ومدين ودائن صريحين لكل صف. الرأس أول صف، والتواريخ سنة-شهر-يوم والمبالغ عشرية غير سالبة والصفر مكتوب صراحة. العملة وظيفية والقيود مرحّلة فقط. لا أعمدة مجهولة أو صافي بديل عن المدين والدائن أو رصيد مستعار من المصدر الآخر. | CSV/XLSX with exact English role headers. GL has opening, movement and closing records. Choose the TB layout: six balance columns, or three opening, period and closing rows with one snapshot ID and explicit debit and credit in each row. First row is the header. ISO dates, explicit nonnegative decimals, written zeros, functional currency and posted records only. No unknown columns, net-only amounts or balances borrowed from the other source. | 63 | long (64 AR words) |
| CP-4101444B | حد إلزامي يُعرض مع المقدمة | سياق | `*.glTb.claim` | يفحص اتساق التفاصيل مع ملخصها ضمن المصدرين. لا يثبت أصالة المصدر أو اكتمال الفترة أو عدالة عرض القوائم المالية. | This verifies internal consistency of the supplied details and summary. It does not establish source authenticity, period completeness or fair presentation of financial statements. | 19 | Repeats wording found in 3+ workspaces: «أصالة المصدر أو اكتمال» |
| CP-C2C17702 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.gl-tb.1` | تُجرى المقارنة وفق الحساب والأبعاد والفترة وطبقة الترحيل والعملة المحددة، دون اختزال المكونات المدينة والدائنة في صافي واحد. | The comparison follows the specified account, dimensions, period, posting layer and currency, without reducing the debit and credit components to one net figure. | 18 |   |
| CP-26C72676 | دور مصدر | سياق | `*.glTb.sides.0` | تفاصيل الأستاذ وأرصدته | GL detail and balances | 3 |   |
| CP-17D454B8 | دور مصدر | سياق | `*.glTb.sides.1` | مصدر ميزان المراجعة | Trial balance source | 3 |   |

### مقدمة مساحة: tb-financial (`W-tb-financial`)

**المكون:** `components/reconciliation-directory.tsx`, `components/tb-financial-workspace.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-D866699C | عنوان (الدفعة 1، للمرجع) | سياق | `*.financial.trialBalanceAndFinancialPosition` | ميزان المراجعة والمركز المالي | Trial balance and financial position | 4 |   |
| CP-14757333 | المقدمة الأساسية | سياق | `*.financial.reviewAccountsDimensionsMappingSignsPeriodAndCurrency` | راجع الحسابات والأبعاد والربط والإشارات والفترة والعملة في أربعة أصول مستقلة. | Review accounts, dimensions, mapping, signs, period and currency in four separate originals. | 11 |   |
| CP-FB08E43D | تفصيل داعم (في «تفاصيل النطاق») | نعم | `*.financial.introDetail` | تساوي الإجماليات وحده لا يثبت صحة التصنيف. | Equal totals alone do not prove classification. | 7 |   |
| CP-3B8D96EB | حد إلزامي يُعرض مع المقدمة | سياق | `*.financial.theResultIsConsistencyWithSuppliedPresentationEvidence` | النتيجة اتساق مع أدلة العرض المقدمة فقط؛ لا تثبت أصالة المصدر أو اكتمال الدفتر أو العرض العادل أو الامتثال للمعايير المحاسبية. | The result is consistency with supplied presentation evidence only; it does not establish source authenticity, ledger completeness, fair presentation or accounting standards compliance. | 21 | Repeats wording found in 3+ workspaces: «أصالة المصدر أو اكتمال» |
| CP-7DB09383 | حد إلزامي يُعرض مع المقدمة | سياق | `*.financial.currentFamilyWholePostClosingTrialBalanceOne` | العائلة الحالية: ميزان كامل بعد الإقفال، عملة وظيفية واحدة، ورقة واحدة لكل أصل، دون إعادة تصنيف. حد 8 ميجابايت للأصل و20 ألف صف إجمالًا. المبالغ الأصلية في Excel بتنسيق عشري ذي منزلتين فقط. | Current family: whole post-closing trial balance, one functional currency, one sheet per original, with no reclassification. Up to 8 MB per original and 20,000 rows total. Native Excel monetary cells require the two-decimal format. | 33 |   |
| CP-72EC16A4 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.tb-financial.1` | لا يمثل الفحص رأيًا في عدالة عرض القوائم المالية أو اكتمالها. | The check is not an opinion on the fairness or completeness of the financial statements. | 11 |   |
| CP-B088B183 | دور مصدر | سياق | `*.financial.roles.0` | ميزان المراجعة | Trial balance | 2 |   |
| CP-08558D39 | دور مصدر | سياق | `*.financial.roles.1` | الربط المقترح | Proposed mapping | 2 |   |
| CP-E10E08EF | دور مصدر | سياق | `*.financial.roles.2` | دليل العرض المستقل | Independent presentation evidence | 3 |   |
| CP-E187CBD8 | دور مصدر | سياق | `*.financial.roles.3` | قائمة المركز المالي | Financial position | 3 |   |

### مقدمة مساحة: stock (`W-stock`)

**المكون:** `components/inventory-register-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-13D7489E | عنوان (الدفعة 1، للمرجع) | سياق | `stockCopy.*.title` | تسوية المخزون | Inventory reconciliation | 2 |   |
| CP-4E3DA6C3 | المقدمة الأساسية | نعم | `stockCopy.*.intro` | قارن القيم المرحلة المقدمة لكل حساب وأبعاده الكاملة بربط مثبت. | Compare supplied posted carrying values by evidenced account and complete dimensions. | 10 |   |
| CP-804C9934 | تفصيل داعم (في «تفاصيل النطاق») | نعم | `stockCopy.*.introDetail` | تبقى الكميات منفصلة بحسب الصنف والوحدة والدقة. | Quantities stay separate by item, unit and precision. | 7 |   |
| CP-D1B2C743 | حد إلزامي يُعرض مع المقدمة | سياق | `stockCopy.*.claim` | لا يحسب هذا المسار تكلفة المخزون أو يجمع الكميات أو ينشئ قيودًا، ولا يثبت الوجود أو الملكية أو أصالة الأصل أو اكتمال نظام المنشأة. | This does not calculate inventory cost, aggregate quantities, post entries or establish existence, ownership, source authenticity or ERP completeness. | 24 |   |
| CP-2ED1393F | حد إلزامي يُعرض مع المقدمة | سياق | `stockCopy.*.family` | السجل بصيغة CSV أو Excel ضمن البنى المدعومة أو PDF نصي مع ثلاثة ملفات CSV للخريطة والسياسة والأستاذ. سجل Excel بورقة واحدة ومعرّفات أصناف نصية. SAR / JPY / KWD وتاريخ واحد و8 ميبيبايت لكل أصل و20 ألف صف بيانات إجمالًا. لا يشمل PDF المصوّر. | Use a supported CSV / Excel register layout or native-text PDF, with three CSV mapping, policy and GL sources. Excel uses one worksheet and literal item identities. SAR / JPY / KWD, one snapshot date; 8 MiB per original and 20,000 physical data rows in total. Scanned PDFs are not supported. | 45 | Repeats wording found in 3+ workspaces: «/ JPY / KWD» / «SAR / JPY /» |
| CP-7866FEB2 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.stock.1` | لا يحسب تراصف تكلفة المخزون أو يطبق طريقة الوارد أولًا صادر أولًا، ولا يثبت ملكية المخزون. | Tarasuf does not calculate inventory cost or apply first-in, first-out, and does not prove ownership of inventory. | 16 |   |
| CP-0B5F594F | دور مصدر | سياق | `stockCopy.*.roles.0` | سجل المخزون المرحل | Posted inventory register | 3 |   |
| CP-49472B7C | دور مصدر | سياق | `stockCopy.*.roles.1` | خريطة الصنف والأستاذ المقترحة | Proposed item / GL mapping | 4 |   |
| CP-44E53929 | دور مصدر | سياق | `stockCopy.*.roles.2` | دليل السياسة المستقل المقدم | Independent supplied policy evidence | 4 |   |
| CP-88B31558 | دور مصدر | سياق | `stockCopy.*.roles.3` | أرصدة مخزون الأستاذ المحددة | Selected inventory GL balances | 4 |   |

### مقدمة مساحة: assets (`W-assets`)

**المكون:** `components/fixed-assets-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-88749368 | عنوان (الدفعة 1، للمرجع) | سياق | `assetCopy.*.title` | تسوية الأصول الثابتة | Fixed asset reconciliation | 3 | over slot budget |
| CP-AA88A86C | المقدمة الأساسية | نعم | `assetCopy.*.intro` | قارن الكلفة والاستهلاك المتراكم والانخفاض والصافي المقدمة. | Compare supplied cost, accumulated depreciation, impairment and net. | 7 |   |
| CP-FEA301CE | تفصيل داعم (في «تفاصيل النطاق») | نعم | `assetCopy.*.introDetail` | يفحص كل مكون وحساب ودليله مستقلًا؛ لا يخفي تطابق الصافي فرق المكونات. | Each evidenced component/account is checked independently; matching net values cannot hide component differences. | 12 |   |
| CP-0DBBC838 | حد إلزامي يُعرض مع المقدمة | سياق | `assetCopy.*.claim` | هذا فحص اتساق المكونات المقدمة. لا يحتسب استهلاكًا أو عمرًا أو تقييمًا، ولا ينشئ قيودًا أو يثبت الوجود أو الملكية أو أصالة المصادر أو اكتمال نظام المنشأة. | This checks supplied component consistency. It does not calculate depreciation, useful life or valuation, create postings, establish existence or ownership, authenticate sources or certify ERP completeness. | 27 |   |
| CP-D7221012 | حد إلزامي يُعرض مع المقدمة | سياق | `assetCopy.*.family` | أربعة أصول CSV بفاصلة وUTF-8 وأعداد لاتينية عشرية. SAR / JPY / KWD بالعملة الوظيفية نفسها وتاريخ ميلادي واحد (0001–9999). 8 ميبيبايت لكل أصل و20ألف صف بيانات فيزيائي إجمالًا. | Four comma UTF-8 CSV originals; ASCII decimals. SAR / JPY / KWD in the same functional currency at one Gregorian date (0001–9999). 8 MiB per original, 20,000 physical data rows total. | 29 | engineering vocabulary; Repeats wording found in 3+ workspaces: «/ JPY / KWD» / «SAR / JPY /» |
| CP-6F7FCD59 | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.assets.1` | لا يحدد تراصف سياسة الإهلاك ولا يحسب الإهلاك بدلًا من المصدر. | Tarasuf does not set a depreciation policy or calculate depreciation in place of the source. | 11 |   |
| CP-4F66D8B8 | دور مصدر | سياق | `assetCopy.*.roles.0` | سجل مكونات الأصول المرحل | Posted asset component register | 4 |   |
| CP-E3405698 | دور مصدر | سياق | `assetCopy.*.roles.1` | خريطة مكونات الأصول والأستاذ المقترحة | Proposed asset component / GL mapping | 5 |   |
| CP-ED99BC41 | دور مصدر | سياق | `assetCopy.*.roles.2` | دليل سياسة الأصول المستقل المقدم | Independent supplied asset policy evidence | 5 |   |
| CP-38313DF6 | دور مصدر | سياق | `assetCopy.*.roles.3` | أرصدة مكونات الأصول في الأستاذ المحددة | Selected asset GL balances | 6 |   |

### مقدمة مساحة: payroll (`W-payroll`)

**المكون:** `components/payroll-workspace.tsx`, `components/reconciliation-directory.tsx`

**متى تظهر:** Shown when the workspace opens: the title and the primary introduction (two lines at 390 px, UX-5) are always visible; the supporting detail and the limitations are inside the collapsed disclosure «تفاصيل النطاق» / “Scope details” (WorkspaceIntro).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-6DF2106C | عنوان (الدفعة 1، للمرجع) | سياق | `payrollCopy.*.title` | تسوية الرواتب | Payroll reconciliation | 2 | over slot budget |
| CP-2C9BD775 | المقدمة الأساسية | نعم | `payrollCopy.*.intro` | افحص الإجمالي والخصومات ومساهمة صاحب العمل والصافي المقدمة. | Check supplied gross, deductions, employer contributions and net. | 8 |   |
| CP-09C56470 | تفصيل داعم (في «تفاصيل النطاق») | نعم | `payrollCopy.*.introDetail` | تقارن سبعة مكونات للمصروف والالتزامات والصرف مستقلة؛ لا يخفي تصفير الالتزام خطأ مرحلتي الإثبات والصرف. | Seven expense, liability and disbursement components are compared separately; clearing a liability to zero cannot hide two wrong phases. | 15 | over slot budget |
| CP-1C997434 | حد إلزامي يُعرض مع المقدمة | سياق | `payrollCopy.*.claim` | هذا فحص أدلة الرواتب المقدمة. لا يحتسب ضريبة أو اشتراكًا ولا ينشئ قيدًا أو تحويلًا ولا يوثق المستفيدين أو يثبت قبض كل موظف أو يشهد باكتمال الرواتب. | This checks supplied payroll evidence. It does not calculate tax or contributions, create postings or payments, authenticate beneficiaries, prove each employee was paid or certify payroll completeness. | 27 |   |
| CP-B0AE8AD6 | حد إلزامي يُعرض مع المقدمة | سياق | `payrollCopy.*.family` | خمسة أصول CSV بفاصلة وUTF-8. SAR / JPY / KWD بالعملة الوظيفية نفسها، وفترة مغلقة ويوم قيد وصرف ميلادي صريح (0001–9999). 8 ميبيبايت لكل أصل و32 إجمالًا و20ألف صف بيانات فيزيائي. في مرحلة إثبات الرواتب، يساوي مرجع قيد الأستاذ معرف المسير، ويوافق تاريخه يوم قيد الرواتب. في مرحلة الصرف، يساوي المرجع مرجع دفعة الصرف، ويوافق التاريخ يوم الصرف. يلزم صرف بنكي مرحل واحد موجب. المسير بصافي صفري وتجزئة الصرف غير مدعومين؛ تبقى الخصومات أو المساهمات الفردية الصفرية داخل مسير مدفوع مدعومة. | Five comma UTF-8 CSV originals. SAR / JPY / KWD in the same functional currency; explicit closed period, posting and payment dates (0001–9999). 8 MiB each, 32 MiB combined and 20,000 physical data rows total. For the payroll phase, GL Posting reference equals Payroll run and Entry date equals Payroll posting date. For disbursement, they equal Payout reference and Payment date. One strictly positive posted bank outflow is required. Zero-net runs and split payouts are unsupported; individual zero deductions or contributions within a paid run remain supported. | 81 | engineering vocabulary;long (74 AR words); Repeats wording found in 3+ workspaces: «/ JPY / KWD» / «SAR / JPY /» |
| CP-30E9930D | حد إلزامي في الدليل (الدفعة 1، للمرجع) | سياق | `reconciliationDirectoryCopy.*.payroll.1` | لا يحسب تراصف الضرائب أو ينفذ التحويلات البنكية أو يثبت استلام الموظفين لرواتبهم. | Tarasuf does not calculate taxes, execute bank transfers, or prove that employees received their pay. | 13 |   |
| CP-9C07D3F4 | دور مصدر | سياق | `payrollCopy.*.roles.0` | مسير الموظفين المرحل | Posted employee payroll register | 3 |   |
| CP-CD915E04 | دور مصدر | سياق | `payrollCopy.*.roles.1` | خريطة مكونات الموظفين والأستاذ المقترحة | Proposed employee component / GL mapping | 5 |   |
| CP-D22E6739 | دور مصدر | سياق | `payrollCopy.*.roles.2` | دليل سياسة الرواتب المستقل المقدم | Independent supplied payroll policy evidence | 5 |   |
| CP-7440D776 | دور مصدر | سياق | `payrollCopy.*.roles.3` | قيود الرواتب والصرف المرحلة المحددة | Selected posted payroll and disbursement GL entries | 5 |   |
| CP-EFCFC990 | دور مصدر | سياق | `payrollCopy.*.roles.4` | الصرف البنكي المرحل المستقل | Independent posted bank payout | 4 |   |

### قسم مراجعة: allocation (`S-allocation`)

**المكون:** `components/allocation-advice-panel.tsx`

**متى تظهر:** Shown after an allocation result exists (allocation-workspace.tsx: `{result && <AllocationAdvicePanel …/>}`), as an open section.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-CB69DFBA | عنوان القسم | نعم | `allocationAdviceCopy.*.title` | مراجعة أسطر الحوالة (ALL-1) | Remittance advice review (ALL-1) | 4 | engineering vocabulary |
| CP-9FECCF09 | المقدمة الأساسية | نعم | `allocationAdviceCopy.*.intro` | مراجعة مقترحة allocation-advice-review-1، بجانب التخصيص أعلاه لا بدلًا منه، بالملفات الثلاثة وقراءاتها ونطاقها وقراراتها أنفسها. لكل سطر حوالة: هل خصصه قرار، وهل يتجاوز وحده ما بقي في دفعته أو فاتورته، وهل تتجاوز الأسطر المفتوحة على دفعته أو فاتورته معًا ما بقي فيها ومع أي أسطر يتنافس، وما توائمه: الدفعة والفاتورة والمبلغ أنفسها برقم سطر آخر. | Proposed review allocation-advice-review-1, beside the allocation above and not instead of it. The same three files, readings, scope and decisions. For every advice line: whether a decision already allocated it, whether it alone exceeds what is left on its payment or its invoice, whether the open lines on its payment or invoice together exceed what is left there and which lines it competes with, and which lines are its twins: the same payment, invoice and amount under another line ID. | 55 | engineering vocabulary;long (55 AR words);over slot budget; Primary introduction of 55 words: carries detail beyond two lines at 390 px. |
| CP-DAFAFB93 | حد إلزامي للقسم | نعم | `allocationAdviceCopy.*.limits` | للمراجعة فقط. لا يُختار سطر ولا يُحذف ولا يُدمج، ولا يُتخذ هنا قرار؛ والتخصيص أعلاه يحتفظ بقراراته وجلسته وExcel. والسطر الذي يسع يُعتمد دون أن يأخذ ما نُصح به سطر مفتوح آخر. وخطأ مصدر في أي مكان يرفض المراجعة، كما يرفض التخصيص أعلاه كل قرار. | Review only. No line is chosen, dropped or merged, and no decision is taken here; the allocation above keeps its decisions, session and Excel. A line that fits can be approved without taking what another open line was advised to take. A source error anywhere refuses the review, as the allocation above refuses every decision. | 45 | long (45 AR words) |
| CP-0808E3B2 | تعليمة مساعدة (زر) | نعم | `allocationAdviceCopy.*.check` | راجع أسطر الحوالة | Review the advice lines | 3 |   |
| CP-43B403DA | عبارة النتيجة (بعد الفحص) | نعم | `allocationAdviceCopy.*.summary` | (lines, fits, review, allocated) => `${lines} سطر حوالة: ${fits} تسع، و${review} للمراجعة، و${allocated} مخصصة.` | (lines , fits , review , allocated ) => `${lines} advice lines: ${fits} fit, ${review} to review, ${allocated} already allocated.` | 14 | template |

### قسم مراجعة: assets (`S-assets`)

**المكون:** `components/fixed-assets-sections-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-CFAA8904 | عنوان القسم | نعم | `fixedAssetsSectionsCopy.*.title` | سجل الأصول بالأقسام (FA-1) | Asset register by section (FA-1) | 4 | engineering vocabulary |
| CP-2FAC3FAB | المقدمة الأساسية | نعم | `fixedAssetsSectionsCopy.*.intro` | عائلة مقترحة fixed-assets-sections-1، بجانب المطابقة أعلاه لا بدلًا منها. ثلاثة ملفات: سجل بأقسام، لكل قسم منشأته ودفتر أصوله وعملته وتاريخ «كما في» وموقعه وفئته، ثم صف أعمدته، ثم صف لكل مكون من مكونات كل أصل (التكلفة والاستهلاك والانخفاض والقيمة الدفترية)، ومجاميع اختيارية، ثم صف نهايته؛ وخريطة فئات تضع كل فئة ومكون على حساب في GL بين تاريخين؛ وأرصدة GL. ويُقارن كل حساب بالمكونات التي تضعها خريطة الفئات عليه. لا يُحسب استهلاك، ولا يُشتق مكون غائب. | Proposed family fixed-assets-sections-1, beside the reconciliation above and not instead of it. Three files: a register of sections, each with its entity, asset ledger, currency, as-of date, location and category, a column row and one row for each component of each asset (cost, depreciation, impairment, carrying), optional section totals and an end row; a category map placing each category and component on a GL account, valid between two dates; and the GL balances. Each account is compared with the components its category map places on it. No depreciation is computed and no missing component is derived. | 75 | engineering vocabulary;long (74 AR words);over slot budget; Primary introduction of 75 words: carries detail beyond two lines at 390 px. |
| CP-94358897 | حد إلزامي للقسم | نعم | `fixedAssetsSectionsCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللمطابقة أعلاه قراراتها وجلستها وExcel. ومتسق يعني متسقًا في هذا العقد المقترح على الملفات المعطاة، لا رأي مراجعة. وما لا يوضع يحجز كل حساب قد يصله، ولا يحجز غيره. | Review only. No decision is taken here, and the reconciliation above keeps its own decisions, session and Excel. Consistent means consistent under this proposed contract on the files given, not an audit opinion. What cannot be placed holds every account it could reach, and only those. | 35 | Repeats wording found in 3+ workspaces: «أعلاه قراراتها وجلستها وExcel.» / «فقط. لا قرار هنا،» / «للقراءة والمراجعة فقط. لا» |
| CP-3EA92345 | تعليمة مساعدة (زر) | نعم | `fixedAssetsSectionsCopy.*.check` | راجع السجل | Review the register | 2 |   |
| CP-75452B4A | عبارة النتيجة (بعد الفحص) | نعم | `fixedAssetsSectionsCopy.*.summary` | (accounts, consistent, difference, missing, held, sections, assets) => `${accounts} حسابًا: ${consistent} متسقة، و${difference} بفرق، و${missing} ناقصة، و${held} محجوزة. ${sections} قسمًا، و${assets} أصلًا.` | ( accounts , consistent , difference , missing , held , sections , assets , ) => `${accounts} accounts: ${consistent} consistent, ${difference} with a difference, ${missing} missing, ${held} held. ${sections} sections, ${assets} assets.` | 22 | template |
| CP-BD659A62 | دور مصدر (للقسم) | سياق | `fixedAssetsSectionsCopy.*.roles.0` | السجل بالأقسام | Register by section | 2 |   |
| CP-A1D20390 | دور مصدر (للقسم) | سياق | `fixedAssetsSectionsCopy.*.roles.1` | خريطة حسابات الفئات | Category account map | 3 |   |
| CP-F09EA235 | دور مصدر (للقسم) | سياق | `fixedAssetsSectionsCopy.*.roles.2` | أرصدة GL | GL balances | 2 |   |

### قسم مراجعة: clearing (`S-clearing`)

**المكون:** `components/clearing-groups-panel.tsx`

**متى تظهر:** Shown once a clearing file is chosen (clearing-workspace.tsx: `{file && <ClearingGroupsPanel …/>}`), as an open section.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-A38F8B5A | عنوان القسم | نعم | `clearingGroupsCopy.*.title` | مجموعات المقاصة (CLR-1) | Clearing groups (CLR-1) | 3 | engineering vocabulary |
| CP-CB46C9E6 | المقدمة الأساسية | نعم | `clearingGroupsCopy.*.intro` | عائلة مقترحة clearing-groups-1، بجانب المقاصة أعلاه لا بدلًا منها، بالملف والقراءة والنطاق أنفسها. المجموعة كل حركات مرجع المقاصة الواحد، لا جزء منها؛ والحركة بلا مرجع مجموعة وحدها. والسطر المعيب لا يوقف إلا المجموعات التي يمسها حين تثبت قراءته ما يمسه: مرجعه مقروء وليس مجموعًا، والسطر غير مخفي، بلا صيغة ولا خلية بعد آخر عنوان، وليس العناوين نفسها. وكل خلية في هذا السطر مرجع محتمل. والسطر المعيب الذي لا يُعزل يوقف كل مجموعة، كما تفعل المقاصة أعلاه. | Proposed family clearing-groups-1, beside the clearing above and not instead of it. The same file, reading and scope. A group is every movement of one clearing reference, never a part of it; a movement without a reference is a group of its own. A faulty line holds only the groups it can touch when its own reading proves what it can touch: the reference is readable and is not a total, the line is not hidden, has no formula, no cell past the last heading and is not the headings again. Every cell of such a line is a possible reference. A faulty line that cannot be isolated holds every group, as the clearing above does. | 76 | engineering vocabulary;long (76 AR words);over slot budget; Primary introduction of 76 words: carries detail beyond two lines at 390 px. |
| CP-BD344847 | حد إلزامي للقسم | نعم | `clearingGroupsCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللمقاصة أعلاه قراراتها وجلستها وExcel. يجوز أن يتكرر رقم القيد على أسطر مختلفة؛ والأسطر المتساوية في كل خلية مختارة توقف مجموعتها ولا يُحذف منها شيء. وتُصفّى تعني تُصفّى بمرجع مقاصة صريح في هذا العقد المقترح، لا رأي مراجعة. | Review only. No decision is taken here, and the clearing above keeps its own decisions, session and Excel. A posting number may repeat on different lines; lines equal in every selected cell hold their group and none is dropped. Cleared means cleared by an explicit clearing reference under this proposed contract, not an audit opinion. | 44 | long (44 AR words); Repeats wording found in 3+ workspaces: «أعلاه قراراتها وجلستها وExcel.» / «فقط. لا قرار هنا،» / «للقراءة والمراجعة فقط. لا» |
| CP-89B1D965 | تعليمة مساعدة (زر) | نعم | `clearingGroupsCopy.*.check` | اعرض مجموعات المقاصة | Show the clearing groups | 3 |   |
| CP-C0A10674 | عبارة النتيجة (بعد الفحص) | نعم | `clearingGroupsCopy.*.summary` | (groups, cleared, faulty, isolated) => `${groups} مجموعة: ${cleared} تُصفّى، و${groups - cleared} للمراجعة. ${faulty} سطرًا معيبًا، ${isolated} منها معزولة.` | ( groups , cleared , faulty , isolated , ) => `${groups} groups: ${cleared} cleared, ${groups - cleared} to review. ${faulty} faulty lines, ${isolated} of them isolated.` | 19 | template |

### قسم مراجعة: gateway (`S-gateway`)

**المكون:** `components/payment-gateway-batches-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3AB88703 | عنوان القسم | نعم | `paymentGatewayBatchesCopy.*.title` | دفعات البوابة وإيداعاتها (PG-1) | Gateway batches and deposits (PG-1) | 4 | engineering vocabulary |
| CP-13AC968D | المقدمة الأساسية | نعم | `paymentGatewayBatchesCopy.*.intro` | عائلة مقترحة payment-gateway-batches-1، بجانب تسوية الدفعة الواحدة أعلاه لا بدلًا منها. خمسة ملفات: معاملات البوابة وأدلة الرسوم، وكل صف يسمي دفعته؛ وصف تسوية لكل دفعة؛ وأسطر إيداع البوابة التي تقول أي دفعة يسددها كل إيداع وبكم؛ وإيداعات البنك، وكل منها يسمي إيداعه. الصف من الدفعة التي يسميها رقم الدفعة المكتوب فيه، ولا تُربط دفعة ولا إيداع بمبلغ ولا تاريخ. | Proposed family payment-gateway-batches-1, beside the single-batch reconciliation above and not instead of it. Five files: the gateway transactions and the fee evidence, each row naming its batch; one settlement row per batch; the gateway payout lines, saying which batch each payout pays and how much; and the bank credits, each naming its payout. A row belongs to the batch its Batch ID names. No batch, payout or credit is linked by amount or date. | 59 | engineering vocabulary;long (59 AR words);over slot budget; Primary introduction of 59 words: carries detail beyond two lines at 390 px. |
| CP-167AD40D | حد إلزامي للقسم | نعم | `paymentGatewayBatchesCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللدفعة أعلاه قراراتها وجلستها وExcel. ومتسقة تعني متسقة في هذا العقد المقترح على الملفات المعطاة، لا رأي مراجعة. وخطأ صف في أي ملف يرفض المراجعة كلها. | Review only. No decision is taken here, and the batch above keeps its own decisions, session and Excel. Consistent means consistent under this proposed contract on the files given, not an audit opinion. A row error in any file refuses the whole review. | 32 | Repeats wording found in 3+ workspaces: «أعلاه قراراتها وجلستها وExcel.» / «فقط. لا قرار هنا،» / «للقراءة والمراجعة فقط. لا» |
| CP-F3CA5BE5 | تعليمة مساعدة (زر) | نعم | `paymentGatewayBatchesCopy.*.check` | راجع الدفعات | Review the batches | 2 |   |
| CP-C62A5A84 | عبارة النتيجة (بعد الفحص) | نعم | `paymentGatewayBatchesCopy.*.summary` | (batches, consistent, transit, payouts, unlinked) => `${batches} دفعة: ${consistent} متسقة، و${transit} في الطريق، و${batches - consistent - transit} للمراجعة. ${payouts} إيداعًا. ${unlinked} إيداعًا بنكيًا لا يسميه سطر إيداع.` | ( batches , consistent , transit , payouts , unlinked , ) => `${batches} batches: ${consistent} consistent, ${transit} in transit, ${batches - consistent - transit} to review. ${payouts} payouts. ${unlinked} bank credits no payout line names.` | 28 | template |
| CP-F16D9CA5 | دور مصدر (للقسم) | سياق | `paymentGatewayBatchesCopy.*.roles.0` | معاملات البوابة | Gateway transactions | 2 |   |
| CP-F5281361 | دور مصدر (للقسم) | سياق | `paymentGatewayBatchesCopy.*.roles.1` | أدلة الرسوم | Fee evidence | 2 |   |
| CP-F653DC20 | دور مصدر (للقسم) | سياق | `paymentGatewayBatchesCopy.*.roles.2` | صفوف التسوية | Settlements | 2 |   |
| CP-A1241224 | دور مصدر (للقسم) | سياق | `paymentGatewayBatchesCopy.*.roles.3` | أسطر إيداع البوابة | Payout lines | 3 |   |
| CP-B271CBD3 | دور مصدر (للقسم) | سياق | `paymentGatewayBatchesCopy.*.roles.4` | إيداعات البنك | Bank credits | 2 |   |

### قسم مراجعة: gl-tb (`S-gl-tb`)

**المكون:** `components/gl-tb-sections-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-EFE4F5E8 | عنوان القسم | نعم | `glTbSectionsCopy.*.title` | عدة حسابات في تشغيل واحد: أقسام GL وصفحات الميزان | Several accounts in one run: GL sections and TB pages | 9 | over slot budget |
| CP-31793C09 | المقدمة الأساسية | نعم | `glTbSectionsCopy.*.intro` | عائلة مقترحة: gl-tb-sections-1. تقرير تفاصيل الأستاذ أقسامًا يعيد كل منها عناوين نطاقه، وميزان مراجعة صفحاتٍ فيها صفوف حسابات ومجاميع. كل حساب بأبعاده الكاملة، كما كُتبا، يُقرر وحده: المكونات الستة وجسر كل مصدر أولًا، ثم المقارنة. ولا تصفية بين الحسابات. | Proposed family gl-tb-sections-1. A GL detail report in sections, each restating its own scope labels, and a trial balance in pages of account and total rows. Each account and its complete dimensions, as written, is decided on its own: the six components and each source’s bridge first, then the comparison. No netting between accounts. | 39 | engineering vocabulary;long (38 AR words);over slot budget; Primary introduction of 39 words: carries detail beyond two lines at 390 px. |
| CP-6B95BEF6 | حد إلزامي للقسم | نعم | `glTbSectionsCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel لهذه العائلة بعد، وملفات CSV وحدها، ولا يُعتمد هنا شيء. | Review only. Decisions, sessions and Excel are not available for this family yet. CSV files only. Nothing is approved here. | 18 | Repeats wording found in 3+ workspaces: «Excel لهذه العائلة بعد،» / «جلسة ولا Excel لهذه» / «فقط. لا قرارات ولا» |
| CP-0D5C0308 | تعليمة مساعدة (زر) | نعم | `glTbSectionsCopy.*.check` | افحص كل حساب | Check every account | 3 |   |
| CP-A8D9D0D3 | تعليمة مساعدة (زر) | نعم | `glTbSectionsCopy.*.run` | مشكلات توقف كل الحسابات | Problems that hold every account | 4 |   |

### قسم مراجعة: intercompany (`S-intercompany`)

**المكون:** `components/intercompany-batch-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-19A464DE | عنوان القسم | نعم | `intercompanyBatchCopy.*.title` | عدة أزواج شركات في تشغيل واحد | Several entity pairs in one run | 6 |   |
| CP-0773B414 | المقدمة الأساسية | نعم | `intercompanyBatchCopy.*.intro` | عائلة مقترحة: intercompany-batch-1. يسمي تصريح الدفعات كل زوج من الشركات، ويحمل دفتر الشركة صفوفًا لعدة أطراف، وتربط أعضاء العلاقات الحركات داخل دفعة واحدة، واحدًا لمتعدد إن لزم. كل دفعة تُقرر وحدها، ولا تصفية بين العلاقات ولا بين الدفعات. | Proposed family intercompany-batch-1. A batch declaration names each entity pair; an entity ledger may hold rows for several counterparties; relation members link transactions inside one batch, one to many if needed. Each batch is decided on its own: no netting between relations or batches. | 38 | engineering vocabulary;long (37 AR words);over slot budget; Primary introduction of 38 words: carries detail beyond two lines at 390 px. |
| CP-3351FFBF | حد إلزامي للقسم | نعم | `intercompanyBatchCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel للدفعات بعد، وملفات CSV وحدها، ولا يُعتمد هنا شيء. | Review only. Decisions, sessions and Excel are not available for batches yet. CSV files only. Nothing is approved here. | 17 | Repeats wording found in 3+ workspaces: «فقط. لا قرارات ولا» / «قرارات ولا جلسة ولا» / «لا قرارات ولا جلسة» |
| CP-6593C711 | تعليمة مساعدة (زر) | نعم | `intercompanyBatchCopy.*.check` | افحص كل دفعة | Check every batch | 3 |   |
| CP-CCC2C835 | تعليمة مساعدة (زر) | نعم | `intercompanyBatchCopy.*.run` | مشكلات توقف كل الدفعات | Problems that hold every batch | 4 |   |

### قسم مراجعة: payroll (`S-payroll`)

**المكون:** `components/payroll-long-register-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-5A731938 | عنوان القسم | نعم | `payrollLongRegisterCopy.*.title` | مسير الرواتب الطويل (PAY-1) | Long payroll register (PAY-1) | 4 | engineering vocabulary |
| CP-F9D64361 | المقدمة الأساسية | نعم | `payrollLongRegisterCopy.*.intro` | العائلة المقترحة payroll-long-register-1. ملف CSV واحد من أقسام، يعيد كل منها نطاق المسير، وفيه سطر لكل موظف وأبعاده ومكون: استحقاق، أو استقطاع، أو مساهمة صاحب عمل، أو الصافي المطبوع؛ ثم مجاميع كل قسم ومجاميع التشغيل. كل موظف يُقرر وحده بمكوناته كلها: الصافي يجب أن يساوي الاستحقاق ناقص الاستقطاع، ومساهمة صاحب العمل لا تدخله. وكل مجموع مطبوع يُفحص بأسطره. | Proposed family payroll-long-register-1. One CSV of sections, each restating the run scope, with a line per employee, dimensions and component (earning, deduction, employer contribution or the printed net), each section’s totals and the run totals. Each employee is decided alone with every component: the net must equal earnings minus deductions, and the employer contribution never enters it. Every printed total is checked against its lines. | 58 | engineering vocabulary;long (56 AR words);over slot budget; Primary introduction of 58 words: carries detail beyond two lines at 390 px. |
| CP-E85324C9 | حد إلزامي للقسم | نعم | `payrollLongRegisterCopy.*.limits` | للمراجعة فقط. لا قرار ولا جلسة ولا Excel لهذه العائلة بعد، ولا تتصل بمقارنة GL ودليل الصرف أعلاه. CSV بترميز UTF-8 وحده. «متسق» معناه متسق مع هذا المسير بحسب العقد، لا إثبات دفع ولا قرار ولا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet, and it is not joined to the GL and bank payout comparison above. CSV in UTF-8 only. Consistent means consistent with this register under the contract, not a payment proof, a decision or an audit opinion. | 38 | engineering vocabulary; Repeats wording found in 3+ workspaces: «Excel لهذه العائلة بعد،» / «جلسة ولا Excel لهذه» / «ولا Excel لهذه العائلة» |
| CP-B13320DA | تعليمة مساعدة (زر) | نعم | `payrollLongRegisterCopy.*.check` | افحص المسير | Check the register | 2 |   |
| CP-A820A191 | عبارة النتيجة (بعد الفحص) | نعم | `payrollLongRegisterCopy.*.summary` | الموظفون بحسب الحالة | Employees by status | 3 |   |
| CP-8DB5EAD0 | تعليمة مساعدة (زر) | نعم | `payrollLongRegisterCopy.*.run` | ما يوقف كل الموظفين | What holds every employee | 4 |   |

### قسم مراجعة: stock (`S-stock`)

**المكون:** `components/inventory-movement-bridge-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-C8D17A00 | عنوان القسم | نعم | `inventoryMovementBridgeCopy.*.title` | جسور حركة المخزون (INV-2) | Movement bridges (INV-2) | 4 | engineering vocabulary |
| CP-7779118C | المقدمة الأساسية | نعم | `inventoryMovementBridgeCopy.*.intro` | العائلة المقترحة inventory-movement-bridge-1. سجل حركة بسطر لكل افتتاح وحركة وختام لكل صنف وأبعاده، وملخص GL لحسابات المخزون. كل صنف وأبعاده يُقرر وحده بالكمية والقيمة: الافتتاح المطبوع والحركة المقيدة في الفترة يجب أن تبلغ الختام المطبوع. والتحويل لا يثبت إلا بطرفيه ولا يكون استلامًا للكيان، والمردود يسمي أصله، والوحدات لا تُحوّل. وكل حساب GL يُقارن مكونًا مكونًا. | Proposed family inventory-movement-bridge-1. A movement register with a line per opening, movement and closing of each item and dimensions, and a GL summary of the inventory accounts. Each item and dimensions is decided alone in quantity and in value: the printed opening plus the movements posted in the period must equal the printed closing. A transfer is proven only by both its sides and is never a receipt of the entity; a return must name its origin; units are never converted. Each GL account is compared component by component. | 56 | engineering vocabulary;long (53 AR words);over slot budget; Primary introduction of 56 words: carries detail beyond two lines at 390 px. |
| CP-A5FA7C66 | حد إلزامي للقسم | نعم | `inventoryMovementBridgeCopy.*.limits` | للمراجعة فقط. لا قرار ولا جلسة ولا Excel لهذه العائلة بعد، ولا تتصل بمقارنة السجل المرحّل أعلاه. CSV بترميز UTF-8 وحده. لا يُستنتج تكلفة ولا تقييم ولا جرد ولا انخفاض، ولا يُغلق فرق من GL. «متسق» معناه متسق مع هذه الملفات بحسب العقد، لا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet, and it is not joined to the posted register comparison above. CSV in UTF-8 only. No costing, valuation, count or write-down is inferred, and a difference is never closed from the GL. Consistent means consistent with these files under the contract, not an audit opinion. | 46 | engineering vocabulary;long (42 AR words); Repeats wording found in 3+ workspaces: «Excel لهذه العائلة بعد،» / «جلسة ولا Excel لهذه» / «ولا Excel لهذه العائلة» |
| CP-A90BDC3A | تعليمة مساعدة (زر) | نعم | `inventoryMovementBridgeCopy.*.check` | افحص الجسور | Check the bridges | 2 |   |
| CP-62FD399C | عبارة النتيجة (بعد الفحص) | نعم | `inventoryMovementBridgeCopy.*.summary` | المراكز بحسب الحالة | Positions by status | 3 |   |
| CP-C304BA0B | تعليمة مساعدة (زر) | نعم | `inventoryMovementBridgeCopy.*.run` | ما يوقف كل المراكز أو الحسابات | What holds every position or account | 6 | over slot budget |
| CP-7A6CE203 | دور مصدر (للقسم) | سياق | `inventoryMovementBridgeCopy.*.roles.0` | جسور الحركة: سجل الحركة (CSV) | Movement bridges: movement register (CSV) | 5 |   |
| CP-4036DB5E | دور مصدر (للقسم) | سياق | `inventoryMovementBridgeCopy.*.roles.1` | جسور الحركة: ملخص GL (CSV) | Movement bridges: GL summary (CSV) | 5 |   |

### قسم مراجعة: tb-financial (`S-tb-financial`)

**المكون:** `components/tb-financial-hierarchy-panel.tsx`

**متى تظهر:** Always present at the end of the workspace as a collapsed disclosure; its own sources.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-6B82EAA6 | عنوان القسم | نعم | `tbFinancialHierarchyCopy.*.title` | قائمة المركز المالي الهرمية (FIN-1) | Hierarchical statement of financial position (FIN-1) | 5 | engineering vocabulary;over slot budget |
| CP-2CC651E4 | المقدمة الأساسية | نعم | `tbFinancialHierarchyCopy.*.intro` | عائلة مقترحة: tb-financial-hierarchy-1 على عقد FIN-1A. أربعة ملفات CSV: ميزان المراجعة، والخريطة المقترحة، ودليل العرض، وقائمة يسمّي كل صف فيها أباه (Node ID وParent ID وKind). مبلغ الأب ضابط على أبنائه المباشرين، لا مساهمة ثانية. وكل سطر طرفي يُحسب من حسابات الميزان المربوطة به بسياسة إشارة فئتها. | Proposed family tb-financial-hierarchy-1 on the FIN-1A contract. Four CSV files: the trial balance, the proposed mapping, the presentation evidence, and a statement whose every row names its parent (Node ID, Parent ID, Kind). A parent’s amount is a control over its own children, never a second contribution. Each leaf is computed from the TB accounts mapped to it, by the sign policy of its class. | 47 | engineering vocabulary;long (41 AR words);over slot budget; Primary introduction of 47 words: carries detail beyond two lines at 390 px. |
| CP-04192366 | حد إلزامي للقسم | نعم | `tbFinancialHierarchyCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel لهذه العائلة بعد. CSV بترميز UTF-8، وعملات بمنزلتين وحدها. «مؤهلة» تعني اتساقًا مع الأدلة المقدمة وفق العقد، لا قرارًا ولا اكتمالًا ولا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet. CSV in UTF-8, two-decimal currencies only. Eligible means consistent with the supplied evidence under the contract, not a decision, completeness or an audit opinion. | 32 | engineering vocabulary; Repeats wording found in 3+ workspaces: «جلسة ولا Excel لهذه» / «فقط. لا قرارات ولا» / «قرارات ولا جلسة ولا» |
| CP-6E4185BB | تعليمة مساعدة (زر) | نعم | `tbFinancialHierarchyCopy.*.check` | افحص القائمة | Check the statement | 2 |   |
| CP-AEADA3F0 | عنوان (صيغة ثانية) | نعم | `tbFinancialHierarchyCopy.*.codes.TITLE` | عنوان له أب أو فئة أو مبلغ | A title has a parent, a class or an amount | 7 |   |
| CP-EE268CFD | دور مصدر (للقسم) | سياق | `tbFinancialHierarchyCopy.*.roles.0` | القائمة الهرمية: ميزان المراجعة (CSV) | Hierarchy: trial balance (CSV) | 5 |   |
| CP-0EA95A96 | دور مصدر (للقسم) | سياق | `tbFinancialHierarchyCopy.*.roles.1` | القائمة الهرمية: الخريطة المقترحة (CSV) | Hierarchy: proposed mapping (CSV) | 5 |   |
| CP-52AF90AE | دور مصدر (للقسم) | سياق | `tbFinancialHierarchyCopy.*.roles.2` | القائمة الهرمية: دليل العرض (CSV) | Hierarchy: presentation evidence (CSV) | 5 |   |
| CP-8E30D43D | دور مصدر (للقسم) | سياق | `tbFinancialHierarchyCopy.*.roles.3` | القائمة الهرمية: القائمة بآبائها (CSV) | Hierarchy: statement with parents (CSV) | 5 |   |

### مقدمة مشروطة: allocation (`D-allocation-allocation-workspace`)

**المكون:** `components/allocation-workspace.tsx`

**متى تظهر:** Allocation: the hand-off section, shown only when the workspace received a hand-off (`{handoff && …}`, allocation-workspace.tsx:526).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3DEA55BB | مقدمة مشروطة | نعم | `allocationWorkflowHandoffCopy().*.intro` | الأسماء والبصمات التالية تخص مصادر المقارنة، وهي سياق للمراجعة فقط. لم تُنقل ملفات أو مبالغ أو حركات أو قرارات اعتماد إلى سجل التخصيص. | These names and hashes identify comparison sources for review context only. No files, amounts, movements or approval decisions were transferred into the allocation ledger. | 23 | over slot budget |

### صُنفت مقدمة وليست كذلك: ar (`X-ar`)

**المكون:** `components/ar-workspace.tsx`

**متى تظهر:** Mount condition not traced in this inventory.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-BEFC0049 | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `*.arDocuments.fields.description` | الوصف | Description | 1 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |

### مقدمة مشروطة: bank (`D-bank-bank-adjustment-workspace`)

**المكون:** `components/bank-adjustment-workspace.tsx`

**متى تظهر:** Bank: inside the collapsed disclosure «تسوية الأرصدة وبنود البنك» under the movement workspace (bank-workspace.tsx, data-bank-balance-flow).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-B5BBE479 | مقدمة مشروطة | نعم | `bankAdjustmentCopy.*.intro` | أضف أرصدة افتتاح وختام مستقلة وسجل بنود التسوية ودليلها الأصلي. كل دورة بند كاملة تحتاج مراجعة مؤرخة؛ تبقى الفروق ظاهرة ولا تنشأ مبالغ لتغطيتها. | Add independent opening and closing balances, the reconciliation-item ledger and its original evidence. Each complete item lifecycle requires a dated review. Differences remain visible; amounts are never invented. | 24 | over slot budget |

### مقدمة مشروطة: bank (`D-bank-bank-cashbook-columns`)

**المكون:** `components/bank-cashbook-columns.tsx`

**متى تظهر:** Bank: when the declared reading refuses the cashbook header row (the text says so); a manual column map is offered.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-2A54D66D | مقدمة مشروطة | نعم | `bankMapCopy.*.intro` | رفضت القراءة المعلنة صف العناوين في هذا الدفتر. اختر صف العناوين وعمود كل دور بيدك، أو خريطة محفوظة باسمها. لا يقترح تراصف دورًا من عنوان، ولا يقرأ بخريطة لا تناسب الملف. | The declared reading refused this cashbook's header row. Choose the header row and a column for each role by hand, or a saved map by its name. Tarasuf proposes no role from a label, and reads nothing with a map that does not fit the file. | 31 | over slot budget |

### صُنفت مقدمة وليست كذلك: bank (`X-bank`)

**المكون:** `components/bank-cashbook-columns.tsx`

**متى تظهر:** Bank: when the declared reading refuses the cashbook header row (the text says so); a manual column map is offered.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-012D00D0 | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `bankMapCopy.*.roles.description` | البيان | Description | 1 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |

### مقدمة مشروطة: bank (`D-bank-bank-statement-workspace`)

**المكون:** `components/bank-statement-workspace.tsx`

**متى تظهر:** Bank, printed-statement mode only: the review list of cases awaiting a decision, the reconciliation sheet, and the optional tolerance declaration.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-F242F193 | مقدمة مشروطة | نعم | `bankReviewCopy.*.intro` | الحالات التي تنتظر قرارك، مجموعةً بالسبب واتجاه الأعضاء وعددهم في كل جانب، وفي تباعد التاريخ بعدد الأيام. الاستثناءات التي لا تُقبل كما هي أولًا، ثم الاقتراحات، والأثر الأكبر أولًا في كل منهما. | The cases awaiting your decision, grouped by reason, member directions and the number of members on each side, and for a date gap by its days. Exceptions that cannot be accepted as they stand come first, then suggestions, the largest impact first in each. | 32 | over slot budget |
| CP-CE7C1704 | مقدمة مشروطة | نعم | `bankSheetCopy.*.screen.intro` | أدخل رصيد حساب البنك في دفاترك بنهاية فترة الكشف لتُعد الورقة. تسرد الورقة كل بند لم يُصفَّ، ولا تُخفي فرقًا بقيد موازن أو سماحية. | Enter the bank account's balance in your books at the statement period end to build the sheet. It lists every item not cleared and never hides a difference with a balancing entry or a tolerance. | 24 | over slot budget |
| CP-5D392A37 | مقدمة مشروطة | نعم | `bankStatementCopy.*.tolerance.intro` | إن أعلنتها، يُعد فرق صغير بين حركة الكشف وقيدها تحت المرجع نفسه مطابقةً ضمن السماحية، بمبلغيه وفرقه. لا تصنع زوجًا، ولا تغير مبلغًا، ولا تُخفي الفرق من الورقة. وإن زاد مجموع الفروق على حد الفترة لم يُسمح بأي منها. | If you declare one, a small difference between a statement movement and its cashbook entry under the same reference counts as a match within the tolerance, with both amounts and its difference. It makes no pair, changes no amount and does not hide the difference from the sheet. If the differences add up to more than the period limit, none of them is tolerated. | 39 | long (39 AR words);over slot budget |

### صُنفت مقدمة وليست كذلك: clearing (`X-clearing`)

**المكون:** `components/clearing-workspace.tsx`

**متى تظهر:** Mount condition not traced in this inventory.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3CE6158E | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `*.clearing.description` | الوصف | Description | 1 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |

### صُنفت مقدمة وليست كذلك: shared (`X-shared`)

**المكون:** `components/source-upload.tsx`

**متى تظهر:** The upload cards of the supplier workspace (one per source).

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-F893AB8C | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `*.upload.description.0` | الكشف الذي استلمته من المورد | The statement you received from the supplier | 5 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |
| CP-DBFD61B3 | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `*.upload.description.1` | التقرير المستخرج من نظامك المحاسبي | The report exported from your accounting system | 5 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |

### مقدمة مشروطة: supplier (`D-supplier-invoice-overlap-review`)

**المكون:** `components/invoice-overlap-review.tsx`

**متى تظهر:** Supplier step 2 (compare and review), app/page.tsx: the invoice overlap review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-1B791220 | مقدمة مشروطة | نعم | `invoiceOverlapIntegratedCopy().*.intro` | تدخل المجموعات التي تعتمدها صراحةً هنا في المقارنة الرئيسية وتملك صفوفها كاملةً. راجع كل المنافسين والباقي قبل قرار المكوّن؛ تساوي المجموع لا يوزّع مبالغ بين الأعضاء ولا يخصص دفعات. العملة ودقتها من إعدادات المصادر الرئيسية. | Groups explicitly approved here become part of the main comparison and own their complete source rows. Review every competitor and residual before a component decision; equal totals do not distribute amounts between members or allocate payments. Currency and precision come from the main source settings. | 35 | over slot budget |
| CP-34344AFB | مقدمة مشروطة | نعم | `invoiceOverlapReviewCopy().*.intro` | ورقة مراجعة مستقلة للمجموعات المقبولة وباقي الحركات. ابحث في الورقتين المحددتين وراجع كل المرشحات والصفوف المتبقية قبل تسجيل قرار كامل للمكوّن. تظل مقارنة التطبيق الحالية مستقلة عن هذه الورقة؛ ظهور المرشح لا يعتمد مطابقة. | An independent review workpaper for accepted groups and remaining movements. Search the two selected sheets and review every candidate and residual row before recording a complete component decision. The current app comparison remains separate from this workpaper; a candidate does not approve a match. | 34 | over slot budget |

### صُنفت مقدمة وليست كذلك: supplier (`X-supplier`)

**المكون:** `components/import-assistant.tsx`, `components/running-balance-review.tsx`

**متى تظهر:** Supplier mapping, when columns are missing or no reference column was found.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3719C59B | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `*.importAssistant.fields.description` | الوصف | Description | 1 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |
| CP-6C011C0F | ليست مقدمة (تسمية حقل أو دور أو بطاقة) | نعم | `runningBalanceCopy.*.description` | الوصف | Description | 1 | Classified C by the key name in discovery; kept in the inventory and flagged, not removed. |

### مقدمة مشروطة: supplier (`D-supplier-visual-accounting-review`)

**المكون:** `components/visual-accounting-review.tsx`

**متى تظهر:** Inside the table review, when a scope and a source handler exist.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-9D79B07A | مقدمة مشروطة | نعم | `*.visualAccounting.intro` | مسار تجريبي لصورة PNG واحدة راجعت قيمها وصفوفها. نتحقق من كل قيمة مجددًا، وتبقى الخلايا غير المقروءة للمراجعة. | An experimental path for one PNG with manually reviewed values and rows. Each value is checked again; unreadable cells remain for review. | 18 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-visual-reader`)

**المكون:** `components/visual-reader.tsx`

**متى تظهر:** Supplier step 0 (upload): the experimental image reading assistant.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-EBB2BB93 | مقدمة مشروطة | نعم | `*.visualReader.intro` | يستخرج كلمات عربية وإنجليزية من صور PNG وJPEG وملفات PDF المصوّرة، ويعرض موضعها في الأصل. تعمل القراءة على جهازك. | Extracts Arabic and English words from PNG and JPEG images and scanned PDFs, and shows where each word appears in the original. Reading runs on your device. | 19 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-visual-region-review`)

**المكون:** `components/visual-region-review.tsx`

**متى تظهر:** Inside the image reading assistant, when a region is selected.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-DF0C3EB6 | مقدمة مشروطة | نعم | `*.visualReview.intro` | اختر كلمة وحدد نوعها ثم راجعها مع القصاصة. تغيير القيمة يلغي تأكيدها السابق. يحفظ هذا السجل مراجعتك فقط ولا يعتمد حركات أو مطابقات. | Select a word, choose its role and check it against the crop. Editing a value clears its previous review. This record saves your checks only; it does not approve transactions or matches. | 23 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-visual-table-review`)

**المكون:** `components/visual-table-review.tsx`

**متى تظهر:** Inside the image reading assistant: the table review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-C431E9DE | مقدمة مشروطة | نعم | `*.visualTable.intro` | خطوة تجريبية لتحديد جدول واحد في صورة PNG وحصر صفوفه. اربط القيم بقصاصات راجعتها، وصنّف الإجماليات والصفوف غير المقروءة. هذا السجل لا يدخل في التسوية بعد. | An experimental step for delimiting one table in a PNG image and accounting for its rows. Link values to reviewed crops, and identify totals and unreadable rows. This record does not enter reconciliation yet. | 26 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-multiline-source-review`)

**المكون:** `components/multiline-source-review.tsx`

**متى تظهر:** Supplier step 0 (upload), below the source cards: multi-line source review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-DEF8C3E4 | مقدمة مشروطة | نعم | `multilineSourceReviewCopy().*.intro` | مراجعة محدودة لفاتورة نصية واحدة بعملة الريال السعودي. ينتج التطبيق نسخة CSV مشتقة للتطوير بعد قرار مراجعة منفصل. | A bounded review of one text invoice in Saudi riyals. Apply produces a derived development CSV after a separate review decision. | 18 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-running-balance-review`)

**المكون:** `components/running-balance-review.tsx`

**متى تظهر:** Supplier step 1 (review data): running-balance review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-1D6E13C6 | مقدمة مشروطة | نعم | `runningBalanceCopy.*.intro` | راجع تسلسل الكشف وأرصدة الافتتاح والترحيل والختام، ثم احفظ قراءة مشتقة بأدلتها. | Review the statement sequence and opening, carried and closing balances, then save a derived reading with its evidence. | 12 |   |

### مقدمة مشروطة: supplier (`D-supplier-section-derived-review`)

**المكون:** `components/section-derived-review.tsx`

**متى تظهر:** Supplier step 1 (review data): section-derived review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-3699C637 | مقدمة مشروطة | نعم | `sectionDerivedReviewCopy().*.intro` | حدد اقتراحات المرجع التي راجعتها، وسجل قرار المراجع، ثم طبّق القرار لإنشاء ملفات مشتقة منفصلة. لا تلحق هذه اللوحة الملفات بالتسوية المالية تلقائياً. | Select the reference proposals you reviewed, record the reviewer decision, then apply it to create separate derived files. This panel does not automatically attach them to financial reconciliation. | 23 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-source-structure-review`)

**المكون:** `components/source-structure-review.tsx`

**متى تظهر:** Supplier step 1 (review data), app/page.tsx: the source structure review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-9891A7CA | مقدمة مشروطة | نعم | `sourceStructureReviewCopy().*.intro` | مرشحات للمراجعة من الورقتين المحددتين في الملفات الأصلية. لا يفحص البحث الأوراق الأخرى، ولا تعد المرشحات مطابقة أو توزيعاً أو اعتماداً ولا تغيّر مراجع الحركات. | Review candidates from the two selected sheets of the original files. The search does not inspect other sheets. Candidates are not matches, allocations or approvals, and do not change transaction references. | 25 | over slot budget |

### مقدمة مشروطة: supplier (`D-supplier-split-section-review`)

**المكون:** `components/split-section-review.tsx`

**متى تظهر:** Supplier step 1 (review data): split-section review.

| المعرف | الدور | في الدفعة الفرعية | المفتاح | العربي الحالي | English (current) | كلمات | ملاحظات |
|---|---|---|---|---|---|---|---|
| CP-646A78A3 | مقدمة مشروطة | نعم | `splitSectionReviewCopy().*.intro` | راجع الأعمدة الأصلية الخمسة حرفياً وكل حركة بما فيها الصفر. تنشئ هذه اللوحة قراءة مشتقة منفصلة دون اعتماد مالي أو إلحاق تلقائي بالتسوية. | Review the original five literal columns and every movement, including zero amounts. This creates a separate derivative and does not approve or attach it to financial reconciliation. | 23 | over slot budget |
