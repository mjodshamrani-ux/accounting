import test from 'node:test';
import assert from 'node:assert/strict';
import { inferMapping, normalizeSource } from '../lib/reconciliation/core.ts';
import { provenNonMovements } from '../lib/reconciliation/non-movement.ts';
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
const H = ['Date', 'Reference', 'Description', 'Debit', 'Credit'];
const file = (rows: string[][]): SourceFile => ({
  name: 'synthetic.csv',
  sheets: [{ name: 'Data', rows, formulaRows: [], hiddenRows: [] }],
});
const read = (rows: string[][]) => {
  const source = file(rows);
  const mapping = inferMapping(source);
  return {
    proven: provenNonMovements(source, mapping, 2),
    result: normalizeSource(source, mapping, scope, 'ledger'),
  };
};
const A = ['2026-08-03', 'INV-1', 'Goods', '', '100.00'];
const B = ['2026-08-05', 'INV-2', 'Goods', '', '250.50'];
const C = ['2026-08-09', 'CN-1', 'Return', '50.00', ''];

void test('an unnamed total is excluded only when it equals the movements exactly', () => {
  const exact = read([H, A, B, C, ['', '', '', '50.00', '350.50']]);
  assert.deepEqual([...exact.proven.keys()], [5]);
  assert.equal(exact.result.transactions.length, 3);
  assert.deepEqual(exact.result.errors, []);
  assert.ok(exact.result.excluded.some((e) => e.row === 5));
  // One halala away from the sum: it may be a movement without a date.
  for (const off of ['350.49', '350.51', '-350.50']) {
    const near = read([H, A, B, C, ['', '', '', '50.00', off]]);
    assert.equal(near.proven.has(5), false, off);
    assert.ok(
      near.result.errors.some((e) => e.row === 5),
      off,
    );
  }
});

void test('an undated line equal to one single movement is never taken for a total', () => {
  const r = read([H, A, ['', '', '', '', '100.00'], B]);
  assert.equal(r.proven.has(3), false);
  assert.ok(r.result.errors.some((e) => e.row === 3));
});

void test('one heading before the movements is explained; two sections are not merged', () => {
  const one = read([H, ['Palm Trading Co', '', '', '', ''], A, B]);
  assert.ok(one.proven.has(2));
  const two = read([
    H,
    ['Palm Trading Co', '', '', '', ''],
    A,
    ['Other Supplier Co', '', '', '', ''],
    B,
  ]);
  assert.equal(two.proven.has(2), false);
  assert.equal(two.proven.has(4), false);
  assert.ok(two.result.errors.some((e) => e.row === 4));
});

void test('closing balance and balancing lines need the arithmetic, not the words', () => {
  const tally = read([
    H,
    A,
    B,
    C,
    ['', '', 'Closing Balance', '300.50', ''],
    ['', '', '', '350.50', '350.50'],
  ]);
  assert.deepEqual(
    [...tally.proven.keys()].sort((a, b) => a - b),
    [5, 6],
  );
  assert.equal(tally.result.transactions.length, 3);
  assert.equal(
    read([H, A, B, C, ['', '', '', '350.50', '350.49']]).proven.has(5),
    false,
  );
  assert.equal(
    read([H, A, B, ['', '', 'Balance Due', '', '350.49']]).proven.has(4),
    false,
  );
});

void test('a starred zero opening line is excluded; one with money is not', () => {
  const zero = read(
    [H, ['2026-08-01', '***Opening Balance***', '', '0.00', ''], A].map(
      (r, i) =>
        i === 1 ? ['2026-08-01', '', '***Opening Balance***', '0.00', ''] : r,
    ),
  );
  assert.equal(zero.result.transactions.length, 1);
  const money = read([
    H,
    ['2026-08-01', '', '***Opening Balance***', '10.00', ''],
    A,
  ]);
  assert.equal(
    money.result.excluded.some((e) => e.row === 2),
    false,
  );
});

void test('a dash is an empty side, and two dashes are still an empty row', () => {
  const r = read([
    H,
    ['2026-08-03', 'INV-1', 'Goods', '-', '100.00'],
    ['2026-08-04', 'INV-2', 'Goods', '-', '-'],
  ]);
  assert.equal(r.result.transactions.length, 1);
  assert.equal(r.result.transactions[0].reference, 'INV-1');
  assert.ok(r.result.errors.some((e) => e.row === 3));
});

void test('a dated closing balance is set aside only when it equals every line before it', () => {
  const line = (over: Partial<Record<number, string>> = {}) =>
    ['2026-08-31', '', 'Closing balance', '', '300.50'].map(
      (value, i) => over[i] ?? value,
    );
  const good = read([H, A, B, C, line()]);
  assert.deepEqual([...good.proven.keys()], [5]);
  assert.equal(good.result.transactions.length, 3);
  // Debit less credit, as this report is mapped.
  assert.equal(good.result.total, -30050);
  assert.ok(good.result.excluded.some((e) => e.row === 5));
  // With a dated opening balance the two are proven by each other.
  const opened = read([
    H,
    ['2026-08-01', '', 'Opening balance', '', '1000.00'],
    A,
    B,
    line({ 4: '1,350.50' }),
  ]);
  assert.deepEqual(new Set(opened.proven.keys()), new Set([2, 5]));
  assert.equal(opened.result.transactions.length, 2);
  assert.deepEqual(
    [opened.result.opening, opened.result.closing],
    [-100000, -135050],
  );
  const kept: [string, string[][]][] = [
    ['one halala away', [H, A, B, C, line({ 4: '300.51' })]],
    ['a reference', [H, A, B, C, line({ 1: 'INV-9' })]],
    ['other words', [H, A, B, C, line({ 2: 'Closing balance transfer' })]],
    ['not the last', [H, A, B, line({ 4: '350.50' }), C]],
    ['one movement only', [H, A, line({ 4: '100.00' })]],
  ];
  for (const [what, rows] of kept) {
    const r = read(rows);
    assert.equal(r.proven.size, 0, what);
    assert.equal(r.result.transactions.length, rows.length - 1, what);
  }
});

void test('balances written in the amount column turn with the movements', () => {
  const rows = (sign: 1 | -1) => [
    ['Date', 'Reference', 'Description', 'Amount'],
    ['', '', 'Opening balance', `${sign * 1000}.00`],
    ['2026-08-03', 'INV-1', 'Goods', `${sign * 100}.00`],
    ['2026-08-05', 'INV-2', 'Goods', `${sign * 250}.00`],
    ['', '', 'Closing balance', `${sign * 1350}.00`],
  ];
  const source = (sign: 1 | -1) => {
    const f = file(rows(sign));
    const mapping = { ...inferMapping(f), multiplier: sign };
    assert.equal(mapping.mode, 'signed');
    const r = normalizeSource(f, mapping, scope, 'ledger');
    return [r.opening, r.total, r.closing, r.transactions.length, r.errors];
  };
  assert.deepEqual(source(1), [100000, 35000, 135000, 2, []]);
  assert.deepEqual(source(-1), source(1));
});
