# QCI-0 — جرد التنفيذ وعقد المراقبة التقنية الأولي

التاريخ: 11 ديسمبر 2026. الأساس: main عند `f06b1c3bf76d30d8d2d87fb856127d9c74c1d7ea` (0.4.62)، وفرع التصميم docs/qci-roadmap. **قرار المالك:** تقديم نظام اكتشاف الأخطاء الآلي الاختياري على تحسينات UX غير الحرجة، وقبل حملة الإطلاق. هذا سجل تصميم وجرد ساكن، لا إثبات تشغيل أو تفعيل شبكة. إطار العمل في [خارطة QCI](../roadmap/quality-continuous-improvement.ar.md). عناوين النطاق أدناه مقترحة لا خدمات منشأة.

## 1. ما سبق تنفيذه وكيف نربط به

| نقطة مراقبة | موضع مثبت في الشفرة | قرار التنفيذ |
| --- | --- | --- |
| تحميل العامل | [client.ts](../../lib/reconciliation/client.ts) loadEngine/prepareWorker/workerTask | فشل التحميل قبل إنشاء العامل يحتاج مسارًا مستقلًا عن request، لا تفسير كل فشل تحميل بأنه عطل مالي. |
| تحميل مساحة العمل | [deferred-workspace.tsx](../../components/deferred-workspace.tsx) WorkspaceLoadFailed/deferredWorkspace | فشل import lazy له حالة ظاهرة، لا يغطي خطأ داخل مكوّن تم تحميله. تحكم مستقل في الحالة؛ no raw exception. |
| الطلب المشترك | [worker-client.ts](../../lib/reconciliation/worker-client.ts) createWorkerClient.request | يتحقق من السياق قبل الإرسال؛ snapshot/structuredClone قد يرمي مبكرًا، وترفض الطلبات الملغاة أو المنشغلة قبل بدء العامل. يجب التقاط سبب محدد عند موقعه، لا تحويل كل reject إلى عطل. |
| نهاية الطلب | worker-client request/finish/fail، timeout وonerror/onmessageerror/postMessage، التحقق async | finish يمنع التسوية المكررة. استخدم هذا السلوك لإطلاق نهاية واحدة عند نهاية العملية المنطقية، مع فصل أخطاء الربط/التحقق/النقل/المهلة/الإلغاء. الرد الأجنبي والمتأخر يتجاهل ولا يحسب عملية جديدة؛ فقدان الطرف الآخر يظل unknown. |
| رد العامل | [worker.ts](../../lib/reconciliation/worker.ts) | يرجع ok/error خام وdiagnosis لبعض PDF وreadiness عند رفض حارس التهيئة. لا يرسل error.message أو result أو payload إلى طبقة الجودة. نقاش مهم: في المسار العام يعيد worker-client بناء Error نصي عادي عند ok=false باستثناء تشخيص PDF المعتمد؛ readiness ليس نجاحًا تقنيًا ولا خطأ محرك مؤكد. يلزم عقد typed صغير يحفظ الرمز فقط قبل ضياعه، بلا تغيير الرسالة الحالية. لا اعتبار أسماء حقول readiness.source/candidates آمنة للإرسال. |
| توقيت | worker.ts timings و[processing-progress](../../lib/reconciliation/processing-progress.ts) | بعض مراحل المورد والتصدير لها مدة؛ لا نعد كل المحركات مقيسة مرحليًا. القياس المحيطي performance.now محليًا عند بدء/نهاية العملية مع buckets ثابتة؛ لا timings كامل أو توقيت مطلق أو أسماء مراحل ديناميكية. |
| تشخيص الملف | [import-diagnostics](../../lib/reconciliation/import-diagnostics.ts)، [input-readiness](../../lib/reconciliation/input-readiness.ts)، [localized-read-errors](../../lib/reconciliation/localized-read-errors.ts) | الأول schema مغلق خاص بـPDF، الثاني رفض تحضير صريح، والثالث يتعامل مع مراجع حقيقية محليًا. لا نقل الكائنات كاملة، خذ رمزًا من قائمة ثابتة. |
| الاختبارات المشتركة | [worker-client.test.ts](../../tests/worker-client.test.ts) فشل PDF typed، stale IDs، abort/worker errors/message errors/timeout، progression، replay، [gate-rules](../../audit/hard-cases/gate-rules.mjs) | أعد استخدام اختبار mock worker الحالي، أضف شاهدًا للحكم الخاطئ وانقطاع الخدمة وعدم تكرار النهاية. لا تغير expected القديمة. EVAL-1 للحكم المستقل في CI وليس بيانات عميل. |
| البناء والنشر | [harden-build.mjs](../../scripts/harden-build.mjs) | CSP يمنع اتصال التطبيق المالي حاليًا، ولا frame-src مخصص. لا تغيير في QCI-0. توسيع frame-src في QCI-5 يتطلب بوابة منفصلة ويظل connect-src 'none' في التطبيق. |

## 2. مصفوفة مساحات العمل الاثنتي عشرة

قرئت ملفات الواجهة ومسارات العامل/الربط المبينة أدناه. جميعها تستخدم دورة قراءة/معالجة/نتيجة، لكن لا تفترض أن كل العملية تمر عبر العامل: رفع File.arrayBuffer وفحص الحجم/الامتداد قبل workerTask، أخطاء تحميل المساحة وأخطاء تصدير الملفات المحلية قد تحدث خارجه. الجرد يتثبت بـprobe في QCI-1 قبل تسجيل أي مقاييس فعلية. أسماء الملفات وروابط المصدر هنا عامة.

| المجال | نقطة الربط المرئية | حارس أو مسار موجود | ضابط محاسبي مستقل مطلوب تدقيقه في QCI-3 |
| --- | --- | --- | --- |
| الموردون | app/page.tsx task/loadFile/reconcile/storeSession/loadSession/download؛ catch يضبط ImportDiagnosis والرسالة؛ pre-read size/format | supplier-reconciliation.ts، session.ts، replay الأصلي | جرد المصدر، عدم تكرار العضو، إثبات هوية المجموعة/المنافسين، رصيد ضمن النطاق لا يساوي التطابق. |
| العملاء | ar-workspace.tsx perform/upload؛ حالة error boolean | ar-worker-binding.ts، validateArWorkerResponse | هوية الذمم والفترة/النطاق، الفرق والعضوية وعدم تكرار المصدر. |
| البنك | bank-workspace.tsx perform/upload؛ bank-statement-workspace.tsx perform/readLayout؛ bank-adjustment-workspace.tsx perform/upload | bank-io.ts، bank-statement-lifecycle.ts، worker-client bank binding | مجموع الافتتاح والحركات والختام، قطع التاريخ وإثبات reversal، بنود معلقة، عدم اعتماد هوية من الصافي وحده. |
| المقاصة | clearing-workspace.tsx perform/upload | clearing-io.ts؛ clearing-groups binding | صافي صفر مع عضوية وهوية ونطاق حساب/عملة، عدم استهلاك عضو مرتين؛ صافي صفر وحده غير كافٍ. |
| تخصيص الدفعات | allocation-workspace.tsx perform/upload/restoreSession/saveSession/exportWorkpaper | allocation-io.ts replay/save/restore؛ allocation-advice binding | capacity لكل طرف، الأجزاء والباقي، تاريخ القرار والأدلة؛ المقترح لا يحجز سعة. |
| الشركات الشقيقة | intercompany-workspace.tsx perform/upload/decide | intercompany-io.ts | زوج الجهات والاتجاه والعملات والقطع والعضوية، منع مقاصة عابرة غير مثبتة. |
| بوابات الدفع | payment-gateway-workspace.tsx perform/upload/decide | payment-gateway-worker-binding.ts | إثبات payout لكل إيداع، gross/net والرسوم والتوقيت، عدم خلط دفعات. |
| الأستاذ والميزان | gl-tb-workspace.tsx perform/upload؛ حالة failed | gl-tb-io.ts؛ worker-client يعيد قراءة الطلب ويقارن النتيجة | جرد الحسابات والأبعاد والمكونات وإجمالي الحركات/الميزان دون تغطية زائفة. |
| الميزان والمركز المالي | tb-financial-workspace.tsx perform/upload/decide | tb-financial-io.ts | العلاقة الهرمية والتغطية ومنع ازدواج الأب/الابن، عدم مساواة فرق صفر بقرار نهائي. |
| المخزون | inventory-register-workspace.tsx perform/upload/restoreSession/decide | inventory-register-worker-binding.ts، stock PDF lifecycle | الكمية والوحدة والأبعاد والملكية والحركة، لا تحويل وحدات غير مدعوم، لا إسقاط صفوف. |
| الأصول الثابتة | fixed-assets-workspace.tsx perform/upload/decide | fixed-assets-io.ts replay/validateAssetWorkerResponse | تكلفة وقيمة دفترية وإهلاك متراكم واختلاف الأدوار بين المصدرين؛ لا تغيير تسميات Excel. |
| الرواتب | payroll-workspace.tsx perform/upload/decide | payroll-io.ts replay/save/restore | مكونات الإجمالي والصافي وعضوية المسير ومرجع الصرف وتغطية الصفوف. |

الضوابط في العمود الأخير **متطلبات جرد واختبار، وليست عيوبًا مثبتة أو ادعاء عدم وجودها حاليًا**. إعادة الحساب بنفس تنفيذ المحرك تحقق من النقل والأصل، لا أوراكل مستقل. قبل إضافة فحص مالي جديد QCI-3 يحدد كل عائلة متأثرة من عقودها وأوراكلها واختباراتها؛ لا يوحّد معنى الرصيد أو القاعدة بين المجالات. الأقسام التسعة وواجهات OCR لها نفس عقد التصنيف، لكن لا يُدعى أن ربطها اكتمل من هذا الجرد الساكن.

## 3. ADR-QCI-001 — قناة مراقبة معزولة، مقترح مشروط للاختبار

الهدف: بعد موافقة مسبقة واضحة، تصل الأعطال التقنية المرصودة دون مطالبة المحاسب بكتابة بلاغ. لا نعد برصد إغلاق مفاجئ/انقطاع/نفاد ذاكرة غير معلوم، أو المستخدم الرافض، أو نتيجة محاسبية خاطئة غير مكتشفة.

**اختيار أولي:** التطبيق المالي يحتفظ بـconnect-src 'none'؛ بعد الموافقة فقط يُنشئ جسرًا صغيرًا في iframe معزول على أصل تقني محدد (مثل quality-gateway.tarasuf.app، اسم مقترح غير منشأ). CSP التطبيق يسمح مستقبلًا بـframe-src لهذا الأصل فقط، دون اتصال مباشر. الأصل المخصص لا يستضيف ملفات مالية ولا واجهة إدارة. صندوق iframe بأقل sandbox flags اللازمة لتشغيل script والحفاظ على origin (تجريبيًا allow-scripts allow-same-origin فقط، أصله العابر الثابت؛ لا تستخدمه بنفس أصل التطبيق)، بلا forms/popups/top navigation/downloads أو access to parent DOM. child يحمل CSP صارمًا، frame-ancestors مضبوطًا عبر HTTP على أصل الإنتاج المعتمد فقط، connect-src لواجهة استقبال محددة، لا third parties؛ يُراجع أيضًا منع الاستجابة بالتوجيهات الخارجية. الأصل الإداري مختلف.

- مصافحة إصدار schema/broker/consent فقط بعد opt-in؛ postMessage مع targetOrigin نص ثابت، وتحقق event.origin وevent.source في الطرفين قبل schema validation. MessageChannel محدود مرتبط بالمصافحة ثم إغلاقه عند سحب الموافقة، لا wildcard ولا generic RPC أو رسائل مالية عكسية. الجسر يبني الطلب من DTO صغير مثبت، لا يتلقى المرجع للأصل أو store أو error object أو نتيجة المحرك.
- CSP وSame Origin Policy حاجزان إضافيان لا ضمان منفرد: شيفرة مالية مخترقة قد تحاول ترميز بيانات في حقول مسموحة أو قنوات أخرى؛ لذلك قواميس finite وقيم bucket وقيد معدلات وحرمان الجسر من الوصول للنطاق المحاسبي وفحص canary وحماية supply chain. افحص اختلاف CSP بين HTML meta وHTTP CDN والعامل Blob، والجسر المثبت والإصدارين السابقين. لا نتعامل مع CORS أو sandbox على أنه تفويض أو هوية.
- بديل مدروس: إضافة endpoint إلى connect-src للتطبيق الرئيسي أبسط، لكنها توسع سطح خروج البيانات من سياق يرى المال؛ ليست الاختيار الأول. مسار بلاغ مستقل بنسخ آمن لا يعتمد على الجسر، لكنه لا يرصد الراحلين تلقائيًا. قبل الإطلاق يُحسم الجسر بتجربة معزولة واختبارات أمنية؛ إن أخفق يبقى القياس معطلًا ويتوقف قرار الإطلاق الواسع حتى حل آمن أو تفويض صريح بتغيير النطاق، ولا يوقف الإصدار المنشور.
- لا إنشاء iframe/طلب DNS مسبق/تحميل مسبق/اتصال تشخيصي قبل الموافقة، ولا cookies على أصل الجودة، origin page بلا query/fragment، Referrer-Policy no-referrer. لا تخزين مالي أو جهة ثالثة؛ عدم اتصال المستخدم لا يحجب المعالجة. opt-in مستمر في الجهاز بحسب نسخة عقد الموافقة، يخزن boolean/version فقط محليًا، لا معرف ثابت. يبدأ العد من تلك اللحظة، لا أحداث سابقة؛ يستطيع إيقافه في أي وقت، يمحو قائمة الإرسال في الذاكرة ويلغي اتصال الجسر. لا يمكن إلغاء وصول حدث أُرسل بالفعل.
- الطلب اختياري، غير متزامن، لا ينتظره محرك، no local durable queue أو retry غير محدود. عدد محاولات الإرسال 2 كحد أولي عند فشل اتصال مؤقت أثناء الصفحة، TTL 5 دقائق في الذاكرة (محو عند الرفض/السحب/الإغلاق)، حد 20 حدث pending، إهمال إسقاطات النقل دون منع العمل. لإغلاق مفاجئ يُترك سجل started بدون terminal = unknown؛ لا إرسال عند unload أو heartbeat؛ لا ادعاء أن فشل قناة القياس عطل محرك.
- لا ربط مؤسس بمستخدم. لا PageView أو session replay أو tracking SDK. النسخة على GitHub Pages تبقى محلية بلا الجسر ما لم تعتمد بنية منفصلة؛ لا مسار محادثة إدارية ضمن التطبيق العام.

مرجع سلوك المتصفح: [MDN postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)، [frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src)، [frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)، [connect-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src). لم يُختبر ADR عمليًا؛ QCI-5 بوابته.

## 4. عقد أحداث QCI v1 — حد أدنى قابل للتنفيذ

كل العمليات تقيس فعل المستخدم المنطقي، وليس كل postMessage أو إعادة قراءة داخلية؛ عدّ مستقل لكل عملية (read/prepare/compare/decision/save/export/restore/assistant) واستخدام مجال ثابت من 12 مجالًا أو app لبدء التشغيل؛ subfamily من قائمة منشورة حسب المرحلة. عند تشغيل مثال يُفصل example/real/unknown وفق حالة مؤكدة محليًا دون استعمال اسم أو بصمة مصدر. نفس الطلب قد ينفذ عمليات عامل تبدو متعددة؛ الربط موجود محليًا فقط؛ لا تكرار لنهاية العملية عند إعادة المحاولة. إعادة تشغيل مقصودة من المستخدم = عملية جديدة، retry للنقل = نفس الحدث.

| حقل | الشكل والحد |
| --- | --- |
| v, purpose | 1؛ technical أو report (عقدان منفصلان) |
| app_version, engine_version, contract_version | رموز الإصدارات العامة المعروفة من سجل بناء/عقد؛ لا نص arbitrary. engine unknown إذا لم يحمّل. |
| workspace, operation, phase, subfamily | enums مغلقة؛ المرحلة تدل على ما شوهد بالفعل. |
| attempt_nonce | 128-bit عشوائي جديد لكل عملية، يبدأ بعد الموافقة؛ غير مشتق من سجل العميل. start/terminal idempotency key من nonce + kind؛ لا reuse عبر العمليات. |
| kind, status | started أو terminal؛ terminal أحد completed, blocked_by_contract, invalid_input, cancelled, timeout, worker_fault, validation_failed, internal_fault, unknown. لا finished عند إغلاق مفاجئ؛ لا error في رفض عقد صحيح. |
| code | enum ثابت ومربوط بالحالة، UNKNOWN عند عدم إمكان التصنيف؛ لا parse arbitrary error strings بغرض استخراج محتواها. |
| format, size_bucket, row_bucket, duration_bucket | من القائمة في خارطة QCI؛ unknown حقل صالح؛ لا row count دقيق أو أكثر من نطاق للحقل. |
| example_state | example/real/unknown؛ يظل unknown عند مصدر غير مثبت، ولا نرسل file fingerprint. |
| consent_version | رقم النسخة المعتمدة فقط؛ لا معرف consent دائم؛ أي تغيير غرض يستدعي موافقة جديدة. |

لا body حر، لا filenames/cell/reference/hash/row positions/raw error/stack/DOM/UA/IP في مخزن التطبيق. لا حقل user, device, tenant, session معرّف ثابت. إحصاء الجلسات المميزة مؤجل داخل QCI-6؛ MVP يعرض المحاولات فقط ولا يسميها أشخاصًا أو جلسات. إذا احتجنا عد جلسات المشاركة نثبت ضرورة ومخاطر nonce مستقل للذاكرة بعد مراجعة. Backend يولد received day؛ نافذة unknown بعد 24h (تقبل نهاية متأخرة ضمن النافذة بدون تكرار). النسبة = المكتملة ÷ المحاولات المرصودة، مع عرض blocked/invalid/cancelled/unknown في مقامات ظاهرة. لا يحسب فقد start أو terminal كخطأ مالي. أجزاء telemetry المفقودة/التلاعب لا يمكن حصرها؛ المؤشرات استرشادية.

**قاموس أسباب أولي (تصميم، رموز جديدة لا تدعي وجودها في الشفرة):**

| رمز QCI | موضع إنتاج السبب الموثوق | حالة الأصل |
| --- | --- | --- |
| ENGINE_LOAD_FAILED / WORKSPACE_LOAD_FAILED | loadEngine أو rejected dynamic import | internal_fault |
| INPUT_FILE_LIMIT / UNSUPPORTED_FORMAT | قرار الحجم/النوع الصريح قبل القراءة | invalid_input |
| PDF_IMAGE_CONTENT / PDF_NO_EXTRACTABLE_TEXT | diagnosis validated، الرمز وحده | blocked_by_contract |
| FORMAT_INVALID / FORMAT_AMBIGUOUS_UNRESOLVED | guard typed قبل تحويل الرسالة؛ إثبات الشكل محليًا | blocked_by_contract |
| REQUEST_CANCELLED | abort signal أو إلغاء صريح | cancelled |
| REQUEST_BUSY | طلب لم يبدأ بسبب عملية قائمة | لا محاولة جديدة؛ لا عطل |
| WORKER_TIMEOUT | callback مهلة العامل | timeout |
| WORKER_CRASH | worker.onerror (لا ندعي OOM) | worker_fault |
| WORKER_MESSAGE_ERROR / WORKER_POST_FAILED | onmessageerror أو catch حول postMessage | worker_fault |
| REQUEST_BINDING_INVALID / RESPONSE_VALIDATION_FAILED | snapshot/replay/protocol موضع التحقق المحدد | validation_failed |
| READ_FAILED / COLUMN_MAPPING_FAILED | فشل صريح من قارئ/تهيئة له سبب typed؛ المجهول UNKNOWN | internal_fault أو blocked بعقد مثبت فقط |
| LOCAL_INVARIANT_FAILED | مدقق مستقل يؤكد التعارض ويحجب الاعتماد | validation_failed |
| SAVE_FAILED / RESTORE_FAILED / EXPORT_FAILED | حد العملية المحدد، لا أثر على نتيجة قديمة مسموحة | internal_fault أو invalid_input إذا ثبت |
| UNKNOWN | أي خطأ آخر أو عدم معرفة النوع | unknown |

**مهم:** لا نقرأ نص خطأ مالي لتمييز القاعدة إلا عند رمز ثابت typed مثبت في موضعه. لا نرسل خطأ بحروف مقتطعة أو hash للخطأ. 'ok: true' في العامل قد يعيد result بحاجة قرار أو حالة حجب؛ نجاح النقل وحده لا يعد اكتمالًا ماليًا. QCI-1 يربط الحالات المرئية بالتسجيل ويثبت الفرق باختبار planted.

## 5. نصوص موافقة وإبلاغ مقترحة لاعتماد المالك

قبل أول معالجة وفي إعدادات الخصوصية، عنصر هادئ غير معطل للوظيفة، غير محدد تلقائيًا:

«ساعد في تحسين تراصف» — «يمكنك مشاركة معلومات تقنية محدودة، مثل نوع الخطأ ومدة المعالجة، لمساعدتنا على اكتشاف المشكلات. لا تتضمن ملفاتك أو محتوى معاملاتك.»
- «أوافق على مشاركة معلومات تقنية محدودة» (مربع غير مؤشّر).
- «ما المعلومات التي نشاركها؟» يعرض القائمة والإصدار والغرض والمدة وحق السحب.
- «إيقاف المشاركة التقنية» يظهر دائمًا عند التفعيل.
- لا نافذة موافقة متكررة في كل نتيجة؛ لا clickjacking أو تأكيد غامض؛ عدم التفاعل رفض افتراضي.

للبلاغ المحاسبي في سياق الخطأ: «أبلغ عن هذه المشكلة»، أو في النتيجة «هل لاحظت مشكلة في النتيجة؟» ثم «أبلغ عن مشكلة». الموافقة التقنية ليست تفويضًا لإرسال بلاغ أو حالة تشخيصية. من رفض المراقبة يستطيع الإبلاغ منفصلًا طوعًا.

## 6. مخاطر وقرارات قبل التنفيذ المتصل

| الخطر | ضابط مقترح/بوابة |
| --- | --- |
| خطأ حساس يصل عبر SDK أو stack أو URL | لا SDK ولا raw logs؛ مستند برمجي مع قائمة مغلقة في الطرفين، canary متنوع في كل مسار. |
| تسرب عبر أصل الجسر أو iframe navigation | cross-origin ثابت، sandbox، CSP/headers exact، تطابق source/origin، schema strict، منع prototypal injection والرسائل الزائدة، تجربة planted cross-origin/redirect. |
| خطأ العامل يفقد هوية السبب أو يُحسب مرتين | التصنيف عند مصدره، finish واحد، عملية منطقية منفصلة، اختبارات إلغاء/تأخر/استعادة. |
| خصوصية مزود الاستضافة | وثائق [مكان D1](https://developers.cloudflare.com/d1/configuration/data-location/)، [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)، [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)؛ جرد إعدادات الحساب الفعلية وموقع المعالجة والنسخ ومدد الحذف قبل التفعيل. لم نراجع حساب Cloudflare أو DPA أو إقامة البيانات الفعلية. مراجعة نظام حماية البيانات والاختصاص بتنسيق مع المالك، لا ادعاء امتثال. |
| تزوير وspam وانحراف العينة | validate strict، حد معدلات وquota، dedup nonce فقط، وسم العينة والمقام، الاحتفاظ بأعداد البلاغات المنفصلة وعدم اعتبار التكرار دليلًا محاسبيًا. |
| اعتماد مبلغ خاطئ رغم نجاح التشغيل | QCI-3 مستقل؛ ضوابط domain-specific ترفض planted faults وتقبل الإيجابيات؛ VAL-1 عينة غير محذّرة. |
| فشل الاستقبال يؤثر على المنتج | تشغيل fire-and-forget bounded؛ تجربة offline وفشل backend واستمرار التصدير/حفظ الجلسة. |
| تكلفة/أداء | لا تبعية طرف ثالث في العامل، lazy gateway بعد موافقة، no bundle dashboard، فحص startup الحالي وزمن/ذاكرة وعامل على أجهزة عادية. |

## 7. بوابات القبول وخطوة التنفيذ التالية

QCI-0 **جرد وتصميم أولي مكتمل لهذا النطاق**، لا إغلاق أمني عملي ولا قياس جديد للمنتج. قبل بدء QCI-1: تثبيت ميزانية الدفعة، واجهة schema v1 والرموز مع مراجعة العقد، الموافقة على نصوص المالك، تثبيت HEAD، تشغيل الاختبارات الحالية المحددة وخط أساس السرعة (لا نسبة تحسن من دون baseline). QCI-1 محلي فقط: لا خدمة استقبال، لا Worker خارجي، لا D1، لا تعديل CSP، لا نشر. نفّذ أولًا وحدة DTO/validator مغلقة وفحوص canary، hook على المسار المشترك من دون تغيير المحركات أو بروتوكول الجلسة، ثم ربط أولي بالمورد والبنك والتخصيص للعمليات الناجحة/الفاشلة/المحجوبة والملغاة، ثم توسعة تدريجية لبقية 12. يحفظ التوقيت داخليًا فقط، لا تخزين أحداث مالية على القرص. نموذج معاينة بلاغ محلي اختياري. لا telemetry حقيقية حتى QCI-5.

اختبارات قبول الدفعات المتصلة (أسماء مقترحة، لم تنشأ/تشغل هنا):
1. schema reject: مفتاح unknown، duplicate JSON keys، رموز غير مسجلة، string يضم canary، arrays/accessor/prototype غير مسموح، رقم دقيق بدل bucket، إصدار أو family غير معروف؛ تطبيق وسيرفر يرفضان.
2. worker lifecycle: start+terminal واحد للعمليات، cancel/request_busy/fail في snapshot والتحميل والرد/timeout، stale replies، postMessage error، انقطاع/closure unknown؛ صفر تصنيف guard مصدق كـinternal_fault. اختبارات worker-client الأصلية تظل خضراء.
3. consent/network: قبل/بعد الرفض صفر طلبات جودة حتى DNS prefetch وiframe؛ بعد opt-in فقط origin المحدد ومسار مصرح، بعدها سحب فوري no further requests، قطع الاتصال والـretries المحدودة؛ اختبارات جميع 12 مساحة والعائلات وأخطاء startup/reading/export/restore. تحقق من payload/URL/referrer/logs/DB مع canaries اصطناعية متعددة؛ لا مخرجات raw حقيقية. رفض أو انقطاع الخدمة لا يغير قيمة أو عضوية أو قرار.
4. isolation/security: postMessage wrong origin/source/nonce/version/shape، iframe redirect/forged ACK، CSP actual headers وBlob worker، deny admin وCSRF وJWT وقيد السعة، retention/delete/recovery، سياسات الاستضافة الموثقة. لا خروج من المخزن إلى GitHub/AI تلقائيًا.
5. regulatory/provider gate: مالك المنصة يراجع DPA ومكان المعالجة والبيانات التشغيلية والنسخ وسجل الوصول وحذف البيانات وبيان الخصوصية قبل النشر المتصل.
6. audit: old baseline tests and 12-domain UX census؛ أداء مقارن بنفس الجهاز والعينة، لا انحدار مالي أو تغيير الصادرات والجلسات؛ اختبارات المستودع وCI على الرأس النهائي. لا ادعاء أن أي بوابة جديدة اجتازت الآن.

**ترتيب التنفيذ المعتمد للتخطيط:** QCI-0 → QCI-1 → QCI-2 → QCI-5 (opt-in قبل الحملة) → QCI-3 → QCI-4 (بالتوازي تصميم VAL-1 وتنفيذ ميداني مأذون) → قرار حملة مجانية، ثم QCI-6/7 وR4–R7 غير الحرجة. أرقام الدفعات معرفات ثابتة وليست إعادة ترقيم. لا يُشترط إغلاق التحسينات التجميلية R4–R7؛ العوائق الفعلية للتجربة أو السلامة تُصلح بحسب الأولوية.

## 8. حدود السجل

لا اختبارات مالية أو متصفح أو قياسات أداء جديدة؛ المراجعة اعتمدت قراءة ملفات GitHub من الأساس المثبت وأسماء ملفات manifest. لا خبرة ميدانية مثبتة جديدة، لا ادعاء أن كل موضع خطأ في الأقسام التسعة أو القراءات الخاصة تم ربطه، ولا أن كل حكم مالي مستقل مكتمل. لا رفع بيانات مالية أو تعديل تشغيل أو إصدار أو نشر.
