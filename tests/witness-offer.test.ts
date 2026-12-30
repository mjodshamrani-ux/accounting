import test from 'node:test';
import assert from 'node:assert/strict';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { provenNonMovements } from '../lib/reconciliation/non-movement.ts';
import {
  witnessOffer,
  witnessReading,
} from '../lib/reconciliation/witness-offer.ts';
import type { SheetData, SourceFile } from '../lib/reconciliation/types.ts';

// Every name and figure here is invented.
type Line = (string | number)[];
const HEAD = ['Date', 'Ref', 'Details', 'Debit', 'Credit', 'Balance'];
const LINES: Line[] = [
  ['2031-03-01', '', 'Opening balance', '', '', 1000],
  ['2031-03-04', 'INV-1', 'Goods', 500, '', 1500],
  ['2031-03-09', 'PAY-1', 'Transfer', '', 200, 1300],
  ['2031-03-14', 'INV-2', 'Goods', 650, '', 1950],
  ['2031-03-20', 'INV-3', 'Goods', 75, '', 2025],
];
const sheetOf = (rows: Line[]): SheetData => ({
  name: 'Statement',
  rows: rows.map((row) => row.map(String)),
  hiddenRows: [],
  formulaRows: [],
});
const offer = (rows: Line[], inDoubt = false) => {
  const sheet = sheetOf(rows);
  const file = { name: 's.xlsx', sheets: [sheet] } as unknown as SourceFile;
  return witnessOffer(sheet, inferMapping(file, 0), inDoubt);
};
const read = (rows: Line[], header = 0) =>
  witnessReading(sheetOf(rows), header);

void test('a statement that is read already is offered nothing', () => {
  assert.ok(read([HEAD, ...LINES]));
  assert.equal(offer([HEAD, ...LINES]), undefined);
});

void test('a line that the balance passes over is offered to be left out', () => {
  const held = ['2031-03-10', 'INV-9', 'Goods', 300, '', 1300];
  assert.deepEqual(offer([HEAD, ...LINES.toSpliced(3, 0, held)])?.leave, [5]);
  assert.deepEqual(
    offer([HEAD, ...LINES.toSpliced(3, 0, held)])?.patch,
    {},
    'no column changes',
  );
  // A total is no movement for the engine either: nothing to offer.
  const total = ['', '', 'Page total', 500, 200, 1300];
  assert.equal(offer([HEAD, ...LINES.toSpliced(3, 0, total)]), undefined);
});

void test('a line that the engine sets aside by itself is no question', () => {
  const total = ['2031-03-09', '', 'March weekly total', 500, 200, 1300];
  const held = ['2031-03-10', 'INV-9', 'Goods', 300, '', 1300];
  const ask = (...rows: Line[]) => {
    const sheet = sheetOf([HEAD, ...LINES.toSpliced(3, 0, ...rows)]);
    const file = { name: 's.xlsx', sheets: [sheet] } as unknown as SourceFile;
    const mapping = inferMapping(file, 0);
    return [
      witnessOffer(sheet, mapping, false)?.leave,
      witnessOffer(sheet, mapping, false, () =>
        provenNonMovements(file, mapping, 2),
      )?.leave,
    ];
  };
  assert.deepEqual(ask(total), [[5], undefined]);
  assert.deepEqual(ask(total, held), [[5, 6], [6]]);
});

void test('columns are offered only where no heading gives them', () => {
  const odd = ['Date', 'Ref', 'Details', 'In', 'Out', 'Standing'];
  assert.deepEqual(offer([odd, ...LINES])?.patch, {
    mode: 'split',
    amount: -1,
    debit: 3,
    credit: 4,
  });
  // The engine finds them itself where the balance has its usual name.
  assert.equal(offer([odd.with(5, 'Balance'), ...LINES]), undefined);
  // A fee or a tax is no amount of the account, whatever the balance does.
  for (const name of ['VAT', 'Fee', 'الضريبة'])
    assert.equal(read([odd.with(3, name), ...LINES]), undefined, name);
});

void test('a format in doubt is settled by the balance, which was not read for it', () => {
  const three: Line[] = [
    HEAD,
    ['2031-03-01', '', 'Opening balance', '', '', '2,000.000'],
    ['2031-03-04', 'INV-1', 'Goods', '450.250', '', '2,450.250'],
    ['2031-03-09', 'PAY-1', 'Transfer', '', '500.000', '1,950.250'],
    ['2031-03-14', 'INV-2', 'Goods', '350.500', '', '2,300.750'],
  ];
  assert.deepEqual(offer(three, true)?.patch, { numberFormat: 'dot' });
  assert.equal(offer(three), undefined);
});

void test('a total of one side is refused by its name or by what stands beside it', () => {
  const total: Line[] = [
    ['2031-03-04', 'INV-1', 'Goods', 1200, 500, 1200],
    ['2031-03-09', 'INV-2', 'Goods', 800, 800, 2000],
    ['2031-03-14', 'INV-3', 'Goods', 450, '', 2450],
    ['2031-03-20', 'INV-4', 'Goods', 600, 300, 3050],
  ];
  const names = ['Date', 'Ref', 'Details', 'Invoice', 'Paid', 'Balance'];
  assert.equal(read([names, ...total]), undefined, 'payments passed over');
  const plain = total.map((row) => row.with(4, ''));
  assert.ok(read([names, ...plain]));
  for (const name of ['Running total', 'Cumulative', 'الإجمالي التراكمي'])
    assert.equal(read([names.with(5, name), ...plain]), undefined, name);
});

void test('what the arithmetic leaves open is answered by words, or refused', () => {
  const words = ['2031-03-10', '', 'Paid 300 in cash', '', '', 1300];
  assert.equal(read([HEAD, ...LINES.toSpliced(3, 0, words)]), undefined);
  for (const text of ['Balance carried forward', 'Page 2 B/F', 'Bal C/F'])
    assert.ok(
      read([HEAD, ...LINES.toSpliced(3, 0, ['', '', text, '', '', 1300])]),
      text,
    );
  const below = (text: string) =>
    offer([HEAD, ...LINES, ['2031-04-20', 'CH-7', text, '', 400, '']]);
  assert.deepEqual(below('Post-dated cheque')?.leave, [7]);
  assert.deepEqual(below('شيك مؤجل')?.leave, [7]);
  assert.equal(below('Transfer'), undefined);
});

void test('payments that the balance never counts are no lines to leave out', () => {
  // A total of the invoices, with its payments in the same column.
  const names = ['Date', 'Ref', 'Details', 'Amount', 'Balance'];
  const moves = [800, -300, 600, -500, 400, 250, -120, 310];
  let total = 0;
  const rows = (text: (amount: number) => string): Line[] => {
    total = 0;
    return moves.map((amount, i) => [
      `2031-03-${String(i + 1).padStart(2, '0')}`,
      `N-${101 + i}`,
      text(amount),
      amount,
      (total += Math.max(amount, 0)),
    ]);
  };
  assert.equal(offer([names, ...rows(() => 'Entry')]), undefined);
  assert.equal(read([names, ...rows(() => 'Entry')]), undefined);
  // Each of them says itself that it is not counted.
  assert.deepEqual(
    offer([names, ...rows((x) => (x < 0 ? 'Payment, pending' : 'Goods'))])
      ?.leave,
    [3, 5, 8],
  );
  // One payment counts, so another that does not is a line of its own.
  const held = ['2031-03-10', 'PAY-9', 'Transfer', '', 90, 1300];
  assert.deepEqual(offer([HEAD, ...LINES.toSpliced(3, 0, held)])?.leave, [5]);
});

void test('a line that was left out already is not offered again', () => {
  const held = ['2031-03-10', 'INV-9', 'Goods', 300, '', 1300];
  const sheet = sheetOf([HEAD, ...LINES.toSpliced(3, 0, held)]);
  const file = { name: 's.xlsx', sheets: [sheet] } as unknown as SourceFile;
  const mapping = inferMapping(file, 0);
  assert.equal(
    witnessOffer(sheet, { ...mapping, excluded: { '5': 'On hold' } }, false),
    undefined,
  );
  // Columns that were chosen, and that the balance contradicts, are not changed.
  assert.equal(
    witnessOffer(sheet, { ...mapping, debit: 0, credit: 4 }, false),
    undefined,
  );
  assert.equal(
    witnessOffer(sheet, { ...mapping, debit: 0, credit: -1 }, false),
    undefined,
  );
});

void test('columns that are turned round are offered by their own names', () => {
  const names = ['Date', 'Ref', 'Details', 'Cr', 'Out', 'Standing'];
  assert.deepEqual(offer([names, ...LINES])?.patch, {
    mode: 'split',
    amount: -1,
    debit: 4,
    credit: 3,
  });
});

void test('two amounts on every line are an account only by their names', () => {
  const months: Line[] = [
    [5000, 4200, 800],
    [5000, 4800, 1000],
    [5000, 5100, 900],
    [5000, 4600, 1300],
    [5000, 5300, 1000],
  ].map((line, i) => [`2031-0${i + 1}-28`, `M-${i + 1}`, 'Office', ...line]);
  const names = (plus: string, minus: string) => [
    'Date',
    'Ref',
    'Details',
    plus,
    minus,
    'Balance',
  ];
  for (const [plus, minus] of [
    ['Planned', 'Actual'],
    ['المخطط', 'الفعلي'],
    ['', ''],
  ])
    assert.equal(offer([names(plus, minus), ...months]), undefined, plus);
  assert.ok(read([names('Invoices', 'Payments'), ...months]));
  assert.equal(
    read([names('In', 'Out'), ...months.map((line) => line.with(2, 'Paid'))]),
    undefined,
    'a word of payment on every line',
  );
  // One line that is paid at once is no budget.
  const once = ['2031-03-22', 'INV-4', 'Goods', 120, 120, 2025];
  assert.ok(
    read([['Date', 'Ref', 'Details', 'In', 'Out', 'Balance'], ...LINES, once]),
  );
});

void test('what moves like an account and is none is offered nothing', () => {
  const odd = ['Date', 'Ref', 'Details', 'In', 'Out', 'Standing'];
  const plain = LINES.map((line, i) => [
    line[0],
    line[1] && `X-${i}`,
    i ? 'Office' : 'Opening balance',
    ...line.slice(3),
  ]);
  assert.equal(offer([odd, ...plain]), undefined, 'no paper and no payment');
  assert.ok(offer([odd, ...plain.with(2, plain[2].with(2, 'Wire transfer'))]));
  for (const [plus, minus, left] of [
    ['Earned hrs', 'Taken hrs', 'Hours left'],
    ['Points in', 'Points out', 'Standing'],
    ['In', 'Out', 'Net (kWh)'],
    ['Allocated', 'Committed', 'Remaining budget'],
    ['وارد', 'منصرف', 'رصيد المخزون'],
  ])
    assert.equal(
      offer([['Date', 'Ref', 'Details', plus, minus, left], ...LINES]),
      undefined,
      left,
    );
  assert.ok(
    offer([odd.with(5, 'رصيد شركة القطن'), ...LINES]),
    'a word inside a name is no unit',
  );
});

void test('a kind of paper that the balance never counts is not offered away', () => {
  const credit = (number: string, words: string, day = 10) => [
    `2031-03-${day}`,
    number,
    words,
    '',
    40,
    1300,
  ];
  // Each line says something else, so that only the kind of paper tells.
  const own = LINES.map((line, i) =>
    i ? line.with(2, `${line[2]} ${'abcd'[i - 1]}`) : line,
  );
  const leave = (...lines: Line[]) =>
    offer([HEAD, ...own.toSpliced(3, 0, ...lines)])?.leave;
  assert.equal(leave(credit('CN-1', 'Broken box')), undefined);
  assert.equal(leave(credit('ADJ-1', 'Broken box')), undefined);
  assert.equal(leave(credit('PAY-7', 'Credit note')), undefined);
  // The line says itself why it does not count.
  assert.deepEqual(leave(credit('CN-1', 'Credit note - cancelled')), [5]);
  // A cheque that came back is no goods that came back.
  assert.equal(leave(credit('PAY-7', 'بضاعة مرتجعة')), undefined);
  assert.deepEqual(leave(credit('PAY-7', 'شيك مرتجع')), [5]);
  // Of a kind that is counted elsewhere, this one alone is passed over.
  assert.deepEqual(leave(credit('PAY-7', 'Transfer', 11)), [5]);
});

void test('of two alike the statement does not say which one it counts', () => {
  const twin = (number: string, words = 'Goods') => [
    HEAD,
    ...LINES.toSpliced(2, 0, ['2031-03-04', number, words, 500, '', 1500]),
  ];
  assert.equal(offer(twin('INV-8')), undefined);
  assert.deepEqual(offer(twin('INV-1'))?.leave, [4], 'the same paper twice');
  assert.deepEqual(offer(twin('INV-8', 'Goods, on hold'))?.leave, [4]);
});

void test('a line that sums the others up is no movement, whatever its name', () => {
  // The reading knows a total by its usual names. Others are offered away.
  const end = (words: string) =>
    offer([HEAD, ...LINES, ['', '', words, 1225, 200, 2025]])?.leave;
  assert.equal(end('Total'), undefined);
  assert.deepEqual(end('Period End Balance'), [7]);
  // Two sums, the second of them from the first on. They are no lines that the
  // balance forgot, unless they come to something else or have a number.
  const parts = (words: string, amount: number, number = '', day = '') =>
    offer([
      HEAD,
      ...LINES.slice(0, 3),
      [day, '', words, 500, 200, 1300],
      ...LINES.slice(3),
      ['', number, words, amount, 0, 2025],
    ])?.leave;
  assert.deepEqual(parts('Ara Toplam', 725), [5, 8]);
  assert.deepEqual(parts('Ara Toplam', 725, '', '2031-03-10'), [5, 8]);
  assert.deepEqual(parts('Ara Toplam', 726), [5], 'another sum');
  assert.deepEqual(parts('Ara Toplam', 725, 'INV-7'), [5], 'a number');
  assert.equal(parts('Gulf Company', 725), undefined, 'no word of a sum');
  // The newest line first: the sums are of the lines below them.
  const turned = (amount: number) =>
    offer([
      HEAD,
      ['', '', 'Ara Toplam', amount, 0, ''],
      ...LINES.slice(3).toReversed(),
      ['', '', 'Ara Toplam', 500, 200, ''],
      ...LINES.slice(0, 3).toReversed(),
    ])?.leave;
  assert.deepEqual(turned(725), [2, 5]);
  assert.equal(turned(726), undefined);
});

void test('a line called a total that moves the balance is not what it says', () => {
  const rows = (words: string): Line[] => [
    HEAD,
    ...LINES.with(3, ['2031-03-14', '', words, 650, '', 1950]),
  ];
  assert.ok(read(rows('Goods')));
  assert.equal(read(rows('Subtotal')), undefined);
  // With a number of its own it is a paper, whoever its party is.
  assert.ok(
    read([
      HEAD,
      ...LINES.with(3, [
        '2031-03-14',
        'INV-2',
        'Total Coolants',
        650,
        '',
        1950,
      ]),
    ]),
  );
  // One whose two sides are alike moves nothing.
  assert.ok(read([HEAD, ...LINES, ['', '', 'Totals', 1225, 1225, 2025]]));
});

void test('an account with a bank or an employee is not offered', () => {
  const odd = ['Date', 'Ref', 'Details', 'In', 'Out', 'Standing'];
  assert.ok(read([odd, ...LINES]));
  for (const [column, name] of [
    [4, 'Withdrawal'],
    [5, 'Trust Balance'],
    [5, 'Escrow'],
    [5, 'رصيد المحفظة'],
    [5, 'Meter Balance'],
  ] as const)
    assert.equal(read([odd.with(column, name), ...LINES]), undefined, name);
  // A party may be called so.
  assert.ok(
    read([odd, ...LINES.with(3, LINES[3].with(2, 'Trust Trading, invoice'))]),
  );
  assert.equal(read([odd.with(5, 'رصيد السلفة'), ...LINES]), undefined);
  for (const title of ['Employee advances', 'كشف قروض الموظفين'])
    assert.equal(
      read([[title, '', '', '', '', ''], odd, ...LINES], 1),
      undefined,
      title,
    );
  assert.ok(read([['Statement', '', '', '', '', ''], odd, ...LINES], 1));
});

void test('a balance that passes over many lines counts a part of the account', () => {
  const held = (number: string, day: string, balance: number): Line => [
    `2031-03-${day}`,
    number,
    'Goods',
    310 + Number(day),
    '',
    balance,
  ];
  const two = LINES.toSpliced(3, 0, held('INV-8', '10', 1300));
  two.splice(5, 0, held('INV-9', '15', 1950));
  assert.equal(offer([HEAD, ...two]), undefined, 'two beside four');
  const more: Line[] = [
    ['2031-03-24', 'INV-4', 'Goods', 60, '', 2085],
    ['2031-03-26', 'PAY-2', 'Transfer', '', 85, 2000],
  ];
  assert.deepEqual(offer([HEAD, ...two, ...more])?.leave, [5, 7]);
  // Those that say why themselves are no part that was forgotten.
  const said = two.map((line) =>
    /INV-[89]/.test(String(line[1])) ? line.with(2, 'Goods, on hold') : line,
  );
  assert.deepEqual(offer([HEAD, ...said])?.leave, [5, 7]);
});

void test('a line of another branch is not offered away', () => {
  const branch = (line: Line, name: string) => [...line, name];
  const rows = (name: string, others = 'North') => [
    branch(HEAD, 'Branch'),
    ...LINES.toSpliced(3, 0, [
      '2031-03-10',
      'INV-9',
      'Goods',
      300,
      '',
      1300,
    ]).map((line, i) =>
      branch(line, i === 3 ? name : i === 4 ? others : 'North'),
    ),
  ];
  assert.deepEqual(offer(rows('North'))?.leave, [5]);
  assert.deepEqual(offer(rows(''))?.leave, [5]);
  assert.equal(offer(rows('South')), undefined);
  assert.deepEqual(offer(rows('South', 'South'))?.leave, [5], 'counted too');
  // Days repeat too, and a line of another day is of no other branch.
  const day = (line: Line, i: number) =>
    line.with(0, i > 3 ? '20 Mar 2031' : '04 Mar 2031');
  const held = LINES.map(day);
  held.splice(3, 0, ['10 Mar 2031', 'INV-9', 'Goods', 300, '', 1300]);
  assert.deepEqual(offer([HEAD, ...held])?.leave, [5]);
});

void test('a total that payments bring down again is a balance', () => {
  const name = (words: string) => HEAD.with(5, words);
  assert.ok(read([name('Running total'), ...LINES]));
  const up = LINES.map((line, i) => [
    line[0],
    line[1],
    line[2],
    i ? 100 * i : '',
    '',
    [1000, 1100, 1300, 1600, 2000][i],
  ]);
  assert.equal(read([name('Running total'), ...up]), undefined);
  assert.ok(read([name('Balance'), ...up]));
});

void test('a column of the numbers of receipts holds no amounts', () => {
  const beside = (heading: string, value: string | number) =>
    read([
      [...HEAD, heading],
      ...LINES.map((line, i) => [...line, i === 2 ? value : '']),
    ]);
  assert.ok(beside('Receipt', 'RC-44'));
  assert.ok(beside('Receipt No', 44));
  assert.ok(beside('رقم سند الدفع', 44));
  assert.equal(beside('Receipt', 44), undefined);
});

void test('one side that was read alone is half of the account', () => {
  const sheet = sheetOf([HEAD, ...LINES]);
  const file = { name: 's.xlsx', sheets: [sheet] } as unknown as SourceFile;
  const half = (amount: number) =>
    witnessOffer(
      sheet,
      {
        ...inferMapping(file, 0),
        mode: 'signed',
        amount,
        debit: -1,
        credit: -1,
      },
      false,
    )?.patch;
  for (const column of [3, 4])
    assert.deepEqual(half(column), {
      mode: 'split',
      amount: -1,
      debit: 3,
      credit: 4,
    });
  assert.equal(half(1), undefined, 'neither of the two');
});

void test('the sides that Arabic books call addition and discount are an account', () => {
  const names = (plus: string, minus: string) => [
    'التاريخ',
    'المرجع',
    'الشرح',
    plus,
    minus,
    'القائم',
  ];
  assert.ok(read([names('إضافة', 'خصم'), ...LINES]));
  assert.equal(read([names('المبلغ', 'خصم'), ...LINES]), undefined);
});

void test('a balance that was read as the amount gives way to the amounts', () => {
  const sheet = sheetOf([HEAD, ...LINES]);
  const file = { name: 's.xlsx', sheets: [sheet] } as unknown as SourceFile;
  const wrong = {
    ...inferMapping(file, 0),
    mode: 'signed' as const,
    amount: 5,
    debit: -1,
    credit: -1,
  };
  const { mode, amount, debit, credit } =
    witnessOffer(sheet, wrong, false)?.patch ?? {};
  assert.deepEqual([mode, amount, debit, credit], ['split', -1, 3, 4]);
  // Another column that was read is the accountant's to change.
  assert.equal(witnessOffer(sheet, { ...wrong, amount: 0 }, false), undefined);
});

void test('the number of the document is looked for once the amounts are known', () => {
  const names = ['Date', 'Doc ID', 'Details', 'In', 'Out', 'Standing'];
  const more = [
    ...LINES,
    ['2031-03-24', 'INV-4', 'Goods', 60, '', 2085],
    ['2031-03-26', 'PAY-2', 'Transfer', '', 85, 2000],
  ];
  assert.equal(offer([names, ...more])?.patch.reference, 1);
  // Where a heading gave it, it stays as it was read.
  assert.equal(
    offer([names.with(1, 'Ref'), ...more])?.patch.reference,
    undefined,
  );
});
