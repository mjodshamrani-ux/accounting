import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  PRINTED_DOCUMENT_MATCH_RULE,
  PRINTED_DOCUMENT_RULE,
  printedDocumentNumber,
} from '../lib/reconciliation/printed-document.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import type { Scope } from '../lib/reconciliation/types.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';

// Everything here is invented: no company, document or amount is real. The
// shape is a vendor's Odoo statement beside a buyer's own books.
type Line = [number: string, date: string, amount: number];
const scope: Scope = {
  ...demoScope,
  cutoff: '2026-11-30',
  confirmed: true,
  coverageConfirmed: false,
};
async function book(name: string, heads: string[], lines: Line[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(heads);
  for (const [number, date, amount] of lines)
    sheet.addRow([
      number,
      date,
      amount > 0 ? amount : '',
      amount < 0 ? -amount : '',
    ]);
  return readFile(
    `${name}.xlsx`,
    new Uint8Array(await workbook.xlsx.writeBuffer()).buffer,
  );
}
async function compared(
  supplier: Line[],
  ledger: Line[],
  change: Partial<Scope> = {},
  rejected: string[] = [],
) {
  const files = [
    await book(
      'Statement',
      ['المرجع', 'التاريخ', 'المدين', 'الدائن'],
      supplier,
    ),
    await book('Ledger', ['Doc. No', 'Doc Date', 'Credit', 'Debit'], ledger),
  ] as const;
  const input = {
    files: [files[0], files[1]] as [(typeof files)[0], (typeof files)[1]],
    mappings: [
      { ...inferMapping(files[0], 0), multiplier: 1 as const },
      { ...inferMapping(files[1], 0), multiplier: -1 as const },
    ] as Parameters<typeof reconcileSupplierStatement>[0]['mappings'],
    scope: { ...scope, ...change },
    rejected,
  };
  const { result } = reconcileSupplierStatement(input);
  assert.doesNotThrow(() => verifySupplier(input, result));
  return { input, result };
}
const states = (r: Awaited<ReturnType<typeof compared>>) =>
  r.result.cases.map((c) => [c.matchingRule, c.status]);
const matched = [[PRINTED_DOCUMENT_MATCH_RULE, 'Matched']];
const waits = [[PRINTED_DOCUMENT_RULE, 'Needs Review']];

void test('one number in two spellings, with one signed amount, is matched', async () => {
  for (const [a, b, amount] of [
    ['INV/2026/70001 (5550001)', 'INV/2026/70001', 100],
    ['RFND/2026/70002 (مردود INV/2026/70001)', 'RTV-RFND/2026/70002', -30],
    ['RINV/2026/07003', 'RINV_2026_07003', -45.25],
    ['BNK/2026/03/70004', 'BNK-2026-03-70004 (x)', 60],
  ] as const) {
    const r = await compared(
      [[a, '2026-11-02', amount]],
      [[b, '2026-11-04', amount]],
    );
    assert.deepEqual(states(r), matched, a);
    assert.equal(r.result.matches[0].kind, 'auto');
    assert.match(r.result.cases[0].evidence[0], /وفرق التاريخ 2 يوم/);
    assert.match(
      localizeEngineText(r.result.cases[0].evidence[0], 'en'),
      /^Document number \S+ is the same on both sides/,
    );
  }
});

void test('anything short of that proof still waits for the accountant', async () => {
  const a: Line = ['INV/2026/70001 (5550001)', '2026-11-02', 100];
  const b: Line = ['RTV-INV/2026/70001', '2026-11-02', 100];
  assert.deepEqual(states(await compared([a], [b])), matched);
  // One halala, and one day past the days allowed.
  assert.deepEqual(states(await compared([a], [[b[0], b[1], 100.01]])), waits);
  assert.deepEqual(
    states(await compared([a], [[b[0], '2026-11-05', 100]], { dateWindow: 2 })),
    waits,
  );
  // The accountant refused this pair before.
  const id = (await compared([a], [b])).result.matches[0];
  assert.equal(
    (await compared([a], [b], {}, [`${id.supplierId}|${id.ledgerId}`])).result
      .matches.length,
    0,
  );
});

void test('a second row that could be the document stops the match', async () => {
  const a: Line = ['INV/2026/70001 (5550001)', '2026-11-02', 100];
  const b: Line = ['RTV-INV/2026/70001', '2026-11-02', 100];
  for (const [side, other] of [
    ['supplier', 'INV/2026/70001-A'],
    ['supplier', 'INV/2026/70001/2'],
    ['supplier', 'INV/2026/70001 (other)'],
    ['ledger', 'INV/2026/70001'],
    ['ledger', 'INV_2026_70001'],
    ['ledger', 'INV/2026-70001'],
  ] as const) {
    const more: Line = [other, '2026-11-03', 7];
    const r = await compared(
      side === 'supplier' ? [a, more] : [a],
      side === 'ledger' ? [b, more] : [b],
    );
    assert.equal(r.result.matches.length, 0, `${side} ${other}`);
  }
  // A row that was not read, naming the document in a third spelling.
  const r = await compared([a], [b, ['CR-INV-2026-70001', 'no date', 100]]);
  assert.ok(r.result.ledger.errors.length);
  assert.equal(r.result.matches.length, 0);
  // Another document is no obstacle.
  assert.equal(
    (await compared([a, ['INV/2026/700011', '2026-11-03', 7]], [b])).result
      .matches.length,
    1,
  );
});

void test('numbers that only look alike are never one', async () => {
  for (const [a, b] of [
    ['INV/2026/70001 (x)', 'INV/2025/70001'],
    ['INV/2026/70001 (x)', 'INV/2026/070001'],
    ['INV/2026/70001 (x)', 'RINV/2026/70001'],
    ['INV/2026/70001 (x)', 'INV/2026/70010'],
    ['BNK/2026/03/70001 (x)', 'BNK/2026/04/70001'],
  ] as const)
    assert.equal(
      (await compared([[a, '2026-11-02', 100]], [[b, '2026-11-02', 100]]))
        .result.matches.length,
      0,
      b,
    );
  for (const text of ['INV_2026/70001', 'INV 2026 70001', 'INV_2026_70001_2'])
    assert.equal(printedDocumentNumber(text), undefined, text);
});

void test('the independent check refuses the rule where it does not hold', async () => {
  const { input, result } = await compared(
    [['INV/2026/70001 (5550001)', '2026-11-02', 100]],
    [['RTV-INV/2026/70001', '2026-11-02', 100]],
  );
  assert.doesNotThrow(() => verifySupplier(input, result));
  const other = structuredClone(result);
  other.matches[0].evidence!.rule = 'EXACT_REFERENCE_SIGNED_AMOUNT_UNIQUE_V2';
  other.cases[0].matchingRule = 'EXACT_REFERENCE_SIGNED_AMOUNT_UNIQUE_V2';
  assert.throws(() => verifySupplier(input, other));
  // The same claim over rows that print two numbers.
  const two = await compared(
    [['INV/2026/70001', '2026-11-02', 100]],
    [['INV/2026/70001', '2026-11-02', 100]],
  );
  const claimed = structuredClone(two.result);
  if (claimed.matches[0]) {
    claimed.matches[0].evidence!.rule = PRINTED_DOCUMENT_MATCH_RULE;
    claimed.cases[0].matchingRule = PRINTED_DOCUMENT_MATCH_RULE;
    assert.throws(() => verifySupplier(two.input, claimed));
  }
});
