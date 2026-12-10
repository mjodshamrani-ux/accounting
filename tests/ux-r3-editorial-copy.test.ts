// UX R3, final editorial decisions: the owner's Arabic is applied exactly by
// stable ID. The expected Arabic is written here, not read from the copy. The
// engine status identifiers stay as they were; only their labels change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bankReviewCopy } from '../lib/i18n/bank-review.ts';
import { payrollLongRegisterCopy } from '../lib/i18n/payroll-long-register.ts';
import { paymentGatewayBatchesCopy } from '../lib/i18n/payment-gateway-batches.ts';
import {
  invoiceOverlapIntegratedCopy,
  invoiceOverlapReviewCopy,
} from '../lib/i18n/invoice-overlap-review.ts';
import { fixedAssetsSectionsCopy } from '../lib/i18n/fixed-assets-sections.ts';

void test('CP-F242F193: the bank review queue intro says date gaps group date cases only', () => {
  assert.equal(
    bankReviewCopy.ar.intro,
    'تُجمع الحالات التي تحتاج إلى قرارك بحسب السبب واتجاه الحركات وعددها في كل جانب. ويُستخدم فارق التاريخ بالأيام لتجميع حالات اختلاف التاريخ فقط. تظهر الاستثناءات التي لا يمكن قبولها بحالتها الحالية أولًا، ثم الاقتراحات، مرتبة بحسب الأثر الأكبر داخل كل مجموعة.',
  );
  assert.match(bankReviewCopy.en.intro, /date-difference cases only/);
});

void test('payroll failure names the detailed payroll register', () => {
  assert.ok(
    payrollLongRegisterCopy.ar.failed.startsWith(
      'تعذر فحص مسير الرواتب التفصيلي.',
    ),
  );
  assert.doesNotMatch(payrollLongRegisterCopy.ar.failed, /مسيرًا طويلًا/);
  assert.doesNotMatch(payrollLongRegisterCopy.en.failed, /long payroll/);
});

void test('gateway post-period deposits use one label in the summary and the row status', () => {
  const label = 'إيداع بعد نهاية الفترة';
  assert.equal(paymentGatewayBatchesCopy.ar.status['in-transit'], label);
  assert.equal(
    paymentGatewayBatchesCopy.en.status['in-transit'],
    'Deposit after period end',
  );
  const ar = paymentGatewayBatchesCopy.ar.summary(4, 2, 1, 3, 0);
  assert.ok(ar.includes(`${label}: 1`), ar);
  assert.doesNotMatch(ar, /قيد التحويل|في الطريق/);
  const en = paymentGatewayBatchesCopy.en.summary(4, 2, 1, 3, 0);
  assert.ok(en.includes('deposit after period end: 1'), en);
  assert.doesNotMatch(en, /in transit/i);
});

void test('both overlap intros name the whole overlap component (CP-1B791220, CP-34344AFB)', () => {
  assert.equal(
    invoiceOverlapIntegratedCopy('ar').intro,
    'تدخل المجموعات التي تعتمدها صراحة في المقارنة الرئيسية بجميع صفوفها. راجع المجموعات المتنافسة والحركات المتبقية قبل تسجيل قرارك بشأن مكوّن التداخل كاملًا. ولا يعني تساوي الإجماليات توزيع المبالغ على الحركات أو تخصيص الدفعات. تُستخدم العملة ودقتها المحددتان في إعدادات المصادر الرئيسية.',
  );
  assert.equal(
    invoiceOverlapReviewCopy('ar').intro,
    'تقدم هذه الورقة مراجعة مستقلة للمجموعات المقبولة والحركات المتبقية. ابحث في الورقتين المحددتين وراجع جميع المجموعات المرشحة والصفوف المتبقية قبل تسجيل قرار يشمل مكوّن التداخل كاملًا. تبقى المقارنة الرئيسية مستقلة عن هذه الورقة، ولا يعني ظهور مجموعة مرشحة اعتماد مطابقتها.',
  );
  for (const l of ['ar', 'en'] as const) {
    for (const c of [
      invoiceOverlapIntegratedCopy(l),
      invoiceOverlapReviewCopy(l),
    ])
      assert.doesNotMatch(c.intro, /المجموعة المترابطة|connected group/);
  }
});

void test('the CARRYING reason states the rule with the approved terms', () => {
  assert.equal(
    fixedAssetsSectionsCopy.ar.codes.CARRYING,
    'يجب أن تساوي القيمة الدفترية تكلفة الأصل مطروحًا منها مجمع الإهلاك وخسائر انخفاض القيمة.',
  );
  assert.doesNotMatch(fixedAssetsSectionsCopy.ar.codes.CARRYING, /الاستهلاك/);
});
