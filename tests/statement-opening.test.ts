import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import {
  compared,
  read,
  reading,
  scope,
  sheetOf,
  type Cell,
} from './helpers/statement-file.ts';
import type { Mapping } from '../lib/reconciliation/types.ts';

// The balance brought forward is printed under the balance alone, its debit and
// credit blank or zero. It was read as zero. All figures here are invented.
const sides = ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'];
const one = ['التاريخ', 'رقم المستند', 'البيان', 'المبلغ', 'الرصيد'];
const unproven = /الرصيد الافتتاحي المكتوب في الصف 2 لم يثبت من الحركات بعده/;

async function balances(rows: Cell[][], patch: Partial<Mapping> = {}) {
  const file = await sheetOf(rows);
  const mapping = { ...reading(file), ...patch };
  const found = normalizeSource(file, mapping, scope, 'supplier');
  assert.equal(compared(file, mapping), found.transactions.length);
  return {
    opening: found.opening === null ? null : found.opening / 100,
    closing: found.closing === null ? null : found.closing / 100,
    warnings: found.warnings.join('\n'),
    from: found.metadata?.balanceRowReference.opening,
  };
}

const lines = (...printed: Cell[]): Cell[][] => [
  ['10/08/2031', 'D-1', 'توريد', 1000, '', printed[0]],
  ['14/08/2031', 'D-3', 'سداد', '', 3000, printed[1]],
];

void test('a balance brought forward is read where it is printed, not as zero', async () => {
  for (const nothing of ['', 0]) {
    const found = await balances([
      sides,
      ['', '', 'رصيد افتتاحي', nothing, nothing, 5000],
      ...lines(6000, 3000),
    ]);
    assert.deepEqual([found.opening, found.warnings], [5000, '']);
    assert.deepEqual([found.from?.row, found.from?.column], [2, 6]);
  }
  const single = await balances([
    one,
    ['', '', 'رصيد افتتاحي', '', 5000],
    ['10/08/2031', 'D-1', 'توريد', 1000, 6000],
    ['14/08/2031', 'D-3', 'سداد', -3000, 3000],
  ]);
  assert.deepEqual([single.opening, single.warnings], [5000, '']);
  // With a figure of its own on a side, that is what counts.
  const stated = await balances([
    sides,
    ['', '', 'رصيد افتتاحي', 5000, '', 5000],
    ...lines(6000, 3000),
  ]);
  assert.equal(stated.opening, 5000);
  const alone = (first: number, last: number) =>
    balances([
      sides,
      ['', '', 'رصيد افتتاحي', 5000, '', 5000],
      ...lines(first, last),
      ['', '', 'رصيد سابق', '', '', last],
    ]);
  const kept = await alone(6000, 3000);
  assert.deepEqual([kept.opening, kept.warnings], [5000, '']);
  // The balances of the lines begin from 5,500: 5,000 is not where they start,
  // and the balance under them does not take its place either.
  const other = await alone(6500, 3500);
  assert.equal(other.opening, null);
  assert.match(other.warnings, unproven);
  // Nothing printed anywhere is nothing.
  const none = await balances([
    sides,
    ['', '', 'رصيد افتتاحي', '', '', ''],
    ...lines(1000, -2000),
  ]);
  assert.equal(none.opening, 0);
});

void test('the lines after it say which way the opening balance goes', async () => {
  const under = (first: Cell, ...rest: Cell[]) => [
    sides,
    ['', '', 'رصيد افتتاحي', '', '', first],
    ...lines(...rest),
    ['', '', 'الرصيد الختامي', '', '', rest[1]],
  ];
  // As a sum of debits, as its opposite, and with a side beside it.
  for (const rows of [
    under(5000, 6000, 3000),
    under(-5000, -6000, -3000),
    under('5,000.00 Dr', '6,000.00 Dr', 3000),
  ]) {
    const found = await balances(rows, { multiplier: 1 });
    assert.deepEqual([found.opening, found.closing], [5000, 3000]);
    const other = await balances(rows, { multiplier: -1 });
    assert.deepEqual([other.opening, other.closing], [-5000, -3000]);
  }
  // Without a sign, on the other side of nothing: 500 paid too much before.
  const crossed = await balances(under(500, 500, 2500), { multiplier: 1 });
  assert.equal(crossed.opening, -500);
});

void test('the opening balance under the newest line, or beside a daily balance', async () => {
  const last = ['', '', 'رصيد افتتاحي', '', '', 5000];
  const newest = await balances([sides, ...lines(6000, 3000).reverse(), last]);
  assert.equal(newest.opening, 5000);
  const daily = await balances([
    sides,
    last,
    ['10/08/2031', 'D-1', 'توريد', 1000, '', ''],
    ['10/08/2031', 'D-2', 'سداد', '', 400, ''],
    ['14/08/2031', 'D-3', 'توريد', 700, '', 6300],
  ]);
  assert.equal(daily.opening, 5000);
  const parted = await balances([
    [...sides.slice(0, 5), 'رصيد مدين', 'رصيد دائن'],
    ['', '', 'رصيد افتتاحي', '', '', 5000, ''],
    ['10/08/2031', 'D-1', 'توريد', 1000, '', 6000, ''],
    ['14/08/2031', 'D-3', 'سداد', '', 7000, '', 1000],
  ]);
  assert.equal(parted.opening, 5000);
  const credit = await balances(
    [
      [...sides.slice(0, 5), 'رصيد مدين', 'رصيد دائن'],
      ['', '', 'رصيد افتتاحي', '', '', '', 5000],
      ['10/08/2031', 'D-1', 'توريد', 1000, '', '', 4000],
      ['14/08/2031', 'D-3', 'سداد', '', 700, '', 4700],
    ],
    { multiplier: 1 },
  );
  assert.equal(credit.opening, -5000);
});

void test('a balance brought forward with a day of its own is stated as well', async () => {
  const day = '01/08/2031';
  const under = (...rest: Cell[][]): Cell[][] => [sides, ...rest];
  const all = (...rows: Cell[][]) => balances(under(...rows));
  // Under the balance alone, and with its amount on a side.
  for (const [debit, credit, printed, ...after] of [
    ['', '', 5000, 6000, 3000],
    [0, 0, 5000, 6000, 3000],
    [5000, '', 5000, 6000, 3000],
    ['', 500, 500, 500, 2500],
  ]) {
    const found = await all(
      [day, '', 'رصيد افتتاحي', debit, credit, printed],
      ...lines(...after),
    );
    const opening = credit ? -500 : 5000;
    assert.deepEqual([found.opening, found.warnings], [opening, '']);
    assert.deepEqual([found.from?.row, found.from?.column], [2, 6]);
  }
  // Counted the other way round, it turns with the lines.
  const turned = await balances(
    under([day, '', 'رصيد افتتاحي', 5000, '', 5000], ...lines(6000, 3000)),
    { multiplier: -1 },
  );
  assert.deepEqual([turned.opening, turned.warnings], [-5000, '']);
  const newest = await all(...lines(6000, 3000).reverse(), [
    day,
    '',
    'رصيد افتتاحي',
    '',
    '',
    5000,
  ]);
  assert.equal(newest.opening, 5000);
  const nothing = await all(
    [day, '', 'رصيد افتتاحي', '', '', 0],
    ...lines(1000, -2000),
  );
  assert.deepEqual([nothing.opening, nothing.warnings], [0, '']);
  // One column of amounts, whose own sign says which way it goes.
  const single = await balances([
    one,
    [day, '', 'رصيد افتتاحي', -500, 500],
    ['10/08/2031', 'D-1', 'توريد', 1000, 500],
    ['14/08/2031', 'D-3', 'توريد', 2000, 2500],
  ]);
  assert.deepEqual([single.opening, single.warnings], [-500, '']);
});

void test('one balance that agrees by chance does not state the opening balance', async () => {
  // Above the lines, which are printed from the newest: 5,000 less 1,500 is not
  // 6,500, but 5,000 owed the other way would be. The oldest line goes on from
  // it, and so does the one above that.
  const above = (oldest: number) =>
    balances([
      one,
      ['01/08/2031', '', 'رصيد افتتاحي', '', 5000],
      ['25/08/2031', 'P-3', 'سداد', -1500, 6500],
      ['21/08/2031', 'D-3', 'توريد', 3000, 8000],
      ['18/08/2031', 'D-2', 'توريد', 2000, 5000],
      ['14/08/2031', 'P-1', 'سداد', -2000, oldest],
    ]);
  const farthest = await above(3000);
  assert.deepEqual([farthest.opening, farthest.warnings], [5000, '']);
  const newest = await balances([
    sides,
    ['01/08/2031', '', 'رصيد افتتاحي', '', '', 3000],
    ['28/08/2031', 'P-2', 'سداد', '', 1000, 3600],
    ['21/08/2031', 'D-2', 'توريد', 1500, '', 4600],
    ['16/08/2031', 'P-1', 'سداد', '', 400, 3100],
    ['13/08/2031', 'D-1', 'توريد', 500, '', 3500],
  ]);
  assert.deepEqual([newest.opening, newest.warnings], [3000, '']);
  const chance = await above(3500);
  assert.equal(chance.opening, null);
  assert.match(chance.warnings, unproven);
  // Nor when only the oldest line has a balance beside it.
  const once = await balances([
    one,
    ['', '', 'رصيد افتتاحي', '', 5000],
    ['25/08/2031', 'P-3', 'سداد', -1500, ''],
    ['21/08/2031', 'D-3', 'توريد', 3000, ''],
    ['14/08/2031', 'P-1', 'سداد', -2000, 3000],
  ]);
  assert.equal(once.opening, null);
  assert.match(once.warnings, unproven);
  // Its own amount stands on the other side than the lines after it say.
  const against = await balances([
    sides,
    ['01/08/2031', '', 'رصيد افتتاحي', '', 5000, 5000],
    ...lines(6000, 3000),
  ]);
  assert.equal(against.opening, null);
  assert.match(against.warnings, unproven);
});

void test('a balance brought forward is known by its code, or by the start of the period', async () => {
  const day = '01/08/2031';
  for (const [number, words] of [
    ['OP', ''],
    ['Opening', ''],
    ['', 'رصيد بداية الفترة'],
    ['', 'رصيد أول الشهر'],
    ['', 'Starting Balance'],
  ])
    for (const amount of ['', 5000]) {
      const found = await balances([
        sides,
        [day, number, words, amount, '', 5000],
        ...lines(6000, 3000),
      ]);
      assert.deepEqual([found.opening, found.warnings], [5000, ''], number);
    }
  // A line like any other may stand first with that code: the balance decides.
  const file = await sheetOf([
    sides,
    [day, 'OP', '', 5000, '', 7000],
    ...lines(8000, 5000),
  ]);
  assert.deepEqual(read(file).aside, []);
  // With a number behind it, it may be the first of a series.
  const coded = async (...numbers: string[]) => {
    const [first, second] = lines(6000, 3000);
    first[1] = numbers[1];
    const source = await sheetOf([
      sides,
      [day, numbers[0], '', 5000, '', 5000],
      first,
      second,
    ]);
    const { rows, warnings } = read(source);
    assert.equal(rows.length, 3);
    return warnings;
  };
  const alone = await coded('OP-01', 'D-1');
  assert.match(alone, /رقم المستند «OP-01» في الصف 2 يشبه رمز رصيد افتتاحي/);
  assert.doesNotMatch(
    localizeEngineText(alone, 'en').replace(/“[^”]*”/g, ''),
    /[\u0600-\u06ff]/,
  );
  assert.equal(await coded('OP-01', 'OP-02'), '');
  assert.equal(await coded('D-0', 'OP-02'), '');
});

void test('an opening balance read as a line of nothing is named', async () => {
  const day = '01/08/2031';
  const found = await balances([
    sides,
    [day, '', 'رصيد افتتاحي', 0, 0, 8000],
    ['10/08/2031', 'D-1', 'توريد', 3000, '', 12500],
    ['14/08/2031', 'D-3', 'سداد', '', 2500, 10000],
    ['18/08/2031', 'D-4', 'توريد', 1500, '', 11500],
  ]);
  assert.equal(found.opening, null);
  assert.match(found.warnings, unproven);
  // One with an amount is named already, as a line that was read.
  const counted = await balances([
    sides,
    [day, '', 'رصيد افتتاحي', 7000, '', 5500],
    ['10/08/2031', 'D-1', 'توريد', 2000, '', 7500],
    ['14/08/2031', 'D-3', 'سداد', '', 1500, 6000],
  ]);
  assert.equal(counted.opening, null);
  assert.match(counted.warnings, /الصفوف 2 مكتوب فيها رصيد افتتاحي أو سابق/);
  assert.doesNotMatch(counted.warnings, unproven);
});

void test('an opening balance that the lines do not follow is left out, and said', async () => {
  const wrong = await balances([
    sides,
    ['', '', 'رصيد افتتاحي', '', '', 5000],
    ...lines(6500, 3500),
  ]);
  assert.equal(wrong.opening, null);
  assert.match(wrong.warnings, unproven);
  // What the accountant types counts, and there is nothing to say.
  const typed = await balances(
    [sides, ['', '', 'رصيد افتتاحي', '', '', 5000], ...lines(6500, 3500)],
    { opening: '5500' },
  );
  assert.deepEqual([typed.opening, typed.warnings], [5500, '']);
  assert.doesNotMatch(
    localizeEngineText(wrong.warnings, 'en'),
    /[\u0600-\u06ff]/,
  );
  // A line between them that could not be read.
  const file = await sheetOf([
    sides,
    ['', '', 'رصيد افتتاحي', '', '', 5000],
    ['غير معروف', 'D-0', 'توريد', 250, '', 5250],
    ...lines(6250, 3250),
  ]);
  const { warnings, errors } = read(file);
  assert.deepEqual(errors, [3]);
  assert.match(warnings, unproven);
  // One carried from page to page is no opening balance.
  const paged = await balances([
    sides,
    lines(1000, 0)[0],
    ['', '', 'رصيد سابق', '', '', 1000],
    ['14/08/2031', 'D-3', 'توريد', 3000, '', 4000],
  ]);
  assert.deepEqual([paged.opening, paged.warnings], [null, '']);
});

void test('the independent check refuses another opening balance', async () => {
  const file = await sheetOf([
    sides,
    ['', '', 'رصيد افتتاحي', '', '', 5000],
    ...lines(6000, 3000),
  ]);
  const { openingHolds } =
    await import('../lib/reconciliation/verification/printed.ts');
  const mapping = reading(file);
  const { result } = reconcileSupplierStatement({
    files: [file, file],
    mappings: [mapping, mapping],
    scope,
  });
  const { opening, transactions } = result.supplier;
  const cell = { row: 2, column: 6 };
  const holds = (
    value: number | null,
    at: { row: number; column?: number } = cell,
    after = transactions,
  ) => openingHolds(file.sheets[0], mapping, scope, at, value, after);
  assert.equal(holds(opening), true);
  assert.equal(holds(-opening!), false);
  assert.equal(holds(0), false);
  assert.equal(holds(null), false);
  assert.equal(holds(opening, { row: 2, column: 4 }), false);
  assert.equal(holds(opening, { row: 2 }), false);
  assert.equal(
    holds(600000, { row: 3, column: 6 }, transactions.slice(1)),
    true,
  );
  assert.equal(holds(opening, cell, transactions.slice(1)), false);
  // The first balance after it agrees, the next one does not.
  const [first, second] = transactions;
  const later = { ...second, amount: second.amount + 100 };
  assert.equal(holds(opening, cell, [first, later]), false);
  assert.equal(holds(opening, cell, []), true);
  assert.equal(holds(100, cell, []), false);
});
