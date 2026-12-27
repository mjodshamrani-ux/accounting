import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import {
  compared,
  reading,
  scope,
  sheetOf,
  type Cell,
} from './helpers/statement-file.ts';
import {
  closingHolds,
  openingHolds,
} from '../lib/reconciliation/verification/printed.ts';

// A buyer's program writes the opening balance above the table and prints the
// running balance beside every line. Every name and figure here is invented.
const heads = [
  'Doc. Type',
  'Doc Date',
  'Doc. No',
  'Debit',
  'Credit',
  'Balance',
];
type Row = Cell[];
const above = (opening: Cell, from = '2031-08-01'): Row[] => [
  ['Vendor Name', 'مورد تجريبي'],
  ['From Date', from, 'To Date', '2031-08-31'],
  ['Opening Balance', opening],
  [],
  heads,
];
const lines: Row[] = [
  ['INV', '2031-08-10', 'D-1', 0, 1000.1, 6000.1],
  ['PAY', '2031-08-14', 'D-2', 3000, 0, 3000.1],
  ['INV', '2031-08-20', 'D-3', 0, 500, 3500.1],
];
async function balances(rows: Row[], multiplier: 1 | -1 = -1) {
  const file = await sheetOf(rows);
  const mapping = { ...reading(file), multiplier };
  const found = normalizeSource(file, mapping, scope, 'ledger');
  // The independent check reads the same file on its own.
  assert.equal(compared(file, mapping), found.transactions.length);
  return {
    opening: found.opening === null ? null : found.opening / 100,
    closing: found.closing === null ? null : found.closing / 100,
    status: found.balanceArithmeticStatus,
    rows: found.transactions.length,
    stated: found.metadata?.statedFrom,
    start: found.metadata?.periodStart,
  };
}

void test('a balance above the table is read once every line leads to the one beside it', async () => {
  const found = await balances([...above(5000), ...lines]);
  assert.deepEqual(
    [found.opening, found.closing, found.status, found.rows],
    [5000, 3500.1, 'BALANCE_ARITHMETIC_VERIFIED', 3],
  );
});

void test('what a computed sum leaves behind is the halala it stands for', async () => {
  const tail = lines.map((row) => [...row]);
  tail[0][5] = '6000.0999999999';
  tail[2][5] = '3500.1000000001';
  const found = await balances([...above(5000), ...tail]);
  assert.deepEqual(
    [found.closing, found.status],
    [3500.1, 'BALANCE_ARITHMETIC_VERIFIED'],
  );
  // The last lines have a balance of their own: none is said to lack it.
  const long: Row[] = Array.from({ length: 8 }, (_, i) => [
    'INV',
    '2031-08-10',
    `E-${i}`,
    0,
    100,
    i < 6 ? 5100 + 100 * i : `${5099 + 100 * i}.9999999999`,
  ]);
  const file = await sheetOf([...above(5000), ...long]);
  const { warnings } = normalizeSource(file, reading(file), scope, 'ledger');
  assert.deepEqual(warnings, []);
  // A figure of six decimals is not one: 6000.096 is not 6,000.10.
  // The engine and the independent check leave it unread alike, and go on.
  for (const finer of ['6000.0960001', '6000.096', '6000.0860001']) {
    tail[0][5] = finer;
    const other = await balances([...above(5000), ...tail]);
    assert.deepEqual([other.opening, other.closing], [5000, null], finer);
    assert.notEqual(other.status, 'BALANCE_ARITHMETIC_VERIFIED');
  }
  // A stored number is what Excel shows of it.
  tail[0][5] = 6000.096;
  const stored = await balances([...above(5000), ...tail]);
  assert.equal(stored.status, 'BALANCE_ARITHMETIC_VERIFIED');
});

void test('one line that does not lead to its balance leaves the statement unproven', async () => {
  for (const at of [0, 1, 2]) {
    const broken = lines.map((row) => [...row]);
    broken[at][5] = Number(broken[at][5]) + 0.01;
    const found = await balances([...above(5000), ...broken]);
    assert.notEqual(found.status, 'BALANCE_ARITHMETIC_VERIFIED', String(at));
    assert.equal(found.rows, 3);
  }
  const wrong = await balances([...above(4999.99), ...lines]);
  assert.equal(wrong.opening, null);
  assert.notEqual(wrong.status, 'BALANCE_ARITHMETIC_VERIFIED');
});

void test('the range a program was asked for leaves no line out', async () => {
  const found = await balances([...above(5000, '2031-08-12'), ...lines]);
  assert.deepEqual([found.rows, found.stated], [3, '2031-08-12']);
  assert.ok(!found.start);
});

void test('the newest line first never gives the first balance as the last', async () => {
  const found = await balances([...above(5000), ...lines.toReversed()]);
  assert.ok(found.closing === null || found.closing === 3500.1);
  assert.notEqual(found.closing, 6000.1);
});

void test('a total that does not add up is not taken for the closing balance', async () => {
  const total = (balance: Cell): Row => [
    '',
    '',
    'Total',
    3000,
    1500.1,
    balance,
  ];
  const right = await balances([...above(5000), ...lines, total(3500.1)]);
  assert.equal(right.closing, 3500.1);
  const wrong = await balances([...above(5000), ...lines, total(9999)]);
  assert.notEqual(wrong.closing, 9999);
});

void test('the independent check refuses a balance the lines do not lead to', async () => {
  const money = { currency: 'SAR', decimals: 2 };
  const moved = [
    { row: 6, amount: 100010 },
    { row: 7, amount: -300000 },
    { row: 8, amount: 50000 },
  ];
  const holds = async (
    rows: Row[],
    { opening = 500000, closing = 350010, at = 3, last = 8 } = {},
  ) => {
    const file = await sheetOf(rows);
    const [sheet, mapping] = [file.sheets[0], reading(file)];
    return [
      openingHolds(
        sheet,
        mapping,
        money,
        { row: at, column: 2 },
        opening,
        moved,
      ),
      closingHolds(
        sheet,
        mapping,
        money,
        { row: last, column: 6 },
        { opening, closing },
        moved,
      ),
    ];
  };
  const rows = [...above(5000), ...lines];
  assert.deepEqual(await holds(rows), [true, true]);
  assert.deepEqual(await holds(rows, { opening: 499999 }), [false, false]);
  assert.deepEqual(await holds(rows, { closing: 350011 }), [true, false]);
  assert.deepEqual(await holds(rows, { last: 7 }), [true, false]);
  // The figure stands beside something that is not an opening balance.
  const other = rows.map((row) => [...row]);
  other[2][0] = 'Credit limit';
  assert.deepEqual(await holds(other), [false, true]);
  const third = rows.map((row) => [...row]);
  third[2].push('SAR 5');
  assert.deepEqual(await holds(third), [false, true]);
  const broken = rows.map((row) => [...row]);
  broken[7][5] = 3500.11;
  assert.deepEqual(await holds(broken), [true, false]);
});
