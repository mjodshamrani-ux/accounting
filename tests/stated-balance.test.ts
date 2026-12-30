import test from 'node:test';
import assert from 'node:assert/strict';
import { runningColumns } from '../lib/reconciliation/balance-column.ts';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { namesTotal } from '../lib/reconciliation/non-movement.ts';
import {
  balanceKind,
  joinBalances,
  statedBalances,
} from '../lib/reconciliation/stated-balance.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import {
  joinHolds,
  openingHolds,
} from '../lib/reconciliation/verification/printed.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import {
  compared,
  reading,
  scope,
  sheetOf,
  type Cell,
} from './helpers/statement-file.ts';

// Every name and figure here is invented.
type Row = Cell[];
const plain = ['Doc Date', 'Doc. No', 'Details', 'Debit', 'Credit'];
const lines: Row[] = [
  ['2031-08-03', 'INV-1', 'Goods', 0, 500],
  ['2031-08-09', 'PAY-1', 'Transfer', 200, 0],
  ['2031-08-15', 'INV-2', 'Goods', 0, 750],
];
const read = async (rows: Row[], patch: object = {}) => {
  const file = await sheetOf(rows);
  const mapping = { ...reading(file), multiplier: -1 as const, ...patch };
  const found = normalizeSource(file, mapping, scope, 'ledger');
  // The independent check reads the same file on its own.
  assert.equal(compared(file, mapping), found.transactions.length);
  return {
    found,
    mapping,
    sheet: file.sheets[0],
    brief: [
      found.opening === null ? null : found.opening / 100,
      found.closing === null ? null : found.closing / 100,
      found.transactions.length,
      found.errors.length,
    ],
  };
};

void test('a balance is known by the whole of its name, in the words programs use', () => {
  for (const name of [
    'Opening Balance as of 01-Jan-2026:',
    'Opening',
    'Initial Balance',
    'Beginning bal',
    'Prev Bal',
    'OPN Balance (KWD):',
    'Supplier Opening Balance',
    'Balance B/F',
    'Opening Balance (SAR)',
    'الرصيد السابق / Opening:',
    'رصيد أول المدة',
    'رصيد أول',
    'الافتتاحي',
    'الرصيد الافتتاحي في ٢٠٢٦/٠١/٠١',
  ])
    assert.equal(balanceKind(name)?.kind, 'opening', name);
  for (const name of [
    'Ending Balance:',
    'Closing Balance & Totals',
    'Totals / Closing',
    'Total & Closing Balance',
    'الإجمالي والرصيد الختامي',
    'الرصيد الختامي والمجاميع',
    'Closing / الختامي',
    'الرصيد النهائي / Closing:',
    'الرصيد الختامي المستحق:',
    'رصيد آخر المدة',
    'Balance C/F',
    'Closing balance as at 31 Jan 2026',
  ])
    assert.equal(balanceKind(name)?.kind, 'closing', name);
  for (const name of [
    'Opening balance adjustment',
    'Opening ceremony',
    'Balance',
    'الرصيد',
    'Credit limit',
    'Opening / Closing',
    'Overdue balance',
    'السابق',
    'Previous',
    'رصيد سابق فرع جدة',
    'Opening Balance / الرصيد الختامي',
    'Opening Balance / فرع جدة',
    '',
  ])
    assert.equal(balanceKind(name), undefined, name);
  assert.equal(balanceKind('Closing Balance USD')?.currency, 'USD');
});

void test('two balances printed around the lines are proven by each other', async () => {
  for (const [from, to] of [
    [
      ['Opening Balance as of 01-Aug-2031:', 1000],
      ['Ending Balance:', 2050],
    ],
    [
      ['الرصيد السابق / Opening:', 1000],
      ['', '', '', 2050, 'الختامي'],
    ],
    [['Vendor Account: V-88 | Opening: 1,000.00'], ['Closing Balance:', 2050]],
    [
      ['الرصيد الافتتاحي:', '١٠٠٠'],
      ['الرصيد الختامي:', '٢٠٥٠'],
    ],
    [
      ['Opening', 1000, 'SAR'],
      ['Final balance', 'SAR', 2050],
    ],
  ] as [Row, Row][]) {
    const { brief, found } = await read([from, plain, ...lines, to]);
    // One is written without a direction: the lines say which way it goes.
    assert.deepEqual(brief, [1000, 2050, 3, 0], JSON.stringify([from, to]));
    assert.equal(found.balanceArithmeticStatus, 'BALANCE_ARITHMETIC_VERIFIED');
    assert.equal(found.metadata?.balanceRowReference.closing?.row, 6);
    assert.equal(found.metadata?.balanceRowReference.opening?.row, 1);
    assert.equal(
      found.metadata?.evidence.filter(({ field }) => field.endsWith('Balance'))
        .length,
      2,
    );
  }
});

void test('a balance the lines do not lead to is never taken', async () => {
  const cases: [string, Row[], Row[]][] = [
    ['a hair off', [['Opening:', 1000]], [['Ending Balance:', 2050.01]]],
    ['no opening', [], [['Ending Balance:', 2050]]],
    [
      'two closings',
      [['Opening:', 1000]],
      [
        ['Ending Balance:', 2050],
        ['Final balance:', 2051],
      ],
    ],
    [
      'two openings',
      [
        ['Opening:', 1000],
        ['Initial Balance:', 900],
      ],
      [['Ending Balance:', 2050]],
    ],
    [
      'said to be on the other side',
      [['Opening:', '1,000.00 Dr']],
      [['Ending Balance:', '2,050.00 Cr']],
    ],
    [
      'another currency',
      [['Opening:', 1000]],
      [['Ending Balance:', 2050, 'USD']],
    ],
  ];
  for (const [what, above, below] of cases) {
    const { found, brief } = await read([...above, plain, ...lines, ...below]);
    assert.equal(brief[1], null, what);
    assert.equal(brief[2], 3, what);
    assert.notEqual(
      found.balanceArithmeticStatus,
      'BALANCE_ARITHMETIC_VERIFIED',
      what,
    );
  }
  // Under its own full name the closing balance stays as written, and the
  // equation says that it does not add up.
  const stated = await read([
    ['Opening:', 1000],
    plain,
    ...lines,
    ['Closing Balance:', 2051],
  ]);
  assert.deepEqual(stated.brief, [null, 2051, 3, 0]);
  // The one left out is said to be, for the other stands alone now.
  assert.match(
    stated.found.warnings.join(),
    /الرصيد الافتتاحي المكتوب في الصف 1 لم يثبت/,
  );
  assert.doesNotMatch(
    (
      await read([
        ['Opening:', 1000],
        plain,
        ...lines,
        ['Closing Balance:', 2050],
      ])
    ).found.warnings.join(),
    /الافتتاحي المكتوب/,
  );
  assert.notEqual(
    stated.found.balanceArithmeticStatus,
    'BALANCE_ARITHMETIC_VERIFIED',
  );
});

void test('an unproven balance line is left to the accountant, not thrown away', async () => {
  const { found } = await read([
    ['Opening:', 1000],
    plain,
    ...lines,
    ['Ending Balance:', 1999],
  ]);
  assert.deepEqual(
    found.errors.map(({ row }) => row),
    [6],
  );
  const proven = await read([
    ['Opening:', 1000],
    plain,
    ...lines,
    ['Ending Balance:', 2050],
  ]);
  assert.match(
    proven.found.excluded.find(({ row }) => row === 6)!.reason,
    /^رصيد مثبت حسابيًا: الحركات توصل من الرصيد الافتتاحي المكتوب/,
  );
});

void test('lines that add up to nothing do not say which way a balance goes', () => {
  assert.equal(joinBalances({ value: 100 }, { value: 100 }, 0), undefined);
  assert.deepEqual(
    joinBalances({ value: 100 }, { value: 250 }, -150),
    [-100, -250],
  );
  assert.deepEqual(
    joinBalances({ value: 100 }, { value: -50 }, -150),
    [100, -50],
  );
  // Across zero only where the print itself says so.
  assert.equal(joinBalances({ value: 100 }, { value: 50 }, -150), undefined);
  assert.deepEqual(joinBalances({ value: 0 }, { value: 150 }, -150), [0, -150]);
  assert.deepEqual(joinBalances({ value: 150 }, { value: 0 }, -150), [150, 0]);
  assert.equal(joinBalances({ value: 100 }, { value: 251 }, 150), undefined);
  // A side said of one of them alone is no side of the other.
  const credit = (value: number) => ({ value: -value, side: true });
  assert.deepEqual(joinBalances({ value: 100 }, credit(250), 150), [100, 250]);
  assert.equal(joinBalances({ value: 100 }, credit(50), -150), undefined);
  assert.deepEqual(joinBalances(credit(100), credit(250), 150), [100, 250]);
  assert.equal(
    joinBalances({ value: 100, side: true }, credit(250), 150),
    undefined,
  );
});

void test('nothing is chosen between balances that all stand above the lines', async () => {
  const above = async (...rows: Row[]) =>
    (await read([...rows, plain, ...lines])).brief.slice(0, 2);
  const [from, to]: Row[] = [
    ['Opening:', 1000],
    ['Ending Balance:', 2050],
  ];
  assert.deepEqual(await above(from, to), [1000, 2050]);
  assert.deepEqual(await above(from, ['Initial Balance:', 900], to), [
    null,
    null,
  ]);
  assert.deepEqual(await above(from, to, ['Final Balance:', 2051]), [
    null,
    null,
  ]);
  // Of two starts none is chosen, and the last line stays a line.
  const two = await read([
    from,
    ['Initial Balance:', 900],
    plain,
    ...lines,
    ['2031-08-31', 'CB', 'Closing Balance', 0, 2050],
  ]);
  assert.deepEqual(two.brief, [null, null, 4, 0]);
  // A line that was counted cannot be the balance the others lead to as well.
  const { found } = await read([
    from,
    plain,
    ...lines,
    ['2031-08-31', '', 'Ending Balance', 1025, 0],
  ]);
  assert.equal(found.transactions.length, 4);
  assert.deepEqual([found.opening, found.closing], [null, null]);
  // The balances beside the lines lead to another end than the one named.
  const beside = await read([
    ['Ending Balance:', 9999],
    [...plain, 'Balance'],
    ['2031-08-01', '', 'Opening Balance', '', '', 1000],
    ...long.slice(0, 3),
  ]);
  assert.deepEqual(beside.brief, [1000, null, 3, 0]);
  assert.match(
    beside.found.warnings.join(),
    /الرصيد الختامي المكتوب في الصف 1/,
  );
});

void test('what stands beside a balance has to say the same', async () => {
  const at = async (row: Row) => {
    const file = await sheetOf([plain, ...lines, row]);
    return statedBalances(file.sheets[0], reading(file), 5, 2).length;
  };
  assert.equal(await at(['2031-08-31', 'CB', 'Closing Balance', 0, 2050]), 1);
  assert.equal(
    await at(['2031-08-31', 'CLS-BAL', 'Closing Balance', 0, 2050]),
    1,
  );
  assert.equal(
    await at(['2031-08-31', 'Correction', 'Closing Balance', 0, 2050]),
    0,
  );
  assert.equal(
    await at(['2031-08-31', 'CB', 'Closing Balance (SAR)', 0, '2,050.00 USD']),
    0,
  );
  assert.equal(await at(['Closing Balance: 2,050.00']), 1);
  assert.equal(await at(['Closing Balance: 2,050.00 units']), 0);
  assert.equal(await at(['Closing Balance: 2,050.00 | Page: 2']), 0);
});

void test('the whole result is refused when two balances were moved together', async () => {
  const file = await sheetOf([
    ['Opening:', 1000],
    plain,
    ...lines,
    ['Ending Balance:', 2050],
  ]);
  const mapping = { ...reading(file), multiplier: -1 as const };
  const input = {
    files: [file, file],
    mappings: [mapping, mapping],
    scope,
  } as Parameters<typeof reconcileSupplierStatement>[0];
  const { result } = reconcileSupplierStatement(input);
  assert.doesNotThrow(() => verifySupplier(input, structuredClone(result)));
  const moved = structuredClone(result);
  for (const side of [moved.supplier, moved.ledger]) {
    side.opening! += 100;
    side.closing! += 100;
    side.metadata!.openingBalance! += 100;
    side.metadata!.closingBalance! += 100;
    for (const one of side.metadata!.evidence)
      if (one.field === 'openingBalance' || one.field === 'closingBalance')
        one.value = Number(one.value) + 100;
  }
  assert.throws(() => verifySupplier(input, moved), /QCI3_FAILED/);
});

void test('two printed balances hold or fail by the lines, with no period written', async () => {
  const names = [...plain, 'Balance'];
  const five = long.map((row) => [...row]);
  const at = async (to: number, patch: object = {}) =>
    (
      await read(
        [['Opening', 1000, 'SAR'], names, ...five, ['Closing Balance', '', to]],
        patch,
      )
    ).found;
  const right = await at(2000);
  assert.ok(!right.metadata?.periodStart);
  assert.equal(right.balanceArithmeticStatus, 'BALANCE_ARITHMETIC_VERIFIED');
  assert.equal(right.balanceValid, false);
  assert.deepEqual(right.warnings, []);
  // Otherwise it is said by how much.
  const wrong = await at(2001);
  assert.equal(wrong.balanceArithmeticStatus, 'BALANCE_ARITHMETIC_FAILED');
  assert.match(wrong.warnings.join(), /عدم اتساق الرصيد: .*الفرق -?1\.00/);
  // One the accountant wrote is not proven by the file.
  for (const typed of [{ opening: '1000' }, { closing: '2000' }]) {
    const own = await at(2000, typed);
    assert.deepEqual([own.opening, own.closing], [100000, 200000]);
    assert.equal(own.balanceArithmeticStatus, 'BALANCE_ARITHMETIC_FAILED');
  }
});

void test('a balance line that is left unread is called what it is', async () => {
  const names = [...plain, 'Balance'];
  const { found } = await read([
    ['Opening Balance: 999.00'],
    names,
    ...long,
    ['2031-08-31', 'CB', 'Closing', '', '', 1999],
    ['2031-08-31', 'INV-9', 'Goods', '', '', 2000],
    ['2031-08-31', 'CB', 'Closing', '', -2000, ''],
  ]);
  const said = (row: number) =>
    found.errors.find((one) => one.row === row)?.message;
  assert.match(said(8)!, /^سطر رصيد لا توصل إليه الحركات المقروءة/);
  assert.equal(said(9), 'المدين والدائن فارغان');
  // What else is wrong with such a line is still said.
  assert.match(said(10)!, /قيمة سالبة/);
});

void test('a closing row that totals the lines too gives the balance under its own heading', async () => {
  const names = [...plain, 'Balance'];
  const three = long.slice(0, 3);
  const ends: [string, Row, number?][] = [
    ['by its usual name', ['', '', 'Closing Balance', 200, 1250, 2050]],
    ['in words of its own', ['', '', 'الرصيد النهائي', 200, 1250, 2050]],
    ['with a day', ['2031-08-31', 'CB', 'Ending Balance', 200, 1250, 2050]],
    ['on one side', ['2031-08-31', '', 'Ending Balance', '', 1250, 2050]],
  ];
  for (const [what, end] of ends) {
    const { brief, found } = await read([
      ['Opening Balance (B/F)', '', '', 0, 1000],
      names,
      ...three,
      end,
    ]);
    assert.deepEqual(brief, [1000, 2050, 3, 0], what);
    assert.equal(
      found.balanceArithmeticStatus,
      'BALANCE_ARITHMETIC_VERIFIED',
      what,
    );
    // The same row with another balance is not proven by its totals.
    const off = end.map((value) => (value === 2050 ? 2051 : value));
    const wrong = await read([
      ['Opening Balance (B/F)', '', '', 0, 1000],
      names,
      ...three,
      off,
    ]);
    assert.notEqual(
      wrong.found.balanceArithmeticStatus,
      'BALANCE_ARITHMETIC_VERIFIED',
      what,
    );
  }
  // Two figures that stand under no amount are not told apart.
  const { found } = await read([
    ['Opening:', 1000],
    [...names, 'Limit'],
    ...three.map((row) => [...row, '']),
    ['', '', 'Closing Balance', '', '', 2050, 9000],
  ]);
  assert.equal(found.closing, null);
  const other = await read([
    ['Opening:', 1000],
    [...names, 'Limit'],
    ...three.map((row) => [...row, '']),
    ['', '', 'Cl. Bal. c/f', '', '', 2050, 9000],
  ]);
  // The balance beside the last line proves it, not the figure of this row.
  assert.equal(other.found.closing, 205000);
  assert.equal(other.found.metadata!.balanceRowReference.closing!.row, 5);
});

void test('an opening balance above the table can carry its day', async () => {
  const { brief } = await read([
    ['2031-08-01', '', 'الرصيد الافتتاحي', '', '', 1000],
    [...plain, 'Balance'],
    ...long,
  ]);
  assert.deepEqual(brief, [1000, 2000, 5, 0]);
});

void test('a page mark or a balance in the middle is set aside only where the balance goes on', async () => {
  const names = [...plain, 'Balance'];
  const middle = async (row: Row, next = long.slice(2)) =>
    (await read([['Opening:', 1000], names, ...long.slice(0, 2), row, ...next]))
      .brief[3];
  assert.equal(await middle(['--- Page 2 ---']), 0);
  assert.equal(await middle(['', '', 'Mid-month Balance', '', '', 1300]), 0);
  assert.equal(await middle(['', '', 'Mid-month Balance', '', '', 1301]), 1);
  assert.equal(await middle(['', '', 'Goods', '', '', 1300]), 1);
  assert.equal(await middle(['--- Page 2 ---'], long.slice(3)), 1);
});

void test('a dash or a code under the day is no day, in the usual words or in others', async () => {
  const names = [...plain, 'Balance'];
  for (const name of ['Opening Balance', 'Op. Bal. b/f'])
    for (const day of ['', '-', 'OPN', '2031-08-01']) {
      const { brief, found } = await read([
        names,
        [day, '-', name, '-', '-', 1000],
        ...long,
        ['-', '-', 'Ending Balance', '-', '-', 2000],
      ]);
      assert.deepEqual(brief, [1000, 2000, 5, 0], `${name} ${day}`);
      assert.deepEqual(found.warnings, []);
      // The balances beside the lines prove it without a closing one.
      const alone = await read([
        names,
        [day, '-', name, '-', '-', 1000],
        ...long,
      ]);
      assert.deepEqual(alone.brief.slice(2), [5, 0], `${name} ${day}`);
      assert.equal(alone.found.opening, 100000);
      // Another figure is not proven by them.
      const off = await read([
        names,
        [day, '-', name, '-', '-', 1001],
        ...long,
      ]);
      assert.equal(off.found.opening, null, `${name} ${day}`);
    }
  // The newest line first, and the balance brought forward under them all.
  const newest = await read([
    names,
    ...long.toReversed(),
    ['-', '-', 'Op. Bal. b/f', '-', '-', 1000],
  ]);
  assert.deepEqual(newest.brief.slice(2), [5, 0]);
  // A day that cannot be is still an error.
  for (const day of ['2031-13-45', 'x']) {
    const { brief } = await read([
      names,
      [day, '', 'Opening Balance', '', '', 1000],
      ...long,
    ]);
    assert.equal(brief[3], 1, day);
  }
});

void test('a balance in short words, of nothing, or with its code is read like any other', async () => {
  const names = [...plain, 'Balance'];
  // Counted without a proof, it is said to be, in whatever words.
  const alone = await read([
    plain,
    ['2031-08-01', '', 'Op. Bal. b/f', 0, 1000],
    ...lines,
  ]);
  assert.equal(alone.found.transactions.length, 4);
  assert.match(alone.found.warnings.join(), /رصيد افتتاحي أو سابق، وقُرئت/);
  // It starts from nothing.
  const nothing = await read(
    august(
      ['2031-08-01', '', 'Op. Bal. b/f', 0, 0],
      ['2031-08-31', '', 'Cl. Bal. c/f', 0, 1050],
    ),
  );
  assert.deepEqual(nothing.brief, [0, 1050, 3, 0]);
  // "OPN" is no currency.
  const code = await read([
    names,
    ['2031-08-01', 'OPN', 'Opening Balance', '', '', 1000],
    ...long,
  ]);
  assert.deepEqual(code.brief, [1000, 2000, 5, 0]);
  assert.deepEqual(code.found.warnings, []);
  const undated = await read([
    names,
    ['', 'OPN', 'Opening Balance', '', '', 1000],
    ...long,
  ]);
  assert.deepEqual(undated.brief, [1000, 2000, 5, 0]);
  assert.deepEqual(undated.found.warnings, []);
  // Wherever its program writes it: under the day, or among the types.
  for (const [head, row] of [
    [names, ['OPN', '', 'Opening Balance', '', '', 1000]],
    [
      [...names, 'Type'],
      ['', '', 'Opening Balance', '', '', 1000, 'OPN'],
    ],
  ] as [string[], Row][]) {
    const { brief, found } = await read([
      head,
      row,
      ...long.map((line) => (head.length > 6 ? [...line, 'INV'] : line)),
    ]);
    assert.deepEqual(brief, [1000, 2000, 5, 0], head.join());
    assert.deepEqual(found.warnings, []);
  }
  // The amounts say on which side it stands; the balance beside it does not.
  const level = await read([
    names,
    ['2031-08-01', '', 'Op. Bal. b/f', 0, 1000, 1000],
    ['2031-08-03', 'INV-1', 'Goods', 0, 500, ''],
    ['2031-08-09', 'PAY-1', 'Transfer', 500, 0, ''],
    ['2031-08-31', '', 'Cl. Bal. c/f', 0, 1000, 1000],
  ]);
  assert.deepEqual(level.brief, [1000, 1000, 2, 0]);
  // Its amount, printed again as the balance, is part of the grand total.
  const total = await read([
    names,
    ['2031-08-01', '', 'Op. Bal. b/f', 0, 1000, 1000],
    ...long.slice(0, 3),
    ['2031-08-31', '', 'Cl. Bal. c/f', '', '', 2050],
    ['', '', 'Grand Total', 200, 2250, ''],
  ]);
  assert.deepEqual(total.brief, [1000, 2050, 3, 0]);
});

void test('two balances of nothing are proven by lines that add up to nothing', async () => {
  assert.deepEqual(joinBalances({ value: 0 }, { value: 0 }, 0), [0, 0]);
});

void test('a real document is never read as a balance', async () => {
  const file = await sheetOf([
    ['Opening:', 1000],
    plain,
    ['2031-08-03', 'B/F-2031', 'Opening balance adjustment', 0, 500],
    ...lines,
  ]);
  const mapping = reading(file);
  assert.deepEqual(statedBalances(file.sheets[0], mapping, 3, 2), []);
  assert.equal(statedBalances(file.sheets[0], mapping, 1, 2)[0].value, 100000);
  const { brief } = await read([
    ['Opening:', 1000],
    plain,
    ['2031-08-03', 'B/F-2031', 'Opening balance adjustment', 0, 500],
    ...lines,
    ['Ending Balance:', 2550],
  ]);
  assert.deepEqual(brief, [1000, 2550, 4, 0]);
});

const long: Row[] = [
  ['2031-08-03', 'INV-1', 'Goods', 0, 500, 1500],
  ['2031-08-09', 'PAY-1', 'Transfer', 200, 0, 1300],
  ['2031-08-15', 'INV-2', 'Goods', 0, 750, 2050],
  ['2031-08-19', 'INV-3', 'Goods', 0, 25.5, 2075.5],
  ['2031-08-22', 'PAY-2', 'Transfer', 75.5, 0, 2000],
];
void test('a running balance under an unusual name is known by what it does', async () => {
  const names = [...plain, 'Remaining'];
  const { brief } = await read([['Opening:', 1000], names, ...long]);
  assert.deepEqual(brief, [1000, 2000, 5, 0]);
  const columns = async (rows: Row[]) => {
    const file = await sheetOf([['Opening:', 1000], names, ...rows]);
    return runningColumns(file.sheets[0], reading(file), names);
  };
  assert.deepEqual(await columns(long), [5]);
  assert.deepEqual(await columns(long.toReversed()), [5]);
  // Too few lines, or one that breaks off, prove nothing.
  assert.deepEqual(await columns(long.slice(0, 4)), []);
  for (const at of [1, 2, 3, 4]) {
    const broken = long.map((row) => [...row]);
    broken[at][5] = Number(broken[at][5]) + 1;
    assert.deepEqual(await columns(broken), [], String(at));
    const blank = long.map((row) => [...row]);
    blank[at][5] = '';
    assert.deepEqual(await columns(blank), [], String(at));
  }
  // Up by one line and down by the next is no balance.
  const both = long.map((row) => [...row]);
  both[1][5] = 1700;
  both[2][5] = 2450;
  both[3][5] = 2475.5;
  both[4][5] = 2400;
  assert.deepEqual(await columns(both), []);
});

void test('totals named after their month are set aside only when they add up', async () => {
  const rows = (second: number): Row[] => [
    [...plain, 'Balance'],
    ['', 'Initial Balance', '', 0, 0, 0],
    ['2031-08-03', 'INV-1', 'Goods', 0, 500, 500],
    ['2031-08-09', 'PAY-1', 'Transfer', 200, 0, 300],
    ['', 'Subtotal Aug 2031', '', 200, 500, 300],
    ['2031-09-03', 'INV-2', 'Goods', 0, 400, 700],
    ['2031-09-09', 'PAY-2', 'Transfer', 100, 0, 600],
    ['', 'إجمالي شهر سبتمبر 2031', '', 100, second, 600],
  ];
  assert.deepEqual((await read(rows(400))).brief, [0, 600, 4, 0]);
  const wrong = await read(rows(401));
  assert.deepEqual(
    wrong.found.errors.map(({ row }) => row),
    [8],
  );
  // A number beside the word is a document.
  const document = rows(400);
  document[4][1] = 'Total 88213';
  const kept = await read(document);
  assert.ok(kept.found.errors.some(({ row }) => row === 5));
});

const august = (from: Row, to: Row): Row[] => [plain, from, ...lines, to];
void test('two dated balances with an amount are no movements when the lines lead from one to the other', async () => {
  const proven: [string, Row[], Partial<object>?][] = [
    [
      'both on the side of the balance',
      august(
        ['2031-08-01', 'OB', 'Opening Balance', 0, 1000],
        ['2031-08-31', 'CB', 'Closing Balance', 0, 2050],
      ),
    ],
    [
      'the last one makes the two sides equal',
      august(
        ['2031-08-01', '', 'Opening Balance', '-', 1000],
        ['2031-08-31', 'C/F', 'Closing Balance', 2050, '-'],
      ),
    ],
    [
      'named where the day stands',
      august(
        ['رصيد أول المدة', '', 'مرحّل', 0, 1000],
        ['رصيد آخر المدة', '', 'للفترة', 0, 2050],
      ),
    ],
    [
      'the newest first',
      [
        plain,
        ['2031-08-31', 'CB-01', 'Cl. Bal. c/f', 0, 2050],
        ...lines.toReversed(),
        ['2031-08-01', 'OB-01', 'Op. Bal. b/f', 0, 1000],
      ],
    ],
    [
      'under any heading',
      august(
        ['Balance B/F', 1000, '', '', ''],
        ['Balance C/F', '2,050.00 Cr', '', '', ''],
      ),
    ],
  ];
  for (const [what, rows] of proven) {
    const { brief, found } = await read(rows);
    assert.deepEqual(brief, [1000, 2050, 3, 0], what);
    assert.equal(found.total, 105000, what);
    assert.equal(
      found.balanceArithmeticStatus,
      'BALANCE_ARITHMETIC_VERIFIED',
      what,
    );
    assert.doesNotMatch(found.warnings.join(), /وقُرئت كحركات/, what);
  }
});

void test('a dated balance that is not proven is said to be counted', async () => {
  const from: Row = ['2031-08-01', 'OB', 'Opening Balance', 0, 1000];
  const to: Row = ['2031-08-31', 'CB', 'Closing Balance', 0, 2050];
  const patch = (row: Row, at: number, value: Cell) =>
    row.map((old, i) => (i === at ? value : old));
  const kept: [string, Row[], number][] = [
    ['a halala off', august(from, patch(to, 4, 2050.01)), 5],
    ['no closing', [plain, from, ...lines], 4],
    ['no opening', [plain, ...lines, to], 4],
    ['two closings', [...august(from, to), patch(to, 1, 'CB-2')], 6],
    ['between the lines', [plain, lines[0], from, ...lines.slice(1), to], 5],
    ['a line after the closing', [...august(from, to), lines[0]], 6],
    ['the number of a document', august(patch(from, 1, 'INV-88'), to), 5],
    [
      'more than its name',
      august(patch(from, 2, 'Opening Balance fee'), to),
      5,
    ],
    [
      'two currencies',
      august(
        patch(from, 2, 'Opening Balance SAR'),
        patch(to, 2, 'Closing Balance USD'),
      ),
      5,
    ],
  ];
  for (const [what, rows, count] of kept) {
    const { found } = await read(rows);
    assert.equal(found.transactions.length, count, what);
    assert.notEqual(
      found.balanceArithmeticStatus,
      'BALANCE_ARITHMETIC_VERIFIED',
      what,
    );
    if (what !== 'no opening')
      assert.match(found.warnings.join(), /رصيد افتتاحي أو سابق، وقُرئت/, what);
  }
});

void test('a named closing balance that is left out is said to be', async () => {
  const say = async (to: Row, patch: object = {}) =>
    (await read([['Opening:', 1000], plain, ...lines, to], patch)).found;
  const off = await say(['Balance C/F', '2,051.00 Cr']);
  assert.equal(off.closing, null);
  assert.match(off.warnings.join(), /الرصيد الختامي المكتوب في الصف 6 لم يثبت/);
  const other = await say(['Closing Balance:', '2,050.00 USD']);
  assert.equal(other.closing, null);
  assert.match(other.warnings.join(), /BALANCE_CURRENCY_MISMATCH.*USD \/ SAR/);
  const right = await say(['Balance C/F', '2,050.00 Cr']);
  assert.equal(right.closing, 205000);
  assert.deepEqual(right.warnings, []);
  // What the accountant writes is not asked about again.
  const own = await say(['Balance C/F', '2,051.00 Cr'], { closing: '2050' });
  assert.doesNotMatch(own.warnings.join(), /الرصيد الختامي المكتوب/);
});

void test('lines that add up to nothing are led only by a balance on its side', async () => {
  const even: Row[] = [
    ['2031-08-03', 'INV-1', 'Goods', 0, 500],
    ['2031-08-09', 'PAY-1', 'Transfer', 200, 0],
    ['2031-08-15', 'PAY-2', 'Transfer', 300, 0],
  ];
  const sided = await read([
    plain,
    ['2031-08-01', 'OB', 'Opening Balance', 0, 1000],
    ...even,
    ['2031-08-31', 'CB', 'Closing Balance', 0, 1000],
  ]);
  assert.deepEqual(sided.brief, [1000, 1000, 3, 0]);
  const money = { currency: 'SAR', decimals: 2 };
  const holds = (sign: number, opening = sided.found.opening! * sign) =>
    joinHolds(sided.sheet, sided.mapping, money, {
      ...sided.found,
      opening,
      closing: opening,
    });
  assert.ok(holds(1));
  assert.ok(!holds(-1));
  const around = await read([
    ['Opening:', 1000],
    plain,
    ...even,
    ['Ending Balance:', 1000],
  ]);
  assert.deepEqual(around.brief.slice(0, 2), [null, null]);
  // One amount column: its sign, or the word beside it, says the side.
  const single = ['Doc Date', 'Doc. No', 'Details', 'Amount'];
  const signed = await read([
    single,
    ['2031-08-01', 'OB', 'Opening Balance', -1000],
    ['2031-08-03', 'INV-1', 'Goods', -500],
    ['2031-08-09', 'PAY-1', 'Transfer', 200],
    ['2031-08-15', 'PAY-2', 'Transfer', 300],
    ['2031-08-31', 'CB', 'Closing Balance', -1000],
  ]);
  assert.deepEqual(signed.brief, [1000, 1000, 3, 0]);
  assert.ok(
    !joinHolds(signed.sheet, signed.mapping, money, {
      ...signed.found,
      opening: -100000,
      closing: -100000,
    }),
  );
});

void test('one cell above the table can hold a currency, a balance and a month', async () => {
  const { brief, found } = await read([
    [
      'العملة: ريال سعودي | رصيد أول المدة: 1,000.00 ر.س دائن | الفترة: أغسطس 2031',
    ],
    plain,
    ...lines,
    ['رصيد آخر المدة:', 2050, 'ر.س دائن'],
  ]);
  assert.deepEqual(brief, [1000, 2050, 3, 0]);
  assert.deepEqual(
    [found.metadata?.periodStart, found.metadata?.periodEnd],
    ['2031-08-01', '2031-08-31'],
  );
});

void test('an opening balance under the newest line is proven by the balances beside the lines', async () => {
  const names = [...plain, 'Balance'];
  const { brief, found, sheet, mapping } = await read([
    ['Closing Balance:', 2000],
    names,
    ...long.toReversed(),
    ['Opening Balance (01-Aug-2031):', 1000],
  ]);
  assert.deepEqual(brief, [1000, 2000, 5, 0]);
  const holds = (more: { row: number; amount: number }[]) =>
    openingHolds(
      sheet,
      mapping,
      { currency: 'SAR', decimals: 2 },
      { row: 8, column: 2 },
      100000,
      [...found.transactions, ...more],
    );
  assert.ok(holds([]));
  // The balance cannot be one of the lines too.
  assert.ok(!holds([{ row: 8, amount: 0 }]));
});

void test('its side, its currency and its branch can stand in cells of their own', async () => {
  const wide = ['Doc Date', 'Branch', 'Doc. No', 'Details', 'Debit', 'Credit'];
  const at = (row: Row): Row => [row[0], 'BR-01', ...row.slice(1)];
  const proven: [string, Row[]][] = [
    [
      'the side after its name',
      august(
        ['2031-08-01', 'OB-2031', 'Opening Balance Cr', 0, 1000],
        ['2031-08-31', 'CB-2031', 'Closing Balance Cr', 0, 2050],
      ),
    ],
    [
      'a branch on every line',
      [
        wide,
        at(['2031-08-01', 'INIT', 'Initial Balance', 0, 1000]),
        ...lines.map(at),
        ['2031-08-31', '', 'CB', 'Closing Balance', 0, 2050],
      ],
    ],
    [
      'the currency in every amount',
      august(
        ['2031-08-01', 'OB', 'Opening Balance', 'SAR 0.00', 'SAR 1,000.00'],
        ['2031-08-31', 'CB', 'Closing Balance', 'SAR 0.00', 'SAR 2,050.00'],
      ),
    ],
    [
      'three cells above and below',
      [
        ['Opening Balance', '1,000.00', 'SAR', 'Cr'],
        plain,
        ...lines,
        ['Closing Balance', '', 2050, 'SAR', 'Cr'],
      ],
    ],
    [
      'another field beside it',
      [
        ['Opening Balance', '1,000.00 Cr', '', 'Currency', 'SAR'],
        plain,
        ...lines,
        ['Closing Balance', '2,050.00 Cr'],
      ],
    ],
  ];
  for (const [what, rows] of proven) {
    const { brief } = await read(rows);
    assert.deepEqual(brief, [1000, 2050, 3, 0], what);
  }
  const apart = await sheetOf([
    ['Opening Balance', '1,000.00 Dr', 'Cr'],
    ['Opening Balance Cr', '1,000.00 Dr'],
    plain,
    ...lines,
  ]);
  for (const row of [1, 2])
    assert.deepEqual(
      statedBalances(apart.sheets[0], reading(apart), row, 2),
      [],
    );
  assert.deepEqual(balanceKind('Opening Balance (Dr)'), {
    kind: 'opening',
    side: 'Dr',
  });
});

void test('a code under the day is passed over, and a branch only where other lines have it', async () => {
  const wide = [...plain, 'Balance', 'Branch'];
  const book = async (from: Row) => {
    const file = await sheetOf([
      wide,
      from,
      ...long.map((row) => [...row, 'BR-01']),
    ]);
    return statedBalances(file.sheets[0], reading(file), 2, 2).map(
      ({ kind, value }) => [kind, Math.abs(value)],
    );
  };
  const name = 'Opening Balance';
  const taken = [['opening', 100000]];
  assert.deepEqual(await book(['', '', name, '', '', 1000, '']), taken);
  for (const code of ['OPN', 'OB', 'OB-2031', 'Init'])
    assert.deepEqual(
      await book([code, '', name, '', '', 1000, '']),
      taken,
      code,
    );
  assert.deepEqual(await book(['', '', name, '', '', 1000, 'BR-01']), taken);
  // Printed on this line alone it can be anything, and so can another code.
  assert.deepEqual(await book(['', '', name, '', '', 1000, 'BR-77']), []);
  assert.deepEqual(await book(['CL-1', '', name, '', '', 1000, '']), []);
  // Three letters that are no code of it stand for a currency, and an unknown
  // one is said aloud: nothing is counted from this line.
  const { found, brief } = await read([
    wide,
    ['CLS', '', name, '', '', 1000, ''],
    ...long.map((row) => [...row, 'BR-01']),
  ]);
  assert.deepEqual(brief, [null, null, 5, 2]);
  assert.match(found.warnings.join(), /BALANCE_CURRENCY_MISMATCH.*CLS \/ SAR/);
});

void test('two balances that the balance beside the lines contradicts are not taken', async () => {
  const names = [...plain, 'Balance'];
  const beside = (from: number): Row[] =>
    lines.map((row, i) => [...row, from + [500, 300, 1050][i]]);
  const right = await read([
    ['Opening:', 1000],
    names,
    ...beside(1000),
    ['Ending Balance:', 2050],
  ]);
  assert.deepEqual(right.brief, [1000, 2050, 3, 0]);
  const wrong = await read([
    ['Opening:', 1000],
    names,
    ...beside(900),
    ['Ending Balance:', 2050],
  ]);
  assert.deepEqual(wrong.brief, [null, null, 3, 1]);
  // They stand above the table, where no row is left unread.
  const above = await read([
    ['Opening:', 1000],
    ['Ending Balance:', 2050],
    names,
    ...beside(900),
  ]);
  assert.deepEqual(above.brief, [null, null, 3, 0]);
  // The balances agree with the first of them and not with the last.
  const later = beside(1000);
  later[2][5] = 2150;
  const half = await read([
    ['Opening:', 1000],
    names,
    ...later,
    ['Ending Balance:', 2050],
  ]);
  assert.equal(half.brief[3], 1);
  // One misprinted between the first and the last is told apart.
  const typo = beside(1000);
  typo[1][5] = 1200;
  const { brief } = await read([
    names,
    ['2031-08-01', 'OB', 'Opening Balance', '', '', 1000],
    ...typo,
    ['2031-08-31', 'CB', 'Closing Balance', '', '', 2050],
  ]);
  assert.deepEqual(brief.slice(2), [3, 0]);
  const around = await read([
    ['Opening:', 1000],
    names,
    ...typo,
    ['Ending Balance:', 2050],
  ]);
  assert.deepEqual(around.brief.slice(2), [3, 0]);
});

void test('a first line numbered INIT is known by the balance beside it', async () => {
  const { brief } = await read([
    [...plain, 'Balance'],
    ['2031-08-01', 'INIT', 'Initial Balance', 0, 1000, 1000],
    ...long,
  ]);
  assert.deepEqual(brief, [1000, 2000, 5, 0]);
});

void test('a total that carries a day is set aside only when it adds up', async () => {
  const rows = (sum: number): Row[] => [
    plain,
    ...lines,
    ['2031-08-31', '', 'Q3 Subtotal', 0, sum],
    ['2031-09-02', 'INV-9', 'Goods', 0, 40],
  ];
  const right = await read(rows(1050));
  assert.deepEqual(right.brief.slice(2), [4, 0]);
  const wrong = await read(rows(1051));
  assert.equal(wrong.brief[2], 5);
  assert.match(
    wrong.found.warnings.join(),
    /الصفوف 5 مكتوب فيها مجموع ولا رقم مستند لها/,
  );
  assert.doesNotMatch(right.found.warnings.join(), /مكتوب فيها مجموع/);
  const net = rows(0);
  net[4] = ['2031-08-31', '', 'Net Movement', 200, 1250];
  assert.deepEqual((await read(net)).brief.slice(2), [4, 0]);
  // Two sums that differ from theirs by the same are not theirs.
  net[4] = ['2031-08-31', '', 'Net Movement', 300, 1350];
  assert.equal((await read(net)).brief[3], 1);
  // What the lines came to stands on the side they came to, and on no other.
  const other = rows(0);
  other[4][3] = 1050;
  assert.equal((await read(other)).brief[2], 5);
  // A party can be called Total as well; its document has a number.
  const party = await read([
    plain,
    ...lines,
    ['2031-08-31', 'INV-8', 'Total Energy', 0, 1050],
  ]);
  assert.equal(party.brief[2], 4);
  assert.ok(namesTotal('January 2031 Sub-total'));
  assert.ok(!namesTotal('January 2031 Total energy'));
  assert.ok(!namesTotal('January'));
});

void test('the balance of another year is said to be counted', async () => {
  const { found } = await read([
    plain,
    ['2031-01-01', '', '2030 Closing Balance', 0, 1000],
    ...lines,
  ]);
  assert.equal(found.transactions.length, 4);
  assert.match(found.warnings.join(), /الصفوف 2 مكتوب فيها رصيد ختامي/);
});

void test('the heading of a page is known again under another page number', async () => {
  const title = (n: number, name = 'Made Up Trading'): Row => [
    `${name} - Page ${n} of 2`,
  ];
  const paged = async (second: Row) =>
    (
      await read([
        title(1),
        plain,
        ...lines,
        second,
        plain,
        ...long.slice(0, 2).map((row) => row.slice(0, 5)),
      ])
    ).brief;
  assert.deepEqual((await paged(title(2))).slice(2), [5, 0]);
  // Another name may begin another party's lines.
  assert.equal((await paged(title(2, 'Another Party')))[3], 1);
});

void test('names signed under the lines are no document', async () => {
  const { brief } = await read([
    plain,
    ...lines,
    ['Prepared by: S. Tester', 'Approved by: M. Tester'],
  ]);
  assert.deepEqual(brief.slice(2), [3, 0]);
  const other = await read([plain, ...lines, ['Note', 'ABC']]);
  assert.equal(other.brief[3], 1);
});

void test('the verifier reads what stands beside a balance for itself', async () => {
  const money = { currency: 'SAR', decimals: 2 };
  const { found, mapping, sheet } = await read([
    [...plain, 'Balance', 'Branch'],
    ['2031-08-01', '', 'Op. Bal. b/f', 0, 1000, 1000, 'Unit 1'],
    ...lines.map((line) => [...line, '', 'Unit 1']),
    ['2031-08-31', '', 'Cl. Bal. c/f', 0, 2050, 2050, 'Unit 1'],
  ]);
  assert.deepEqual([found.opening, found.closing], [100000, 205000]);
  const holds = (change: (rows: string[][]) => void) => {
    const copy = structuredClone(sheet);
    change(copy.rows);
    return joinHolds(copy, mapping, money, found);
  };
  assert.ok(holds(() => {}));
  // Another figure under the running balance, or a word only this line has.
  const other = structuredClone(sheet);
  other.rows[1][5] = '1001';
  other.numericCells!['2:6'].value = 1001;
  assert.ok(!joinHolds(other, mapping, money, found));
  assert.ok(!holds((rows) => (rows[1][6] = 'Unit 2')));
});

void test('the verifier knows the totals of the lines beside a closing balance', async () => {
  const { found, mapping, sheet } = await read([
    ['Opening:', 1000],
    [...plain, 'Balance'],
    ...lines.map((line) => [...line, '']),
    ['2031-08-31', '', 'Cl. Bal. c/f', 200, 1250, 2050],
  ]);
  assert.equal(found.closing, 205000);
  assert.ok(joinHolds(sheet, mapping, { currency: 'SAR', decimals: 2 }, found));
});

void test('the verifier finds both balances again and refuses any other', async () => {
  const { found, mapping, sheet } = await read([
    ['Vendor: V-1 | Opening: 1000'],
    plain,
    ...lines,
    ['Ending Balance:', 2050],
  ]);
  const money = { currency: 'SAR', decimals: 2 };
  const holds = (change: (copy: typeof found) => void) => {
    const copy = structuredClone(found);
    change(copy);
    return joinHolds(sheet, mapping, money, copy);
  };
  assert.ok(holds(() => {}));
  // One of the two was counted as a line.
  assert.ok(
    !holds((x) => {
      x.transactions.push({ ...x.transactions[0], row: 6 });
    }),
  );
  assert.ok(
    !holds((x) => {
      x.opening! += 100;
      x.closing! += 100;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.opening = -x.opening!;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.closing = null;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.total = 0;
      x.closing = x.opening;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.metadata!.balanceRowReference.closing!.row = 5;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.metadata!.balanceRowReference.opening!.row = 6;
    }),
  );
  assert.ok(
    !holds((x) => {
      delete x.metadata!.balanceRowReference.opening;
    }),
  );
  assert.ok(
    !holds((x) => {
      x.metadata!.balanceRowReference.closing!.method = 'literal';
    }),
  );
});

void test('a dated closing line with a code is set aside only where its amounts are explained', async () => {
  const names = [...plain, 'Balance'];
  const three = long.slice(0, 3);
  const last = async (end: Row, opening = true) => {
    const { found } = await read([
      names,
      ...(opening ? [['2031-08-01', 'OB', 'Opening Balance', 0, 0, 1000]] : []),
      ...three,
      end,
    ]);
    return [
      found.transactions.length,
      found.errors.length,
      found.closing === null ? null : found.closing / 100,
    ];
  };
  const day = '2031-08-31';
  for (const [what, end] of [
    ['totals', [day, 'CB-01', 'Closing Balance', 200, 1250, 2050]],
    [
      'totals, no day',
      ['-', 'CB', 'Closing Balance & Totals', 200, 1250, 2050],
    ],
    ['another code', [day, 'END', 'Closing Balance', 200, 1250, 2050]],
    ['no number', [day, '', 'الرصيد الختامي', 200, 1250, 2050]],
    ['no words', [day, 'CB', '', 200, 1250, 2050]],
    ['none', [day, 'CB', 'Closing Balance', 0, 0, 2050]],
    ['the balance again', [day, 'CB', 'Closing Balance', 0, 2050, 2050]],
    ['the net', [day, 'CB', 'Closing Balance', 0, 1050, 2050]],
  ] as [string, Row][]) {
    assert.deepEqual(await last(end), [3, 0, 2050], what);
    // Without an opening balance the line is no movement either, and no
    // balance is taken from it.
    assert.deepEqual(await last(end, false), [3, 0, null], what);
  }
  // Amounts that nothing explains, or another balance: the accountant is asked.
  for (const [what, end] of [
    ['other totals', [day, 'CB', 'Closing Balance', 200, 1251, 2050]],
    ['sides exchanged', [day, 'CB', 'Closing Balance', 1250, 200, 2050]],
    ['another balance', [day, 'CB', 'Closing Balance', 200, 1250, 2060]],
  ] as [string, Row][]) {
    assert.deepEqual(await last(end, false), [3, 1, null], what);
  }
  // Both sides filled is what is wrong with a movement. This is none.
  const { found } = await read([
    names,
    ...three,
    [day, 'CB', 'Closing Balance', 1250, 200, 2050],
  ]);
  assert.match(found.errors[0].message, /^سطر رصيد لا توصل إليه/);
  // A cash book also has the code CB, and a program can print the balance once
  // for a day: the line stays a movement.
  for (const opening of [true, false]) {
    const [count] = await last(
      [day, 'CB', 'Transfer to bank', 0, 1050, 2050],
      opening,
    );
    assert.equal(count, 4);
  }
});

void test('the newest line first, the closing line stands over the movements', async () => {
  const { brief } = await read([
    [...plain, 'Balance'],
    ['2031-08-31', 'CB', 'Closing Balance', 200, 1250, 2050],
    ...long.slice(0, 3).toReversed(),
    ['2031-08-01', 'OB', 'Opening Balance', 0, 0, 1000],
  ]);
  assert.deepEqual([brief[2], brief[3]], [3, 0]);
  // Also where no opening balance is written to lead from.
  const alone = await read([
    [...plain, 'Balance'],
    ['2031-08-31', 'CB', 'Closing Balance', 200, 1250, 2050],
    ...long.slice(0, 3).toReversed(),
  ]);
  assert.deepEqual(alone.brief, [null, null, 3, 0]);
});

void test('a row that lists both balances gives each its own figure', async () => {
  const listed = async (row: Row) => {
    const { sheet, mapping } = await read([plain, row, ...lines]);
    return { statedAt: statedBalances(sheet, mapping, 2, 2) };
  };
  const both = async (row: Row, extra: Row[] = []) =>
    (await read([row, ...extra, plain, ...lines])).brief;
  assert.deepEqual(
    await both(['OPN Balance (SAR):', 1000, '', 'Closing Balance:', 2050]),
    [1000, 2050, 3, 0],
  );
  assert.deepEqual(
    await both(['رصيد أول المدة:', 1000, '', 'رصيد آخر المدة:', 2050]),
    [1000, 2050, 3, 0],
  );
  // In a sheet that runs from right to left the figure stands before its name.
  assert.deepEqual(
    await both([2050, 'الرصيد الختامي', '', 1000, 'الرصيد الافتتاحي']),
    [1000, 2050, 3, 0],
  );
  // A round figure there is no serial number of a day.
  assert.deepEqual(
    await both([12050, 'الرصيد الختامي', '', 11000, 'الرصيد الافتتاحي']),
    [11000, 12050, 3, 0],
  );
  assert.deepEqual(
    (
      await read([
        plain,
        ...lines,
        [12050, 'الرصيد الختامي', '', 11000, 'الرصيد الافتتاحي'],
      ])
    ).brief,
    [11000, 12050, 3, 0],
  );
  // The side after the amount of a balance line begins no list.
  assert.deepEqual(
    (
      await read([
        ['Doc Date', 'Doc. No', 'Details', 'Amount', 'Dr/Cr'],
        ['2031-08-01', '', 'Opening Balance', 1000, 'Cr'],
        ['2031-08-03', 'INV-1', 'Goods', 500, 'Cr'],
        ['2031-08-09', 'PAY-1', 'Transfer', 200, 'Dr'],
        ['2031-08-15', 'INV-2', 'Goods', 750, 'Cr'],
        ['2031-08-31', '', 'Closing Balance', 2050, 'Cr'],
      ])
    ).brief,
    [1000, 2050, 3, 0],
  );
  // The supplier can stand before the only balance of the row.
  assert.deepEqual(
    (
      await read([
        ['Supplier: Made Up Trading 92', '', 'Opening Balance:', '', 1000],
        plain,
        ...lines,
        ['Closing Balance', 2050],
      ])
    ).brief,
    [1000, 2050, 3, 0],
  );
  // On a line of the table a name beside it is the number of a document.
  const { statedAt } = await listed([
    '',
    'Deposit',
    'Opening Balance',
    '',
    1000,
  ]);
  assert.deepEqual(statedAt, []);
  assert.equal(
    (await listed(['', '', 'Opening Balance', '', 1000])).statedAt.length,
    1,
  );
  // Another item of the list is no balance.
  assert.deepEqual(
    await both(
      ['Opening Balance', 1000, '', 'Invoiced', 1250],
      [['Payments', 200, '', 'Closing Balance', 2050]],
    ),
    [1000, 2050, 3, 0],
  );
  // The independent check reads the same list, and only the figure of its name.
  const row: Row = ['Opening Balance', 1000, 1000, 'Closing Balance', 2050];
  const holds = async (listed: Row, column: number) => {
    const { found, sheet, mapping } = await read([listed, plain, ...lines]);
    const at = (column: number) => ({ row: 1, column, method: 'joined' });
    return joinHolds(
      sheet,
      mapping,
      { currency: 'SAR', decimals: 2 },
      {
        ...found,
        opening: 100000,
        closing: 205000,
        metadata: {
          balanceRowReference: { opening: at(column), closing: at(5) },
        },
      },
    );
  };
  assert.ok(await holds(['Opening Balance', 1000, '', ...row.slice(3)], 2));
  assert.ok(!(await holds(row, 2)));
  assert.ok(!(await holds(row, 3)));
  // Two figures after one name, or a figure of no name: neither is taken.
  assert.deepEqual(
    await both(['Opening Balance', 1000, 900, 'Closing Balance', 2050]),
    [null, null, 3, 0],
  );
  assert.deepEqual(
    await both(['Opening Balance', 1000, 'Closing Balance', 'pending', 2051]),
    [null, null, 3, 0],
  );
});

void test('another table under the lines is called what it is', async () => {
  const names = [...plain, 'Balance'];
  const { found } = await read([
    names,
    ['2031-08-01', 'OB', 'Opening Balance', 0, 0, 1000],
    ...long.slice(0, 3),
    ['Ageing', 'Bucket', 'As of', 'Current', 'Overdue', 'Total'],
    ['Total ageing', 'All', 'Due', 0, 1050, 2050],
  ]);
  const said = (row: number) =>
    found.errors.find((one) => one.row === row)?.message;
  assert.match(said(6)!, /^هذا الصف عنوان جدول آخر تحت الكشف/);
  assert.doesNotMatch(said(7) ?? '', /عنوان جدول آخر/);
});

void test('a document heading in two languages can hold a number sign', async () => {
  const { found } = await read([
    [
      'Date التاريخ',
      'Doc # رقم المستند',
      'Description الوصف',
      'Debit مدين',
      'Credit دائن',
    ],
    ...lines,
  ]);
  assert.deepEqual(
    found.transactions.map(({ reference }) => reference),
    ['INV-1', 'PAY-1', 'INV-2'],
  );
});

void test('the code of a balance line does not count against a column headed Doc', async () => {
  const { found } = await read([
    ['Date', 'Doc', 'Item', 'Debit', 'Credit', 'Balance'],
    ['2031-08-01', 'OB', 'Opening', 0, 0, 1000],
    ...long.slice(0, 3),
    ['2031-08-31', 'CB', 'Closing', '', '', 2050],
  ]);
  assert.deepEqual(
    found.transactions.map(({ reference }) => reference),
    ['INV-1', 'PAY-1', 'INV-2'],
  );
});

void test('a balance line in another currency is never one of this statement', async () => {
  const heads = (name: string, balance: boolean) => [
    'Doc Date',
    'Doc. No',
    name,
    'Details',
    'Debit',
    'Credit',
    ...(balance ? ['Balance'] : []),
  ];
  const book = async (
    name: string,
    [of, on = of]: readonly [string, string?],
    balance: boolean,
    dated = true,
  ) => {
    const row = (...cells: Row) => (balance ? cells : cells.slice(0, 6));
    const own = (value: number) => (balance ? '' : value);
    const day = (text: string) => (dated ? text : '');
    return read([
      heads(name, balance),
      row(day('2031-08-01'), '', of, 'Opening Balance', '', own(1000), 1000),
      row('2031-08-03', 'INV-1', on, 'Goods', 0, 500, 1500),
      row('2031-08-09', 'PAY-1', on, 'Transfer', 200, 0, 1300),
      row('2031-08-15', 'INV-2', on, 'Goods', 0, 750, 2050),
      row(day('2031-08-31'), '', of, 'Closing Balance', '', own(2050), 2050),
    ]);
  };
  for (const balance of [true, false]) {
    // Named in its own column, known or not, or anywhere on the line.
    for (const [name, codes] of [
      ['Currency', ['USD', 'SAR']],
      ['Currency', ['XYZ', 'SAR']],
      ['Memo', ['USD', 'Riyadh']],
    ] as const) {
      const { found } = await book(name, codes, balance);
      assert.equal(found.transactions.length, 3);
      assert.equal(found.closing, null, `${name} ${codes.join()}`);
      // Nor is one adopted from a line that names another currency there.
      if (name === 'Currency') assert.equal(found.opening, null);
      assert.ok(found.errors.length, `${name} ${codes.join()} ${balance}`);
      assert.match(
        found.warnings.join(),
        new RegExp(`BALANCE_CURRENCY_MISMATCH.*${codes[0]} / SAR`),
      );
    }
    // Three letters can also be a user or a branch: no currency at all.
    for (const [name, codes] of [
      ['User', ['SYS', 'ALI']],
      ['User', ['BOB']],
      ['Branch', ['RUH', 'JED']],
      ['Dept', ['OPS', 'FIN']],
      ['الفرع', ['ALL', 'RUH']],
      ['Entered', ['SYS', 'ALI']],
      ['Currency', ['SAR']],
    ] as const) {
      for (const dated of [true, false]) {
        const { brief } = await book(name, codes, balance, dated);
        assert.deepEqual(brief, [1000, 2050, 3, 0], `${name} ${codes.join()}`);
      }
    }
  }
  const { found, sheet, mapping } = await book('Currency', ['SAR'], false);
  const holds = (currencyColumn: number, rows = sheet.rows) =>
    joinHolds(
      { ...sheet, rows },
      { ...mapping, currencyColumn },
      { currency: 'SAR', decimals: 2 },
      found,
    );
  const other = sheet.rows.map((row, i) =>
    i === 1 ? row.map((value) => (value === 'SAR' ? 'USD' : value)) : row,
  );
  assert.ok(holds(2));
  assert.ok(!holds(2, other));
});

void test('a closing line with the totals leaves the direction proven by the movements', async () => {
  const direction = async (closing: Row, mirrored = false) => {
    const rows: Row[] = [
      ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'],
      ['2031-08-01', '', 'Opening Balance', '', '', 1000],
      ['2031-08-03', 'INV-1', 'Goods', 500, 0, 1500],
      ['2031-08-09', 'PAY-1', 'Transfer', 0, 200, 1300],
      ['2031-08-15', 'INV-2', 'Goods', 750, 0, 2050],
      closing,
    ];
    const file = await sheetOf(
      mirrored ? rows.map((row) => row.toReversed()) : rows,
    );
    return reading(file).directionEvidence?.multiplier;
  };
  const day = '2031-08-31';
  for (const mirrored of [false, true])
    for (const line of [
      [day, '', 'Closing Balance', 1250, 200, 2050],
      [day, '', 'الإجمالي والرصيد الختامي', 1250, 200, 2050],
      [day, 'CB', 'Closing Balance', 0, 0, 2050],
      ['', '', 'Closing Balance', 1250, 200, 2050],
    ] as Row[])
      assert.equal(await direction(line, mirrored), 1, line.join());
  // A line that no rule explains leaves it unknown, and it is asked for.
  for (const line of [
    [day, '', 'Closing Balance', 1250, 300, 2060],
    [day, 'JV-7', 'Goods', 1250, 200, 2050],
  ] as Row[])
    assert.equal(await direction(line), undefined, line.join());
});

void test('a closing line is called proven only for what the movements prove', async () => {
  const said = async (balance: number) => {
    const { found } = await read(
      [
        ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'],
        ['2031-08-01', '', 'Opening Balance', '', '', 1000],
        ['2031-08-03', 'INV-1', 'Goods', 500, 0, 1500],
        ['2031-08-09', 'PAY-1', 'Transfer', 0, 200, 1300],
        ['2031-08-15', 'INV-2', 'Goods', 750, 0, 2050],
        ['2031-08-31', '', 'Closing Balance', 1250, 200, balance],
      ],
      { multiplier: 1 },
    );
    assert.equal(found.transactions.length, 3);
    assert.deepEqual(found.errors, []);
    return [found.closing, found.excluded.at(-1)?.reason ?? ''] as const;
  };
  // Its amounts are the totals of the lines. The balance beside them is not
  // the one the lines lead to: it is left out, and nothing calls it proven.
  const [closing, reason] = await said(2060);
  assert.equal(closing, null);
  assert.match(reason, /^مجموع مثبت حسابيًا/);
  assert.doesNotMatch(reason, /رصيد/);
  assert.match((await said(2050))[1], /^رصيد ختامي/);
});

void test('an opening balance that the printed balances contradict is left out, and said to be', async () => {
  const found = async (
    above: string,
    {
      newest = false,
      balances = [500, 300, 1050] as Cell[],
      multiplier = 1 as 1 | -1,
    } = {},
  ) => {
    const lines: Row[] = [
      ['2031-09-02', 'INV-1', 'Goods', 500, 0, balances[0]],
      ['2031-09-08', 'PAY-1', 'Transfer', 0, 200, balances[1]],
      ['2031-09-19', 'INV-2', 'Goods', 750, 0, balances[2]],
    ];
    const { found: result } = await read(
      [
        ['Sample Trading'],
        [above],
        ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'],
        ...(newest ? lines.toReversed() : lines),
      ],
      { multiplier, directionEvidence: undefined },
    );
    assert.deepEqual(result.errors, []);
    assert.equal(result.transactions.length, 3);
    const said = result.warnings.filter((text) =>
      text.startsWith('الرصيد الافتتاحي المكتوب في الصف 2 لم يثبت'),
    );
    return [result.opening, result.closing, said.length] as const;
  };
  for (const newest of [false, true]) {
    // The lines begin from nothing, or from 40, and the heading says 90.
    assert.deepEqual(await found('Opening Balance: 90.00', { newest }), [
      null,
      null,
      1,
    ]);
    assert.deepEqual(
      await found('Opening Balance: 90.00', {
        newest,
        balances: [540, 340, 1090],
      }),
      [null, null, 1],
    );
    assert.deepEqual(
      await found('Opening Balance: 40.00', {
        newest,
        balances: [540, 340, 1090],
      }),
      [4000, 109000, 0],
    );
  }
  // Balances that do not follow the lines contradict nothing, and a figure
  // that differs only in its side is left to the question of the direction.
  assert.deepEqual(
    await found('Opening Balance: 90.00', { balances: [540, 999, 1090] }),
    [9000, null, 0],
  );
  assert.deepEqual(
    await found('Opening Balance: 90.00', { balances: [540, '', 1090] }),
    [9000, null, 0],
  );
  assert.deepEqual(
    await found('Opening Balance: 40.00', {
      balances: [540, 340, 1090],
      multiplier: -1,
    }),
    [4000, null, 0],
  );
});

void test('a closing line with both totals is no document, whatever its number', async () => {
  const last = async (
    number: string,
    debit: Cell,
    credit: Cell,
    balance: number,
    name = 'Closing Balance',
  ) => {
    const { found } = await read(
      [
        ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'],
        ['2031-10-01', '', 'Opening Balance', '', '', 1000],
        ['2031-10-03', '7301', 'Goods', 500, 0, 1500],
        ['2031-10-09', '8402', 'Transfer', 0, 200, 1300],
        ['2031-10-15', '7305', 'Goods', 750, 0, 2050],
        ['2031-10-31', number, name, debit, credit, balance],
      ],
      { multiplier: 1, directionEvidence: undefined },
    );
    return [found.transactions.length, found.closing, found.errors.length];
  };
  // The totals of the lines beside the balance that the last one left.
  assert.deepEqual(await last('88888', 1250, 200, 2050), [3, 205000, 0]);
  for (const code of ['END-BAL', 'CLS BAL', 'CB/11'])
    assert.deepEqual(await last(code, 1250, 200, 2050), [3, 205000, 0], code);
  assert.deepEqual(await last('END-BAL', '', '', 2050), [3, 205000, 0]);
  // The code alone, with no word beside it.
  for (const code of ['END-BAL', 'CLS BAL', 'CB/11'])
    for (const [debit, credit] of [
      [1250, 200],
      ['', ''],
      [1050, 0],
    ])
      assert.deepEqual(
        await last(code, debit, credit, 2050, ''),
        [3, 205000, 0],
        [code, debit, credit].join('|'),
      );
  // Other totals, another balance or another name: it is asked about.
  for (const [debit, credit, balance, name] of [
    [1250, 210, 2050, 'Closing Balance'],
    [1250, 200, 2060, 'Closing Balance'],
    [1250, 200, 2050, 'Goods'],
  ] as const) {
    const [rows, , errors] = await last('88888', debit, credit, balance, name);
    assert.deepEqual(
      [rows, errors],
      [3, 1],
      [debit, credit, balance, name].join(),
    );
  }
  // A figure on one side can be a document of that number: it is a movement.
  const [rows] = await last('88888', 1050, 0, 2050);
  assert.equal(rows, 4);
});

void test('a line that only the code of an opening balance names is that balance', async () => {
  const from = async (line: Row, newest = false) => {
    const lines: Row[] = [
      line,
      ['2031-08-05', 'INV-1', 'Goods', 500, 0, 1500],
      ['2031-08-09', 'PAY-1', 'Transfer', 0, 200, 1300],
      ['2031-08-15', 'INV-2', 'Goods', 750, 0, 2050],
    ];
    const { found } = await read(
      [
        ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'],
        ...(newest ? lines.toReversed() : lines),
      ],
      { multiplier: 1, directionEvidence: undefined },
    );
    return [
      found.opening,
      found.closing,
      found.transactions.length,
      found.errors.length,
    ];
  };
  for (const code of ['OB', 'OPN', 'B/F', 'Init'])
    for (const [day, debit, credit] of [
      ['2031-08-01', 0, 0],
      ['2031-08-01', '', ''],
      ['2031-08-01', 1000, 0],
      ['', '', ''],
    ])
      assert.deepEqual(
        await from([day, code, '', debit, credit, 1000]),
        [100000, 205000, 3, 0],
        [day, code, debit, credit].join('|'),
      );
  assert.deepEqual(
    await from(['2031-08-01', 'OB', '', '', '', 1000], true),
    [100000, 205000, 3, 0],
  );
  // The lines do not begin from it: the code alone proves nothing.
  const [opening] = await from(['2031-08-01', 'OB', '', 1040, 0, 1040]);
  assert.equal(opening, null);
});
