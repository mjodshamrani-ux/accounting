# R2، الدفعة 1: نصوص صاحب المشروع وتنفيذها

**الحالة:** منفذ على فرع `claude/ux-r2-batch1` فوق `claude/ux-r2-copy-discovery` (المبني على R1 في `ada365d`، ثم دُمج فيه R1 في `4389c81`)، ثم أُغلق بقرارات صاحب المشروع في [إغلاق الدفعة 1](#إغلاق-الدفعة-1)، وينتظر المراجعة. لم يُدمج ولم يُنشر. العربية كلها بكلمات صاحب المشروع كما وردت؛ لم أكتب نصًا عربيًا. والإنجليزية مراجعة معادلة، والقيود والأسباب بالإنجليزية حتى لا تُقرأ نصًا عربيًا مقترحًا.

**CI البعيد:** نجح على `350088a` في التشغيل [47818924838](https://github.com/mjodshamrani-ux/accounting/actions/runs/47818924838) (طلب الدمج المسودة [#45](https://github.com/mjodshamrani-ux/accounting/pull/45)): 62 مهمة ناجحة، والنشر متخطى لأنه طلب دمج. وR1 المدمج فيه (`4389c81`) نجح كذلك في التشغيل [47803982940](https://github.com/mjodshamrani-ux/accounting/actions/runs/47803982940). هذا السطر وحده تغير بعدهما، فيُشغَّل CI مجددًا على الإيداع الذي يحمله. التحقق المحلي في قسم «التحقق».

## إغلاق الدفعة 1

قرارات صاحب المشروع بعد مراجعة التقرير، مطبقة على الفرع نفسه. العربية بنصه حرفًا؛ لم أكتب نصًا عربيًا.

### الإفصاح عن بيانات المثال

- **قبل فتح مثال:** جملة واحدة مشتركة في صف البدء القائم لكل مساحة («ابدأ بمثال أو بجلسة محفوظة»)، تحت أزرار المثال: «الأمثلة تستخدم بيانات افتراضية.» / “Examples use fictional data.”. بالخط الثانوي للمساحة (`--type-xs` و`--text-secondary`) وعلى فجوة الصف نفسها (16 بكسل)، بلا بطاقة ولا شارة ولا شريط تحذير. تُرى قبل أي تحميل، وتصف كل زر مثال عبر `aria-describedby` (ومعها سبب الإغلاق في المقاصة)، ولا تصف حقل استعادة الجلسة. وفي البنك تُخفى مع زر المثال في وضع الكشف المطبوع، ولتدفق الأرصدة والبنود صف بدئه وجملته داخل إفصاحه المطوي.
- **مع النتيجة:** «بيانات افتراضية من المثال» / “Fictional example data” تحت عنوان النتيجة، حين تكون مصادر المساحة هي ما حمّله المثال. **كيف يُعرف ذلك:** زر المثال وحده يسجل بصمات (sha256) الملفات التي حمّلها في أماكنها؛ وتظهر العبارة ما دامت مصادر المساحة هي الملفات نفسها في الأماكن نفسها. استبدال ملف أو حذفه أو إضافته، أو استعادة جلسة بملفات أخرى، يُنهيها. ولا يُستدل باسم ملف أو بقيمة مالية، ولا يُحفظ شيء في الجلسة، فعقد الجلسة كما هو. وفي تدفق الأرصدة والبنود تدخل حركات البنك التي تقوم عليها النتيجة في البصمات، فحركات أخرى تحت أرصدة المثال تُنهيها (ملاحظة المراجعة المستقلة، أدناه).
- **ما لا يقوله، عمدًا:** (1) جلسة حُفظت من مثال ثم استُعيدت في صفحة لم يُفتح فيها المثال لا تحمل العبارة، لأن معرفة ذلك تحتاج تغيير عقد الجلسة؛ تبقى الجملة قبل الفتح. (2) حركات البنك التي يضعها مثال الأرصدة في قسم الحركات لا تحمل العبارة هناك؛ يحملها مثال الحركات وحده. (3) المقاصة ومثال «النطاق والتفاصيل» في العملاء يحمّلان المصادر فقط، فتظهر العبارة مع النتيجة بعد التشغيل. كلها تقصر عن قول «مثال» ولا تقوله لبيانات حقيقية.
- **الموردون:** لم يتغيروا. إفصاحهم بعد التحميل («أنت تستخدم مثالًا للتجربة، وليس بيانات شركة أو معاملات حقيقية.») باقٍ كما هو، ولا تدخل جملة صف البدء المشتركة صفحتهم (خطواتهم في R6). نص ما قبل التحميل عندهم («تعرّف على الخطوات باستخدام فواتير ومدفوعات وفروق جاهزة للمراجعة.») لا يقول إن البيانات افتراضية؛ يُعرض على صاحب المشروع.

### النصوص المطبقة بالمعرف

| المعرف | الموضع | المفتاح | العربي قبل | العربي بعد (نص صاحب المشروع) | English before | English after |
|---|---|---|---|---|---|---|
| CP-44AAB484 | assets | `fixed-assets#assetCopy.*.demo` | افتح مثال أصول اصطناعي | جرّب المثال | Open a synthetic asset example | Try the example |
| CP-621BAA49 | intercompany | `intercompany#intercompanyCopy.*.demo` | افتح مثالًا اصطناعيًا لمعاملات المنشآت | جرّب المثال | Open a synthetic intercompany example | Try the example |
| CP-1AF63298 | stock | `inventory-register#stockCopy.*.demo` | افتح مثال مخزون اصطناعي | جرّب المثال | Open a synthetic inventory example | Try the example |
| CP-AE2AE2F0 | allocation | `locales#*.allocation.openSyntheticAllocationExample` | افتح مثال تخصيص اصطناعيًا | جرّب المثال | Open synthetic allocation example | Try the example |
| CP-CE879B2E | clearing | `locales#*.clearing.sample` | افتح مثال مقاصة اصطناعيًا | جرّب المثال | Open synthetic clearing example | Try the example |
| CP-C28A9DA6 | tb-financial | `locales#*.financial.syntheticExample` | افتح مثالًا اصطناعيًا | جرّب المثال | Open a synthetic example | Try the example |
| CP-0FB0A766 | payroll | `payroll#payrollCopy.*.demo` | افتح مثال رواتب اصطناعي | جرّب المثال | Open a synthetic payroll example | Try the example |
| CP-AD14669F | ar | `locales#*.arDocuments.sample` | افتح مثالًا اصطناعيًا لذمم العملاء | جرّب مثال الذمم | Open synthetic AR example | Try the receivables example |
| CP-C5014931 | ar | `locales#*.arDocuments.scopeSample` | افتح مثال رأس نطاق وتفاصيل | جرّب مثال النطاق والتفاصيل | Open scope header and details example | Try the scope and details example |
| CP-DACA7551 | bank | `locales#*.bank.sample` | افتح مثال حركات بنك اصطناعيًا | جرّب مثال الحركات البنكية | Open synthetic bank movement example | Try the bank movements example |
| CP-C6349F5F | bank (balances and items) | `bank-adjustment#bankAdjustmentCopy.*.demo` | افتح مثال تسوية أرصدة اصطناعيًا | جرّب مثال تسوية الأرصدة | Open a synthetic balance reconciliation example | Try the balance reconciliation example |
| CP-B00530DB | gateway | `payment-gateway#gatewayCopy.*.demo` | افتح مثالًا اصطناعيًا لبوابة الدفع | جرّب مثال الدفعة | Open a synthetic gateway example | Try the settlement batch example |
| CP-1DC98852 | gateway | `payment-gateway#gatewayCopy.*.signedDemo` | افتح مثالًا اصطناعيًا لمبلغ موقّع | جرّب مثال المبالغ بإشاراتها | Open a synthetic signed amount example | Try the signed amounts example |
| CP-D3F146C7 | gl-tb | `locales#*.glTb.sample` | افتح مثالًا اصطناعيًا للأستاذ والميزان | جرّب مثال الأستاذ والميزان | Open synthetic GL/TB example | Try the GL and TB example |
| CP-A5EA41AE | gl-tb | `locales#*.glTb.sampleVertical` | افتح مثال الميزان بثلاثة صفوف | جرّب مثال الميزان بثلاثة صفوف | Open three-row TB example | Try the three-row TB example |
| CP-318C468B | supplier footer | `locales#*.app.shell.footnotePrivacy` | الخصوصية وحدود النسخة | اعرض الخصوصية وحدود النسخة | Privacy and version limits | Show privacy and version limits |
| CP-6721DAAD | site footer | `locales#*.app.shell.footerPrivacy` | الخصوصية | الخصوصية وحدود النسخة | Privacy | Privacy and version limits |
| CP-584E895E | bank (balances and items) | `bank-adjustment#bankAdjustmentCopy.*.restore` | استعد جلسة تسوية البنك | استعد جلسة تسوية الأرصدة والبنود | Restore full bank reconciliation session | Restore the balances and items reconciliation session |
| CP-2B46692E | bank (balances and items) | `bank-adjustment#bankAdjustmentCopy.*.save` | احفظ جلسة تسوية البنك | احفظ جلسة تسوية الأرصدة والبنود | Save full bank reconciliation session | Save the balances and items reconciliation session |
| CP-674F7CE9 | bank (balances and items) | `bank-adjustment#bankAdjustmentCopy.*.export` | صدّر تسوية البنك إلى Excel | صدّر تسوية الأرصدة والبنود إلى Excel | Download full bank reconciliation workpaper | Export the balances and items reconciliation to Excel |
| CP-8A00C8D2 | bank (balances and items) | `bank-adjustment#bankAdjustmentCopy.*.compare` | احسب تسوية الأرصدة | احسب تسوية الأرصدة والبنود | Calculate the reconciliation | Calculate the balances and items reconciliation |
| CP-BAE46618 | ar | `locales#*.arDocuments.run` | قارن سجلات العملاء | قارن سجل الذمم بالكشف | Compare AR documents | Compare the AR ledger with the statement |
| CP-1B319FEF | shared start row | `workspace#workspaceCopy.*.exampleNote` | — | الأمثلة تستخدم بيانات افتراضية. | — | Examples use fictional data. |
| CP-FEFFBD4D | shared result | `workspace#workspaceCopy.*.exampleResult` | — | بيانات افتراضية من المثال | — | Fictional example data |

العربية في العمود الخامس هي نص صاحب المشروع حرفًا. والمعرفان الأخيران جديدان بصيغة معرفات الاكتشاف (`sha1(module#key)`)، وأُضيفا إلى [الجرد](ux-r2/copy-inventory.csv) بتصرف «Added with supplied owner wording». و[decision-platform](../../lib/i18n/decision-platform.ts) يقتبس اسم زر المثال من النص نفسه، فيتبعه دون تعديل؛ ولا تعليمة أخرى تقتبس اسم زر مثال قديم.

### الخصوصية

- زر التذييل في بطاقة الموردين، وهو يفتح اللوحة: «اعرض الخصوصية وحدود النسخة» (CP-318C468B).
- رابط تذييل الموقع إلى `#privacy-details` (الحدود المفصلة): «الخصوصية وحدود النسخة» (CP-6721DAAD).
- رابط الرأس إلى `#privacy` (قسم الخصوصية العام): «الخصوصية»، كما هو. وزر الرأس «المعالجة على جهازك» كما هو، والحدود كلها كما هي.

### المصطلحات المحاسبية

- **«التسوية البنكية»** باقٍ اسمًا للمساحة (قرار صاحب المشروع: اسم مجال، لا إعلان إتمام).
- **تدفق الأرصدة والبنود:** أسماء الاستعادة والحفظ والتصدير والحساب صارت تسميه «تسوية الأرصدة والبنود»، فلا تُقرأ المساحة كلها. وبقيت أسماء الحركات والكشف المطبوع مستقلة.
- **«قارن سجل الذمم بالكشف»:** قوبل بدوري المصدرين الفعليين في الواجهة والعامل (`arDocuments.sides`: «سجل ذمم العملاء» و«كشف العميل الصادر عن الشركة»)، فهو يقارن الدورين الموجودين لا سجلات العملاء أنفسهم. والإنجليزية “Compare the AR ledger with the statement”.
- **المسرد:** الإهلاك «الإهلاك»، ومجمع الإهلاك «مجمع الإهلاك»، ومصروف الإهلاك «مصروف الإهلاك». قرار مسجل يُطبق في الدفعات التحريرية اللاحقة مع تحقق محاسبي؛ لم يُستبدل شيء في هذا الإغلاق.

### قائمة الأنواع على الشاشة الضيقة

حتى 480 بكسلًا يأخذ عنصر `select` الأصلي عرض البطاقة كله: الأيقونة والتسمية في السطر الأول، والقائمة في الثاني، بحجم الخط نفسه (13 بكسلًا)، ومسافة السهم 34 بدل 42. لا قائمة مخصصة، ولا تغيير فوق 480. قيس الاسم المعروض بخط القائمة المحسوب مقابل عرضها الداخلي، لكل خيار من الاثني عشر، بالعربية والإنجليزية، عند 320 و390 و768 و1024 و1440:

- **قبل:** لا تتسع تسعة: بالعربية «ميزان المراجعة والمركز المالي» عند 320 (159 من 150)، وبالإنجليزية عند 320 Customer reconciliation 154، وIntercompany transactions 174، وPayment gateway reconciliation 207، وSingle-account clearing 150 من 150، وTrial balance and financial position 224، وInventory reconciliation 154، وFixed asset reconciliation 162، وعند 390 Trial balance and financial position 224 من 220.
- **بعد:** يتسع كل اسم بالعربية عند كل عرض، وكل اسم بالإنجليزية إلا **Trial balance and financial position عند 320: 224 من 208**؛ يظهر «Trial balance and financial pos…». أطول الأسماء لا يتسع إلا بتصغير الخط أو حشو البطاقة، وكلاهما خارج القرار؛ يُعرض الحد بصورته قبل أي تغيير بنيوي آخر.

### نص المشاركة

`og:title` و`twitter:title`: «تراصف | تسوياتك في مكان واحد»، و`og:description` و`twitter:description`: «قارن سجلاتك المحاسبية وراجع الفروق ومصادرها. نعالج الملفات على جهازك، دون الحاجة إلى حساب.». الصورة لم تتغير، ونصها البديل يصفها كما هي (فيها «وضوح أكثر في تسوياتك»)، فبقي.

**مسألة بيانات النشر، منفصلة:** `canonical` و`og:url` و`og:image` و`twitter:image` في `index.html` تشير إلى `https://mjodshamrani-ux.github.io/accounting/`. لم أتحقق هنا من نطاق الإنتاج ولا من توفر الصورة عليه، ولم يُغير شيء في إعداد النشر. ونقلها يحتاج التحقق من النطاق والأصول أولًا.

### مراجعة المعادلة الإنجليزية في الإغلاق

| English | Why |
|---|---|
| Try the example (seven workspaces) | Follows «جرّب المثال»; “synthetic” left the label because the shared note now says the data is fictional |
| Try the receivables / scope and details / bank movements / balance reconciliation / settlement batch / signed amounts / GL and TB / three-row TB example | Follows each owner name; “settlement batch” names the gateway's batch («الدفعة» in its intro «دفعة تسوية واحدة») |
| Show privacy and version limits; Privacy and version limits | An action that opens the panel; the detailed destination |
| Restore / Save the balances and items reconciliation session; Export the balances and items reconciliation to Excel; Calculate the balances and items reconciliation | Follows the owner's names; none promises a reconciled result |
| Compare the AR ledger with the statement | Follows «قارن سجل الذمم بالكشف» and the two source roles |
| Examples use fictional data. / Fictional example data | The owner's English |

انكسر سطرين عند 320 بالإنجليزية فقط: «Compare the AR ledger with the statement» (258 بكسلًا) و«Calculate the balances and items reconciliation» (232 عند 320، و302 عند 390)؛ بلا قص ولا فيضان. وكانت أزرار مثال قديمة كثيرة تنكسر قبل الإغلاق ولم تعد. ولا انكسار جديد بالعربية.

### التحقق في الإغلاق

على البناء النهائي (بعد إصلاح ملاحظة المراجعة)، محليًا، Chromium 158:

| الفحص | النتيجة |
|---|---|
| كل مثال من الخمسة عشر بالعربية والإنجليزية (30 حالة) | الجملة ظاهرة قبل الفتح بنصها، تصف الزر ولا تصف حقل الجلسة، ولا عبارة قبل النتيجة؛ العبارة بعد النتيجة (26 مباشرة، و4 للمقاصة و«النطاق والتفاصيل» بعد التشغيل)؛ وبعد استبدال مصدر بملف آخر لا عبارة، ولا بعد إعادة التشغيل |
| الانتقال بين المساحات | العبارة تبقى مع مساحتها (الرواتب) ولا تظهر في البنك؛ وإفصاح الموردين بعد التحميل باقٍ ولا جملة مشتركة عندهم |
| الجلسات (فحص الرواتب) | بعد قرار تبقى؛ جلسة المثال المستعادة حيث فُتح المثال تحملها؛ والجلسة نفسها في صفحة جديدة لا تحملها؛ واستبدال ملف واحد ثم التشغيل ينهيها |
| حركات أخرى تحت أرصدة المثال (فحص الأرصدة والبنود) | فشل على البناء قبل الإصلاح (1 لا 0)، ونجح بعده |
| صف البدء في كل مساحة، باللغتين، بأربعة عروض (unified-workspace) | نجح: جملة واحدة، ظاهرة، تصف كل مثال لا الجلسة، وأسماء الأمثلة مميزة في المساحة الواحدة |
| قائمة الأنواع، 120 حالة | لا فيضان؛ الاسم الوحيد الذي لا يتسع: Trial balance and financial position عند 320 (224 من 208) |
| تعداد الواجهة | كل الفئات صفر، والألوان كما هي (text 7، surface 7، border 8) |
| تعداد المدخلات قبل التشغيل | الأعداد كما في الدفعة 1 لكل مساحة؛ تغيرت الأزمنة فقط |
| browser-test، landing-hero، الدخول، الجاهزية، التنقل، الخيط الدليلي، جدول السجلات، تركيز النتيجة، منصة القرار، المساعدان | نجحت |
| طفرات النصوص والواجهة (نصوص stage-acts 13، وواجهة stage-acts 18، وواجهة type-stage 20) | قُتلت كلها، 0 باقية (على البناء قبل إصلاح البنك، والإصلاح لا يمس ما تطفّره) |
| الوحدات 3270/3270، lint، typecheck، ربط CI، وزن البدء | نجحت |

**ما فشل ثم نجح:** الخيط الدليلي (`evidence-thread`) توقف مرة على البناء النهائي في الأصول بالعربية عند 1024 بكسلًا («Stalled; the page then: no answer in 5 s»، ثم مهلة نقر). أُعيد مرتين على البناء نفسه فنجح، ونجح قبله على بناء لا يختلف في الأصول. السبب لم يُعرف؛ يبقى مسجلًا ولا يُعد عابرًا بلا دليل.

**ما لم ينجح بطبيعته:** مقارنة الهوية البصرية ببناء الدفعة 1 (`7081a4e`) تختلف في الحالات الاثنتين والخمسين. قيست الارتفاعات: صف البدء يزيد 41 بكسلًا (الجملة وفجوة الصف)، وعبارة النتيجة تزيد مثلها حين يحمّل المقارن المثال؛ فتزيد صفحات المساحات بين 42 (المقاصة، الجملة وحدها) و143 (البنك، صفا بدء وعبارة). وعند 390 تزيد المقدمة والموردون 18 و19 بكسلًا لأن القائمة صارت في سطرها. وعند 1440 لم يتغير ارتفاع المقدمة ولا الموردين.

### CI البعيد في الإغلاق

**على `92f3641`** ([التشغيل 47929520157](https://github.com/mjodshamrani-ux/accounting/actions/runs/47929520157)): 61 مهمة نجحت، والنشر متخطى، وفشلت واحدة: «Decision platform interface mutations in built browser copies (UX-3)». بقيت طفرة واحدة من 23 حية: `example-reason-hidden`، التي تخفي سبب إغلاق زر المثال في المقاصة. لم يكن هذا الفحص في سلسلتي المحلية.

**السبب:** جملة «الأمثلة تستخدم بيانات افتراضية.» تصف زر المثال، و`closedSay` في [decision-platform-support](../../scripts/decision-platform-support.mjs) يقبل أي جملة ظاهرة غير فارغة يُوصف بها الزر المغلق دليلًا على أنه يقول ما يفتحه. فصارت الجملة تكفيه وإن أُخفي السبب، وضعف الفحص بتغييري. وفي [تعداد الواجهة](../../scripts/ux-census-support.mjs) الثغرة نفسها في `disabledUnexplained`.

**ما فُعل:** لا تُعد جملة المثال (`data-workspace-example-note`) سببًا للإغلاق في الفحصين؛ فالفحص أشد لا أضعف، ولم يُغير شيء في الطفرات ولا في المنتج. وعلى البناء نفسه محليًا: طفرات منصة القرار 23 من 23 قُتلت، وطفرات منصة المراجعة 25 من 25، واختبار دعم المنصة، ومنصتا القرار والمراجعة، واختبارات التعداد ووحداته، وتعداد الواجهة والمدخلات واختبارهما الذاتي، وحزمة المتصفح، والأقسام، والتقسيم، والرصيد الجاري، والأسطر المتعددة، والتكامل الرئيسي، وlint: نجحت كلها.

### المراجعة المستقلة في الإغلاق وما صُحح

| الملاحظة | الحكم | ما فُعل |
|---|---|---|
| تدفق الأرصدة والبنود: البصمات تشمل ملفات الأرصدة والبنود لا حركات البنك، فحركات حقيقية تحت أرصدة المثال ثم إعادة الحساب تُبقي «بيانات افتراضية من المثال» | حاجبة | أُدخلت حركات البنك في البصمات على الجانبين؛ وأُضيف إلى فحص الأرصدة والبنود ما يكرر الحالة؛ فشل قبل الإصلاح ونجح بعده |
| في صفحة البنك جملتان حين يُفتح تدفق الأرصدة | ملاحظة | لكل صف بدء مثاله؛ الثانية داخل الإفصاح المطوي |
| زر «اعرض الخصوصية وحدود النسخة» يبقى بنصه وهو مفتوح (`aria-expanded`) | ملاحظة | نص صاحب المشروع؛ تحمل الحالةَ `aria-expanded` |
| لا انتهاك لقواعد الخطافات، ولا معرف مكرر، والدمج مع سبب الإغلاق في المقاصة صحيح، ولا عنوان ورقة أو رسالة محرك أو معرف بروتوكول تغير، ولا فحص أُضعف | — | — |

### العقود التي لم تتغير في الإغلاق

`git diff 7081a4e` فارغ في `lib/reconciliation` و`lib/i18n/reconciliation-sheet.ts` و`audit/*/frozen` و`.github` و`public`. وأسماء الأزرار الثلاثة المتغيرة في تدفق الأرصدة تسميات واجهة فقط، لا أسماء ملفات ولا عناوين أوراق. ولا شيء من المثال يُحفظ في الجلسة.

## القرارات المطبقة

- **فصل أسماء الواجهة عن عناوين أوراق Excel:** تغيرت أسماء المساحات على الشاشة، وبقيت عناوين الأوراق وصيغها وكلمات الأدلة كما هي. كان `tests/reconciliation-sheet.test.ts` يطلب أن يساوي عنوان الورقة عنوان الشاشة؛ صار يطلب أن يبقى عنوان كل ورقة من التسع كما كان، بنصه، وبقية الكلمات ما زالت كلمات الشاشة. فتغيير اسم على الشاشة لا يصل إلى الورقة، وتغيير عنوان الورقة يُرى.
- **الأسماء والأوصاف والحدود:** طُبقت بعد مقابلتها بالأدوار الفعلية للمصادر وبعقد المحاسبة (القسم التالي).
- **الأزرار:** المثال الجاهز في الموردين، والاستعادة والحفظ والتصدير، وأزرار التشغيل بأفعالها الثلاثة (قارن، افحص، احسب)، والمشترك والتنقل.
- **حُذف سطر التذييل** «وضوح يساعدك في المراجعة» ولم يُستبدل، ومعه أنماطه التي لم يعد لها عنصر.
- **لم يُغيّر:** المحركات، والجلسات، ومعرفات البروتوكول والمجالات، وصيغ التصدير وعناوين أوراقه، وحالات المحاسبة وانتقالاتها، وشروط المطابقة والقبول، وهيكل المكونات. وخطوات الموردين كما هي (R6).

## التحقق المحاسبي من الأوصاف والحدود

قوبلت كل جملة بدور المصدر في `typeStageRoles`، وبالوصف السابق، وبخطة المجال في `docs/roadmap/`، وبحد المسار الظاهر في المساحة. لم تُحجب جملة منها: لا ادعاء غير مدعوم، ولا حد إلزامي محذوف، ولا نطاق أوسع من المحرك.

| المساحة | الوصف (.0) | الحد (.1) |
|---|---|---|
| supplier | Supplier statement vs AP report; partial allocation separate | Same limitation; "document identity" now "documents match" |
| ar | Same as before (verb form only) | Same: no receipt allocation, no reuse of supplier signs |
| intercompany | Reciprocal transactions by party identity and scope | Same: equal totals do not approve |
| bank | Statement vs cashbook, balances and reconciling items (both bank flows) | Same: no balancing item, no authenticity check |
| gateway | "Complete batch" moved to the limitation, which keeps «لا يعتمد دفعة ناقصة» | Same: no invented fees, no incomplete batch |
| allocation | Original, available, allocated, remainder | Matches the contract: a local allocation sheet, not a transfer or posting; the handoff panel still says no amounts or decisions are carried |
| clearing | Single account, references and documented decisions | Same: zero net does not prove complete clearing |
| gl-tb | Opening, movement, closing by debit and credit | Same scope keys; components kept apart |
| tb-financial | Consistency with the supplied position | Same: no fairness or completeness opinion |
| stock | Posted register vs its GL accounts (source roles say posted and selected GL balances) | Same: no cost, no FIFO, no ownership |
| assets | Posted components vs GL accounts (role: posted asset component register) | Same meaning. Note: «الإهلاك» here; the workspace says «الاستهلاك» 21 times (glossary decision, not a scope change) |
| payroll | Posted register and components vs GL and bank payout evidence | Same: no tax, no transfer, no proof of receipt |

## خريطة الاستبدال بالمعرف الثابت

102 مفتاحًا تغير، ومعها حذف `app.shell.tagline`. والمطابقة آلية: كل نص عربي هنا هو نص الطلب حرفيًا، وأعيد استخراج الفهارس بعد التطبيق فلم يتغير مفتاح خارج هذه القائمة.

| المعرف | المفتاح | العربي قبل | العربي بعد (صاحب المشروع) | English before | English after |
|---|---|---|---|---|---|
| CP-8A00C8D2 | `bank-adjustment#bankAdjustmentCopy.*.compare` | احسب تسوية الأرصدة والبنود | احسب تسوية الأرصدة | Reconcile balances and items | Calculate the reconciliation |
| CP-674F7CE9 | `bank-adjustment#bankAdjustmentCopy.*.export` | نزّل ورقة تسوية البنك كاملة | صدّر تسوية البنك إلى Excel | (unchanged) |   |
| CP-584E895E | `bank-adjustment#bankAdjustmentCopy.*.restore` | استعد جلسة تسوية البنك كاملة | استعد جلسة تسوية البنك | (unchanged) |   |
| CP-2B46692E | `bank-adjustment#bankAdjustmentCopy.*.save` | احفظ جلسة تسوية البنك كاملة | احفظ جلسة تسوية البنك | (unchanged) |   |
| CP-1F9AED35 | `bank-statement#bankStatementCopy.*.compare` | طابق الكشف بالدفتر | قارن الكشف بالدفتر | Match the statement to the cashbook | Compare the statement with the cashbook |
| CP-774F909B | `bank-statement#bankStatementCopy.*.export` | نزّل ورقة عمل الكشف | صدّر مراجعة الكشف إلى Excel | (unchanged) |   |
| CP-02FAF2D6 | `bank-statement#bankStatementCopy.*.save` | احفظ جلسة الكشف | احفظ جلسة كشف البنك | (unchanged) |   |
| CP-E384FBFD | `fixed-assets#assetCopy.*.compare` | افحص مكونات الأصول والأستاذ | افحص مكونات الأصول | (unchanged) |   |
| CP-96E13EC3 | `fixed-assets#assetCopy.*.export` | صدّر أدلة الأصول | صدّر إلى Excel | (unchanged) |   |
| CP-7A84E302 | `fixed-assets#assetCopy.*.restore` | استعد جلسة الأصول | استعد جلسة محفوظة | (unchanged) |   |
| CP-B7DFBB03 | `fixed-assets#assetCopy.*.save` | احفظ جلسة الأصول | احفظ الجلسة | (unchanged) |   |
| CP-88749368 | `fixed-assets#assetCopy.*.title` | الأصول الثابتة المرحلة وأدلة مكونات الأستاذ | تسوية الأصول الثابتة | Posted fixed assets / GL component evidence | Fixed asset reconciliation |
| CP-C7CF807B | `intercompany#intercompanyCopy.*.export` | صدّر أدلة معاملات المنشآت | صدّر إلى Excel | (unchanged) |   |
| CP-5E3E09B1 | `intercompany#intercompanyCopy.*.restore` | استعد جلسة معاملات المنشآت | استعد جلسة محفوظة | (unchanged) |   |
| CP-4D7B4674 | `intercompany#intercompanyCopy.*.save` | احفظ جلسة معاملات المنشآت | احفظ الجلسة | (unchanged) |   |
| CP-34C6000A | `intercompany#intercompanyCopy.*.title` | أدلة معاملات المنشآت المنفصلة | المعاملات بين المنشآت | Intercompany transaction evidence | Intercompany transactions |
| CP-F7650E46 | `inventory-register#stockCopy.*.compare` | افحص المخزون والأستاذ | قارن المخزون بالأستاذ | Check inventory / GL | Compare inventory and GL |
| CP-4865B879 | `inventory-register#stockCopy.*.export` | صدّر أدلة المخزون | صدّر إلى Excel | (unchanged) |   |
| CP-03359488 | `inventory-register#stockCopy.*.restore` | استعد جلسة المخزون | استعد جلسة محفوظة | (unchanged) |   |
| CP-EE25E702 | `inventory-register#stockCopy.*.save` | احفظ جلسة المخزون | احفظ الجلسة | (unchanged) |   |
| CP-13D7489E | `inventory-register#stockCopy.*.title` | سجل المخزون المرحل وأدلة الأستاذ | تسوية المخزون | Posted inventory register / GL evidence | Inventory reconciliation |
| CP-23E7BD7A | `locales#*.allocation.downloadAllocationWorkpaper` | نزّل ورقة التخصيص | صدّر إلى Excel | (unchanged) |   |
| CP-DEFA78FC | `locales#*.allocation.restoreAllocationSession` | استعد جلسة تخصيص | استعد جلسة محفوظة | (unchanged) |   |
| CP-978B6C21 | `locales#*.allocation.saveAllocationSession` | احفظ جلسة تخصيص | احفظ الجلسة | (unchanged) |   |
| CP-5684A3B4 | `locales#*.app.compare.run` | تحقق وقارن | قارن السجلين | (unchanged) |   |
| CP-B60B27FA | `locales#*.app.finish.download` | نزّل ورقة العمل | صدّر إلى Excel | (unchanged) |   |
| CP-4FC1AD63 | `locales#*.app.finish.downloadDraft` | نزّل مسودة Excel | صدّر مسودة Excel | (unchanged) |   |
| CP-9C8AEBFB | `locales#*.app.finish.downloadPartial` | نزّل ورقة عمل جزئية | صدّر ورقة العمل الجزئية | (unchanged) |   |
| CP-DA6F2570 | `locales#*.app.results.saveSession` | احفظ الجلسة للمتابعة لاحقًا | احفظ الجلسة | (unchanged) |   |
| CP-A078C4C2 | `locales#*.app.shell.brandHome` | تراصف — مسارات التسوية المحاسبية | تراصف، الصفحة الرئيسية | Tarasuf — accounting reconciliation workflows | Tarasuf, home page |
| CP-6721DAAD | `locales#*.app.shell.footerPrivacy` | حدود الخصوصية | الخصوصية | Privacy limits | Privacy |
| CP-795FE587 | `locales#*.app.shell.newReconciliation` | تسوية جديدة | ابدأ تسوية جديدة | (unchanged) |   |
| CP-7FC11828 | `locales#*.app.shell.privacyClose` | أغلق حدود الخصوصية | أغلق لوحة الخصوصية | Close privacy limits | Close the privacy panel |
| CP-F3001706 | `locales#*.app.upload.demoTitle` | جرّب بمثال جاهز | مثال جاهز للتجربة | (unchanged) |   |
| CP-DD019A2B | `locales#*.app.upload.resume` | استأنف جلسة محفوظة على جهازك | استعد جلسة محفوظة | (unchanged) |   |
| CP-266C87B7 | `locales#*.app.upload.resumeLabel` | استأنف جلسة محلية | استعد جلسة محفوظة على جهازك | (unchanged) |   |
| CP-BCF20DD1 | `locales#*.arDocuments.cancel` | ألغ المعالجة | ألغِ المعالجة | (unchanged) |   |
| CP-8BD10052 | `locales#*.arDocuments.entry` | تسوية ذمم العملاء | تسوية العملاء | Customer AR reconciliation | Customer reconciliation |
| CP-8181E825 | `locales#*.arDocuments.export` | نزّل ورقة عمل ذمم العملاء | صدّر إلى Excel | (unchanged) |   |
| CP-61703B31 | `locales#*.arDocuments.restore` | استعد جلسة ذمم العملاء | استعد جلسة محفوظة | (unchanged) |   |
| CP-BAE46618 | `locales#*.arDocuments.run` | قارن مستندات ذمم العملاء | قارن سجلات العملاء | (unchanged) |   |
| CP-04BF7202 | `locales#*.arDocuments.save` | احفظ جلسة ذمم العملاء | احفظ الجلسة | (unchanged) |   |
| CP-E5546BB8 | `locales#*.arDocuments.title` | مستندات ذمم العملاء | تسوية العملاء | Customer AR documents | Customer reconciliation |
| CP-FE651742 | `locales#*.bank.cancel` | ألغ العملية | ألغِ المعالجة | (unchanged) |   |
| CP-694769F9 | `locales#*.bank.entry` | حركات البنك | التسوية البنكية | Bank movements | Bank reconciliation |
| CP-9F0C079C | `locales#*.bank.export` | نزّل ورقة عمل حركات البنك | صدّر حركات البنك إلى Excel | (unchanged) |   |
| CP-AA66ED2E | `locales#*.bank.title` | حركات البنك ودفتر النقدية | التسوية البنكية | Bank and cashbook movements | Bank reconciliation |
| CP-A5C75038 | `locales#*.clearing.cancel` | ألغ العملية | ألغِ المعالجة | (unchanged) |   |
| CP-DAF6EFCB | `locales#*.clearing.entry` | مقاصة داخل حساب | المقاصة داخل حساب واحد | (unchanged) |   |
| CP-C303CC31 | `locales#*.clearing.export` | نزّل ورقة عمل المقاصة | صدّر إلى Excel | (unchanged) |   |
| CP-D65B4A6F | `locales#*.clearing.restore` | استعد جلسة المقاصة | استعد جلسة محفوظة | (unchanged) |   |
| CP-CA3A2EE2 | `locales#*.clearing.save` | احفظ جلسة المقاصة | احفظ الجلسة | (unchanged) |   |
| CP-3498EA50 | `locales#*.clearing.title` | مقاصة داخل حساب واحد | المقاصة داخل حساب واحد | (unchanged) |   |
| CP-005C5D18 | `locales#*.document.description` | اختر مسار التسوية المحاسبية المناسب، وراجع المصادر والحدود قبل المقارنة. تراصف تعالج الملفات داخل متصفحك وتحفظ أدلة النتائج والتصدير. | تراصف أداة للتسويات المحاسبية ومراجعة الفروق ومصادرها. تعالج ملفاتك على جهازك دون الحاجة إلى حساب. | Choose an accounting reconciliation workflow and review its sources and limits before comparing. Tarasuf processes files in your browser and preserves result and export evidence. | Tarasuf is a tool for accounting reconciliations and for reviewing differences and their sources. It processes your files on your device, with no account needed. |
| CP-5F5EF5A6 | `locales#*.document.title` | تَـراصُـف — تسويات محاسبية محلية | تَـراصُـف \| تسويات محاسبية | Tarasuf — Local Accounting Reconciliation | Tarasuf \| Accounting reconciliation |
| CP-85221CB4 | `locales#*.financial.cancelOperation` | ألغ العملية | ألغِ المعالجة | (unchanged) |   |
| CP-245283B2 | `locales#*.financial.exportEvidence` | صدّر الأدلة | صدّر إلى Excel | (unchanged) |   |
| CP-92530220 | `locales#*.financial.restoreSession` | استعد الجلسة | استعد جلسة محفوظة | (unchanged) |   |
| CP-E9677938 | `locales#*.glTb.cancel` | ألغ المعالجة | ألغِ المعالجة | (unchanged) |   |
| CP-C27095F7 | `locales#*.glTb.compare` | (unchanged) |   | Verify GL/TB consistency | Check GL and TB consistency |
| CP-5EA8896D | `locales#*.glTb.entry` | الأستاذ / ميزان المراجعة | الأستاذ وميزان المراجعة | GL / Trial balance | GL and trial balance |
| CP-ADB5AB77 | `locales#*.glTb.export` | نزّل ورقة عمل الأستاذ والميزان | صدّر إلى Excel | (unchanged) |   |
| CP-8BA23458 | `locales#*.glTb.restore` | استعد جلسة الأستاذ والميزان | استعد جلسة محفوظة | (unchanged) |   |
| CP-A0542F39 | `locales#*.glTb.save` | احفظ جلسة الأستاذ والميزان | احفظ الجلسة | (unchanged) |   |
| CP-7043A2DA | `locales#*.glTb.title` | اتساق الأستاذ وميزان المراجعة | الأستاذ وميزان المراجعة | GL and trial balance consistency | GL and trial balance |
| CP-5C021EEF | `locales#*.upload.choose` | اختر ملفًا | أضف الملف | (unchanged) |   |
| CP-2FD3D6C0 | `payment-gateway#gatewayCopy.*.export` | صدّر أدلة بوابة الدفع | صدّر إلى Excel | (unchanged) |   |
| CP-638DE9D2 | `payment-gateway#gatewayCopy.*.restore` | استعد جلسة بوابة الدفع | استعد جلسة محفوظة | (unchanged) |   |
| CP-D5148EED | `payment-gateway#gatewayCopy.*.save` | احفظ جلسة بوابة الدفع | احفظ الجلسة | (unchanged) |   |
| CP-49BBE31C | `payment-gateway#gatewayCopy.*.title` | أدلة دفعة بوابة الدفع | تسوية بوابات الدفع | Payment gateway batch evidence | Payment gateway reconciliation |
| CP-D5C962E7 | `payroll#payrollCopy.*.compare` | افحص مكونات الرواتب والأستاذ والبنك | افحص مكونات الرواتب | (unchanged) |   |
| CP-0FD29CD5 | `payroll#payrollCopy.*.export` | صدّر أدلة الرواتب | صدّر إلى Excel | (unchanged) |   |
| CP-0279D737 | `payroll#payrollCopy.*.restore` | استعد جلسة الرواتب | استعد جلسة محفوظة | (unchanged) |   |
| CP-D3BFAB62 | `payroll#payrollCopy.*.save` | احفظ جلسة الرواتب | احفظ الجلسة | (unchanged) |   |
| CP-6DF2106C | `payroll#payrollCopy.*.title` | الرواتب المرحلة وأدلة الأستاذ والصرف البنكي | تسوية الرواتب | Posted payroll / GL and bank payout evidence | Payroll reconciliation |
| CP-C99981F7 | `reconciliation-directory#reconciliationDirectoryCopy.*.allocation.0` | أصل القيمة والمتاح والمخصص والمتبقي بأدلة مستقلة. | راجع القيمة الأصلية والمبلغ المتاح والمخصص والمتبقي. | Original value, capacity, allocated amount and remainder with separate evidence. | Review the original value, the available amount, the allocated amount and the remainder. |
| CP-EB88CC4A | `reconciliation-directory#reconciliationDirectoryCopy.*.allocation.1` | لا نقل أموال أو قرارات من مقارنة المورد، ولا ترحيل. | لا ينفذ تراصف تحويلات أو قيودًا محاسبية، ولا ينقل قرارات تسوية الموردين إلى هذا المسار. | No transfer of money or decisions from supplier comparison, and no posting. | Tarasuf does not execute transfers or accounting entries, and does not carry supplier reconciliation decisions into this workflow. |
| CP-48B67BF9 | `reconciliation-directory#reconciliationDirectoryCopy.*.ar.0` | مقارنة سجل ذمم العملاء بكشف الشركة البائعة. | قارن سجل ذمم العملاء بكشف الشركة البائعة. | Compare customer receivables with the selling company’s statement. | Compare the customer receivables ledger with the selling company’s statement. |
| CP-180B083F | `reconciliation-directory#reconciliationDirectoryCopy.*.ar.1` | لا تخصيص قبض على فاتورة، ولا قلب إشارات مسار الموردين. | لا يشمل هذا المسار تخصيص المقبوضات على الفواتير، ولا يعكس إشارات تسوية الموردين. | No receipt allocation to invoices or reversal of supplier-workflow signs. | This workflow does not allocate receipts to invoices, and does not reverse the signs of supplier reconciliation. |
| CP-C6598C5D | `reconciliation-directory#reconciliationDirectoryCopy.*.assets.0` | مقارنة مكونات الأصول المقدمة بالأستاذ. | قارن مكونات الأصول الثابتة المرحلة بحساباتها في دفتر الأستاذ. | Compare supplied fixed-asset components with the GL. | Compare posted fixed-asset components with their accounts in the general ledger. |
| CP-6F7FCD59 | `reconciliation-directory#reconciliationDirectoryCopy.*.assets.1` | لا توليد سياسة استهلاك أو حسابها بدل المصدر. | لا يحدد تراصف سياسة الإهلاك ولا يحسب الإهلاك بدلًا من المصدر. | No creation or calculation of a depreciation policy in place of source evidence. | Tarasuf does not set a depreciation policy or calculate depreciation in place of the source. |
| CP-E80C0F84 | `reconciliation-directory#reconciliationDirectoryCopy.*.bank.0` | حركات بنك أو كشف البنك كما يصدره، ثم مسار مستقل للأرصدة وبنود التسوية. | قارن كشف البنك بدفتر النقدية، وراجع الأرصدة وبنود التسوية. | Bank movements or the bank statement as issued, and a separate balance and reconciliation-item workflow. | Compare the bank statement with the cashbook, and review the balances and reconciling items. |
| CP-F08DE850 | `reconciliation-directory#reconciliationDirectoryCopy.*.bank.1` | لا بند موازن مولد من الفرق، ولا إثبات أصالة البنك. | لا ينشئ تراصف بندًا موازنًا لتغطية الفرق، ولا يتحقق من أصالة كشف البنك. | No balancing item invented from a difference or proof of bank authenticity. | Tarasuf does not create a balancing item to cover a difference, and does not verify the authenticity of the bank statement. |
| CP-A366AAC6 | `reconciliation-directory#reconciliationDirectoryCopy.*.clearing.0` | حركات داخل حساب واحد بعلاقة مرجع أو قرار موثق. | راجع حركات الحساب الواحد وفق مراجعها والقرارات الموثقة. | Single-account movements with a reference relationship or documented decision. | Review one account’s movements by their references and documented decisions. |
| CP-8BA58868 | `reconciliation-directory#reconciliationDirectoryCopy.*.clearing.1` | صفر صافي الحساب لا يثبت اكتمال المقاصة. | وصول صافي الحساب إلى صفر لا يثبت اكتمال المقاصة. | A zero account net does not prove complete clearing. | An account net of zero does not prove that clearing is complete. |
| CP-EEC1C2C3 | `reconciliation-directory#reconciliationDirectoryCopy.*.gateway.0` | دفعة كاملة وإجمالي وصافي ورسوم مثبتة. | راجع إجمالي دفعة بوابة الدفع وصافيها ورسومها وفق الأدلة المقدمة. | A complete batch with evidenced gross, net and fees. | Review a payment gateway batch’s gross, net and fees against the supplied evidence. |
| CP-37BFD665 | `reconciliation-directory#reconciliationDirectoryCopy.*.gateway.1` | لا اختلاق رسوم أو اعتماد دفعة ناقصة. | لا يفترض تراصف رسومًا غير مثبتة، ولا يعتمد دفعة ناقصة. | No invented fees or approval of an incomplete batch. | Tarasuf does not assume fees that are not evidenced, and does not approve an incomplete batch. |
| CP-D3CB005A | `reconciliation-directory#reconciliationDirectoryCopy.*.gl-tb.0` | افتتاح وحركة وختام ومكونات مدين ودائن مستقلة. | قارن الأرصدة الافتتاحية والحركات والأرصدة الختامية بمكوناتها المدينة والدائنة. | Independent opening, movement, closing, debit and credit components. | Compare opening balances, movements and closing balances by their debit and credit components. |
| CP-C2C17702 | `reconciliation-directory#reconciliationDirectoryCopy.*.gl-tb.1` | حساب وأبعاد وفترة وطبقة ترحيل وعملة معلنة؛ لا طي المكونات إلى صافي. | تُجرى المقارنة وفق الحساب والأبعاد والفترة وطبقة الترحيل والعملة المحددة، دون اختزال المكونات المدينة والدائنة في صافي واحد. | A declared account, dimensions, period, posting layer and currency; no netting away components. | The comparison follows the specified account, dimensions, period, posting layer and currency, without reducing the debit and credit components to one net figure. |
| CP-9EE9A435 | `reconciliation-directory#reconciliationDirectoryCopy.*.intercompany.0` | حركة مثبتة بهوية الطرفين ونطاقها. | قارن المعاملات المتبادلة وفق هوية كل طرف ونطاق المعاملة. | Movements with proven identities and scope for both parties. | Compare reciprocal transactions by each party’s identity and the transaction scope. |
| CP-92271DD5 | `reconciliation-directory#reconciliationDirectoryCopy.*.intercompany.1` | تساوي مجموع الطرفين وحده لا يمنح اعتمادًا. | تساوي إجمالي الطرفين وحده لا يكفي لاعتماد المعاملات. | Equal party totals alone grant no approval. | Equal totals on both sides are not enough to approve the transactions. |
| CP-B41DA261 | `reconciliation-directory#reconciliationDirectoryCopy.*.limits` | نطاق هذا المسار | حدود التسوية | Workflow scope | Reconciliation limits |
| CP-0A41F1FC | `reconciliation-directory#reconciliationDirectoryCopy.*.payroll.0` | مسير مقدم ومكوناته والأستاذ ودليل صرف بنكي مستقل. | قارن مسير الرواتب المرحّل ومكوناته بالأستاذ وأدلة الصرف البنكي. | Supplied payroll components, GL and independent bank payout evidence. | Compare the posted payroll register and its components with the general ledger and bank payout evidence. |
| CP-30E9930D | `reconciliation-directory#reconciliationDirectoryCopy.*.payroll.1` | لا حساب ضرائب أو تنفيذ تحويل أو إثبات قبض الموظفين. | لا يحسب تراصف الضرائب أو ينفذ التحويلات البنكية أو يثبت استلام الموظفين لرواتبهم. | No tax calculation, transfer execution or proof that employees received payment. | Tarasuf does not calculate taxes, execute bank transfers, or prove that employees received their pay. |
| CP-78402243 | `reconciliation-directory#reconciliationDirectoryCopy.*.stock.0` | مقارنة سجل مخزون مرحّل بالأستاذ. | قارن سجل المخزون المرحّل بحساباته في دفتر الأستاذ. | Compare a posted inventory register with the GL. | Compare the posted inventory register with its accounts in the general ledger. |
| CP-7866FEB2 | `reconciliation-directory#reconciliationDirectoryCopy.*.stock.1` | لا احتساب FIFO أو تكلفة، ولا إثبات ملكية المخزون. | لا يحسب تراصف تكلفة المخزون أو يطبق طريقة الوارد أولًا صادر أولًا، ولا يثبت ملكية المخزون. | No FIFO, cost calculation or proof of inventory ownership. | Tarasuf does not calculate inventory cost or apply first-in, first-out, and does not prove ownership of inventory. |
| CP-6A96463C | `reconciliation-directory#reconciliationDirectoryCopy.*.supplier.0` | حركات المورد ومجموعات مثبتة مع أصل كل نتيجة. | قارن كشف المورد بسجلاتك، وراجع المطابقات والفروق ومصادرها. | Supplier movements and proven groups with original source evidence. | Compare the supplier statement with your records, and review the matches, differences and their sources. |
| CP-4D441623 | `reconciliation-directory#reconciliationDirectoryCopy.*.supplier.1` | تساوي المبلغ وحده لا يثبت هوية المستند؛ التخصيص الجزئي مسار مستقل. | تساوي المبالغ وحده لا يثبت تطابق المستندات. تخصيص الدفعات الجزئية له مسار مستقل. | Equal amounts alone do not prove document identity; partial allocation is separate. | Equal amounts alone do not prove that documents match. Partial payment allocation has its own workflow. |
| CP-E8569906 | `reconciliation-directory#reconciliationDirectoryCopy.*.tb-financial.0` | اتساق عرض ميزان المراجعة والمركز المالي المقدم. | افحص اتساق ميزان المراجعة مع قائمة المركز المالي المقدمة. | Consistency of the supplied trial balance and financial-position presentation. | Check that the trial balance is consistent with the supplied statement of financial position. |
| CP-72EC16A4 | `reconciliation-directory#reconciliationDirectoryCopy.*.tb-financial.1` | ليس شهادة عدالة القوائم أو اكتمالها. | لا يمثل الفحص رأيًا في عدالة عرض القوائم المالية أو اكتمالها. | No opinion on financial-statement fairness or completeness. | The check is not an opinion on the fairness or completeness of the financial statements. |
| CP-F7A5064D | `workspace#workspaceCopy.*.chooseFile` | اختر ملفًا | أضف الملف | (unchanged) |   |
| CP-CE2A01BA | `workspace#workspaceCopy.*.scope` | نطاق المقارنة | نطاق التسوية | (unchanged) |   |

## الدفعة 1: التصرف في كل سجل

| التصرف | العدد |
|---|---|
| Replace with supplied owner wording | 117 |
| Retain unchanged | 59 |
| Unrendered / deferred cleanup | 23 |
| Locked from R1 | 14 |
| Requires owner wording | 0 |
| المجموع | 213 |

بعد [الإغلاق](#إغلاق-الدفعة-1). كانت قبله: 101 و59 و23 و14، و16 تحتاج نص صاحب المشروع؛ وصلت السادسة عشرة كلها. وأُضيف نصان مشتركان جديدان خارج السجلات المئتين والثلاثة عشر.

العمود `disposition` و`owner_ar` في [copy-inventory.csv](ux-r2/copy-inventory.csv) يحملانه لكل صف.

### ما احتاج نص صاحب المشروع (16): وصل وطُبق في الإغلاق

الجدول كما كان قبل الإغلاق، للتاريخ.

| المعرف | المفتاح | العربي الحالي | English | السبب |
|---|---|---|---|---|
| CP-C6349F5F | `bank-adjustment#bankAdjustmentCopy.*.demo` | افتح مثال تسوية أرصدة اصطناعيًا | Open a synthetic balance reconciliation example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-44AAB484 | `fixed-assets#assetCopy.*.demo` | افتح مثال أصول اصطناعي | Open a synthetic asset example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-621BAA49 | `intercompany#intercompanyCopy.*.demo` | افتح مثالًا اصطناعيًا لمعاملات المنشآت | Open a synthetic intercompany example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-1AF63298 | `inventory-register#stockCopy.*.demo` | افتح مثال مخزون اصطناعي | Open a synthetic inventory example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-DACA7551 | `locales#*.bank.sample` | افتح مثال حركات بنك اصطناعيًا | Open synthetic bank movement example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-AE2AE2F0 | `locales#*.allocation.openSyntheticAllocationExample` | افتح مثال تخصيص اصطناعيًا | Open synthetic allocation example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-D3F146C7 | `locales#*.glTb.sample` | افتح مثالًا اصطناعيًا للأستاذ والميزان | Open synthetic GL/TB example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-A5EA41AE | `locales#*.glTb.sampleVertical` | افتح مثال الميزان بثلاثة صفوف | Open three-row TB example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-C5014931 | `locales#*.arDocuments.scopeSample` | افتح مثال رأس نطاق وتفاصيل | Open scope header and details example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-AD14669F | `locales#*.arDocuments.sample` | افتح مثالًا اصطناعيًا لذمم العملاء | Open synthetic AR example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-CE879B2E | `locales#*.clearing.sample` | افتح مثال مقاصة اصطناعيًا | Open synthetic clearing example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-318C468B | `locales#*.app.shell.footnotePrivacy` | الخصوصية وحدود النسخة | Privacy and version limits | Ambiguous action: a button in the supplier card that opens the privacy panel and names version limits; not a footer link, so «الخصوصية» was not applied |
| CP-C28A9DA6 | `locales#*.financial.syntheticExample` | افتح مثالًا اصطناعيًا | Open a synthetic example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-B00530DB | `payment-gateway#gatewayCopy.*.demo` | افتح مثالًا اصطناعيًا لبوابة الدفع | Open a synthetic gateway example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-1DC98852 | `payment-gateway#gatewayCopy.*.signedDemo` | افتح مثالًا اصطناعيًا لمبلغ موقّع | Open a synthetic signed amount example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |
| CP-0FB0A766 | `payroll#payrollCopy.*.demo` | افتح مثال رواتب اصطناعي | Open a synthetic payroll example | Owner label withheld: in Arabic the button is the only sign the example data is fictional; a «بيانات افتراضية» disclosure needs owner wording |

### بلا عرض: مؤجل للتنظيف (23)

| المعرف | المفتاح | العربي الحالي | English | السبب |
|---|---|---|---|---|
| CP-446BC471 | `fixed-assets#assetCopy.*.back` | عد إلى المطابقة | Back to reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-01CB332A | `intercompany#intercompanyCopy.*.back` | عُد إلى مساحة المورد | Back to supplier workspace | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-AA790DAD | `inventory-register#stockCopy.*.back` | عد إلى المطابقة | Back to reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-A919C8AC | `locales#*.bank.back` | تسوية المورد | Supplier reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-9681E50E | `locales#*.allocation.backToSuppliers` | عُد إلى الموردين | Back to suppliers | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-E887F26D | `locales#*.glTb.back` | تسوية الموردين | Supplier reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-B0AD2276 | `locales#*.arDocuments.back` | تسوية الموردين | Supplier reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-340ED2BC | `locales#*.clearing.back` | تسوية الموردين | Supplier reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-F9CDF557 | `locales#*.clearing.navigation` | نوع التسوية | Reconciliation type | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-A14F76B7 | `locales#*.brand.headings.cta` | ابدأ تسوية جديدة | Start a new reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-B353D207 | `locales#*.financial.back` | عُد | Back | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-F426C2A4 | `payment-gateway#gatewayCopy.*.back` | عُد إلى مساحة المورد | Back to supplier workspace | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-B59DD2F4 | `payroll#payrollCopy.*.back` | عد إلى المطابقة | Back to reconciliation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-4EDFA8BE | `reconciliation-directory#reconciliationDirectoryCopy.*.eyebrow` | مساحات العمل | Your workspaces | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-6B0CCDA4 | `reconciliation-directory#reconciliationDirectoryCopy.*.intro` | من أول مستند إلى ورقة العمل. مسارات مرتبة حول حساباتك، لتبدأ بما تريد مراجعته. | From the first document to the workpaper. Workflows organized around your accounts, so you can start with what matters. | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-78FAC57A | `reconciliation-directory#reconciliationDirectoryCopy.*.current` | تعمل الآن على | Current workspace | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-F1B4E22F | `reconciliation-directory#reconciliationDirectoryCopy.*.switch` | غيّر المسار | Change workflow | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-36B9EBE0 | `reconciliation-directory#reconciliationDirectoryCopy.*.close` | أغلق المسارات | Close workflows | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-9F43A2D6 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.relationships.1` | الموردون والعملاء والحسابات بين الشركات | Suppliers, customers and intercompany accounts | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-6C3FE9DE | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.money.1` | حركات الحسابات وتسوية الدفعات وتخصيصها | Account movements, settlement and allocation | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-429DCEF0 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.books.1` | من تفاصيل الأستاذ إلى عرض الأرصدة | From ledger detail to reported balances | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-F2C277B7 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.operations.1` | المخزون والأصول والرواتب مع أدلتها | Inventory, assets and payroll with their evidence | Kept: no consumer in the app shell; removal needs a dependency and test review |
| CP-3EB931AF | `workspace#workspaceCopy.*.sourceDetails` | تفاصيل المصدر وبصمته | Source details and fingerprint | Kept: no consumer in the app shell; removal needs a dependency and test review |

### باقٍ كما هو (59)

| المعرف | المفتاح | العربي الحالي | English | السبب |
|---|---|---|---|---|
| CP-C0FEEE2D | `intercompany#intercompanyCopy.*.compare` | افحص المعاملات المتبادلة | Check reciprocal transactions |   |
| CP-94D3AAC8 | `language#LANGUAGE_NAMES.*` | العربية | English | Language names; not addressed |
| CP-16990E0B | `locales#*.bank.restore` | استعد جلسة حركات البنك | Restore bank movement session |   |
| CP-8CB03DEF | `locales#*.bank.save` | احفظ جلسة حركات البنك | Save bank movement session |   |
| CP-B186913E | `locales#*.bank.compare` | قارن حركات البنك | Compare bank movements |   |
| CP-0C108939 | `locales#*.bank.choose` | اختر | Choose |   |
| CP-CE545AFB | `locales#*.allocation.entry` | تخصيص الدفعات | Payment allocation |   |
| CP-1B84BEAF | `locales#*.allocation.paymentAllocation` | تخصيص الدفعات | Payment allocation |   |
| CP-57FC61FA | `locales#*.allocation.choose` | اختر | Choose |   |
| CP-C27095F7 | `locales#*.glTb.compare` | افحص اتساق الأستاذ والميزان | Check GL and TB consistency | Owner wording identical; English reviewed |
| CP-256E9D98 | `locales#*.clearing.run` | افحص المقاصة | Check clearing |   |
| CP-6A30A213 | `locales#*.language.group` | لغة الواجهة | Interface language |   |
| CP-1434611A | `locales#*.brand.name` | تراصف | Tarasuf | Brand name; not addressed |
| CP-AF665F9F | `locales#*.brand.headings.upload` | ابدأ بملفي التسوية | Start with the two files |   |
| CP-3A85BDAD | `locales#*.brand.headings.confirm` | راجع البيانات قبل المقارنة | Check the data before comparing |   |
| CP-D5C723AF | `locales#*.brand.headings.review` | راجع الفروق بين السجلين | Review the differences between the two records |   |
| CP-5101EABE | `locales#*.brand.headings.export` | ورقة العمل جاهزة للمراجعة | Your workpaper is ready for review |   |
| CP-36EB2772 | `locales#*.brand.headings.process` | من الملفات إلى ورقة العمل | From files to workpaper | Owner: retain the landing process heading |
| CP-CBDDE064 | `locales#*.brand.headings.privacy` | ملفاتك تبقى على جهازك | Your files stay on your device | Owner: retain the landing privacy heading |
| CP-7942297D | `locales#*.upload.replace` | استبدل الملف | Replace file |   |
| CP-6A354BB9 | `locales#*.common.cancel` | ألغِ | Cancel |   |
| CP-818C3472 | `locales#*.common.close` | أغلق | Close |   |
| CP-59BE351F | `locales#*.scene.motionReducedLabel` | الحركة متوقفة حسب إعدادات تقليل الحركة | Animation is off because of your reduced-motion setting |   |
| CP-7BD73A0D | `locales#*.scene.playLabel` | شغّل الحركة التوضيحية | Play the illustration animation |   |
| CP-46B09D8C | `locales#*.scene.pauseLabel` | أوقف الحركة التوضيحية | Pause the illustration animation |   |
| CP-1790121F | `locales#*.scene.motionReduced` | الحركة متوقفة | Animation off |   |
| CP-C6B3072B | `locales#*.scene.play` | شغّل الحركة | Play animation |   |
| CP-0B1302A3 | `locales#*.scene.pause` | أوقف الحركة | Pause animation |   |
| CP-4F8AF128 | `locales#*.app.shell.skipLink` | انتقل إلى مساحة العمل | Skip to the workspace |   |
| CP-A2D4027B | `locales#*.app.shell.mainNav` | التنقل الرئيسي | Main navigation |   |
| CP-B1035408 | `locales#*.app.shell.navPrivacy` | الخصوصية | Privacy |   |
| CP-93A6EEFE | `locales#*.app.shell.localPill` | المعالجة على جهازك | Processed on your device |   |
| CP-93265160 | `locales#*.app.shell.resetTitle` | بدء تسوية جديدة | Start a new reconciliation |   |
| CP-6D29D839 | `locales#*.app.shell.resetCancel` | تابع الجلسة | Continue session |   |
| CP-8FFDE12C | `locales#*.app.shell.resetConfirm` | امسح الجلسة وابدأ من جديد | Clear session and start over |   |
| CP-B8D79D5B | `locales#*.app.shell.eyebrow` | مساحة العمل / تسوية الموردين | Workspace / Supplier reconciliation | Supplier breadcrumb; supplier-step structure stays until R6 |
| CP-CF3EFAFA | `locales#*.app.shell.beta` | نسخة تجريبية | Beta |   |
| CP-023B53A4 | `locales#*.app.shell.stepsNav` | خطوات التسوية | Reconciliation steps |   |
| CP-95AD6BED | `locales#*.app.shell.steps.0` | إضافة الملفات | Add files |   |
| CP-C8403965 | `locales#*.app.shell.steps.1` | تأكيد البيانات | Confirm data |   |
| CP-61BF4E81 | `locales#*.app.shell.steps.2` | مراجعة الفروق | Review differences |   |
| CP-95A4B0FE | `locales#*.app.shell.steps.3` | ورقة العمل | Workpaper |   |
| CP-74E77FFE | `locales#*.app.shell.stepDone` | — مكتملة | — completed | Fragment: appended after a step name for screen readers (« — مكتملة»); not addressed |
| CP-23EAFCF8 | `locales#*.app.shell.stepCurrent` | — المرحلة الحالية | — current step | Fragment: appended after a step name for screen readers; not addressed |
| CP-F73BFF1D | `locales#*.app.shell.stepLater` | — لاحقًا | — upcoming | Fragment: appended after a step name for screen readers; not addressed |
| CP-905D19B5 | `locales#*.app.upload.demoButton` | جرّب المثال | Try the sample |   |
| CP-6B2C13FC | `locales#*.app.results.prepareWorkpaper` | أعدّ ورقة العمل | Prepare the workpaper |   |
| CP-D866699C | `locales#*.financial.trialBalanceAndFinancialPosition` | ميزان المراجعة والمركز المالي | Trial balance and financial position |   |
| CP-806BEA7F | `locales#*.financial.checkMappingAndAmounts` | افحص الربط والمبالغ | Check mapping and amounts |   |
| CP-537CE686 | `locales#*.financial.saveSession` | احفظ الجلسة | Save session |   |
| CP-C878EFAD | `payment-gateway#gatewayCopy.*.compare` | افحص دفعة بوابة الدفع | Check gateway batch |   |
| CP-C3A52DF0 | `reconciliation-directory#reconciliationDirectoryCopy.*.supplierTitle` | تسوية الموردين | Supplier reconciliation |   |
| CP-42A180DA | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.relationships.0` | الأطراف والأرصدة | Parties & balances |   |
| CP-53DEBC35 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.money.0` | النقدية والمدفوعات | Cash & payments |   |
| CP-743CEF69 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.books.0` | الدفاتر والقوائم | Books & statements |   |
| CP-2ED76D84 | `reconciliation-directory#reconciliationDirectoryCopy.*.groups.operations.0` | السجلات التشغيلية | Operating records |   |
| CP-C8C152B0 | `workspace#workspaceCopy.*.advanced` | خيارات متقدمة | Advanced options |   |
| CP-D27E3A8C | `workspace#workspaceCopy.*.start` | ابدأ بمثال أو بجلسة محفوظة | Start with an example or a saved session |   |
| CP-437C7ED2 | `workspace#workspaceCopy.*.scopeDetails` | تفاصيل النطاق | Scope details |   |

### مقفل من R1 (14)

| المعرف | المفتاح | العربي الحالي | English | السبب |
|---|---|---|---|---|
| CP-D3B177D1 | `locales#*.brand.headings.heroLine1` | تسوياتك | Your reconciliations |   |
| CP-4AFF9632 | `locales#*.brand.headings.heroLine2` | في مكان واحد | in one place |   |
| CP-8F84EE7B | `locales#*.scene.illustration` | مشهد توضيحي للتسوية | Reconciliation illustration |   |
| CP-67DC779B | `locales#*.landing.description` | قارن سجلاتك المحاسبية وراجع الفروق ومصادرها. | Compare your accounting records and review the differences and their sources. |   |
| CP-AA58D510 | `locales#*.landing.start` | اختر نوع التسوية | Choose a reconciliation type |   |
| CP-AEB18745 | `locales#*.landing.howItWorks` | كيف يعمل تراصف؟ | How Tarasuf works |   |
| CP-6BD7FCCC | `locales#*.landing.privacyNote` | نعالج الملفات على جهازك، دون الحاجة إلى حساب. | We process files on your device, with no account needed. |   |
| CP-BB837E26 | `locales#*.app.shell.navHow` | كيف يعمل تراصف؟ | How Tarasuf works |   |
| CP-280100AF | `locales#*.app.shell.navStart` | اختر نوع التسوية | Choose a type |   |
| CP-68466B99 | `reconciliation-directory#reconciliationDirectoryCopy.*.title` | اختر نوع التسوية | Choose a reconciliation type |   |
| CP-4B99B17B | `stage-acts#stageActsCopy.*.title` | أمثلة على تحديات التسوية | Examples of reconciliation challenges |   |
| CP-D92448B9 | `stage-acts#stageActsCopy.*.mark` | بيانات افتراضية للتوضيح | Illustrative sample data |   |
| CP-980AB785 | `stage-acts#stageActsCopy.*.details` | تفاصيل المثال | Example details |   |
| CP-8FB063FD | `stage-acts#stageActsCopy.*.group` | أمثلة على تحديات التسوية | Examples of reconciliation challenges |   |

## أزرار المثال: محجوبة بالتحقق

القاعدة: لا يُحذف ما يدل على أن بيانات المثال وهمية لتقصير الزر، ويجب أن يسميها إفصاح قائم «بيانات افتراضية». فحصتُ كل مثال في المساحات الاثنتي عشرة بعد تحميله على البناء السابق: ماذا تقول الصفحة عن البيانات غير الزر نفسه.

| المساحة | زر المثال (قبل) | إشارة عربية بعد التحميل (غير أزرار المثال) | إشارة غير عربية |
|---|---|---|---|
| supplier | جرّب المثال | أنت تستخدم مثالًا للتجربة، وليس بيانات شركة أو معاملات حقيقية. راجع اتجاه المبالغ وإعدادات المقارنة قبل أن تقارن. | — |
| ar | افتح مثالًا اصطناعيًا لذمم العملاء | — | synthetic-ar-ledger.csv, synthetic-customer-statement.csv |
| ar | افتح مثال رأس نطاق وتفاصيل | — | synthetic-ar-scope-ledger.csv, synthetic-ar-scope-statement.csv |
| intercompany | افتح مثالًا اصطناعيًا لمعاملات المنشآت | — | — |
| bank | افتح مثال حركات بنك اصطناعيًا | — | — |
| bank | افتح مثال تسوية أرصدة اصطناعيًا | — | synthetic-balance-0.csv, synthetic-balance-1.csv, synthetic-balance-2.csv, synthetic-balance-3.csv, synthetic-balance-4. |
| gateway | افتح مثالًا اصطناعيًا لبوابة الدفع | — | — |
| gateway | افتح مثالًا اصطناعيًا لمبلغ موقّع | — | — |
| allocation | افتح مثال تخصيص اصطناعيًا | — | synthetic-allocation-0.csv, synthetic-allocation-1.csv, synthetic-allocation-2.csv, synthetic-allocation-0.csv · 2, synt |
| clearing | افتح مثال مقاصة اصطناعيًا | — | synthetic-clearing.csv |
| gl-tb | افتح مثالًا اصطناعيًا للأستاذ والميزان | — | synthetic-gl.csv, synthetic-tb.csv |
| gl-tb | افتح مثال الميزان بثلاثة صفوف | — | synthetic-gl.csv, synthetic-tb.csv |
| tb-financial | افتح مثالًا اصطناعيًا | — | — |
| stock | افتح مثال مخزون اصطناعي | — | — |
| assets | افتح مثال أصول اصطناعي | — | — |
| payroll | افتح مثال رواتب اصطناعي | — | — |

فقط مساحة الموردين فيها إفصاح عربي («أنت تستخدم مثالًا للتجربة…»)، ولا يقول «بيانات افتراضية». وفي العملاء والتخصيص والمقاصة والأستاذ وتسوية الأرصدة أسماء ملفات إنجليزية (`synthetic-…csv`) وحدها. وفي البقية لا شيء. والإشارة العربية الوحيدة في الإحدى عشرة هي نص أزرار المثال نفسها («اصطناعي»)، ومنها زر المثال الآخر حين يكون للمساحة مثالان، ورسالة المقاصة التي تقتبس زرها. فبقيت الأزرار الخمسة عشر بنصها، وأُعيدت لصاحب المشروع: إفصاح «بيانات افتراضية» يحتاج نصه وموضعه. وزر الموردين «جرّب المثال» كان كذلك أصلًا، وعنوانه «مثال جاهز للتجربة» طُبق لأنه لا يحذف إشارة.

## مراجعة المعادلة الإنجليزية

غُيّرت الإنجليزية حيث تبع المعنى العربي أو حيث كانت أقوى من الخرج، وبقيت حيث تقول الشيء نفسه.

| ما غُيّر | السبب |
|---|---|
| Workspace names, descriptions, limitations | Meaning follows the owner's Arabic |
| Reconcile balances and items → Calculate the balance reconciliation | "Reconcile" promised the outcome; the action calculates |
| Verify GL/TB consistency → Check GL and TB consistency | "Verify" claimed assurance |
| Match the statement to the cashbook → Compare the statement with the cashbook | "Match" named the result |
| Check inventory / GL → Compare inventory with the GL | The owner moved this action to «قارن» |
| Workflow scope → Reconciliation limits | The disclosure holds limits, not the declared scope |
| Privacy limits / Close privacy limits → Privacy / Close the privacy panel | Follows the owner's Arabic |
| Brand link, page title and description | Follows the owner's Arabic |

| ما بقي | السبب |
|---|---|
| Example buttons ("Open a synthetic … example") — until the closure | Equivalent, and "synthetic" was the fictional-data signal in English; the closure replaced both with the shared note |
| Restore, save and export buttons (e.g. "Restore AR session", "Download AR workpaper", "Export asset evidence") | Equivalent strength; more specific than the Arabic. The supplier labels are also clicked by CI audit runners |
| Compare AR documents, Check asset components / GL, Check payroll components / GL / bank, Check and compare | Same verb class as the Arabic; none overstates |
| Choose file, Comparison scope, New reconciliation, Cancel processing / operation, A ready-made sample heading | Equivalent; no overstatement |

## التحقق

على البناء النهائي لهذا الفرع، Chromium، باللغتين حيث يحدد الفحص:

| الفحص | النتيجة |
|---|---|
| `landing-hero-browser`، `reconciliation-entry-browser`، `startup-readiness-browser` | نجحت (أعيدت بعد آخر بناء) |
| `stage-acts-browser`، `type-stage-browser`، `unified-workspace-browser`، `domain-navigation-browser`، `workspace-loading`، `main-integration` | نجحت |
| إحصاء الواجهة وإحصاء البدء وفحص كل منهما لنفسه | نجحت: الأصناف صفر، والعدد واللوح كما هما |
| حزمة المتصفح `pnpm test:browser` (العلامة واللغة ودورة الحياة والمساحات) | نجحت (أعيدت بعد آخر بناء) |
| `evidence-thread`، `sheet-print`، `record-table`، `result-focus`، `result-map`، `alignment-strip`، `decision-platform`، `review-platform`، `inv-links` | نجحت |
| مشغل الكشوف الكبيرة في CI وفحص ورقته المستقل (`check_openxml.py`) | نجحا |
| طفرات نصوص الفصول (13) وواجهة الفصول (18) ومسرح النوع (20) | قُتلت كلها، ولا ناجٍ |
| الهوية البصرية، فحصها لنفسها بالوضعين | نجح |
| `pnpm test` | 3,270 من 3,270 |
| `pnpm lint`، `pnpm typecheck`، ربط فحوص CI، وزن البدء | نجحت |
| فحص الملاءمة: 12 مدخلًا × لغتان × 320 و390 و768 و1024 و1440 | لا فيض للصفحة في 120 حالة، والخطوط المحملة Noto Sans Arabic وThmanyah Serif Display وDM Serif Display. ولا التفاف جديد مقارنة ببناء R1 غير عنوان «حدود التسوية» الذي ورث موضع «نطاق هذا المسار» وعلامته الكاذبة نفسها (سهم داخل الملخص) |

**ما لم ينجح بطبيعته:** مقارنة الهوية البصرية ببناء R1 تختلف في الحالات الاثنتين والخمسين، لأن الدفعة تغير نصوصًا ظاهرة خارج المناطق المعلنة. عند 1440 بقي ارتفاع كل صفحة كما هو، فلم يتحرك التخطيط. وعند 390 قصرت الصفحات بين 34 و208 بكسلات حيث قصر النص أو حُذف (54 بكسلًا في الصفحة الأولى هي سطر التذييل المحذوف). وقُرئت مقاطع الفرق فكانت كلها النصوص المعتمدة: وصف القائمة و«حدود التسوية»، والتذييل، و«أضف الملف»، والأزرار. هذه نتيجة مقارنة لا نجاح.

**ما لا يتسع:** قائمة الأنواع عنصر `select` أصلي عرضه 150 بكسلًا عند 320. بالعربية يتسع كل اسم إلا «ميزان المراجعة والمركز المالي» (159 من 150، لم يتغير). وبالإنجليزية لا تتسع عند 320: Customer reconciliation 154، وIntercompany transactions 174، وPayment gateway reconciliation 207، وInventory reconciliation 154، وFixed asset reconciliation 162، وTrial balance and financial position 224 (ومعها عند 390: 224 من 220). كلها كانت أطول قبل الدفعة. وعنوان «المقاصة داخل حساب واحد» صار سطرين عند 390 بدل سطر. لم يُغير نص ولا حجم لأجلها.

**الإنجليزية التي صُححت للملاءمة:** «Calculate the balance reconciliation» و«Compare inventory with the GL» انكسرا سطرين عند 320 (232 و228 بكسلًا)، فصارا «Calculate the reconciliation» و«Compare inventory and GL»، سطرًا واحدًا، بفعل العربية نفسه.

## العقود التي لم تتغير

- `git diff` من `8e8b040`: لا ملف تحت `lib/reconciliation/`، ولا `lib/i18n/reconciliation-sheet.ts` ولا `inventory-pdf-workbook.ts` ولا `engine-catalog.ts` ولا `engine.ts`، ولا بيانات مجمدة تحت `audit/`، ولا `.github/`، ولا `public/`.
- عناوين الأوراق التسع يثبتها `SHEET_TITLES` في اختبار الورقة؛ والورقة المطبوعة وورقة الكشوف الكبيرة فُحصتا (أعلاه).
- رسائل المحرك باقية، ومنها في `lib/reconciliation/core.ts` «نطاق المقارنة» مرتين، فيبقى تباين مع عنوان «نطاق التسوية» يحتاج قرارًا في رسائل المحرك.
- معرفات المجالات والجلسات والبروتوكول (`supplier`، `gl-tb`، `mizan-accounting-v1`...) لم تُمس، والقائمة تختار بالمعرف لا بالاسم.

## المراجعة المستقلة وما صُحح

| الملاحظة | الحكم | ما فُعل |
|---|---|---|
| `scripts/brand-browser-cases.mjs` يطلب عنوان الصفحة العربي القديم | حاجبة | صُحح إلى «تراصف \| تسويات محاسبية»، ونجحت الحزمة |
| `index.html` يحمل العنوان والوصف القديمين قبل تحميل التطبيق | ينبغي | طُبق نص صاحب المشروع على `<title>` و`description`. وبقيت og وtwitter (نص المشاركة) لقرار مستقل |
| الدليل العام غير محدث | ينبغي | حُدث مع هذا التغيير |
| رابطان باسم «الخصوصية» إلى وجهتين (`#privacy` و`#privacy-details`) | ملاحظة | نص صاحب المشروع؛ يُعرض عليه |
| «التسوية البنكية» قد تُقرأ إنجازًا، و«جلسة تسوية البنك» قد تُقرأ المساحة كلها | ملاحظة | يُعرض على صاحب المشروع |
| «قارن سجلات العملاء» قد تُقرأ سجلات العملاء أنفسهم | ملاحظة | يُعرض على صاحب المشروع؛ والإنجليزية «Compare AR documents» باقية |
| «الإهلاك» مقابل «الاستهلاك» | ملاحظة | قرار مسرد |
| مصطلحات لم تُوحد بعد: «عدّل نطاق المقارنة»، و«ألغ …» في وحدات أخرى، و«نزّل ورقة العمل» في جملتين خارج الدفعة | ملاحظة | للدفعتين 2 و4 |
| تعبير FIFO في `language-browser-cases.mjs` صار بلا عمل | ملاحظة | لم يُغير؛ الإقرار بالنص الكامل أشد لا أضعف |

## الصور

قبل وبعد من البناءين (R1 وهذه الدفعة)، أُرسلت مع التقرير ولم تُضف إلى المستودع (الصور الثنائية تحتاج موافقة النشر العام): بدايات المساحات الاثنتي عشرة بالعربية عند 1440، وقائمة النوع مع «حدود التسوية» باللغتين، وأزرار ما بعد النتيجة في الأستاذ والبنك، والتذييل، ومساحتان عند 390.

## الدفعة 2: جرد المراجعة التالي

الدفعة الفرعية الأولى (مقدمات الأقسام والمساحات، مجمعة مع حدودها وأدوار مصادرها ومتى تظهر): [UX-R2-BATCH2-INTROS.ar.md](UX-R2-BATCH2-INTROS.ar.md).

نصوص المصدر الحالية بعد الدفعة 1، كما هي في الشيفرة، دون نص بديل. 1,152 صفًا: مقدمات الأقسام التسعة (H) 47، ومقدمات المساحات (C) 49، والنطاق والمدخلات المطلوبة (F) 318، والرفع وتسميات المصادر (E) 738. والجرد كاملًا بالمفتاح والمكون والعلامات وعمود فارغ لنص صاحب المشروع في [batch2-review.csv](ux-r2/batch2-review.csv). و«نطاق التسوية» (`workspaceCopy.*.scope`، CP-CE2A01BA) طُبق في الدفعة 1 بنص صاحب المشروع وعليه علامة في الجرد.

| المساحة | H | C | F | E | المجموع |
|---|---|---|---|---|---|
| supplier |   | 17 | 90 | 332 | 439 |
| ar |   | 3 | 7 | 27 | 37 |
| intercompany | 5 | 2 | 22 | 9 | 38 |
| bank |   | 8 | 47 | 119 | 174 |
| gateway | 5 | 2 | 19 | 21 | 47 |
| allocation | 5 | 3 | 4 | 13 | 25 |
| clearing | 5 | 3 | 6 | 7 | 21 |
| gl-tb | 5 | 2 | 10 | 27 | 44 |
| tb-financial | 5 | 1 | 19 | 38 | 63 |
| stock | 6 | 2 | 27 | 50 | 85 |
| assets | 5 | 2 | 21 | 37 | 65 |
| payroll | 6 | 2 | 26 | 31 | 65 |
| shared |   | 2 | 20 | 27 | 49 |

**ما يُبدأ به:** المقدمات أولًا، لأنها تُقرأ قبل كل شيء آخر وتحمل حدود المسار. والسياق في كل صف: المكون الذي يعرضه، ونوع الموضع، والعلامات.

### مقدمات أقسام المراجعة التسعة (H) (47)

| المعرف | المساحة | المفتاح | العربي | English | المكون | العلامات |
|---|---|---|---|---|---|---|
| CP-0808E3B2 | allocation | `allocation-advice#allocationAdviceCopy.*.check` | راجع أسطر الحوالة | Review the advice lines | `components/allocation-advice-panel.tsx` |   |
| CP-9FECCF09 | allocation | `allocation-advice#allocationAdviceCopy.*.intro` | مراجعة مقترحة allocation-advice-review-1، بجانب التخصيص أعلاه لا بدلًا منه، بالملفات الثلاثة وقراءاتها ونطاقها وقراراتها أنفسها. لكل سطر حوالة: هل خصصه قرار، وهل يتجاوز وحده ما بقي في دفعته أو فاتورته، وهل تتجاوز الأسطر المفتوحة على دفعته أو فاتورته معًا ما بقي فيها ومع أي أسطر يتنافس، وما توائمه: الدفعة والفاتورة والمبلغ أنفسها برقم سطر آخر. | Proposed review allocation-advice-review-1, beside the allocation above and not instead of it. The same three files, readings, scope and decisions. For every advice line: whether a decision already allocated it, whether it alone exceeds what is left on its payment or its invoice, whether the open lines on its payment or invoice together exceed what is left there and which lines it competes with, and which lines are its twins: the same payment, invoice and amount under another line ID. | `components/allocation-advice-panel.tsx` | engineering vocabulary;long (55 AR words);over slot budget |
| CP-DAFAFB93 | allocation | `allocation-advice#allocationAdviceCopy.*.limits` | للمراجعة فقط. لا يُختار سطر ولا يُحذف ولا يُدمج، ولا يُتخذ هنا قرار؛ والتخصيص أعلاه يحتفظ بقراراته وجلسته وExcel. والسطر الذي يسع يُعتمد دون أن يأخذ ما نُصح به سطر مفتوح آخر. وخطأ مصدر في أي مكان يرفض المراجعة، كما يرفض التخصيص أعلاه كل قرار. | Review only. No line is chosen, dropped or merged, and no decision is taken here; the allocation above keeps its decisions, session and Excel. A line that fits can be approved without taking what another open line was advised to take. A source error anywhere refuses the review, as the allocation above refuses every decision. | `components/allocation-advice-panel.tsx` | long (45 AR words) |
| CP-43B403DA | allocation | `allocation-advice#allocationAdviceCopy.*.summary` | (lines, fits, review, allocated) => `${lines} سطر حوالة: ${fits} تسع، و${review} للمراجعة، و${allocated} مخصصة.` | (lines , fits , review , allocated ) => `${lines} advice lines: ${fits} fit, ${review} to review, ${allocated} already allocated.` | `components/allocation-advice-panel.tsx` | template |
| CP-CB69DFBA | allocation | `allocation-advice#allocationAdviceCopy.*.title` | مراجعة أسطر الحوالة (ALL-1) | Remittance advice review (ALL-1) | `components/allocation-advice-panel.tsx` | engineering vocabulary |
| CP-3EA92345 | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.check` | راجع السجل | Review the register | `components/fixed-assets-sections-panel.tsx` |   |
| CP-2FAC3FAB | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.intro` | عائلة مقترحة fixed-assets-sections-1، بجانب المطابقة أعلاه لا بدلًا منها. ثلاثة ملفات: سجل بأقسام، لكل قسم منشأته ودفتر أصوله وعملته وتاريخ «كما في» وموقعه وفئته، ثم صف أعمدته، ثم صف لكل مكون من مكونات كل أصل (التكلفة والاستهلاك والانخفاض والقيمة الدفترية)، ومجاميع اختيارية، ثم صف نهايته؛ وخريطة فئات تضع كل فئة ومكون على حساب في GL بين تاريخين؛ وأرصدة GL. ويُقارن كل حساب بالمكونات التي تضعها خريطة الفئات عليه. لا يُحسب استهلاك، ولا يُشتق مكون غائب. | Proposed family fixed-assets-sections-1, beside the reconciliation above and not instead of it. Three files: a register of sections, each with its entity, asset ledger, currency, as-of date, location and category, a column row and one row for each component of each asset (cost, depreciation, impairment, carrying), optional section totals and an end row; a category map placing each category and component on a GL account, valid between two dates; and the GL balances. Each account is compared with the components its category map places on it. No depreciation is computed and no missing component is derived. | `components/fixed-assets-sections-panel.tsx` | engineering vocabulary;long (74 AR words);over slot budget |
| CP-94358897 | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللمطابقة أعلاه قراراتها وجلستها وExcel. ومتسق يعني متسقًا في هذا العقد المقترح على الملفات المعطاة، لا رأي مراجعة. وما لا يوضع يحجز كل حساب قد يصله، ولا يحجز غيره. | Review only. No decision is taken here, and the reconciliation above keeps its own decisions, session and Excel. Consistent means consistent under this proposed contract on the files given, not an audit opinion. What cannot be placed holds every account it could reach, and only those. | `components/fixed-assets-sections-panel.tsx` |   |
| CP-75452B4A | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.summary` | (accounts, consistent, difference, missing, held, sections, assets) => `${accounts} حسابًا: ${consistent} متسقة، و${difference} بفرق، و${missing} ناقصة، و${held} محجوزة. ${sections} قسمًا، و${assets} أصلًا.` | ( accounts , consistent , difference , missing , held , sections , assets , ) => `${accounts} accounts: ${consistent} consistent, ${difference} with a difference, ${missing} missing, ${held} held. ${sections} sections, ${assets} assets.` | `components/fixed-assets-sections-panel.tsx` | template |
| CP-CFAA8904 | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.title` | سجل الأصول بالأقسام (FA-1) | Asset register by section (FA-1) | `components/fixed-assets-sections-panel.tsx` | engineering vocabulary |
| CP-89B1D965 | clearing | `clearing-groups#clearingGroupsCopy.*.check` | اعرض مجموعات المقاصة | Show the clearing groups | `components/clearing-groups-panel.tsx` |   |
| CP-CB46C9E6 | clearing | `clearing-groups#clearingGroupsCopy.*.intro` | عائلة مقترحة clearing-groups-1، بجانب المقاصة أعلاه لا بدلًا منها، بالملف والقراءة والنطاق أنفسها. المجموعة كل حركات مرجع المقاصة الواحد، لا جزء منها؛ والحركة بلا مرجع مجموعة وحدها. والسطر المعيب لا يوقف إلا المجموعات التي يمسها حين تثبت قراءته ما يمسه: مرجعه مقروء وليس مجموعًا، والسطر غير مخفي، بلا صيغة ولا خلية بعد آخر عنوان، وليس العناوين نفسها. وكل خلية في هذا السطر مرجع محتمل. والسطر المعيب الذي لا يُعزل يوقف كل مجموعة، كما تفعل المقاصة أعلاه. | Proposed family clearing-groups-1, beside the clearing above and not instead of it. The same file, reading and scope. A group is every movement of one clearing reference, never a part of it; a movement without a reference is a group of its own. A faulty line holds only the groups it can touch when its own reading proves what it can touch: the reference is readable and is not a total, the line is not hidden, has no formula, no cell past the last heading and is not the headings again. Every cell of such a line is a possible reference. A faulty line that cannot be isolated holds every group, as the clearing above does. | `components/clearing-groups-panel.tsx` | engineering vocabulary;long (76 AR words);over slot budget |
| CP-BD344847 | clearing | `clearing-groups#clearingGroupsCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللمقاصة أعلاه قراراتها وجلستها وExcel. يجوز أن يتكرر رقم القيد على أسطر مختلفة؛ والأسطر المتساوية في كل خلية مختارة توقف مجموعتها ولا يُحذف منها شيء. وتُصفّى تعني تُصفّى بمرجع مقاصة صريح في هذا العقد المقترح، لا رأي مراجعة. | Review only. No decision is taken here, and the clearing above keeps its own decisions, session and Excel. A posting number may repeat on different lines; lines equal in every selected cell hold their group and none is dropped. Cleared means cleared by an explicit clearing reference under this proposed contract, not an audit opinion. | `components/clearing-groups-panel.tsx` | long (44 AR words) |
| CP-C0A10674 | clearing | `clearing-groups#clearingGroupsCopy.*.summary` | (groups, cleared, faulty, isolated) => `${groups} مجموعة: ${cleared} تُصفّى، و${groups - cleared} للمراجعة. ${faulty} سطرًا معيبًا، ${isolated} منها معزولة.` | ( groups , cleared , faulty , isolated , ) => `${groups} groups: ${cleared} cleared, ${groups - cleared} to review. ${faulty} faulty lines, ${isolated} of them isolated.` | `components/clearing-groups-panel.tsx` | template |
| CP-A38F8B5A | clearing | `clearing-groups#clearingGroupsCopy.*.title` | مجموعات المقاصة (CLR-1) | Clearing groups (CLR-1) | `components/clearing-groups-panel.tsx` | engineering vocabulary |
| CP-F3CA5BE5 | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.check` | راجع الدفعات | Review the batches | `components/payment-gateway-batches-panel.tsx` |   |
| CP-13AC968D | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.intro` | عائلة مقترحة payment-gateway-batches-1، بجانب تسوية الدفعة الواحدة أعلاه لا بدلًا منها. خمسة ملفات: معاملات البوابة وأدلة الرسوم، وكل صف يسمي دفعته؛ وصف تسوية لكل دفعة؛ وأسطر إيداع البوابة التي تقول أي دفعة يسددها كل إيداع وبكم؛ وإيداعات البنك، وكل منها يسمي إيداعه. الصف من الدفعة التي يسميها رقم الدفعة المكتوب فيه، ولا تُربط دفعة ولا إيداع بمبلغ ولا تاريخ. | Proposed family payment-gateway-batches-1, beside the single-batch reconciliation above and not instead of it. Five files: the gateway transactions and the fee evidence, each row naming its batch; one settlement row per batch; the gateway payout lines, saying which batch each payout pays and how much; and the bank credits, each naming its payout. A row belongs to the batch its Batch ID names. No batch, payout or credit is linked by amount or date. | `components/payment-gateway-batches-panel.tsx` | engineering vocabulary;long (59 AR words);over slot budget |
| CP-167AD40D | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.limits` | للقراءة والمراجعة فقط. لا قرار هنا، وللدفعة أعلاه قراراتها وجلستها وExcel. ومتسقة تعني متسقة في هذا العقد المقترح على الملفات المعطاة، لا رأي مراجعة. وخطأ صف في أي ملف يرفض المراجعة كلها. | Review only. No decision is taken here, and the batch above keeps its own decisions, session and Excel. Consistent means consistent under this proposed contract on the files given, not an audit opinion. A row error in any file refuses the whole review. | `components/payment-gateway-batches-panel.tsx` |   |
| CP-C62A5A84 | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.summary` | (batches, consistent, transit, payouts, unlinked) => `${batches} دفعة: ${consistent} متسقة، و${transit} في الطريق، و${batches - consistent - transit} للمراجعة. ${payouts} إيداعًا. ${unlinked} إيداعًا بنكيًا لا يسميه سطر إيداع.` | ( batches , consistent , transit , payouts , unlinked , ) => `${batches} batches: ${consistent} consistent, ${transit} in transit, ${batches - consistent - transit} to review. ${payouts} payouts. ${unlinked} bank credits no payout line names.` | `components/payment-gateway-batches-panel.tsx` | template |
| CP-3AB88703 | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.title` | دفعات البوابة وإيداعاتها (PG-1) | Gateway batches and deposits (PG-1) | `components/payment-gateway-batches-panel.tsx` | engineering vocabulary |
| CP-0D5C0308 | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.check` | افحص كل حساب | Check every account | `components/gl-tb-sections-panel.tsx` |   |
| CP-31793C09 | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.intro` | عائلة مقترحة: gl-tb-sections-1. تقرير تفاصيل الأستاذ أقسامًا يعيد كل منها عناوين نطاقه، وميزان مراجعة صفحاتٍ فيها صفوف حسابات ومجاميع. كل حساب بأبعاده الكاملة، كما كُتبا، يُقرر وحده: المكونات الستة وجسر كل مصدر أولًا، ثم المقارنة. ولا تصفية بين الحسابات. | Proposed family gl-tb-sections-1. A GL detail report in sections, each restating its own scope labels, and a trial balance in pages of account and total rows. Each account and its complete dimensions, as written, is decided on its own: the six components and each source’s bridge first, then the comparison. No netting between accounts. | `components/gl-tb-sections-panel.tsx` | engineering vocabulary;long (38 AR words);over slot budget |
| CP-6B95BEF6 | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel لهذه العائلة بعد، وملفات CSV وحدها، ولا يُعتمد هنا شيء. | Review only. Decisions, sessions and Excel are not available for this family yet. CSV files only. Nothing is approved here. | `components/gl-tb-sections-panel.tsx` |   |
| CP-A8D9D0D3 | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.run` | مشكلات توقف كل الحسابات | Problems that hold every account | `components/gl-tb-sections-panel.tsx` |   |
| CP-EFE4F5E8 | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.title` | عدة حسابات في تشغيل واحد: أقسام GL وصفحات الميزان | Several accounts in one run: GL sections and TB pages | `components/gl-tb-sections-panel.tsx` | over slot budget |
| CP-6593C711 | intercompany | `intercompany-batch#intercompanyBatchCopy.*.check` | افحص كل دفعة | Check every batch | `components/intercompany-batch-panel.tsx` |   |
| CP-0773B414 | intercompany | `intercompany-batch#intercompanyBatchCopy.*.intro` | عائلة مقترحة: intercompany-batch-1. يسمي تصريح الدفعات كل زوج من الشركات، ويحمل دفتر الشركة صفوفًا لعدة أطراف، وتربط أعضاء العلاقات الحركات داخل دفعة واحدة، واحدًا لمتعدد إن لزم. كل دفعة تُقرر وحدها، ولا تصفية بين العلاقات ولا بين الدفعات. | Proposed family intercompany-batch-1. A batch declaration names each entity pair; an entity ledger may hold rows for several counterparties; relation members link transactions inside one batch, one to many if needed. Each batch is decided on its own: no netting between relations or batches. | `components/intercompany-batch-panel.tsx` | engineering vocabulary;long (37 AR words);over slot budget |
| CP-3351FFBF | intercompany | `intercompany-batch#intercompanyBatchCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel للدفعات بعد، وملفات CSV وحدها، ولا يُعتمد هنا شيء. | Review only. Decisions, sessions and Excel are not available for batches yet. CSV files only. Nothing is approved here. | `components/intercompany-batch-panel.tsx` |   |
| CP-CCC2C835 | intercompany | `intercompany-batch#intercompanyBatchCopy.*.run` | مشكلات توقف كل الدفعات | Problems that hold every batch | `components/intercompany-batch-panel.tsx` |   |
| CP-19A464DE | intercompany | `intercompany-batch#intercompanyBatchCopy.*.title` | عدة أزواج شركات في تشغيل واحد | Several entity pairs in one run | `components/intercompany-batch-panel.tsx` |   |
| CP-B13320DA | payroll | `payroll-long-register#payrollLongRegisterCopy.*.check` | افحص المسير | Check the register | `components/payroll-long-register-panel.tsx` |   |
| CP-F9D64361 | payroll | `payroll-long-register#payrollLongRegisterCopy.*.intro` | العائلة المقترحة payroll-long-register-1. ملف CSV واحد من أقسام، يعيد كل منها نطاق المسير، وفيه سطر لكل موظف وأبعاده ومكون: استحقاق، أو استقطاع، أو مساهمة صاحب عمل، أو الصافي المطبوع؛ ثم مجاميع كل قسم ومجاميع التشغيل. كل موظف يُقرر وحده بمكوناته كلها: الصافي يجب أن يساوي الاستحقاق ناقص الاستقطاع، ومساهمة صاحب العمل لا تدخله. وكل مجموع مطبوع يُفحص بأسطره. | Proposed family payroll-long-register-1. One CSV of sections, each restating the run scope, with a line per employee, dimensions and component (earning, deduction, employer contribution or the printed net), each section’s totals and the run totals. Each employee is decided alone with every component: the net must equal earnings minus deductions, and the employer contribution never enters it. Every printed total is checked against its lines. | `components/payroll-long-register-panel.tsx` | engineering vocabulary;long (56 AR words);over slot budget |
| CP-E85324C9 | payroll | `payroll-long-register#payrollLongRegisterCopy.*.limits` | للمراجعة فقط. لا قرار ولا جلسة ولا Excel لهذه العائلة بعد، ولا تتصل بمقارنة GL ودليل الصرف أعلاه. CSV بترميز UTF-8 وحده. «متسق» معناه متسق مع هذا المسير بحسب العقد، لا إثبات دفع ولا قرار ولا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet, and it is not joined to the GL and bank payout comparison above. CSV in UTF-8 only. Consistent means consistent with this register under the contract, not a payment proof, a decision or an audit opinion. | `components/payroll-long-register-panel.tsx` | engineering vocabulary |
| CP-8DB5EAD0 | payroll | `payroll-long-register#payrollLongRegisterCopy.*.run` | ما يوقف كل الموظفين | What holds every employee | `components/payroll-long-register-panel.tsx` |   |
| CP-A820A191 | payroll | `payroll-long-register#payrollLongRegisterCopy.*.summary` | الموظفون بحسب الحالة | Employees by status | `components/payroll-long-register-panel.tsx` |   |
| CP-5A731938 | payroll | `payroll-long-register#payrollLongRegisterCopy.*.title` | مسير الرواتب الطويل (PAY-1) | Long payroll register (PAY-1) | `components/payroll-long-register-panel.tsx` | engineering vocabulary |
| CP-A90BDC3A | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.check` | افحص الجسور | Check the bridges | `components/inventory-movement-bridge-panel.tsx` |   |
| CP-7779118C | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.intro` | العائلة المقترحة inventory-movement-bridge-1. سجل حركة بسطر لكل افتتاح وحركة وختام لكل صنف وأبعاده، وملخص GL لحسابات المخزون. كل صنف وأبعاده يُقرر وحده بالكمية والقيمة: الافتتاح المطبوع والحركة المقيدة في الفترة يجب أن تبلغ الختام المطبوع. والتحويل لا يثبت إلا بطرفيه ولا يكون استلامًا للكيان، والمردود يسمي أصله، والوحدات لا تُحوّل. وكل حساب GL يُقارن مكونًا مكونًا. | Proposed family inventory-movement-bridge-1. A movement register with a line per opening, movement and closing of each item and dimensions, and a GL summary of the inventory accounts. Each item and dimensions is decided alone in quantity and in value: the printed opening plus the movements posted in the period must equal the printed closing. A transfer is proven only by both its sides and is never a receipt of the entity; a return must name its origin; units are never converted. Each GL account is compared component by component. | `components/inventory-movement-bridge-panel.tsx` | engineering vocabulary;long (53 AR words);over slot budget |
| CP-A5FA7C66 | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.limits` | للمراجعة فقط. لا قرار ولا جلسة ولا Excel لهذه العائلة بعد، ولا تتصل بمقارنة السجل المرحّل أعلاه. CSV بترميز UTF-8 وحده. لا يُستنتج تكلفة ولا تقييم ولا جرد ولا انخفاض، ولا يُغلق فرق من GL. «متسق» معناه متسق مع هذه الملفات بحسب العقد، لا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet, and it is not joined to the posted register comparison above. CSV in UTF-8 only. No costing, valuation, count or write-down is inferred, and a difference is never closed from the GL. Consistent means consistent with these files under the contract, not an audit opinion. | `components/inventory-movement-bridge-panel.tsx` | engineering vocabulary;long (42 AR words) |
| CP-C304BA0B | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.run` | ما يوقف كل المراكز أو الحسابات | What holds every position or account | `components/inventory-movement-bridge-panel.tsx` | over slot budget |
| CP-62FD399C | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.summary` | المراكز بحسب الحالة | Positions by status | `components/inventory-movement-bridge-panel.tsx` |   |
| CP-C8D17A00 | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.title` | جسور حركة المخزون (INV-2) | Movement bridges (INV-2) | `components/inventory-movement-bridge-panel.tsx` | engineering vocabulary |
| CP-6E4185BB | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.check` | افحص القائمة | Check the statement | `components/tb-financial-hierarchy-panel.tsx` |   |
| CP-AEADA3F0 | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.codes.TITLE` | عنوان له أب أو فئة أو مبلغ | A title has a parent, a class or an amount | `components/tb-financial-hierarchy-panel.tsx` |   |
| CP-2CC651E4 | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.intro` | عائلة مقترحة: tb-financial-hierarchy-1 على عقد FIN-1A. أربعة ملفات CSV: ميزان المراجعة، والخريطة المقترحة، ودليل العرض، وقائمة يسمّي كل صف فيها أباه (Node ID وParent ID وKind). مبلغ الأب ضابط على أبنائه المباشرين، لا مساهمة ثانية. وكل سطر طرفي يُحسب من حسابات الميزان المربوطة به بسياسة إشارة فئتها. | Proposed family tb-financial-hierarchy-1 on the FIN-1A contract. Four CSV files: the trial balance, the proposed mapping, the presentation evidence, and a statement whose every row names its parent (Node ID, Parent ID, Kind). A parent’s amount is a control over its own children, never a second contribution. Each leaf is computed from the TB accounts mapped to it, by the sign policy of its class. | `components/tb-financial-hierarchy-panel.tsx` | engineering vocabulary;long (41 AR words);over slot budget |
| CP-04192366 | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.limits` | للمراجعة فقط. لا قرارات ولا جلسة ولا Excel لهذه العائلة بعد. CSV بترميز UTF-8، وعملات بمنزلتين وحدها. «مؤهلة» تعني اتساقًا مع الأدلة المقدمة وفق العقد، لا قرارًا ولا اكتمالًا ولا رأي تدقيق. | Review only. Decisions, sessions and Excel are not available for this family yet. CSV in UTF-8, two-decimal currencies only. Eligible means consistent with the supplied evidence under the contract, not a decision, completeness or an audit opinion. | `components/tb-financial-hierarchy-panel.tsx` | engineering vocabulary |
| CP-6B82EAA6 | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.title` | قائمة المركز المالي الهرمية (FIN-1) | Hierarchical statement of financial position (FIN-1) | `components/tb-financial-hierarchy-panel.tsx` | engineering vocabulary;over slot budget |

### مقدمات المساحات (C) (49)

| المعرف | المساحة | المفتاح | العربي | English | المكون | العلامات |
|---|---|---|---|---|---|---|
| CP-3DEA55BB | allocation | `allocation-workflow-handoff#allocationWorkflowHandoffCopy().*.intro` | الأسماء والبصمات التالية تخص مصادر المقارنة، وهي سياق للمراجعة فقط. لم تُنقل ملفات أو مبالغ أو حركات أو قرارات اعتماد إلى سجل التخصيص. | These names and hashes identify comparison sources for review context only. No files, amounts, movements or approval decisions were transferred into the allocation ledger. | `components/allocation-workspace.tsx` | over slot budget |
| CP-8D42153D | allocation | `locales#*.allocation.intro` | وزع القيمة المتاحة على الفواتير بدليل أو قرار بشري. | Allocate available value to invoices with explicit evidence or human review. | `components/allocation-workspace.tsx` |   |
| CP-65570172 | allocation | `locales#*.allocation.introDetail` | المخصص + المتبقي = المتاح لكل طرف. | Allocated + remaining = available for each side. | `components/allocation-workspace.tsx` |   |
| CP-BEFC0049 | ar | `locales#*.arDocuments.fields.description` | الوصف | Description | `components/ar-workspace.tsx` |   |
| CP-0E81E046 | ar | `locales#*.arDocuments.intro` | قارن سجل ذمم العملاء بكشف العميل الصادر عن الشركة نفسها. | Compare a company AR ledger with its company-issued customer statement. | `components/ar-workspace.tsx` |   |
| CP-6ADFDEFE | ar | `locales#*.arDocuments.introDetail` | تُقرأ المقارنة من منظور ذمة البائع. تبقى الملفات محلية؛ لا تنشأ قيود أو تخصيصات دفعات. | The comparison takes the seller receivable perspective. Files stay local; no postings or payment allocations are created. | `components/ar-workspace.tsx` | over slot budget |
| CP-AA88A86C | assets | `fixed-assets#assetCopy.*.intro` | قارن الكلفة والاستهلاك المتراكم والانخفاض والصافي المقدمة. | Compare supplied cost, accumulated depreciation, impairment and net. | `components/fixed-assets-workspace.tsx` |   |
| CP-FEA301CE | assets | `fixed-assets#assetCopy.*.introDetail` | يفحص كل مكون وحساب ودليله مستقلًا؛ لا يخفي تطابق الصافي فرق المكونات. | Each evidenced component/account is checked independently; matching net values cannot hide component differences. | `components/fixed-assets-workspace.tsx` |   |
| CP-B5BBE479 | bank | `bank-adjustment#bankAdjustmentCopy.*.intro` | أضف أرصدة افتتاح وختام مستقلة وسجل بنود التسوية ودليلها الأصلي. كل دورة بند كاملة تحتاج مراجعة مؤرخة؛ تبقى الفروق ظاهرة ولا تنشأ مبالغ لتغطيتها. | Add independent opening and closing balances, the reconciliation-item ledger and its original evidence. Each complete item lifecycle requires a dated review. Differences remain visible; amounts are never invented. | `components/bank-adjustment-workspace.tsx` | over slot budget |
| CP-2A54D66D | bank | `bank-map#bankMapCopy.*.intro` | رفضت القراءة المعلنة صف العناوين في هذا الدفتر. اختر صف العناوين وعمود كل دور بيدك، أو خريطة محفوظة باسمها. لا يقترح تراصف دورًا من عنوان، ولا يقرأ بخريطة لا تناسب الملف. | The declared reading refused this cashbook's header row. Choose the header row and a column for each role by hand, or a saved map by its name. Tarasuf proposes no role from a label, and reads nothing with a map that does not fit the file. | `components/bank-cashbook-columns.tsx` | over slot budget |
| CP-012D00D0 | bank | `bank-map#bankMapCopy.*.roles.description` | البيان | Description | `components/bank-cashbook-columns.tsx` |   |
| CP-F242F193 | bank | `bank-review#bankReviewCopy.*.intro` | الحالات التي تنتظر قرارك، مجموعةً بالسبب واتجاه الأعضاء وعددهم في كل جانب، وفي تباعد التاريخ بعدد الأيام. الاستثناءات التي لا تُقبل كما هي أولًا، ثم الاقتراحات، والأثر الأكبر أولًا في كل منهما. | The cases awaiting your decision, grouped by reason, member directions and the number of members on each side, and for a date gap by its days. Exceptions that cannot be accepted as they stand come first, then suggestions, the largest impact first in each. | `components/bank-statement-workspace.tsx` | over slot budget |
| CP-CE7C1704 | bank | `bank-sheet#bankSheetCopy.*.screen.intro` | أدخل رصيد حساب البنك في دفاترك بنهاية فترة الكشف لتُعد الورقة. تسرد الورقة كل بند لم يُصفَّ، ولا تُخفي فرقًا بقيد موازن أو سماحية. | Enter the bank account's balance in your books at the statement period end to build the sheet. It lists every item not cleared and never hides a difference with a balancing entry or a tolerance. | `components/bank-statement-workspace.tsx` | over slot budget |
| CP-5D392A37 | bank | `bank-statement#bankStatementCopy.*.tolerance.intro` | إن أعلنتها، يُعد فرق صغير بين حركة الكشف وقيدها تحت المرجع نفسه مطابقةً ضمن السماحية، بمبلغيه وفرقه. لا تصنع زوجًا، ولا تغير مبلغًا، ولا تُخفي الفرق من الورقة. وإن زاد مجموع الفروق على حد الفترة لم يُسمح بأي منها. | If you declare one, a small difference between a statement movement and its cashbook entry under the same reference counts as a match within the tolerance, with both amounts and its difference. It makes no pair, changes no amount and does not hide the difference from the sheet. If the differences add up to more than the period limit, none of them is tolerated. | `components/bank-statement-workspace.tsx` | long (39 AR words);over slot budget |
| CP-F99D498C | bank | `locales#*.bank.intro` | قارن حساب بنك واحدًا بعملة وفترة واحدة مع دفتر نقدية مالك الحساب. | Compare one bank account in one currency and period with the owner’s cashbook. | `components/bank-workspace.tsx` |   |
| CP-9C6522E8 | bank | `locales#*.bank.introDetail` | يلزم دليل هوية المصدر والأدوار المالية الصريحة، وتبقى الملفات محلية. | Local source identities and explicit financial roles are required. | `components/bank-workspace.tsx` |   |
| CP-3CE6158E | clearing | `locales#*.clearing.description` | الوصف | Description | `components/clearing-workspace.tsx` |   |
| CP-FFD25A26 | clearing | `locales#*.clearing.intro` | اربط الحركات المتعادلة بمرجع مقاصة صريح أو قرار مراجعة موثق. | Clear offsetting movements by an explicit clearing reference or a review decision. | `components/clearing-workspace.tsx` |   |
| CP-94F6217B | clearing | `locales#*.clearing.introDetail` | تبقى الملفات محلية؛ لا ينشئ النظام قيودًا. | Files stay local; no postings are created. | `components/clearing-workspace.tsx` |   |
| CP-CBD190DC | gateway | `payment-gateway#gatewayCopy.*.intro` | راجع دفعة تسوية واحدة من المبيعات والمرتجعات إلى الإيداع في البنك. | Review one settlement batch from sales and refunds to its bank credit. | `components/payment-gateway-workspace.tsx` |   |
| CP-A3777F7A | gateway | `payment-gateway#gatewayCopy.*.introDetail` | تُقرأ معها تفاصيل رسوم مستقلة وملخص البوابة، وتبقى جميع السجلات الأصلية ظاهرة. | Independent fee detail and the gateway summary are read with it; every original record stays visible. | `components/payment-gateway-workspace.tsx` |   |
| CP-A18015FE | gl-tb | `locales#*.glTb.intro` | تحقق من حساب واحد ضمن نطاق معلن. | Verify one account in a declared scope. | `components/gl-tb-workspace.tsx` |   |
| CP-5CD8364B | gl-tb | `locales#*.glTb.introDetail` | يبقى الافتتاح ومدين ودائن الفترة والختام منفصلين في كل مصدر. الملفات محلية. | Opening balances, period debit and credit, and closing balances remain separate in each source. Files stay local. | `components/gl-tb-workspace.tsx` |   |
| CP-FF01E65A | intercompany | `intercompany#intercompanyCopy.*.intro` | قارن دفترَي منشأتين منفصلتين بمعرفات معاملات متبادلة وأدلة علاقة مستقلة. | Compare two separate entities by reciprocal IDs and independent relationship evidence. | `components/intercompany-workspace.tsx` |   |
| CP-65BD777C | intercompany | `intercompany#intercompanyCopy.*.introDetail` | راجع كل معاملة مورّدة، بما فيها المبالغ الصفرية. | Review every supplied transaction, including zero amounts. | `components/intercompany-workspace.tsx` |   |
| CP-2C9BD775 | payroll | `payroll#payrollCopy.*.intro` | افحص الإجمالي والخصومات ومساهمة صاحب العمل والصافي المقدمة. | Check supplied gross, deductions, employer contributions and net. | `components/payroll-workspace.tsx` |   |
| CP-09C56470 | payroll | `payroll#payrollCopy.*.introDetail` | تقارن سبعة مكونات للمصروف والالتزامات والصرف مستقلة؛ لا يخفي تصفير الالتزام خطأ مرحلتي الإثبات والصرف. | Seven expense, liability and disbursement components are compared separately; clearing a liability to zero cannot hide two wrong phases. | `components/payroll-workspace.tsx` | over slot budget |
| CP-F893AB8C | shared | `locales#*.upload.description.0` | الكشف الذي استلمته من المورد | The statement you received from the supplier | `components/source-upload.tsx` |   |
| CP-DBFD61B3 | shared | `locales#*.upload.description.1` | التقرير المستخرج من نظامك المحاسبي | The report exported from your accounting system | `components/source-upload.tsx` |   |
| CP-4E3DA6C3 | stock | `inventory-register#stockCopy.*.intro` | قارن القيم المرحلة المقدمة لكل حساب وأبعاده الكاملة بربط مثبت. | Compare supplied posted carrying values by evidenced account and complete dimensions. | `components/inventory-register-workspace.tsx` |   |
| CP-804C9934 | stock | `inventory-register#stockCopy.*.introDetail` | تبقى الكميات منفصلة بحسب الصنف والوحدة والدقة. | Quantities stay separate by item, unit and precision. | `components/inventory-register-workspace.tsx` |   |
| CP-1B791220 | supplier | `invoice-overlap-review#invoiceOverlapIntegratedCopy().*.intro` | تدخل المجموعات التي تعتمدها صراحةً هنا في المقارنة الرئيسية وتملك صفوفها كاملةً. راجع كل المنافسين والباقي قبل قرار المكوّن؛ تساوي المجموع لا يوزّع مبالغ بين الأعضاء ولا يخصص دفعات. العملة ودقتها من إعدادات المصادر الرئيسية. | Groups explicitly approved here become part of the main comparison and own their complete source rows. Review every competitor and residual before a component decision; equal totals do not distribute amounts between members or allocate payments. Currency and precision come from the main source settings. | `components/invoice-overlap-review.tsx` | over slot budget |
| CP-34344AFB | supplier | `invoice-overlap-review#invoiceOverlapReviewCopy().*.intro` | ورقة مراجعة مستقلة للمجموعات المقبولة وباقي الحركات. ابحث في الورقتين المحددتين وراجع كل المرشحات والصفوف المتبقية قبل تسجيل قرار كامل للمكوّن. تظل مقارنة التطبيق الحالية مستقلة عن هذه الورقة؛ ظهور المرشح لا يعتمد مطابقة. | An independent review workpaper for accepted groups and remaining movements. Search the two selected sheets and review every candidate and residual row before recording a complete component decision. The current app comparison remains separate from this workpaper; a candidate does not approve a match. | `components/invoice-overlap-review.tsx` | over slot budget |
| CP-8D4BBF62 | supplier | `locales#*.app.shell.stepIntro.0` | أضف كشف المورد وتقرير حساباتك لمقارنة الحركات ومراجعة الفروق. | Add the supplier statement and your AP report to compare transactions and review the differences. | `app/page.tsx` |   |
| CP-91C4EA5E | supplier | `locales#*.app.shell.stepIntro.1` | راجع البيانات المستخرجة من الملفين وأكمل ما يحتاج تأكيدك. | Review the data extracted from both files and complete anything that needs your confirmation. | `app/page.tsx` |   |
| CP-C7B0B8CF | supplier | `locales#*.app.shell.stepIntro.2` | راجع الحركات ومصادرها وتأكد من سبب كل مطابقة. | Review the transactions and their sources, and check the reason for each match. | `app/page.tsx` |   |
| CP-420854BD | supplier | `locales#*.app.shell.stepIntro.3` | نزّل ملف Excel يجمع النتائج ومصادرها وملاحظات المراجعة. | Download an Excel file with the results, their sources, and the review notes. | `app/page.tsx` |   |
| CP-3719C59B | supplier | `locales#*.importAssistant.fields.description` | الوصف | Description | `components/import-assistant.tsx` |   |
| CP-9D79B07A | supplier | `locales#*.visualAccounting.intro` | مسار تجريبي لصورة PNG واحدة راجعت قيمها وصفوفها. نتحقق من كل قيمة مجددًا، وتبقى الخلايا غير المقروءة للمراجعة. | An experimental path for one PNG with manually reviewed values and rows. Each value is checked again; unreadable cells remain for review. | `components/visual-accounting-review.tsx` | over slot budget |
| CP-EBB2BB93 | supplier | `locales#*.visualReader.intro` | يستخرج كلمات عربية وإنجليزية من صور PNG وJPEG وملفات PDF المصوّرة، ويعرض موضعها في الأصل. تعمل القراءة على جهازك. | Extracts Arabic and English words from PNG and JPEG images and scanned PDFs, and shows where each word appears in the original. Reading runs on your device. | `components/visual-reader.tsx` | over slot budget |
| CP-DF0C3EB6 | supplier | `locales#*.visualReview.intro` | اختر كلمة وحدد نوعها ثم راجعها مع القصاصة. تغيير القيمة يلغي تأكيدها السابق. يحفظ هذا السجل مراجعتك فقط ولا يعتمد حركات أو مطابقات. | Select a word, choose its role and check it against the crop. Editing a value clears its previous review. This record saves your checks only; it does not approve transactions or matches. | `components/visual-region-review.tsx` | over slot budget |
| CP-C431E9DE | supplier | `locales#*.visualTable.intro` | خطوة تجريبية لتحديد جدول واحد في صورة PNG وحصر صفوفه. اربط القيم بقصاصات راجعتها، وصنّف الإجماليات والصفوف غير المقروءة. هذا السجل لا يدخل في التسوية بعد. | An experimental step for delimiting one table in a PNG image and accounting for its rows. Link values to reviewed crops, and identify totals and unreadable rows. This record does not enter reconciliation yet. | `components/visual-table-review.tsx` | over slot budget |
| CP-DEF8C3E4 | supplier | `multiline-source-review#multilineSourceReviewCopy().*.intro` | مراجعة محدودة لفاتورة نصية واحدة بعملة الريال السعودي. ينتج التطبيق نسخة CSV مشتقة للتطوير بعد قرار مراجعة منفصل. | A bounded review of one text invoice in Saudi riyals. Apply produces a derived development CSV after a separate review decision. | `components/multiline-source-review.tsx` | over slot budget |
| CP-6C011C0F | supplier | `running-balance-review#runningBalanceCopy.*.description` | الوصف | Description | `components/running-balance-review.tsx` |   |
| CP-1D6E13C6 | supplier | `running-balance-review#runningBalanceCopy.*.intro` | راجع تسلسل الكشف وأرصدة الافتتاح والترحيل والختام، ثم احفظ قراءة مشتقة بأدلتها. | Review the statement sequence and opening, carried and closing balances, then save a derived reading with its evidence. | `components/running-balance-review.tsx` |   |
| CP-3699C637 | supplier | `section-derived-review#sectionDerivedReviewCopy().*.intro` | حدد اقتراحات المرجع التي راجعتها، وسجل قرار المراجع، ثم طبّق القرار لإنشاء ملفات مشتقة منفصلة. لا تلحق هذه اللوحة الملفات بالتسوية المالية تلقائياً. | Select the reference proposals you reviewed, record the reviewer decision, then apply it to create separate derived files. This panel does not automatically attach them to financial reconciliation. | `components/section-derived-review.tsx` | over slot budget |
| CP-9891A7CA | supplier | `source-structure-review#sourceStructureReviewCopy().*.intro` | مرشحات للمراجعة من الورقتين المحددتين في الملفات الأصلية. لا يفحص البحث الأوراق الأخرى، ولا تعد المرشحات مطابقة أو توزيعاً أو اعتماداً ولا تغيّر مراجع الحركات. | Review candidates from the two selected sheets of the original files. The search does not inspect other sheets. Candidates are not matches, allocations or approvals, and do not change transaction references. | `components/source-structure-review.tsx` | over slot budget |
| CP-646A78A3 | supplier | `split-section-review#splitSectionReviewCopy().*.intro` | راجع الأعمدة الأصلية الخمسة حرفياً وكل حركة بما فيها الصفر. تنشئ هذه اللوحة قراءة مشتقة منفصلة دون اعتماد مالي أو إلحاق تلقائي بالتسوية. | Review the original five literal columns and every movement, including zero amounts. This creates a separate derivative and does not approve or attach it to financial reconciliation. | `components/split-section-review.tsx` | over slot budget |
| CP-FB08E43D | tb-financial | `locales#*.financial.introDetail` | تساوي الإجماليات وحده لا يثبت صحة التصنيف. | Equal totals alone do not prove classification. | `components/tb-financial-workspace.tsx` |   |

### النطاق والمصادر (F وE): الصفوف ذات العلامات (61 من 1056)

البقية في ملف الجرد. العلامات آلية: مفردات هندسية، أو طول فوق 35 كلمة، أو شرطة طويلة، أو فوق الطول المقترح للموضع، أو جزء يُركّب مع غيره، أو اختلاف المتغيرات بين اللغتين.

| المعرف | الفئة | المساحة | المفتاح | العربي | English | العلامات |
|---|---|---|---|---|---|---|
| CP-5D9C09A7 | E | ar | `locales#*.arDocuments.pdfLimits` | يمكن أن يكون كشف العميل ملف PDF الذي تطبعه الشركة، نصًا يُقرأ قسمًا قسمًا. يُقارن القسم الذي يساوي رأسه النطاق المؤكد وحده، وتبقى أقسام العملاء الآخرين في الجرد. أي خطأ في أي موضع من الكشف يوقف كل مطابقة آلية. | The customer statement may instead be the PDF the company prints: a text PDF read section by section. Only the section whose header equals the confirmed scope is compared; sections of other customers stay in the inventory. Any error anywhere in the statement holds every automatic match. | long (38 AR words) |
| CP-10FA60E9 | E | assets | `fixed-assets-sections#fixedAssetsSectionsCopy.*.scopeFields.asOf` | كما في (YYYY-MM-DD) | As of (YYYY-MM-DD) | engineering vocabulary |
| CP-02FA77B5 | E | bank | `bank-map#bankMapCopy.*.used` | الأعمدة التي قُرئ بها الدفتر | Columns the cashbook was read with | over slot budget |
| CP-5A9675BB | E | bank | `bank-statement#bankStatementCopy.*.acceptLimit` | القبول متاح للاقتراح بالمبلغ والتاريخ ولتباعد التاريخ تحت مرجع واحد فقط. فرق المبلغ وتعارض الاتجاه والمجموعات المتعددة تُرفض أو تبقى للمراجعة. وفي البنود المرحّلة يُقبل تقابل المرجع واقتراح المبلغ فقط. | Accepting is available only for an amount and date suggestion or a date gap under one reference. An amount difference, a direction conflict and groups of several members are rejected or stay for review. For carried items, only a reference pairing and an amount suggestion can be accepted. | over slot budget |
| CP-301E5713 | E | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.scopeFields.asOf` | كما في (YYYY-MM-DD) | As of (YYYY-MM-DD) | engineering vocabulary |
| CP-895BBF39 | E | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.scopeFields.end` | نهاية الفترة (YYYY-MM-DD) | Period end (YYYY-MM-DD) | engineering vocabulary |
| CP-F981B03C | E | gateway | `payment-gateway-batches#paymentGatewayBatchesCopy.*.scopeFields.start` | بداية الفترة (YYYY-MM-DD) | Period start (YYYY-MM-DD) | engineering vocabulary |
| CP-B4B52A68 | E | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.scopeFields.end` | نهاية فترة التشغيل (YYYY-MM-DD) | Run period end (YYYY-MM-DD) | engineering vocabulary |
| CP-A6D9B5B1 | E | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.scopeFields.start` | بداية فترة التشغيل (YYYY-MM-DD) | Run period start (YYYY-MM-DD) | engineering vocabulary;over slot budget |
| CP-0C373CF0 | E | payroll | `payroll-long-register#payrollLongRegisterCopy.*.scopeFields.Payment date` | تاريخ دفع المسير الطويل (YYYY-MM-DD) | Register payment date (YYYY-MM-DD) | engineering vocabulary |
| CP-5DB536F6 | E | payroll | `payroll-long-register#payrollLongRegisterCopy.*.scopeFields.Payroll posting date` | تاريخ قيد المسير الطويل (YYYY-MM-DD) | Register posting date (YYYY-MM-DD) | engineering vocabulary |
| CP-1982416B | E | payroll | `payroll-long-register#payrollLongRegisterCopy.*.scopeFields.Period end` | نهاية فترة المسير الطويل (YYYY-MM-DD) | Register period end (YYYY-MM-DD) | engineering vocabulary |
| CP-8D8F66C2 | E | payroll | `payroll-long-register#payrollLongRegisterCopy.*.scopeFields.Period start` | بداية فترة المسير الطويل (YYYY-MM-DD) | Register period start (YYYY-MM-DD) | engineering vocabulary |
| CP-1E58275C | E | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.scopeFields.Period end` | نهاية فترة الجسور (YYYY-MM-DD) | Bridges period end (YYYY-MM-DD) | engineering vocabulary |
| CP-B06B97B3 | E | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.scopeFields.Period start` | بداية فترة الجسور (YYYY-MM-DD) | Bridges period start (YYYY-MM-DD) | engineering vocabulary |
| CP-EBD8CE30 | E | stock | `inventory-register#stockCopy.*.sourceColumn` | عمود | Column | fragment (concatenated) |
| CP-49EDA063 | E | supplier | `locales#*.app.scope.cutoffFrom` | (side , row ) => `مأخوذ من ${sides[side]}، صف ${row}.` | (side , row ) => `Taken from ${inSentence[side]}, row ${row}.` | template;placeholder-mismatch |
| CP-413EEBB0 | E | supplier | `locales#*.app.source.chosenFormat` | الصيغة التي اخترتها. | The format you chose. | fragment (concatenated) |
| CP-AF272B2B | E | supplier | `locales#*.app.source.dateFormatIn` | (side ) => `صيغة التاريخ في ${sides[side]}` | (side ) => `Date format in ${inSentence[side]}` | template;placeholder-mismatch |
| CP-A6564B96 | E | supplier | `locales#*.app.source.decimalComma` | 1.234,56 — الفاصلة عشرية | 1.234,56 — decimal comma | em dash |
| CP-37CFB94D | E | supplier | `locales#*.app.source.decimalPoint` | 1,234.56 — النقطة عشرية | 1,234.56 — decimal point | em dash |
| CP-69C69310 | E | supplier | `locales#*.app.source.edit` | (side ) => `عدّل ${sides[side]}` | (side ) => `Edit ${inSentence[side]}` | template;placeholder-mismatch |
| CP-FC536523 | E | supplier | `locales#*.app.source.numberFormatIn` | (side ) => `صيغة المبالغ في ${sides[side]}` | (side ) => `Amount format in ${inSentence[side]}` | template;placeholder-mismatch |
| CP-CCAFABFC | E | supplier | `locales#*.app.source.unreadRows` | (rows ) => `تعذرت قراءة ${rows} من الصفوف وبقيت للمراجعة. يمكن متابعة الحركات المثبتة خارج نطاق تأثيرها؛ النتيجة جزئية حتى تُحل ملاحظات القراءة.` | (rows ) => `${plural(rows, 'row', 'rows')} could not be read and remain for review. Verified transactions outside their affected scope can continue; the result stays partial until the reading issues are resolved.` | template;placeholder-mismatch |
| CP-EF7465AA | E | supplier | `locales#*.app.upload.pagesPer` | صفحة لـ | pages per | fragment (concatenated) |
| CP-9C2776A4 | E | supplier | `locales#*.app.upload.pdfAfter` | نصي بلا صور | without images | fragment (concatenated) |
| CP-137FA71C | E | supplier | `locales#*.app.upload.pdfBefore` |   | text-based | one-language-only;fragment (concatenated) |
| CP-C8227E54 | E | supplier | `locales#*.app.upload.perFile` | للملف · | per file · | fragment (concatenated) |
| CP-8539241E | E | supplier | `locales#*.app.upload.upTo` | حتى | Up to | fragment (concatenated) |
| CP-105E7021 | E | supplier | `locales#*.importAssistant.proposalNote` | هذا اقتراح من مساعد الذكاء الاصطناعي على جهازك. راجع معنى كل عمود مع أمثلة الملف قبل استخدامه. لم تُعتمد أي أرقام أو مطابقات. | This is a suggestion from the AI assistant on your device. Check what each column means against the sample rows before using it. No amounts or matches have been accepted. | engineering vocabulary |
| CP-0F093875 | E | supplier | `locales#*.transactionReview.originalAmount` | المبلغ في الملف الأصلي: | Amount in the source file: | fragment (concatenated) |
| CP-D58D2C15 | E | supplier | `locales#*.visualReader.caution` | الناتج مسودة لم نتحقق من صحتها. لا تُستخدم أرقامها في المطابقات أو ملف Excel، ودرجة التعرف على الكلمة لا تعني أن الرقم صحيح محاسبيًا. لإكمال التسوية استخدم Excel أو PDF نصيًا. التعرف على الأرقام العربية مثل ١٢٣ ما زال غير موثوق، لذا راجعها كلها مع الصورة الأصلية. | The output is an unverified draft. Its figures are not used in matches or in the Excel file, and a word’s recognition score does not mean the figure is correct for accounting purposes. To complete the reconciliation, use Excel or a text-based PDF. Recognition of Arabic-Indic digits such as ١٢٣ is still unreliable, so check all of them against the original image. | long (45 AR words) |
| CP-1622669C | E | supplier | `locales#*.visualReader.draftLead` | مسودة من الصور لم يُتحقق منها: | Unverified draft from images: | fragment (concatenated) |
| CP-3BBDB87B | E | supplier | `locales#*.visualTable.choose` | حدد كامل جسم الجدول دون العناوين | Select the entire table body without headers | over slot budget |
| CP-EE080140 | E | supplier | `locales#*.visualTable.replace` | أنشئ سجلًا جديدًا وألغ مراجعة الجدول السابق | Create a new inventory and discard previous table reviews | over slot budget |
| CP-B3002D53 | E | supplier | `multiline-source-review#multilineSourceReviewCopy().*.applying` | جار إعادة القراءة والتحقق من الملف المشتق. | Rereading and checking the derived file. | over slot budget |
| CP-9FDF54D5 | E | supplier | `multiline-source-review#multilineSourceReviewCopy().*.approved` | قُبل تفسير المصدر فقط بقرار المراجع المسجل. | Source interpretation accepted by the recorded reviewer decision only. | over slot budget |
| CP-89080AF3 | E | supplier | `multiline-source-review#multilineSourceReviewCopy().*.bounds` | ملف TXT بترميز UTF-8 حتى 8192 بايتاً. يلزم رقم فاتورة وتاريخ إصدار وإجمالي موجب صريح بعملة SAR، بأسطر مسماة عربية أو إنجليزية. تاريخ الاستحقاق وأمر الشراء والكمية وسعر الوحدة لا يحلّون محل هذه الحقول. | UTF-8 TXT up to 8192 bytes. Requires a supplied invoice number, issue date and positive SAR total in labeled Arabic or English lines. Due date, purchase order, quantity and unit price do not replace these fields. | engineering vocabulary |
| CP-4522348C | E | supplier | `section-derived-review#sectionDerivedReviewCopy().*.accept` | تسجيل قبول الاختيار المراجع | Record acceptance of reviewed selection | over slot budget |
| CP-B0BE050B | E | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.scopeFields.Period end` | نهاية فترة القائمة (YYYY-MM-DD) | Statement period end (YYYY-MM-DD) | engineering vocabulary |
| CP-705EBFBC | E | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.scopeFields.Period start` | بداية فترة القائمة (YYYY-MM-DD) | Statement period start (YYYY-MM-DD) | engineering vocabulary |
| CP-01A851B8 | F | ar | `locales#*.arDocuments.limits` | مصدران أصليان؛ إما نطاق مكرر في الحركات أو رأس نطاق واحد وتفاصيل مرتبطة به صراحة. تقارن الحركات الأصلية الموقعة لا الأرصدة المفتوحة. الفاتورة موجبة والقبض والإشعار الدائن سالبان. التاريخ مثل 2026-09-15 والمبلغ عشري دون فواصل آلاف. كيان ودفتر وعميل وحساب وعملة وفترة واحدة. كشف دفاتر المشتري خارج هذه السياسة. تشترط عائلة المصدر الأولى عنوان دور واحدًا لكل حقل معروض؛ الفاتورة المرتبطة أو المرجع العام ليسا رقم المستند الأصلي. | Two CSV/XLSX tables with a header in the first row. Compare original signed movements, not open balances. Invoice is positive; receipt and credit note are negative. ISO dates and plain decimals without thousands separators. One entity, ledger, customer, account, currency and period. Buyer-side AP statements are outside this policy. This first source family requires one matching role header for each field shown below; a related invoice or generic reference is not an own document number. | long (67 AR words) |
| CP-FF231514 | F | assets | `fixed-assets#assetCopy.*.scopePrefix` | نطاق الأصول: | Asset scope | fragment (concatenated) |
| CP-9468450E | F | bank | `locales#*.bank.limits` | CSV أو XLSX بمبلغ واتجاه صريحين أو بعمودي السحب والإيداع، وأسماء الأدوار الإنجليزية المحددة. الدخول والخروج بمنظور نقد الشركة على الطرفين؛ البنك مقيد والنقدية مرحلة وفق المصدر. لا رسوم أو نسبة ضريبة مفترضة ولا صرف أو عكس جزئي أو جزء من هوية تسوية المصدر. | CSV/XLSX with an amount and explicit direction, or withdrawal and deposit columns, and the specified English role headers. Inflow and outflow use the company’s cash perspective on both sides. Bank rows are booked; cashbook rows are posted. No inferred fees or tax rates, currency conversion, partial reversal or subset of a source settlement. | long (42 AR words) |
| CP-EB00F288 | F | gl-tb | `locales#*.glTb.limits` | مصادر CSV/XLSX بعناوين الأدوار الإنجليزية الدقيقة. للأستاذ سجلات افتتاح وحركة وختام. اختر شكل الميزان: ستة أعمدة أرصدة، أو ثلاثة صفوف افتتاح وفترة وختام بمعرف لقطة واحد ومدين ودائن صريحين لكل صف. الرأس أول صف، والتواريخ سنة-شهر-يوم والمبالغ عشرية غير سالبة والصفر مكتوب صراحة. العملة وظيفية والقيود مرحّلة فقط. لا أعمدة مجهولة أو صافي بديل عن المدين والدائن أو رصيد مستعار من المصدر الآخر. | CSV/XLSX with exact English role headers. GL has opening, movement and closing records. Choose the TB layout: six balance columns, or three opening, period and closing rows with one snapshot ID and explicit debit and credit in each row. First row is the header. ISO dates, explicit nonnegative decimals, written zeros, functional currency and posted records only. No unknown columns, net-only amounts or balances borrowed from the other source. | long (64 AR words) |
| CP-B8094FB6 | F | gl-tb | `gl-tb-sections#glTbSectionsCopy.*.confirmScope` | أؤكد هذا النطاق لكل قسم وصفحة؛ والحساب والأبعاد من كل قسم وصف | I confirm this scope for every section and page; account and dimensions come from each section and row | over slot budget |
| CP-78DAE51E | F | payroll | `payroll#payrollCopy.*.scopePrefix` | نطاق الرواتب: | Payroll scope | fragment (concatenated) |
| CP-727A0F2B | F | payroll | `payroll-long-register#payrollLongRegisterCopy.*.confirmScope` | أؤكد هذا النطاق لكل قسم في المسير | I confirm this scope for every section of the register | over slot budget |
| CP-F74BAB1E | F | stock | `inventory-movement-bridge#inventoryMovementBridgeCopy.*.confirmScope` | أؤكد هذه الفترة للسجل وملخص GL | I confirm this period for the register and the GL summary | over slot budget |
| CP-C2F9614C | F | stock | `inventory-register#stockCopy.*.scopePrefix` | نطاق المخزون: | Inventory scope | fragment (concatenated) |
| CP-08615988 | F | supplier | `locales#*.app.scope.conflict` | (fields ) => `قيمتان مختلفتان لـ${fields.join('، ')} بين الملفين. اختر القيمة الصحيحة من «خيارات متقدمة».` | (fields ) => `The two files show different values for the ${fields.map((field) => field.toLowerCase()).join(', ')}. Choose the correct value under “Advanced options”.` | template;placeholder-mismatch |
| CP-FFFFAB4D | F | supplier | `locales#*.app.scope.conflictMark` | — تعارض | — conflict | fragment (concatenated);em dash |
| CP-ED552356 | F | supplier | `locales#*.app.scope.dateWindow` | (days ) => `· فرق الأيام المسموح ${days}` | (days ) => `· Allowed date difference: ${plural(days, 'day', 'days')}` | template;placeholder-mismatch |
| CP-B730AE01 | F | supplier | `locales#*.app.scope.days` | (days ) => `${days} يوم` | (days ) => plural(days, 'day', 'days') | template;placeholder-mismatch |
| CP-A3E20C0F | F | supplier | `locales#*.app.scope.decimalsThree` | ثلاث منازل — مثل KWD | Three — e.g. KWD | em dash |
| CP-39B2FEAD | F | supplier | `locales#*.app.scope.decimalsTwo` | منزلتان — مثل SAR | Two — e.g. SAR | em dash |
| CP-69E1DCC2 | F | supplier | `locales#*.app.scope.evidenceRow` | ، صف | , row | fragment (concatenated) |
| CP-D8686CE6 | F | supplier | `locales#*.app.scope.evidenceSeparator` | ، | , | fragment (concatenated) |
| CP-7312FE9A | F | supplier | `locales#*.visualAccounting.confirm` | راجعت معاني الأعمدة والعملة والإشارات ونطاق هذه الصورة | I checked the column meanings, currency, signs and scope of this image | over slot budget |
| CP-37F0F121 | F | supplier | `locales#*.visualAccounting.use` | استخدم القيم المراجعة في المقارنة | Use reviewed values in comparison | over slot budget |
| CP-123AEE6B | F | tb-financial | `tb-financial-hierarchy#tbFinancialHierarchyCopy.*.confirmScope` | أؤكد هذا النطاق لكل صف في الملفات الأربعة | I confirm this scope for every row of the four files | over slot budget |
