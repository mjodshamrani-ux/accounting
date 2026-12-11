// UX R2 Batch 2B: the owner's Arabic is applied exactly, and every result
// phrase resolves each counter it takes, for zero and nonzero values, in both
// languages. The expected Arabic is written here, not read from the copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ar } from '../lib/i18n/locales/ar.ts';
import { en } from '../lib/i18n/locales/en.ts';
import { allocationAdviceCopy } from '../lib/i18n/allocation-advice.ts';
import { clearingGroupsCopy } from '../lib/i18n/clearing-groups.ts';
import { fixedAssetsSectionsCopy } from '../lib/i18n/fixed-assets-sections.ts';
import { paymentGatewayBatchesCopy } from '../lib/i18n/payment-gateway-batches.ts';
import { inventoryMovementBridgeCopy } from '../lib/i18n/inventory-movement-bridge.ts';
import { payrollLongRegisterCopy } from '../lib/i18n/payroll-long-register.ts';
import { tbFinancialHierarchyCopy } from '../lib/i18n/tb-financial-hierarchy.ts';
import { assetCopy } from '../lib/i18n/fixed-assets.ts';

const unresolved = /\$\{|undefined|NaN|\[object/;

void test('result phrases resolve every counter for zero and nonzero values', () => {
  const cases: [string, (lang: 'ar' | 'en') => string, string][] = [
    [
      'allocation advice, zero',
      (l) => allocationAdviceCopy[l].summary(0, 0, 0, 0),
      'أسطر الحوالة: 0 — ضمن المبلغ المتاح: 0 — تحتاج إلى مراجعة: 0 — مخصصة: 0.',
    ],
    [
      'allocation advice, nonzero',
      (l) => allocationAdviceCopy[l].summary(9, 4, 3, 2),
      'أسطر الحوالة: 9 — ضمن المبلغ المتاح: 4 — تحتاج إلى مراجعة: 3 — مخصصة: 2.',
    ],
    [
      'fixed-asset sections, zero',
      (l) => fixedAssetsSectionsCopy[l].summary(0, 0, 0, 0, 0, 0, 0),
      'الحسابات: 0 — متسقة: 0 — بها فروق: 0 — ناقصة: 0 — متوقفة عن الفحص: 0. الأقسام: 0 — الأصول: 0.',
    ],
    [
      'fixed-asset sections, nonzero',
      (l) => fixedAssetsSectionsCopy[l].summary(11, 5, 3, 2, 1, 4, 37),
      'الحسابات: 11 — متسقة: 5 — بها فروق: 3 — ناقصة: 2 — متوقفة عن الفحص: 1. الأقسام: 4 — الأصول: 37.',
    ],
    [
      'clearing groups, zero',
      (l) => clearingGroupsCopy[l].summary(0, 0, 0, 0),
      'مجموعات المقاصة: 0 — مستوفية لشروط المقاصة: 0 — تحتاج إلى مراجعة: 0. الأسطر التي تحتوي على أخطاء: 0 — المعزولة منها: 0.',
    ],
    [
      'clearing groups, nonzero',
      (l) => clearingGroupsCopy[l].summary(12, 7, 3, 2),
      'مجموعات المقاصة: 12 — مستوفية لشروط المقاصة: 7 — تحتاج إلى مراجعة: 5. الأسطر التي تحتوي على أخطاء: 3 — المعزولة منها: 2.',
    ],
    [
      'gateway batches, zero',
      (l) => paymentGatewayBatchesCopy[l].summary(0, 0, 0, 0, 0),
      'دفعات التسوية: 0 — متسقة: 0 — إيداع بعد نهاية الفترة: 0 — تحتاج إلى مراجعة: 0. الإيداعات: 0 — الإيداعات البنكية غير المرتبطة بأسطر إيداع: 0.',
    ],
    [
      'gateway batches, nonzero',
      (l) => paymentGatewayBatchesCopy[l].summary(10, 6, 1, 8, 2),
      'دفعات التسوية: 10 — متسقة: 6 — إيداع بعد نهاية الفترة: 1 — تحتاج إلى مراجعة: 3. الإيداعات: 8 — الإيداعات البنكية غير المرتبطة بأسطر إيداع: 2.',
    ],
  ];
  for (const [name, phrase, arabic] of cases) {
    assert.equal(phrase('ar'), arabic, name);
    const english = phrase('en');
    assert.doesNotMatch(english, unresolved, name);
    // The English phrase carries the same numbers in the same order.
    assert.deepEqual(english.match(/\d+/g), arabic.match(/\d+/g), name);
  }
});

void test('the held-back strings and terminology are the owner Arabic, exactly', () => {
  assert.equal(
    ar.bank.introDetail,
    'تقتصر المقارنة على حساب بنكي واحد وعملة وفترة واحدة. يجب أن تتضمن كل حركة معرّفًا ودورًا ماليًا صريحًا، وتحدد أنت دور كل ملف. تبقى الملفات على جهازك.',
  );
  // The source-authenticity limitation stays a separate statement.
  assert.match(ar.bank.claim, /وأصالة المصدر/);
  assert.match(en.bank.claim, /source authenticity/i);
  assert.equal(
    paymentGatewayBatchesCopy.ar.intro,
    'راجع عدة دفعات تسوية، وتتبّع ارتباط كل دفعة بالإيداعات البنكية.',
  );
  assert.deepEqual(paymentGatewayBatchesCopy.ar.detail, [
    'تتطلب المراجعة خمسة ملفات: معاملات البوابة، وأدلة الرسوم، وملخصات تسوية الدفعات، وتفاصيل إيداعات البوابة، والإيداعات البنكية.',
    'يحدد رقم الدفعة المسجل في كل حركة الدفعة التي تنتمي إليها. وتوضح تفاصيل الإيداع الدفعات التي يغطيها كل إيداع والمبلغ المسدد لكل منها.',
    'يجب أن يتضمن كل إيداع بنكي معرّف الإيداع المقابل له لدى البوابة. ولا يُعتمد الربط بناءً على تشابه المبلغ أو التاريخ.',
  ]);
  assert.equal(paymentGatewayBatchesCopy.en.detail.length, 3);
  assert.equal(
    inventoryMovementBridgeCopy.ar.intro,
    'راجع حركة المخزون من رصيد الافتتاح إلى رصيد الختام، بالكمية والقيمة.',
  );
  assert.deepEqual(inventoryMovementBridgeCopy.ar.detail, [
    'تقرأ المراجعة سجل حركة المخزون وملخص حساباته في الأستاذ العام. ويُفحص كل صنف بأبعاده بصورة مستقلة، للتحقق من توافق رصيد الافتتاح وحركات الفترة مع رصيد الختام.',
    'يتطلب التحويل إثبات طرفيه، ولا يُعد استلامًا للمنشأة. ويجب أن يشير المردود إلى حركته الأصلية. ولا تُحوّل وحدات القياس في أي من حركات المخزون.',
    'كما تُقارن مكونات كل حساب في الأستاذ العام على حدة.',
  ]);
  assert.equal(inventoryMovementBridgeCopy.en.detail.length, 3);
  // "Proposed family" is gone from both introductions in both languages.
  for (const copy of [paymentGatewayBatchesCopy, inventoryMovementBridgeCopy])
    for (const l of ['ar', 'en'] as const)
      assert.doesNotMatch(
        [copy[l].intro, ...copy[l].detail].join(' '),
        /proposed family|عائلة مقترحة|العائلة المقترحة|-1\b/i,
      );
  // The allocation advice limit reserves nothing and approves nothing itself.
  assert.equal(
    allocationAdviceCopy.ar.limits,
    'هذه مراجعة فقط؛ لا تختار أسطر الحوالة أو تحذفها أو تدمجها، ولا تسجل قرارات التخصيص. تبقى القرارات والجلسة وتصدير Excel في مسار التخصيص الرئيسي. يمكن اعتماد السطر في مسار التخصيص الرئيسي إذا كان مبلغه ضمن المتبقي من دفعته وفاتورته. ولا تحجز أسطر الحوالة المفتوحة مبالغ لها. ويوقف أي خطأ في المصادر المراجعة، كما يمنع اتخاذ قرارات التخصيص.',
  );
  assert.match(allocationAdviceCopy.en.limits, /reserve no amounts/);
  assert.match(allocationAdviceCopy.en.limits, /can be approved in the main/);
  assert.equal(
    ar.clearing.intro,
    'راجع حركات المقاصة وحدد الحركات التي يتعادل مجموع مبالغها.',
  );
  assert.equal(
    ar.clearing.introDetail,
    'تستند المقاصة إلى تعادل مجموع مبالغ الحركات، مع وجود مرجع مقاصة صريح أو قرار مراجعة موثق. تبقى الملفات على جهازك، ولا ينشئ النظام قيودًا محاسبية.',
  );
  assert.equal(
    clearingGroupsCopy.ar.intro,
    'راجع الحركات بحسب مرجع المقاصة، وحدد المجموعات المتعادلة والمجموعات التي تحتاج إلى مراجعة.',
  );
  assert.equal(
    assetCopy.ar.intro,
    'قارن تكلفة الأصول ومجمع إهلاكها وانخفاض قيمتها وقيمتها الدفترية.',
  );
  assert.match(
    fixedAssetsSectionsCopy.ar.detail.join(' '),
    /صفوف التكلفة ومجمع الإهلاك وانخفاض القيمة والقيمة الدفترية/,
  );
});

void test('fixed-asset labels name accumulated depreciation, not period depreciation', () => {
  // The review section has no export: its labels take the owner glossary.
  assert.equal(
    fixedAssetsSectionsCopy.ar.components.depreciation,
    'مجمع الإهلاك',
  );
  assert.equal(
    fixedAssetsSectionsCopy.en.components.depreciation,
    'Accumulated depreciation',
  );
  assert.equal(
    fixedAssetsSectionsCopy.ar.components.impairment,
    'انخفاض القيمة',
  );
  assert.equal(
    fixedAssetsSectionsCopy.ar.components.carrying,
    'القيمة الدفترية',
  );
  assert.ok(fixedAssetsSectionsCopy.ar.assetHeaders.includes('مجمع الإهلاك'));
  assert.ok(
    fixedAssetsSectionsCopy.en.assetHeaders.includes(
      'Accumulated depreciation',
    ),
  );
  // The main workspace words are the Excel export words (screen-export
  // parity, reconciliation-sheet.test.ts); they stay until the export changes.
  assert.equal(assetCopy.ar.components.depreciation, 'الاستهلاك المتراكم');
  assert.equal(
    assetCopy.en.components.depreciation,
    'Accumulated depreciation',
  );
});

void test('source labels are the owner Arabic and stay distinct within each panel', () => {
  const want: [readonly string[], string[]][] = [
    [
      fixedAssetsSectionsCopy.ar.roles,
      ['سجل الأصول المبوب', 'خريطة حسابات فئات الأصول', 'أرصدة الأستاذ العام'],
    ],
    [
      paymentGatewayBatchesCopy.ar.roles.slice(2),
      ['سجلات تسوية الدفعات', 'تفاصيل إيداعات البوابة', 'الإيداعات البنكية'],
    ],
    [
      inventoryMovementBridgeCopy.ar.roles,
      ['سجل حركة المخزون (CSV)', 'ملخص حسابات المخزون في الأستاذ العام (CSV)'],
    ],
    [
      tbFinancialHierarchyCopy.ar.roles,
      [
        'ميزان المراجعة (CSV)',
        'خريطة الربط المقترحة (CSV)',
        'دليل العرض (CSV)',
        'قائمة المركز المالي ببنودها الرئيسية والفرعية (CSV)',
      ],
    ],
  ];
  for (const [seen, expected] of want) assert.deepEqual([...seen], expected);
  for (const copy of [
    fixedAssetsSectionsCopy,
    paymentGatewayBatchesCopy,
    inventoryMovementBridgeCopy,
    tbFinancialHierarchyCopy,
  ])
    for (const l of ['ar', 'en'] as const)
      assert.equal(new Set(copy[l].roles).size, copy[l].roles.length);
  // «المسير الطويل» is replaced in every display-only payroll label.
  assert.doesNotMatch(
    JSON.stringify(payrollLongRegisterCopy.ar),
    /المسير الطويل/,
  );
  assert.equal(payrollLongRegisterCopy.ar.check, 'افحص مسير الرواتب');
});
