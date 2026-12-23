import test from 'node:test';
import assert from 'node:assert/strict';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import type { Scope, SourceFile } from '../lib/reconciliation/types.ts';

const scope: Scope = {
  supplier: 'Synthetic supplier',
  entity: 'Synthetic buyer',
  account: '2100',
  currency: 'SAR',
  decimals: 2,
  cutoff: '2026-08-31',
  dateWindow: 2,
  confirmed: true,
  coverageConfirmed: false,
};
const file = (rows: string[][]): SourceFile => ({
  name: 'synthetic.csv',
  sheets: [{ name: 'Data', rows, formulaRows: [], hiddenRows: [] }],
});
const run = (a: string[][], b: string[][]) => {
  const files = [file(a), file(b)] as const;
  const mappings = files.map((f) => {
    const m = { ...inferMapping(f), dateFormat: 'ymd' as const };
    m.reference = f.sheets[0].rows[0].indexOf('Reference');
    return m;
  }) as [ReturnType<typeof inferMapping>, ReturnType<typeof inferMapping>];
  return reconcileSupplierStatement({ files, mappings, scope }).result;
};
const S = [
  ['Date', 'Reference', 'Document Type', 'Amount'],
  ['2026-08-03', 'INV-1', 'Invoice', '100.00'],
  ['2026-08-05', 'INV-2', 'Invoice', '250.50'],
  ['2026-08-09', 'INV-3', 'Invoice', '75.25'],
];
const L = (numbers: string[], sign = '') => [
  ['Date', 'Document Number', 'Reference', 'Document Type', 'Amount'],
  ...S.slice(1).map((r, i) => [r[0], numbers[i], r[1], r[2], sign + r[3]]),
];
const internal = ['5100049572', '5100043164', '5100053294'];

void test('a posting number the statement never mentions does not hide the supplier number', () => {
  const r = run(S, L(internal));
  assert.equal(r.matches.length, 3);
  // The posting number is still shown, as evidence and not as an identity.
  assert.ok(
    r.ledger.transactions.every((t, i) =>
      t.retainedEvidence?.some(
        (e) => e.field === 'internalDocumentNumber' && e.value === internal[i],
      ),
    ),
  );
});

void test('one posting number known to the statement keeps every document number in force', () => {
  const r = run(S, L(['INV-2', '5100043164', '5100053294']));
  assert.equal(r.matches.length, 0);
});

void test('posting numbers stay in force when few rows name a statement document', () => {
  const few = L(internal).map((r, i) =>
    i > 1 ? [r[0], r[1], `X-${i}`, r[3], r[4]] : r,
  );
  assert.equal(run(S, few).matches.length, 0);
});

void test('a statement with its own second number is never overruled', () => {
  const two = [
    ['Date', 'Document Number', 'Reference', 'Document Type', 'Amount'],
    ...S.slice(1).map((r, i) => [r[0], `D-${i + 1}`, r[1], r[2], r[3]]),
  ];
  assert.equal(run(two, L(internal)).matches.length, 0);
});

void test('two reports read with opposite signs are refused, not matched on their odd row', () => {
  const plain = (rows: string[][]) => rows.map((r) => [r[0], r[1], r[2], r[3]]);
  const flipped = plain(S).map((r, i) =>
    i ? [...r.slice(0, 3), `-${r[3]}`] : r,
  );
  assert.throws(() => run(S, flipped), /إشارة المبالغ معكوسة/);
  const odd = flipped.map((r, i) => (i === 3 ? S[3] : r));
  assert.throws(() => run(S, odd), /إشارة المبالغ معكوسة/);
  // One reversed row among correct ones is an exception to review, not a
  // reversed file.
  const single = S.map((r, i) => (i === 1 ? [...r.slice(0, 3), '-100.00'] : r));
  assert.equal(run(S, single).matches.length, 2);
  // Nor is it one when it is the only document the two files share.
  const alone = single.map((r, i) =>
    i > 1 ? [r[0], `INV-9${i}`, r[2], r[3]] : r,
  );
  assert.doesNotThrow(() => run(S, alone));
  assert.equal(run(S, alone).matches.length, 0);
});
