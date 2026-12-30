import test from 'node:test';
import assert from 'node:assert/strict';
import {
  balanceWitness,
  witnessFigure,
} from '../lib/reconciliation/balance-witness.ts';

// Every name and figure here is invented. No heading is ever looked at.
type Line = (string | number)[];
const say = (rows: Line[]) => {
  const found = balanceWitness(rows.map((row) => row.map(String)));
  return (
    found && [
      [found.balance, found.plus, found.minus],
      found.counted,
      found.still,
      found.opening / 1000,
      found.closing / 1000,
    ]
  );
};
const book: Line[] = [
  ['', 'x', '', '', 1000],
  ['a', 'INV-1', 500, '', 1500],
  ['b', 'PAY-1', '', 200, 1300],
  ['c', 'INV-2', 650, '', 1950],
  ['d', 'INV-3', 75, '', 2025],
];

void test('the columns, the balances and the order are told by the arithmetic alone', () => {
  const told = [[4, 2, 3], [1, 2, 3, 4], [], 1000, 2025];
  assert.deepEqual(say(book), told);
  assert.deepEqual(say(book.toReversed()), [
    [4, 2, 3],
    [0, 1, 2, 3],
    [],
    1000,
    2025,
  ]);
  assert.deepEqual(say(book.map((row) => row.toReversed())), [
    [0, 2, 1],
    ...told.slice(1),
  ]);
  const signed = book.map(([a, b, up, down, balance]) => [
    a,
    b,
    down ? -Number(down) : up,
    balance,
  ]);
  assert.deepEqual(say(signed), [[3, 2, -1], ...told.slice(1)]);
});

void test('a line that leaves the balance as it was is said, and not counted', () => {
  const held = book.toSpliced(2, 0, ['', 'INV-9 on hold', 300, '', 1500]);
  assert.deepEqual(say(held), [[4, 2, 3], [1, 3, 4, 5], [2], 1000, 2025]);
  // Two lines without a balance: only the next one says which of them counts.
  const unsaid = book.toSpliced(
    1,
    1,
    ['a', 'INV-1', 500, '', ''],
    ['', 'quote only', 930, '', ''],
  );
  assert.deepEqual(say(unsaid), [[4, 2, 3], [1, 3, 4, 5], [2], 1000, 2025]);
});

void test('nothing is told where two readings hold, or one line could count or not', () => {
  const twice = book.map((row) => [...row, Number(row[4]) + 700]);
  assert.equal(say(twice), undefined, 'two balances');
  const same = book.map((row) => [...row.slice(0, 3), row[2], ...row.slice(3)]);
  assert.equal(say(same), undefined, 'two columns with the same amounts');
  const offset = book.toSpliced(
    2,
    0,
    ['', 'INV-8', 300, '', ''],
    ['', 'CRN-8', '', 300, 1500],
  );
  assert.equal(say(offset), undefined, 'two lines that undo each other');
  const second = book.toSpliced(3, 0, ['', 'INV-1', 1300, '', 1300]);
  assert.equal(say(second), undefined, 'not counted, or a second book');
  // Totals of each column make the last balance from nothing as well.
  const whole: Line[] = [
    ['a', 'INV-1', 500, 0, 500],
    ['b', 'INV-2', 300, 0, 800],
    ['c', 'PAY-1', 0, 400, 400],
    ['d', 'INV-3', 250, 0, 650],
    ['', 'Total', 1050, 400, 650],
  ];
  assert.deepEqual(say(whole), [[4, 2, 3], [0, 1, 2, 3], [4], 0, 650]);
  // The same with the only payment of the book: the reading that leaves its
  // column out holds everywhere, and is still not told.
  assert.equal(
    say([
      ['', '', '', '', 29.3],
      ['', '', 9.05, '', ''],
      ['', '', 38.85, '', ''],
      ['', '', '', 9.05, 68.15],
      ['', '', 18.65, '', 86.8],
      ['', '', 40.25, '', 127.05],
    ]),
    undefined,
  );
});

void test('an invoice paid at once counts, and moves nothing', () => {
  const paid = book.toSpliced(3, 0, ['x', 'INV-7', 90, 90, 1300]);
  assert.deepEqual(say(paid), [[4, 2, 3], [1, 2, 3, 4, 5], [], 1000, 2025]);
});

void test('amounts below the last balance are totals, or told apart', () => {
  const sound = say(book);
  for (const [up, down] of [
    [1225, 200],
    [2225, 200],
  ])
    assert.deepEqual(
      say([...book, ['', 'Total', up, down, '']]),
      sound && sound.with(2, [5]),
    );
  const more = [...book, ['e', 'PAY-2', '', 400, '']];
  const found = balanceWitness(more.map((row) => row.map(String)));
  assert.deepEqual([found?.below, found?.still], [[5], []]);
});

void test('a number of the line beside a fee that never changes is no balance', () => {
  const lines = [1, 2, 3, 4, 5, 6].map((n) => [n, `order ${n}`, 1, n * 37]);
  assert.equal(say(lines), undefined);
});

void test('a line with a balance and no amount between the others is told', () => {
  const words = book.toSpliced(3, 0, ['x', 'paid 300 in cash', '', '', 1300]);
  const found = balanceWitness(words.map((row) => row.map(String)));
  assert.deepEqual([found?.quiet, found?.counted], [[3], [1, 2, 4, 5]]);
});

void test('a first line that is the whole balance is told as open to both', () => {
  const first = (rows: Line[]) =>
    balanceWitness(rows.map((row) => row.map(String)))?.first;
  assert.equal(first(book.with(0, ['', 'B/F', 1000, '', 1000])), 0);
  assert.equal(first(book), undefined);
});

void test('a total of the invoices alone is no balance', () => {
  const total: Line[] = [
    ['', 'Opening', '', '', 0],
    ['a', 'INV-1', 500, '', 500],
    ['b', 'INV-2', 300, '', 800],
    ['c', 'PAY-1', '', 400, 800],
    ['d', 'INV-3', 250, '', 1050],
    ['e', 'PAY-2', '', 350, 1050],
    ['f', 'INV-4', 150, '', 1200],
  ];
  assert.equal(say(total), undefined);
  // The same with nothing printed beside a payment, or with words for nothing.
  const bare = (row: Line) => (row[3] ? row.with(4, '') : row);
  assert.equal(say(total.map(bare)), undefined);
  for (const nil of ['0.00', '-', 'n/a', 'Nil'])
    assert.equal(
      say(total.map((row) => (row[2] ? row.with(3, nil) : row))),
      undefined,
      nil,
    );
  // A real balance beside such a total is still told.
  const both = book.map((row, i) => [...row, [0, 500, 500, 1150, 1225][i]]);
  assert.deepEqual(say(both), say(book));
  // A closing balance under the numbers of the documents is no payment.
  const closed: Line[] = [...book, ['Closing balance', 2025, '', '', '']];
  assert.deepEqual(say(closed), say(book));
});

void test('one misprint, too few lines or a total of both sides is no balance', () => {
  const misprint = book.map((row, i) => (i === 3 ? row.with(4, 1590) : row));
  assert.equal(say(misprint), undefined);
  assert.equal(say(book.slice(0, 3)), undefined);
  assert.equal(
    say([
      ['a', 500, '', 500],
      ['b', '', 300, 800],
      ['c', 400, '', 1200],
      ['d', '', 200, 1400],
    ]),
    undefined,
  );
});

void test('a figure that a format cannot read is not an empty cell', () => {
  assert.equal(witnessFigure('1080.00', 'comma'), null);
  assert.equal(witnessFigure('8.23', 'comma'), null);
  for (const number of ['INV-1', 'INV 101', 'PAY-19', 'SAR-2031', 'D-7'])
    assert.equal(witnessFigure(number, 'dot'), null, number);
  assert.equal(witnessFigure('', 'dot'), undefined);
  assert.equal(witnessFigure('-', 'dot'), 0);
  for (const [text, format, value] of [
    ['1,250.50', 'dot', 1250500],
    ['12,34,567.5', 'dot', 1234567500],
    ['1.250,50', 'comma', 1250500],
    ['٦٢٥٠٫٥٠', 'dot', 6250500],
    ['OMR 350.250', 'dot', 350250],
    ['350.250 KWD', 'dot', 350250],
    ['SAR -500', 'dot', -500000],
    ['1,200.00 ر.س', 'dot', 1200000],
    ['(140.00)', 'dot', -140000],
    ['($140.00)', 'dot', -140000],
    // The Arabic decimal mark is one in either format.
    ['٢٥٠٫٢٥٠', 'dot', 250250],
    ['٢٥٠٫٢٥٠', 'comma', 250250],
    ['١٬٢٥٠٫٥', 'comma', 1250500],
    ['140.00-', 'dot', -140000],
    ['140.00 Cr', 'dot', -140000],
  ] as const)
    assert.equal(witnessFigure(text, format), value, text);
  const grows: Line[] = [
    ['', '265.00'],
    ['298.50', '563.50'],
    ['243.00', '806.50'],
    ['-434.00', '372.50'],
    ['403.00', '775.50'],
    ['301.00', '1076.50'],
  ];
  assert.deepEqual(say(grows)?.slice(1), [[1, 2, 3, 4, 5], [], 265, 1076.5]);
  // All under a thousand with three figures after the mark: a thousand times
  // more would fit too. One figure that only one format can read settles it.
  const three = grows.map((row) => row.map((value) => value && `${value}0`));
  assert.equal(say(three.slice(0, 5)), undefined);
  assert.deepEqual(say(three)?.slice(3), [265, 1076.5]);
});

void test('thousands of random tables: never a false word, and sound books are read', () => {
  let seed = 20310701;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const within = (low: number, high: number) =>
    low + Math.floor(random() * (high - low + 1));
  let sound = 0;
  let read = 0;
  for (let n = 0; n < 4000; n++) {
    const kind = ['sound', 'held', 'noise', 'misprint'][n % 4];
    const amount = () => within(1, 90000);
    const print = (cents: number) => (cents / 100).toFixed(2);
    let balance = amount() * within(0, 5);
    const from = balance;
    const rows: string[][] = [['', '', '', print(balance), '']];
    const counted: number[] = [];
    const lines = within(4, 12);
    for (let i = 1; i <= lines; i++) {
      const by = amount();
      const up = random() < 0.6;
      if (kind !== 'held' || random() > 0.2) {
        balance += up ? by : -by;
        counted.push(i);
      }
      const shown =
        kind === 'noise'
          ? amount()
          : kind === 'misprint' && i === lines >> 1
            ? balance + within(1, 900)
            : balance;
      rows.push([
        `D-${within(100, 999)}`,
        up ? print(by) : '',
        up ? '' : print(by),
        print(shown),
        print(amount()),
      ]);
    }
    const found = balanceWitness(rows);
    const why = `${n} ${kind}\n${rows.map((row) => row.join(' | ')).join('\n')}`;
    if (kind === 'noise' || kind === 'misprint') {
      assert.equal(found, undefined, why);
      continue;
    }
    if (kind === 'sound') sound++;
    if (!found) continue;
    if (kind === 'sound') read++;
    assert.deepEqual(
      [found.balance, found.counted, found.opening, found.closing],
      [3, counted, from * 10, balance * 10],
      why,
    );
  }
  assert.ok(read > sound * 0.97, `${read} of ${sound}`);
});

void test('totals below a statement that begins with its newest line', () => {
  const foot = (...line: Line) => say([...book.slice(1).toReversed(), line]);
  const told = [[4, 2, 3], [0, 1, 2, 3], [4], 1000, 2025];
  assert.deepEqual(foot('', 'Total', 1225, 200, 2025), told);
  assert.equal(foot('', 'Total', 1226, 200, 2025), undefined, 'another sum');
  assert.equal(
    foot('', 'Total', 1225, 200, 2000),
    undefined,
    'another balance',
  );
  // Alone, with no balance beside them, they are the sums all the same.
  assert.deepEqual(foot('', 'Total', 1225, 200, ''), told);
  assert.equal(foot('', 'Total', 1226, 200, ''), undefined, 'another sum');
});

void test('headings with a number are met last where the newest line is first', () => {
  const head = (...line: Line) => say([line, ...book.toReversed()]);
  const told = [[4, 2, 3], [1, 2, 3, 4], [], 1000, 2025];
  assert.deepEqual(head('Date', 'Doc', 'Amount 1', 'Amount 2', 'Left'), told);
  assert.deepEqual(head('Date', 'Doc', '', '', 'Balance 2'), told);
  // A figure that nobody can read is no heading.
  assert.equal(head('e', 'INV-9', '1,2,3', '', ''), undefined);
  // Nor is a line of the account that names its amount in words.
  for (const balance of [1300, ''])
    assert.equal(
      say([
        ...book.slice(3).toReversed(),
        ['e', 'INV-9', '5 boxes', '', balance],
        ...book.slice(0, 3).toReversed(),
      ]),
      undefined,
    );
});

void test('totals can leave out the opening balance that stands in the amounts', () => {
  const rows = (paid: number): Line[] => [
    ['d', 'INV-3', 75, '', 1525],
    ['c', 'INV-2', 650, '', 1450],
    ['b', 'PAY-1', '', 200, 800],
    ['a', 'INV-1', 500, '', 1000],
    ['', 'x', 500, '', 500],
    ['d', 'y', 1225, paid, 1525],
  ];
  const told = balanceWitness(rows(200).map((row) => row.map(String)));
  assert.deepEqual(told?.still, [5]);
  assert.equal(told?.first, 4);
  assert.equal(say(rows(201)), undefined);
});
