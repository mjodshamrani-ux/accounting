import { test } from 'node:test';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import assert from 'node:assert/strict';
import {
  demoScope,
  demoMappings,
  demoFiles,
} from '../lib/reconciliation/demo.ts';
import type {
  Comparison,
  Mapping,
  SourceFile,
} from '../lib/reconciliation/types.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { normalizeSource } from '../lib/reconciliation/core.ts';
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

void test('QCI-3 reference header preparation preserves row roles and call isolation', () => {
  const { files, mappings, scope } = story();
  const sheet = files[0].sheets[0];
  sheet.rows = [
    [...sheet.rows[0], 'Type', 'Invoice No / رقم الفاتورة', 'Credit Note No', 'Bank Ref', 'Voucher', 'Extra'],
    ...[
      ['Invoice', 'INV-1', '', '', '', ''],
      ['Credit Note', 'INV-1', 'CN-1', '', '', ''],
      ['Payment', 'INV-1', '', 'BANK-1', '', ''],
      ['Journal', 'INV-1', '', '', 'JV-1', ''],
      ['', 'INV-2', '', '', '', ''],
      ['Invoice', '=unsafe', '', '', '', ''],
    ].map((fields) => ['2026-08-08', 'REF-1', 'synthetic', '37.25', 'SAR', ...fields]),
  ];
  const read = () => normalizeSource(files[0], mappings[0], scope, 'supplier').transactions;
  const first = read();
  assert.deepEqual(first.map((t) => [t.documentType, t.primaryReference, t.relatedInvoiceReference]), [
    ['Invoice', 'INV-1', undefined],
    ['Credit Note', 'CN-1', 'INV-1'],
    ['Payment', 'BANK-1', 'INV-1'],
    ['Journal', 'JV-1', 'INV-1'],
    ['Unknown', 'INV-2', undefined],
    ['Invoice', '=unsafe', undefined],
  ]);
  assert.equal(first[0].documentNumberEvidence?.role, 'invoice-number');
  assert.equal(first[1].documentNumberEvidence?.role, 'document-number');
  assert.deepEqual(first[0].referenceEvidenceIssues, []);
  assert.match(first[5].referenceEvidenceIssues!.join(' '), /قيمة مرجعية تحتاج مراجعة/);

  sheet.rows[0][6] = 'Extra Invoice';
  sheet.rows[0][10] = 'Bank Reference';
  const second = read();
  assert.equal(second[0].primaryReference, 'REF-1');
  assert.equal(second[1].relatedInvoiceReference, undefined);
  assert.equal(second[2].bankReference, '');
  assert.match(second[2].referenceEvidenceIssues!.join(' '), /عنوان دليل مرجعي مكرر: bank ref \/ bank reference/);
  assert.equal(first[2].bankReference, 'BANK-1');
  assert.deepEqual(first[2].referenceEvidenceIssues, []);
});
function transport(fault: (result: Comparison) => void, input = story()) {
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
function datedStory(
  raw: string,
  dateFormat: Mapping['dateFormat'],
  periodStart = '2026-08-01',
  cutoff = '2026-08-31',
) {
  const input = story();
  input.scope.cutoff = cutoff;
  for (const mapping of input.mappings)
    Object.assign(mapping, { dateFormat, periodStart });
  for (const file of input.files)
    for (const row of file.sheets[0].rows.slice(1)) row[0] = raw;
  return input;
}

function changeDates(source: Comparison['supplier'], date: string) {
  for (const transaction of source.transactions) transaction.date = date;
}

void test('QCI-3 binds both dates to physical cells even when gaps and totals agree', () => {
  for (const [raw, format] of [
    ['١٧/٠٨/٢٠٢٦', 'dmy'],
    ['08.17.2026', 'mdy'],
    ['2026/08/17', 'ymd'],
    ['17-August-2026', 'mdy'],
    ['2026-08-17', 'dmy'],
    ['\u061c۱۷.۰۸/۲۰۲۶\u200f', 'dmy'],
    ['۲۰۲۶-۰۸-۱۷', 'mdy'],
    ['17-aUg-2026', 'ymd'],
  ] as const) {
    const input = datedStory(raw, format);
    const { result } = reconcileSupplierStatement(input);
    assert.equal(result.matches.length, 2, raw);
    for (const match of result.matches) assert.equal(match.evidence!.dateGap, 0);
    verifySupplier(input, result);
    const changed = structuredClone(result);
    for (const source of [changed.supplier, changed.ledger]) {
      assert.deepEqual(
        source.transactions.map((t) => t.date),
        ['2026-08-17', '2026-08-17'],
      );
      assert.equal(source.total, 7450);
      changeDates(source, '2026-08-21');
    }
    assert.throws(() => verifySupplier(input, changed), /QCI3_FAILED/, raw);

    for (const side of ['supplier', 'ledger'] as const) {
      const shifted = structuredClone(result);
      changeDates(shifted[side], '2026-08-18');
      for (const match of shifted.matches) match.evidence!.dateGap = 1;
      assert.throws(() => verifySupplier(input, shifted), /QCI3_FAILED/, side);
    }
  }
});

void test('QCI-3 accepts a leap day and rejects impossible source dates claimed as included', () => {
  const leap = datedStory('29-Feb-2000', 'dmy', '2000-02-01', '2000-03-01');
  const { result } = reconcileSupplierStatement(leap);
  assert.equal(result.matches.length, 2);
  for (const source of [result.supplier, result.ledger])
    assert.deepEqual(
      source.transactions.map((t) => t.date),
      ['2000-02-29', '2000-02-29'],
    );
  verifySupplier(leap, result);

  for (const [valid, invalid, claimed] of [
    ['2100-02-28', '2100-02-29', '2100-02-29'],
    ['2100-02-28', '29-February-2100', '2100-02-29'],
    ['2100-04-30', '31/04/2100', '2100-04-31'],
  ] as const) {
    const input = datedStory(valid, 'dmy', '2100-01-01', '2100-12-31');
    const { result } = reconcileSupplierStatement(input);
    assert.equal(result.matches.length, 2);
    for (const file of input.files)
      for (const row of file.sheets[0].rows.slice(1)) row[0] = invalid;
    for (const source of [result.supplier, result.ledger])
      changeDates(source, claimed);
    assert.throws(() => verifySupplier(input, result), /QCI3_FAILED/, invalid);
  }
});

void test('QCI-3 rejects a worker reply with coherently shifted dates', async () => {
  await assert.rejects(
    transport((result) => {
      changeDates(result.supplier, '2026-08-21');
      changeDates(result.ledger, '2026-08-21');
    }, datedStory('١٧/٠٨/٢٠٢٦', 'dmy')),
    /تعارضت النتيجة/,
  );
});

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

void test('a generic weak reference or a second literal hidden by a false key cannot prove uniqueness', () => {
  for (const replacement of ['INV-4502', 'AA']) {
    const input = story();
    const { result } = reconcileSupplierStatement(input);
    for (const [side, t] of [
      result.supplier.transactions[0],
      result.ledger.transactions[1],
    ].entries()) {
      assert.equal(t.reference, 'INV-4501');
      input.files[side].sheets[0].rows[t.row - 1][1] = replacement;
      t.primaryReference = t.reference = t.chosenReference = replacement;
      if (replacement === 'AA') t.normalizedReference = 'AA';
    }
    result.matches[0].evidence!.reference = replacement;
    const control = reconcileSupplierStatement(input);
    assert.equal(
      control.result.matches.some((m) => m.supplierId === 'supplier:0:2'),
      false,
    );
    assert.throws(() => verifySupplier(input, result), /QCI3_FAILED/);
  }
});
