# مصادر التصميم وحدود الاستفادة

| المسألة | المصادر أدناه | التجربة التي تحسم قرار تراصف |
|---|---|---|
| تفسير الأعمدة والقيود | 1–5، 15، 17 | R01–R06 وإزالة القرينة الفاصلة. نقتبس العلاقات الحتمية فقط |
| الهوية والتنافس | 6–9، 13، 23 | S01–S10 وتعداد مستقل. النقاط أو الحل الأمثل لا يثبتان التفرد المالي |
| حركة الذمم | 10–12 | S04 وS07 وS08. لا تنقل قاعدة خاصة بصيغة فاتورة إلى سائر الملفات |
| البنك والدفعات | 14، 21، 22 | B04–B07 وتجارب PG. لا تنسب سلوك منتج آخر لتراصف |
| ضمان الجودة | 16، 18–20، 24 | X01–X03 والمراجعة المنفصلة. الأدوات البرمجية خارج الحكم المحاسبي |

هذه أدلة تصميم متفاوتة النوع تشمل أبحاثًا ووثائق مورّدين. المقاييس والحدود المقترحة هنا قرارات اختبار داخلية. لا تعتمد على توفر الشبكة أثناء الاختبار.

1. [Jiang et al. · Aggregation Detection in CSV Files](https://openproceedings.org/2022/conf/edbt/paper-44.pdf#page=1) — أقرب ورقة للحالة. تناقش العلاقات الحسابية الصحيحة بالمصادفة، وتصف تنقية المرشحين وفحص أنماط متنافسة، خصوصًا الشكل ٦.

2. [TaCLe · Learning Constraints in Tabular Data](https://lirias.kuleuven.be/retrieve/224edf7f-3bfa-4e36-9086-7b3720fa51f5#page=1) — استنباط علاقات بين صفوف وأعمدة واستبعاد التركيبات المستحيلة. نستخدم فكرة القوالب الحسابية ضمن نطاق محدود.

3. [Wrangling Messy CSV Files by Detecting Row and Type Patterns](https://www.turing.ac.uk/news/publications/wrangling-messy-csv-files-detecting-row-and-type-patterns) — تقييم اتساق الصفوف والأنواع لاختيار طريقة فصل البيانات. ينتهي دوره قبل إثبات معنى الحقول.

4. [Microsoft Research · FlashRelate](https://www.microsoft.com/en-us/research/publication/flashrelate-extracting-relational-data-from-semi-structured-spreadsheets-using-examples/?lang=ja) — وصف العلاقات المكانية في الجداول شبه المهيكلة. يهمنا ربط رأس قسم بتفاصيله، مع بقاء الشروط قابلة للفحص.

5. [Microsoft Research · Generic Schema Matching With Cupid](https://www.microsoft.com/en-us/research/publication/generic-schema-matching-with-cupid/) — جمع الاسم والنوع والبنية والقيود. يفيد في ترشيح أدوار الأعمدة دون اعتماد مالي قائم على تشابه العناوين.

6. [Fellegi & Sunter · A Theory for Record Linkage](https://nhis.ipums.org/nhis/resources/Fellegi69.pdf#page=1) — أساس للفصل بين الربط وعدم الربط والحاجة إلى مراجعة. لا نقتبس أوزانًا احتمالية من مجتمع مختلف.

7. [The VLDB Journal · An analysis of one-to-one matching algorithms](https://link.springer.com/article/10.1007/s00778-023-00791-3) — المطابقة الثنائية عندما يكون لكل كيان سجل واحد في كل مصدر. لا تنطبق هذه الفرضية على دفعات متعددة البنود.

8. [Wu et al. · The Subset Sum Matching Problem](https://arxiv.org/html/2508.19218v1) — صياغة التوافق العددي بين مجموعات غير متداخلة. نضيف متطلبات الهوية والتخصيص واكتمال المصدر إلى النموذج.

9. [Google OR-Tools · CP-SAT Solver](https://developers.google.com/optimization/cp/cp_solver) — التمييز بين الحل الممكن والأمثل وعدم الحسم. مرجع للتجارب على الأعداد الصحيحة. لم يُدمج هذا المحلّل في المنتج.

10. [Oracle Fusion · Payables Trial Balance Report](https://docs.oracle.com/en/cloud/saas/financials/26d/fappp/payables-trial-balance-report.html) — التغير في رصيد الدائنين من نشاط الفواتير والمدفوعات المرحلة. التزم بنطاق التقرير وأساس الترحيل.

11. [SAP · Partial Payments Versus Residual Items](https://help.sap.com/docs/SAP_S4HANA_CLOUD/918bca53037f408f91a2295d04ac16bc/279bad94d6414e05aab0cacf42eb3803.html?locale=en-US) — تشابه الرصيد مع اختلاف مصير البنود المفتوحة. المثال المنشور للذمم المدينة، ونستعير التمييز بين الرصيد والبنود.

12. [ZATCA · Electronic Invoice XML Implementation Standard](https://www.zatca.gov.sa/ar/E-Invoicing/SystemsDevelopers/Documents/20230519_ZATCA_Electronic_Invoice_XML_Implementation_Standard_%20vTrack.pdf#page=39) — قاعدة BR-CO-16 لمعنى مبلغ السداد بعد المقدّم والتقريب. مرجع دلالي للفواتير، لا تعميم على كل كشف.

13. [Oracle EPM · Understanding the Transaction Matching Engine](https://docs.oracle.com/en/cloud/saas/account-reconcile-cloud/suarc/admin_trans_match_overview_matching_engine_100x0f827b25.html) — يوضح أثر ترتيب التقييم ومعرّف التحميل عند وجود بدائل، والسلوك المحافظ لخيار No Ambiguous.

14. [Oracle Fusion · Reconciliation Matching Rules](https://docs.oracle.com/en/cloud/saas/financials/26d/fairp/reconciliation-matching-rules.html) — توثيق التجميع للطرف المناسب حسب نوع العلاقة وحقول المرجع والتاريخ. السياق الأصلي مطابقة بنكية.

15. [Microsoft Power Query · PDF connector](https://learn.microsoft.com/power-query/connectors/pdf) — مشكلات الصفوف متعددة الأسطر وحدود الصفحات. يُحتفظ بإحداثيات المستند عند اقتراح التجميع.

16. [Segura et al. · A Survey on Metamorphic Testing](https://idus.us.es/items/a8835a99-987a-4841-8f14-a4a824507ebd) — اختبارات تقوم على علاقة متوقعة بين النتيجة قبل تحويل المدخل وبعده، وتُستخدم مع حقيقة مرجعية مستقلة.

17. [Microsoft Research · User Interaction Models for Disambiguation](https://www.microsoft.com/en-us/research/publication/user-interaction-models-for-disambiguation-in-programming-by-example/?lang=ja) — الاستفادة من إجابة تميّز بين بديلين. اختيار السؤال الأعلى أثرًا ماليًا اقتراح خاص بهذه الدراسة.

18. [Anthropic · Auto mode in Claude Code](https://claude.com/resources/articles/auto-mode-default-in-claude-code) — صلاحيات تنفيذ الأدوات ومراجعة الأفعال. لا يقيس دقة المطابقة المحاسبية.

19. [Anthropic · How the Claude Code team does code review](https://claude.dev/blog/solving-code-review-at-anthropic/) — اختبارات الدمج والمراجعة ومراقبة التراجعات. تُراجع أسباب الاستبعاد بما في ذلك أثر التغيير على بقية الحالات.

20. [Anthropic · Code Review](https://claude.com/product/code-review) — فصل اكتشاف المشكلة عن التحقق من صحتها. تبقى مسؤولية القبول المحاسبي محددة في المنتج.

21. [Dynamics 365 · Bank reconciliation matching rules](https://learn.microsoft.com/en-us/dynamics365/finance/cash-bank-management/set-up-bank-reconciliation-matching-rules) — إتاحة طلب مطابقة يدوية عند تعدد المستندات الموافقة. يدعم قرار عدم اختيار أول مرشح.

22. [Stripe · Payout reconciliation](https://docs.stripe.com/reports/payout-reconciliation) — ربط الدفعة الآلية بمعاملاتها ورسومها ومرتجعاتها. تاريخ الدفعة ودخول البنك قد يختلفان.

23. [Oracle EPM · Match Rules](https://docs.oracle.com/en/cloud/saas/account-reconcile-cloud/raarc/admin_trans_match_about_match_rules.html) — تمييز الاقتراح عن التأكيد، بما في ذلك حالات تعدد المرشحين.

24. [fast-check · Model based testing](https://fast-check.dev/docs/guides/model-based-testing/) — مرجع للتوليد وإعادة تشغيل الحالة الفاشلة عبر البذرة ومسار التصغير. لم تعتمد التجربة عليه.
