import { test } from 'node:test';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import assert from 'node:assert/strict';
import {
  demoScope,
  demoMappings,
  demoFiles,
} from '../lib/reconciliation/demo.ts';
import type { Comparison, SourceFile } from '../lib/reconciliation/types.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import {
  createWorkerClient,
  type WorkerPort,
} from '../lib/reconciliation/worker-client.ts';

// The ledger intentionally reverses two distinct documents of equal value.
// Neither amount, first row, net, nor the complete partition distinguishes them.
function story() {
  const file = (name: string, codes: string[]): SourceFile => ({
    name,
    sheets: [
      {
        name: 'CSV',
        formulaRows: [],
        hiddenRows: [],
        rows: [
          ['Date', 'Reference', 'Description', 'Amount', 'Currency'],
          ...codes.map((code) => ['2026-08-08', code, name, '37.25', 'SAR']),
        ],
      },
    ],
  });
  return {
    files: [
      file('a.csv', ['INV-4501', 'INV-4502']),
      file('b.csv', ['INV-4502', 'INV-4501']),
    ] as [SourceFile, SourceFile],
    mappings: structuredClone(demoMappings),
    scope: { ...demoScope, confirmed: true, coverageConfirmed: true },
  };
}
function transport(fault: (result: Comparison) => void) {
  const input = story();
  const { result, a, b } = reconcileSupplierStatement(input);
  assert.deepEqual(
    result.matches
      .map((m) => [m.supplierId, m.ledgerId])
      .sort((a, b) => a[0].localeCompare(b[0])),
    [
      ['supplier:0:2', 'ledger:0:3'],
      ['supplier:0:3', 'ledger:0:2'],
    ],
  );
  assert.equal(result.supplier.total, 7450);
  fault(result);
  const port: WorkerPort = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate() {},
    postMessage(request) {
      const reply = structuredClone({
        ...(request as object),
        ok: true,
        value: { a, b, result },
      });
      this.onmessage?.call(
        this as unknown as Worker,
        { data: reply } as MessageEvent,
      );
    },
  };
  return createWorkerClient(() => port).request('reconcile', input);
}
void test('a correct response reaches the caller', async () => {
  await transport(() => {});
});
void test('a changed case certificate never reaches the caller', async () => {
  await assert.rejects(
    transport((r) => {
      r.cases[0].ledgerMembers[0] = r.cases[1].ledgerMembers[0];
    }),
    /تعارضت النتيجة/,
  );
});

void test('QCI-3 the complete partition and equal sums cannot replace physical reference evidence', async () => {
  await assert.rejects(
    transport((r) => {
      for (const t of [
        ...r.cases[0].supplierMembers,
        ...r.cases[0].ledgerMembers,
      ]) {
        t.primaryReference = t.reference = 'INV-6911';
        t.normalizedReference = 'INV6911';
      }
      r.matches[0].evidence!.reference = 'INV-6911';
    }),
    /تعارضت النتيجة/,
  );
  await assert.rejects(
    transport((r) => {
      const [first, second] = r.cases;
      for (const [i, opposite] of [second, first].entries()) {
        const t = r.ledger.transactions[i];
        const c = r.cases[i],
          m = r.matches[i];
        assert.equal(t.row, i + 2);
        c.ledgerMembers[0] = t;
        c.sourceTrace[1] = {
          ...opposite.sourceTrace[1],
          sourceRowId: t.id,
          row: t.row,
        };
        m.ledgerId = t.id;
        m.ledgerIds = [t.id];
        m.evidence!.ledgerRow = t.row;
      }
    }),
    /تعارضت النتيجة/,
  );
});

void test('QCI-3 balances stay anchored even under coherent shifts and grouped localized notation', () => {
  for (const [opening, closing] of [
    ['1000', '1074.50'],
    ['+1,000.00', '1,074.50'],
    ['١٬٠٠٠٫٠٠', '١٬٠٧٤٫٥٠'],
    ['(1000)', '(925.50)'],
  ]) {
    const input = story();
    for (const m of input.mappings) Object.assign(m, { opening, closing });
    const { result } = reconcileSupplierStatement(input);
    assert.equal(result.balanceComparable, true);
    assert.equal(result.bridge!.residual, 0);
    for (const delta of [-300, -1, 1, 2700]) {
      const altered = structuredClone(result);
      for (const x of [altered.supplier, altered.ledger]) {
        x.opening = x.opening! + delta;
        x.closing = x.closing! + delta;
      }
      altered.bridge!.adjusted += delta;
      assert.throws(() => verifySupplier(input, altered), /QCI3_FAILED/);
    }
  }
});

void test('QCI-3 a manual link cannot disappear from a later reply', () => {
  const input = { ...story(), files: demoFiles };
  const decision = {
    supplierId: 'supplier:0:2',
    ledgerId: 'ledger:0:2',
    note: 'different punctuation reviewed',
  };
  const prior = reconcileSupplierStatement(input).result;
  const amended = { ...input, decisions: [decision] };
  const current = reconcileSupplierStatement(amended).result;
  assert.equal(current.caseCounts.manualMatches, 1);
  assert.throws(() => verifySupplier(amended, prior), /QCI3_FAILED/);
});

void test('QCI-3 a reviewer note survives a self-comparison as diagnostic evidence only', () => {
  const input = story();
  input.files[1] = structuredClone(input.files[0]);
  const decision = {
    supplierId: 'supplier:0:2',
    ledgerId: 'ledger:0:2',
    note: 'diagnostic',
  };
  const request = { ...input, decisions: [decision] };
  const { result } = reconcileSupplierStatement(request);
  assert.equal(result.matches.length, 0);
  assert.equal(result.cases[0].status, 'Needs Review');
  assert.equal(result.cases[0].reviewerReason, 'diagnostic');
  result.cases[0].reviewerReason = 'other';
  assert.throws(() => verifySupplier(request, result), /QCI3_FAILED/);
});

void test('QCI-3 movement witness reads both separators, signs and Arabic digits', () => {
  for (const [raw, numberFormat, expected] of [
    ['+1,037.25', 'dot', 103725],
    ['١٬٠٣٧٫٢٥', 'dot', 103725],
    ['1.037,25', 'comma', 103725],
    ['(1,037.25)', 'dot', -103725],
    ['−1037.25', 'dot', -103725],
  ] as const) {
    const input = story();
    for (const m of input.mappings)
      Object.assign(m, { numberFormat, opening: '', closing: '' });
    for (const file of input.files)
      for (const row of file.sheets[0].rows.slice(1)) row[3] = raw;
    const { result } = reconcileSupplierStatement(input);
    assert.equal(result.supplier.total, 2 * expected);
    // Change just the fractional digit in the source and in the output's
    // original text. The old claim still adds up but is no longer supported.
    const replacement = raw.replace(/[5٥]/, '6');
    input.files[0].sheets[0].rows[1][3] = replacement;
    result.supplier.transactions[0].originalAmount = replacement;
    assert.throws(() => verifySupplier(input, result), /QCI3_FAILED/);
  }
});
