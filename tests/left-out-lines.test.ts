import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import type { Mapping, SourceFile } from '../lib/reconciliation/types.ts';

// The accountant leaves out a line that the statement does not count. The rest
// must then be read as if it were not there. Every name and figure is invented.
type Line = (string | number)[];
const scope = {
  ...demoScope,
  confirmed: true,
  coverageConfirmed: true,
  currency: 'SAR',
  decimals: 2,
  cutoff: '2031-12-31',
  periodStart: '',
};
const fileOf = (rows: Line[]) =>
  ({
    name: 's.xlsx',
    sheets: [
      {
        name: 'S',
        rows: rows.map((row) => row.map(String)),
        hiddenRows: [],
        formulaRows: [],
      },
    ],
  }) as unknown as SourceFile;
const mapping = (multiplier: 1 | -1, excluded: Record<string, string> = {}) =>
  ({
    sheet: 0,
    header: 0,
    date: 0,
    reference: 1,
    description: 2,
    mode: 'split',
    amount: -1,
    debit: 3,
    credit: 4,
    currencyColumn: -1,
    multiplier,
    dateFormat: 'ymd',
    numberFormat: 'dot',
    reportType: 'transactions',
    periodStart: '',
    opening: '',
    closing: '',
    excluded,
  }) as unknown as Mapping;
const HEAD = ['Date', 'Document No', 'Details', 'In', 'Out', 'Standing'];
const LINES: Line[] = [
  ['2031-03-01', '', 'Opening balance', '', '', 1000],
  ['2031-03-04', 'INV-701', 'Goods', 500, '', 1500],
  ['2031-03-09', 'PAY-31', 'Transfer', '', 200, 1300],
  ['2031-03-10', 'INV-709', 'Goods on hold', 300, '', 1300],
  ['2031-03-14', 'INV-702', 'Goods', 650, '', 1950],
  ['2031-03-20', 'INV-703', 'Goods', 75, '', 2025],
  ['2031-03-25', 'PAY-32', 'Transfer', '', 400, 1625],
];
const read = (rows: Line[], excluded?: Record<string, string>) =>
  normalizeSource(fileOf(rows), mapping(1, excluded), scope, 'supplier');
const matched = (rows: Line[], excluded?: Record<string, string>) => {
  const book: Line[] = [
    ['Date', 'Document No', 'Details', 'Debit', 'Credit'],
    ...LINES.filter((line) => line[1] && line[1] !== 'INV-709').map((line) => [
      line[0],
      line[1],
      'Bill',
      line[4],
      line[3],
    ]),
  ];
  return reconcileSupplierStatement({
    files: [fileOf(rows), fileOf(book)],
    mappings: [mapping(1, excluded), mapping(-1)],
    scope,
  }).result.cases.filter(({ status }) => status === 'Matched');
};

void test('a balance under its own name is known again once the line is left out', () => {
  const rows = [HEAD, ...LINES];
  // Its opening line is no movement, and nothing proves it yet: no match alone.
  assert.equal(read(rows).errors.length, 1);
  assert.equal(matched(rows).length, 0);
  const out = { '5': 'Not counted' };
  assert.deepEqual(read(rows, out).errors, []);
  assert.equal(read(rows, out).opening, 100000);
  const pairs = matched(rows, out);
  assert.deepEqual(
    pairs.map(({ supplierMembers }) => supplierMembers[0].reference).sort(),
    ['INV-701', 'INV-702', 'INV-703', 'PAY-31', 'PAY-32'],
  );
  // The page reads one file again and again, before the click and after it.
  const file = fileOf(rows);
  const errors = (excluded?: Record<string, string>) =>
    normalizeSource(file, mapping(1, excluded), scope, 'supplier').errors
      .length;
  assert.deepEqual([errors(), errors(out), errors()], [1, 0, 1]);
  // A line that does move the balance is another matter: the rest breaks off.
  assert.equal(read(rows, { '4': 'Mistaken' }).errors.length, 1);
});

void test('the newest line first is followed past the line that was left out', () => {
  const rows = [HEAD.with(5, 'Balance'), ...LINES.toReversed()];
  assert.equal(read(rows).errors.length, 1);
  assert.deepEqual(read(rows, { '5': 'Not counted' }).errors, []);
  assert.equal(matched(rows, { '5': 'Not counted' }).length, 5);
});

void test('closing totals may count the line that was left out, or not', () => {
  // Without an opening line only the totals prove the closing one.
  const rows = [HEAD.with(5, 'Balance'), ...LINES.slice(1)];
  const closing = (debit: number, credit: number) =>
    read(
      [...rows, ['2031-03-31', 'CB', 'Closing balance', debit, credit, 1625]],
      { '4': 'Not counted' },
    );
  assert.deepEqual(closing(1225, 600).errors, []);
  assert.deepEqual(closing(1525, 600).errors, []);
  assert.equal(closing(1226, 600).errors.length, 1, 'no sum of the lines');
});

void test('totals under a balance of another name are summed without the line', () => {
  // No heading names the balance, and the totals below break its run.
  const last = (debit: number, excluded?: Record<string, string>) =>
    read(
      [HEAD, ...LINES, ['2031-03-31', '', 'Total', debit, 600, 1625]],
      excluded,
    ).errors.filter(({ row }) => row === 9).length;
  assert.equal(last(1225, { '5': 'Not counted' }), 0);
  assert.equal(last(1525, { '5': 'Not counted' }), 0, 'counted by the program');
  assert.equal(last(1226, { '5': 'Not counted' }), 1, 'another sum');
  assert.equal(last(1225), 1, 'nothing is left out');
  // The last line prints no balance and is left out: the total stands still
  // beside the balance before it.
  const rows = [
    HEAD.with(5, 'Balance'),
    ...LINES.filter((line) => line[1] !== 'INV-709'),
    ['2031-03-28', 'CH-9', 'Cheque, pending', '', 90, ''],
    ['2031-03-31', '', 'Total', 1, 2, 1625],
  ];
  assert.ok(read(rows).errors.some(({ row }) => row === 9));
  assert.deepEqual(read(rows, { '8': 'Not counted' }).errors, []);
});

void test('undated totals are summed with the line that was left out, or without', () => {
  const total = (words: string, debit: number, credit: number): Line => [
    '',
    '',
    words,
    debit,
    credit,
    '',
  ];
  const wrong = (rows: Line[], excluded?: Record<string, string>) =>
    read([HEAD.with(5, 'Balance'), ...rows], excluded).errors.map(
      ({ row }) => row,
    );
  // «Total» alone is known by its name. These have to be proven.
  const out = { '5': 'Not counted' };
  assert.deepEqual(
    wrong([...LINES, total('Statement Total', 1225, 600)], out),
    [],
  );
  assert.deepEqual(
    wrong([...LINES, total('Statement Total', 1525, 600)], out),
    [],
  );
  assert.deepEqual(
    wrong([...LINES, total('Statement Total', 1226, 600)], out),
    [9],
  );
  assert.deepEqual(wrong([...LINES, total('Statement Total', 1225, 600)]), [9]);
  // The same under words that name no total, or with none.
  for (const words of ['Both sides', ''])
    for (const [debit, errors] of [
      [1225, []],
      [1525, []],
      [1226, [9]],
    ] as const)
      assert.deepEqual(
        wrong([...LINES, total(words, debit, 600)], out),
        errors,
        `${words} ${debit}`,
      );
  // A total of each part, the second one from the first on, and one of all.
  const parts = (first: number, second: number, all: number) =>
    wrong(
      [
        ...LINES.slice(0, 5),
        total('Page 1 Total', first, 200),
        ...LINES.slice(5),
        total('Page 2 Total', second, 400),
        total('Statement Total', all, 600),
      ],
      { '5': 'Not counted' },
    );
  assert.deepEqual(parts(1150, 75, 1225), []);
  assert.deepEqual(parts(1450, 75, 1525), []);
  assert.deepEqual(parts(1150, 76, 1225), [10]);
});

void test('totals above their lines where the newest line is first', () => {
  const out = { '7': 'Not counted' };
  const [open, one, paid, held, two, three, last] = LINES;
  const rows = (
    latest: Line,
    first: Line,
    lines = [last, three, two, held, paid, one],
  ): Line[] => [
    HEAD.with(5, 'Balance'),
    latest,
    ...lines.slice(0, 2),
    first,
    ...lines.slice(2),
    open,
  ];
  const wrong = (latest: Line, first: Line) =>
    read(rows(latest, first), out).errors.map(({ row }) => row);
  const page = (
    words: string,
    debit: number,
    credit: number,
    balance: number | string,
    day = '',
  ): Line => [day, '', words, debit, credit, balance];
  const latest = page('Page 2 Total', 75, 400, 1625);
  assert.deepEqual(wrong(latest, page('Page 1 Total', 1150, 200, 1950)), []);
  assert.deepEqual(wrong(latest, page('Page 1 Total', 1450, 200, 1950)), []);
  assert.deepEqual(
    wrong(
      page('Total of March', 75, 400, 1625, '2031-03-31'),
      page('Total before', 1150, 200, 1950, '2031-03-14'),
    ),
    [],
  );
  // Without a balance its sums prove it, back to the total before it in time.
  assert.deepEqual(
    wrong(
      page('Page 2 Total', 75, 400, ''),
      page('Page 1 Total', 1150, 200, ''),
    ),
    [],
  );
  assert.deepEqual(
    wrong(
      page('Page 2 Total', 75, 401, ''),
      page('Page 1 Total', 1151, 200, ''),
    ),
    [2, 5],
  );
  // Until the line on hold is left out, the balances do not say the order.
  const all = rows(latest.with(5, 1626), page('Page 1 Total', 1150, 200, 1950));
  assert.ok(read(all).errors.some(({ row }) => row === 5));
  // Totals below all the lines print the last balance, which is the first line.
  const plain = [last.with(5, 625), three.with(5, 1025), two.with(5, 950)];
  const foot = page('Statement Total', 1225, 600, 625);
  assert.deepEqual(
    read([
      HEAD.with(5, 'Balance'),
      ...plain,
      paid.with(5, 300),
      one.with(5, 500),
      foot,
    ]).errors,
    [],
  );
  // The balance beside it is that of no line below it: it is a movement.
  assert.ok(wrong(latest, page('Page 1 Total', 1150, 200, 1949)).includes(5));
});

void test('a total above its lines is told by the days and the balances', () => {
  // The same rent every month: the balances alone go on both ways.
  const rent = (day: string, no: string, balance: number): Line => [
    day,
    no,
    'Rent',
    100,
    '',
    balance,
  ];
  const rows = (days: string[]): Line[] => [
    HEAD.with(5, 'Balance'),
    rent(days[0], 'INV-1', 100),
    rent(days[1], 'INV-2', 200),
    ['', '', 'Total Rent Works', 100, '', 300],
    rent(days[2], 'INV-3', 300),
    rent(days[3], 'INV-4', 400),
  ];
  const { errors, excluded } = read(
    rows(['2031-01-01', '2031-02-01', '2031-03-01', '2031-04-01']),
  );
  assert.deepEqual(
    errors.map(({ row }) => row),
    [4],
  );
  assert.deepEqual(
    excluded.map(({ row }) => row),
    [1],
    'only the headings',
  );
  // It sums up what follows it, and not what comes before: not in this order.
  const after = rows(['2031-01-01', '2031-02-01', '2031-03-01', '2031-04-01']);
  after.splice(2, 2, ['', '', 'Total Rent Works', 200, '', '']);
  after[3] = after[3].with(5, 200);
  after[4] = after[4].with(5, 300);
  assert.deepEqual(
    read(after).errors.map(({ row }) => row),
    [3],
  );
});

void test('a movement that calls itself a total is never dropped for its name', () => {
  const kept = (rows: Line[], excluded?: Record<string, string>) => {
    const gone = read([HEAD.with(5, 'Balance'), ...rows], excluded).excluded;
    return rows
      .map((_, i) => i + 2)
      .filter((row) => !gone.some((each) => each.row === row));
  };
  const [open, one, paid, held, two, three, last] = LINES;
  // The line on hold above it did not move, and this one did. The opening line
  // is not proven while the one on hold is counted.
  const party: Line = ['2031-03-20', '', 'Total Energies', 75, '', 2025];
  assert.deepEqual(
    kept([last, held.with(5, 2025), party, two, paid, one, open]),
    [2, 3, 4, 5, 6, 7, 8],
  );
  // Its amount is that of all the lines before it, but the balance went on.
  const undated: Line = ['', '', 'Total Energies', 300, '', 1600];
  assert.deepEqual(
    kept([open, one, paid, undated, ['2031-03-20', 'INV-4', '', 75, '', 1675]]),
    [3, 4, 5, 6],
  );
  assert.deepEqual(
    kept([
      ['2031-03-04', 'INV-1', 'Goods', 100, '', 100],
      ['2031-03-05', 'INV-2', 'Goods', 200, '', 300],
      ['', '', 'Total Energies', 300, '', 600],
      ['2031-03-20', 'INV-4', 'Goods', 75, '', 675],
    ]),
    [2, 3, 4, 5],
  );
  // The same in a table that begins with its newest line, under two on hold.
  assert.deepEqual(
    kept([
      ['2031-03-22', 'INV-8', 'Goods on hold', 50, '', 175],
      ['2031-03-21', 'INV-7', 'Goods on hold', 25, '', 175],
      ['2031-03-20', '', 'Total Energies', 75, '', 175],
      ['2031-03-04', 'INV-1', 'Goods', 100, '', 100],
    ]),
    [2, 3, 4, 5],
  );
  // A total between it and the line before it in time hides what moved.
  assert.ok(
    kept([
      ['2031-03-21', 'INV-7', 'Goods on hold', 25, '', 175],
      ['2031-03-20', '', 'Total Energies', 75, '', 175],
      ['', '', 'Monthly total', 100, '', 175],
      ['2031-03-04', 'INV-1', 'Goods', 100, '', 100],
    ]).includes(3),
  );
  const named = undated.with(2, 'Total');
  const next: Line = ['2031-03-20', 'INV-4', 'Goods', 75, '', 1675];
  assert.deepEqual(kept([open, one, paid, named, next]), [3, 4, 5, 6]);
  // As the last one it may sum up accounts, one of them settled.
  assert.deepEqual(kept([open, one, paid, named]), [3, 4]);
  // The first one in time starts from nothing.
  assert.deepEqual(
    kept([
      two.with(5, 1150),
      ['2031-03-04', '', 'Total', 500, '', 500],
      ['', '', 'Closing balance', '', '', 1150],
    ]),
    [2, 3],
  );
  assert.deepEqual(
    kept([['', '', 'Total', 500, '', 500], two.with(5, 1150)]),
    [2, 3],
  );
  // A balance brought forward does the same, and is none.
  assert.deepEqual(
    kept([['', '', 'Opening balance total', 500, '', 500], two.with(5, 1150)]),
    [3],
  );
  // Of two lines beside one balance the one above is the later, not the total.
  assert.ok(
    kept([
      three.with(5, 1151).with(3, 650),
      two.with(5, 501).with(3, 500),
      ['2031-03-04', '', 'Monthly total', 1, '', 1],
      ['', '', 'Total Works fee', 1, '', 1],
    ]).includes(5),
  );
});

void test('a total under the name of a branch is told by its sums', () => {
  const lines = LINES.filter((line) => line[1] !== 'INV-709');
  const read3 = (
    name: string,
    debit: number,
    credit: number | string,
    balance: number | string,
  ) =>
    read([
      HEAD.with(5, 'Balance'),
      ...lines.slice(0, 4),
      ['2031-03-14', '', name, debit, credit, balance],
      ...lines.slice(4),
    ]).excluded.some(({ row }) => row === 6);
  for (const name of ['North Branch Total', 'Hilltop Office Sub-total'])
    assert.ok(read3(name, 1150, 200, 1950), name);
  // Without a balance both of its sides say it.
  assert.ok(read3('North Branch Total', 1150, 200, ''));
  // Not these sums, or not beside this balance: nothing says so.
  assert.ok(!read3('North Branch Total', 1151, 200, 1950));
  assert.ok(!read3('North Branch Total', 1151, 200, ''));
  assert.ok(!read3('North Branch Total', 1150, 200, 1951));
  // Whatever its words, no document has both of these sums and moves nothing.
  assert.ok(read3('North Branch', 1150, 200, 1950));
  assert.ok(!read3('North Branch', 1151, 200, 1950));
  assert.ok(!read3('North Branch', 1150, '', 1950));
  assert.ok(!read3('North Branch', 1150, 200, 1951));
  assert.ok(!read3('North Branch', 1150, 200, ''));
});

void test('a closing total with the last day does not turn the statement round', () => {
  const [, one, paid, , two, three, last] = LINES;
  const { excluded } = read([
    HEAD.with(5, 'Balance'),
    last.with(5, 625),
    three.with(5, 1025),
    ['2031-03-17', 'CLM-1', 'Claim', 90, '', 950],
    two.with(1, '').with(2, 'Total Energies').with(5, 950),
    paid.with(5, 300),
    one.with(5, 500),
    ['2031-03-31', '', 'Statement Total', 1225, 600, 625],
  ]);
  assert.ok(!excluded.some(({ row }) => row === 5));
});

void test('totals named after their place are totals where the balance stands still', () => {
  const lines = LINES.filter((line) => line[1] !== 'INV-709');
  const last = (name: string, balance: number, reference = '', debit = 1225) =>
    read([
      HEAD.with(5, 'Balance'),
      ...lines,
      ['2031-03-31', reference, name, debit, 600, balance],
    ]);
  for (const name of [
    'Closing Totals',
    'Final total',
    'Totals',
    'Page 2 Total',
    'Mid-month Subtotal',
    'Closing Total / الإجمالي',
    'مجاميع الكشف',
  ])
    assert.deepEqual(last(name, 1625).errors, [], name);
  assert.equal(last('Closing Totals', 2250).errors.length, 1);
  // Other names need the sums.
  for (const name of ['Totals Trading Co', 'Total / Gulf Company']) {
    assert.deepEqual(last(name, 1625).errors, [], name);
    assert.equal(last(name, 1625, '', 1226).errors.length, 1, name);
    assert.equal(last(name, 1625, 'INV-790').errors.length, 1, name);
  }
});

void test('a left-out line stands only in the way of the numbers it names', () => {
  const pairs = (heading: string, number: string, words = 'Goods') => {
    const rows = [HEAD.with(1, heading), ...LINES].map((row) => [...row]);
    rows[4][1] = number;
    rows[4][2] = words;
    return matched(rows, { '5': 'Not counted' })
      .map(({ supplierMembers }) => supplierMembers[0].reference)
      .sort();
  };
  const all = ['INV-701', 'INV-702', 'INV-703', 'PAY-31', 'PAY-32'];
  // The heading need not be one that every program uses.
  for (const heading of ['Document No', 'Doc No', 'Voucher', 'الرقم'])
    assert.deepEqual(pairs(heading, 'INV-709'), all, heading);
  // Digits alone are a number too, from four of them on.
  for (const number of ['7090', '2031-709'])
    assert.deepEqual(pairs('Doc No', number), all, number);
  // The number of a counted line, or one named in the words, is in doubt.
  assert.deepEqual(pairs('Doc No', 'INV-702'), all.toSpliced(1, 1));
  assert.deepEqual(
    pairs('Doc No', 'INV-709', 'Replaced by INV-703 (goods)'),
    all.toSpliced(2, 1),
  );
  // Without a number that could match by itself nobody knows what it is.
  for (const number of ['', 'N-1', '709', 'Goods'])
    assert.deepEqual(pairs('Doc No', number), [], number);
});
