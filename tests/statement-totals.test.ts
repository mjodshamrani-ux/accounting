import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type { Mapping, SourceFile } from '../lib/reconciliation/types.ts';

// Lines of totals as accounting programs print them among the movements: with a
// day, of a branch, of a page or of all. Every name and figure is invented.
type Line = (string | number)[];
const HEAD = ['Date', 'Document No', 'Details', 'Debit', 'Credit', 'Balance'];
const OPEN: Line = ['2031-03-01', '', 'Opening Balance', '', '', 1000];
const FIRST: Line[] = [
  ['2031-03-04', 'INV-701', 'Goods', 500, '', 1500],
  ['2031-03-09', 'PAY-31', 'Transfer', '', 200, 1300],
  ['2031-03-14', 'INV-702', 'Goods', 650, '', 1950],
];
const SECOND: Line[] = [
  ['2031-03-20', 'INV-703', 'Goods', 75, '', 2025],
  ['2031-03-25', 'PAY-32', 'Transfer', '', 400, 1625],
  ['2031-03-28', 'INV-704', 'Goods', 30, '', 1655],
];
const CLOSE: Line = ['2031-03-31', '', 'Closing Balance', '', '', 1655];
const total = (
  words: string,
  debit: number | string,
  credit: number | string,
  balance: number | string = '',
): Line => ['2031-03-31', '', words, debit, credit, balance];
const read = (
  rows: Line[],
  signed = false,
  head = HEAD,
  excluded: Mapping['excluded'] = {},
) =>
  normalizeSource(
    {
      name: 's.xlsx',
      sheets: [
        {
          name: 'S',
          rows: [head, ...rows].map((row) => row.map(String)),
          hiddenRows: [],
          formulaRows: [],
        },
      ],
    } as unknown as SourceFile,
    {
      sheet: 0,
      header: 0,
      date: 0,
      reference: 1,
      description: 2,
      mode: signed ? 'signed' : 'split',
      amount: signed ? 3 : -1,
      debit: signed ? -1 : 3,
      credit: signed ? -1 : 4,
      currencyColumn: -1,
      multiplier: 1,
      dateFormat: 'ymd',
      numberFormat: 'dot',
      reportType: 'transactions',
      periodStart: '',
      opening: '',
      closing: '',
      excluded,
    } as unknown as Mapping,
    {
      ...demoScope,
      confirmed: true,
      coverageConfirmed: true,
      currency: 'SAR',
      decimals: 2,
      cutoff: '2031-12-31',
    },
    'supplier',
  );
const wrong = (rows: Line[], signed = false) =>
  read(rows, signed).errors.map(({ row }) => row);

void test('a total counts from the first line or from the total before it', () => {
  const page = total('March Total', 1150, 200, 1950);
  const rows = (last: Line) => [OPEN, ...FIRST, page, ...SECOND, last, CLOSE];
  assert.deepEqual(wrong(rows(total('Page Total', 105, 400))), []);
  assert.deepEqual(wrong(rows(total('Total Movements', 1255, 600))), []);
  // Neither of the two.
  assert.ok(wrong(rows(total('Page Total', 1255, 400))).includes(10));
});

void test('two totals in a row sum the same lines', () => {
  const rows = (second: Line): Line[] => [
    OPEN,
    ...FIRST,
    total('Harbour Branch Total', 1150, 200),
    second,
    ...SECOND,
    total('Hilltop Branch Total', 105, 400),
    CLOSE,
  ];
  assert.deepEqual(wrong(rows(total('Page 1 Total', 1150, 200))), []);
  assert.ok(wrong(rows(total('Page 1 Total', 1150, 201))).includes(7));
  // After the total of an earlier page as well.
  assert.deepEqual(
    wrong([
      OPEN,
      ...FIRST,
      total('March Total', 1150, 200, 1950),
      ...SECOND,
      total('Hilltop Branch Total', 105, 400),
      total('Page 2 Total', 105, 400),
      CLOSE,
    ]),
    [],
  );
  // The newest line first, the totals under the lines that they sum.
  assert.deepEqual(
    wrong([
      CLOSE,
      ...SECOND.toReversed(),
      total('Hilltop Branch Total', 105, 400),
      total('Page 1 Total', 105, 400),
      ...FIRST.toReversed(),
      total('Harbour Branch Total', 1150, 200),
      OPEN,
    ]),
    [],
  );
});

void test('a name that ends as a total needs both of its sides', () => {
  const only = [FIRST[0], FIRST[2].with(5, 2150)];
  const rows = (words: string) =>
    read([OPEN, ...only, total(words, 1150, '')]).excluded.map(
      ({ row }) => row,
    );
  // A party may be called so, and one amount can be equal by chance.
  assert.ok(!rows('Harbour Works Total').includes(5));
  assert.ok(rows('March Total').includes(5));
  // Beside a balance that stands still, the sum is enough.
  const still = (debit: number, balance: number) =>
    read([
      OPEN,
      ...only,
      total('Harbour Works Total', debit, '', balance),
    ]).excluded.some(({ row }) => row === 5);
  assert.ok(still(1150, 2150));
  assert.ok(!still(1151, 2150));
  assert.ok(!still(1150, 3300));
});

void test('the net movement of a month is a total', () => {
  const signed = (line: Line): Line => [
    line[0],
    line[1],
    line[2],
    line[3] || (line[4] ? -Number(line[4]) : ''),
    '',
    line[5],
  ];
  const rows = (words: string, amount = 950) => [
    signed(OPEN),
    ...FIRST.map(signed),
    total(words, amount, '', 1950),
    ...SECOND.map(signed),
    signed(CLOSE),
  ];
  const kept = (words: string) =>
    !read(rows(words), true).excluded.some(({ row }) => row === 6);
  assert.deepEqual(wrong(rows('March Net Movement'), true), []);
  assert.ok(!kept('Q1 Net Change'));
  assert.ok(kept('March Net Storage'));
});

void test('a closing balance is reached past a dated total', () => {
  // The balance stands beside the two ends alone: the lines lead to the last.
  const bare = (line: Line) => line.with(5, '');
  const rows = (closing: number) => [
    OPEN,
    ...FIRST.map(bare),
    total('Page Total', 1150, 200),
    ...SECOND.map(bare),
    total('Total Movements', 1255, 600),
    CLOSE.with(5, closing),
  ];
  assert.deepEqual(wrong(rows(1655)), []);
  assert.ok(wrong(rows(1656)).includes(11));
  // A total whose sums say nothing is still counted: then neither end is proven,
  // and the accountant is stopped at them.
  const unsaid = (words: string, sum: number) =>
    wrong([
      OPEN,
      ...FIRST.map(bare),
      total(words, sum, ''),
      ...SECOND.map(bare),
      CLOSE,
    ]);
  assert.deepEqual(unsaid('Page Total', 950), []);
  assert.deepEqual(unsaid('Page Total', 960), [2, 10]);
  assert.deepEqual(unsaid('Harbour Branch Total', 950), [2, 10]);
  // The opening line is then a line like the others: what stands under it is
  // among the movements, and is asked about.
  assert.deepEqual(
    wrong([
      OPEN.with(3, 1000),
      ['', '', 'Sundry goods', '', '', ''],
      ...FIRST.map(bare),
      total('Page Total', 960, ''),
      ...SECOND.map(bare),
      CLOSE,
    ]),
    [3, 11],
  );
  // A movement of that name is counted by the closing balance.
  const party = ['2031-03-31', '', 'Total Energies', 45, '', ''];
  assert.deepEqual(
    wrong([
      OPEN,
      ...FIRST.map(bare),
      ...SECOND.map(bare),
      party,
      CLOSE.with(5, 1700),
    ]),
    [],
  );
  // Without an opening balance, the nearest line above the total says it.
  const open = (closing: number) =>
    wrong([
      ...FIRST,
      ...SECOND,
      total('Page Total', 1255, 600),
      CLOSE.with(5, closing),
    ]);
  assert.deepEqual(open(1655), []);
  assert.deepEqual(open(1656), [9]);
  const counted = (words: string) =>
    wrong([...FIRST, ...SECOND, total(words, 700, ''), CLOSE]);
  assert.deepEqual(counted('Page Total'), [9]);
  // A line that did move the balance is not passed over on the way.
  const moved: Line = ['2031-03-30', '', 'Total Energies', 45, '', 1700];
  const last = (balance: number) =>
    wrong([OPEN, ...FIRST, ...SECOND, moved, CLOSE.with(5, balance)]);
  assert.deepEqual(last(1700), []);
  assert.deepEqual(last(1655), [10]);
  // Nor is it an unproven total that would hold the closing balance back.
  assert.deepEqual(
    wrong([
      ...FIRST,
      ...SECOND,
      moved,
      total('Page Total', 1300, 600),
      CLOSE.with(5, 1700),
    ]),
    [],
  );
});

void test('totals below the newest line first stand beside its balance', () => {
  const page = SECOND.toReversed();
  const rows = (last: Line, between: Line[] = [], under: Line[] = []) => [
    ...page,
    ...between,
    ...FIRST.toReversed(),
    OPEN,
    last,
    ...under,
  ];
  const foot = (words: string, debit: number, credit: number, at = 1655) =>
    total(words, debit, credit, at);
  // Whatever its words: both of its sides are the sums of all the lines.
  for (const words of ['Final Position', 'الرصيد النهائي', 'Closing Totals'])
    assert.deepEqual(wrong(rows(foot(words, 1255, 600))), [], words);
  assert.ok(wrong(rows(foot('Final Position', 1256, 600))).length > 0);
  assert.ok(wrong(rows(foot('Final Position', 1255, 600, 1656))).length > 0);
  assert.ok(
    wrong(rows(foot('Final Position', 1255, 600).with(1, 'INV-790'))).length >
      0,
  );
  // The total of the month between them stands beside no line's balance above.
  const month = foot('Month of March', 1150, 200, 1950);
  assert.deepEqual(wrong(rows(foot('Final Position', 1255, 600), [month])), []);
  // The oldest line first, the balance of the first line proves nothing.
  assert.ok(
    wrong([OPEN, ...FIRST, ...SECOND, total('Final Position', 1255, 600, 1500)])
      .length > 0,
  );
});

void test('an amount that is the sum of all is a movement above other lines', () => {
  // All alike, and the later lines come to nothing: only what stands under it
  // says that it closes nothing.
  const { excluded } = read([
    ['2031-03-20', 'PAY-33', 'Transfer', '', 100, 300],
    ['2031-03-18', 'INV-706', 'Goods', 100, '', 400],
    ['2031-03-16', 'INV-705', 'Goods', 100, '', 300],
    ['2031-03-12', '', 'Total Works fee', 100, '', 300],
    ['2031-03-09', 'INV-702', 'Goods', 100, '', 200],
    ['2031-03-04', 'INV-701', 'Goods', 100, '', 100],
  ]);
  assert.ok(!excluded.some(({ row }) => row === 5));
});

void test('the oldest movement may stand beside the balance of the newest line', () => {
  const { excluded } = read(
    [
      ['2031-03-08', 'PAY-33', 'Transfer', '', 100, 100],
      ['2031-03-06', 'INV-792', 'Goods', 100, '', 200],
      ['2031-03-05', 'INV-701', 'Goods', 100, '', 200],
      ['2031-03-04', '', 'Total Works fee', 100, '', 100],
      ['2031-03-08', '', 'Page 1 Total', 300, 100, 100],
    ],
    false,
    HEAD,
    { '3': 'Not counted' },
  );
  assert.ok(!excluded.some(({ row }) => row === 5));
});

void test('a dated line that only states the balance is no movement', () => {
  const state = (words: string, balance: number, number = ''): Line => [
    '2031-03-15',
    number,
    words,
    '',
    '',
    balance,
  ];
  const down = (line: Line) => [
    ...SECOND.toReversed(),
    line,
    ...FIRST.toReversed(),
    OPEN,
  ];
  const up = (line: Line) => [OPEN, ...FIRST, line, ...SECOND];
  for (const words of [
    'March Closing Balance',
    'Mid-March Balance',
    'Subtotal',
  ])
    for (const rows of [down, up])
      assert.deepEqual(wrong(rows(state(words, 1950))), [], words);
  for (const line of [
    // Another balance, that of the line after it in time.
    state('Mid-March Balance', 2025),
    // An amount may be missing beside a document or other words.
    state('Mid-March Balance', 1950, 'INV-780'),
    state('Goods', 1950),
    state('Balance of 1,250.00', 1950),
  ])
    for (const rows of [down, up])
      assert.equal(wrong(rows(line)).length, 1, String(line));
});

void test('most of the days say which line is the newest', () => {
  // A line of another name carries the last day under the oldest one.
  const rows = [
    ...SECOND.toReversed(),
    total('Month of March', 1150, 200, 1950),
    ...FIRST.toReversed(),
    ['2031-03-31', '', 'Final Position', 1255, 600, 1655] as Line,
  ];
  assert.deepEqual(wrong(rows), []);
  // So does the closing balance, that has no amount.
  assert.deepEqual(
    wrong([
      ...SECOND.toReversed(),
      total('March Total', 1150, 200, 1950),
      ...FIRST.toReversed(),
      OPEN,
      CLOSE,
    ]),
    [],
  );
  // Totals between the lines are no step at all: here they would outweigh it.
  const few = read([
    ['2031-03-04', 'INV-794', 'Goods', 20, '', 11307],
    ['2031-03-04', 'INV-703', 'Goods', 7590, '', 11307],
    ['2031-03-02', 'INV-702', 'Goods', 735, '', 3717],
    ['2031-03-04', '', 'Total of period', 8345, '', ''],
    ['', '', 'Total', 2980, '', 2982],
    ['2031-03-01', 'INV-700', 'Goods', 2, '', 2],
    ['2031-03-02', '', 'Monthly total', 2982, '', ''],
  ]);
  assert.ok(!few.excluded.some(({ row }) => row === 6));
  // The opening balance of nothing, with the totals printed under it.
  const zero = (line: Line) => line.with(5, Number(line[5]) - 1000);
  const under = (words: string) =>
    wrong([
      ...SECOND.toReversed().map(zero),
      ...FIRST.toReversed().map(zero),
      ['2031-03-01', '', 'Opening Balance', '', '', 0],
      total(words, 1255, 600, 655),
    ]);
  assert.deepEqual(under('Net Movement / Closing Balance'), []);
  assert.deepEqual(under('Closing Totals'), []);
  // In one column of amounts only the name says what the last line is.
  const signed = (words: string) =>
    wrong(
      [
        ...SECOND.toReversed(),
        ...FIRST.toReversed(),
        ['2031-03-01', '', 'Opening Balance', '', '', 0] as Line,
        total(words, 655, '', 655),
      ].map((line, i, all) =>
        i > all.length - 3
          ? line
          : zero(line)
              .with(3, line[3] || -Number(line[4]))
              .with(4, ''),
      ),
      true,
    );
  assert.deepEqual(signed('Net Movement / Closing Balance'), []);
  assert.ok(signed('Goods / Closing Balance').length > 0);
});
