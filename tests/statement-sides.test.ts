import test from 'node:test';
import assert from 'node:assert/strict';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import {
  columns,
  compared,
  read,
  reading,
  sheetOf,
  type Cell,
} from './helpers/statement-file.ts';

// Everything here is invented: no company, supplier or amount is real.
const english = (text: string) =>
  text
    .split('\n')
    .filter(Boolean)
    .every(
      (line) =>
        !/\p{Script=Arabic}/u.test(
          localizeEngineText(line, 'en').replace(/"[^"]*"/g, ''),
        ),
    );

// Invoices of 3,750 and 7,500 and a payment of 5,625 riyals, at 3.75.
const parted = (
  names: [string, string, string],
  rate = 3.75,
  balance = true,
): Cell[][] =>
  [
    ['التاريخ', 'رقم المستند', ...names, 'الرصيد'],
    ['03/08/2031', 'INV-401', 3750 / rate, 3750, 0, 3750],
    ['17/08/2031', 'INV-409', 7500 / rate, 7500, 0, 11250],
    ['20/08/2031', 'PAY-77', 5625 / rate, 0, 5625, 5625],
    ['25/08/2031', 'INV-415', 1875 / rate, 1875, 0, 7500],
  ].map((row) => (balance ? row : row.slice(0, 5)));
const moved = [3750, 7500, -5625, 1875];

void test('an amount beside debit and credit is the size of the document, never the movement', async () => {
  for (const names of [
    ['المبلغ (USD)', 'مدين (SAR)', 'دائن (SAR)'],
    ['المبلغ', 'عليه', 'له'],
    ['Amount', 'Debit', 'Credit'],
  ] as [string, string, string][])
    for (const [rate, balance] of [
      [3.75, true],
      [1, true],
      [1, false],
    ] as const) {
      const file = await sheetOf(parted(names, rate, balance));
      const mapping = reading(file);
      assert.deepEqual(columns(mapping), [-1, 3, 4], names.join());
      assert.deepEqual(read(file, mapping).amounts, moved);
      assert.equal(compared(file, mapping), 4);
    }
});

void test('in another currency and without a balance the two sides are asked about', async () => {
  const file = await sheetOf(
    parted(['Amount', 'Debit', 'Credit'], 3.75, false),
  );
  assert.deepEqual(columns(reading(file)), [-1, -1, -1]);
});

void test('names nobody knows part the lines as well, and only the balance settles them', async () => {
  const names: [string, string, string] = ['المبلغ', 'بضاعة', 'نقدية'];
  const settled = await sheetOf(parted(names));
  assert.deepEqual(columns(reading(settled)), [-1, 3, 4]);
  const { amounts, warnings } = read(settled);
  assert.deepEqual(amounts, moved);
  assert.match(warnings, /«بضاعة \/ نقدية» عُرفت من حركة الرصيد/);
  assert.ok(english(warnings));
  // Without it, neither the amount nor the two columns are taken.
  const open = await sheetOf(parted(names, 3.75, false));
  assert.deepEqual(columns(reading(open)), [-1, -1, -1]);
  // A payment may settle only a part of the document beside it.
  const part = parted(names, 1, false);
  part[3][2] = 9000;
  assert.deepEqual(columns(reading(await sheetOf(part))), [-1, -1, -1]);
});

void test('the balance says which of net, tax and total moves it, beside a closing line with a day', async () => {
  const book = (closing: Cell[], total = 2300) =>
    sheetOf([
      [
        'Date',
        'Doc No',
        'Details',
        'Net Amount',
        'VAT',
        'Total Amount',
        'Balance',
      ],
      ['01/03/2031', '', 'Opening Balance', '', '', '', 500],
      ['08/03/2031', 'INV-401', 'Goods', 2000, 300, 2300, 2800],
      ['16/03/2031', 'PAY-77', 'Transfer', -1300, 0, -1300, 1500],
      ['21/03/2031', 'INV-409', 'Goods', 2000, 300, total, 3800],
      ['27/03/2031', 'CN-5', 'Return', -200, -30, -230, 3570],
      closing,
    ]);
  for (const name of ['Closing Balance', 'Totals / Closing'])
    for (const totals of [
      ['', '', 3070],
      [2500, 570, 3070],
    ]) {
      const file = await book(['31/03/2031', '', name, ...totals, 3570]);
      const mapping = reading(file);
      assert.deepEqual(columns(mapping), [5, -1, -1], name);
      assert.deepEqual(read(file, mapping).amounts, [2300, -1300, 2300, -230]);
      assert.equal(compared(file, mapping), 4);
    }
  // A movement that the balance does not follow leaves the column open, and
  // one more line after the others is a movement whatever its totals are.
  const closing = ['31/03/2031', '', 'Closing Balance', '', '', 3070, 3570];
  assert.deepEqual(columns(reading(await book(closing, 2200))), [-1, -1, -1]);
  const line = ['31/03/2031', 'INV-9', 'Goods', '', '', 3070, 3570];
  assert.deepEqual(columns(reading(await book(line))), [-1, -1, -1]);
});

void test('the tax or the age beside an amount is no side of it', async () => {
  const taxed = await sheetOf([
    ['التاريخ', 'رقم المستند', 'المبلغ', 'الضريبة', 'خصم'],
    ['03/08/2031', 'INV-401', 1150, 150, 0],
    ['17/08/2031', 'INV-409', 2300, 0, 300],
    ['20/08/2031', 'INV-411', 3450, 450, 0],
  ]);
  assert.deepEqual(columns(reading(taxed)), [2, -1, -1]);
});

void test('an amount that already says its way is read whatever stands beside it', async () => {
  // It is the first column less the second on every line.
  const signed = await sheetOf([
    ['التاريخ', 'رقم المستند', 'المبلغ', 'وارد', 'صادر'],
    ['03/08/2031', 'INV-401', 3750, 3750, 0],
    ['17/08/2031', 'INV-409', 7500, 7500, 0],
    ['20/08/2031', 'PAY-77', -5625, 0, 5625],
    ['25/08/2031', 'INV-415', 1875, 1875, 0],
  ]);
  assert.deepEqual(columns(reading(signed)), [2, -1, -1]);
  assert.deepEqual(read(signed).amounts, moved);
  // Boxes and pieces part the lines too, at no rate to the amount.
  const packed = await sheetOf([
    ['التاريخ', 'رقم المستند', 'المبلغ', 'كرتون', 'حبة'],
    ['03/08/2031', 'INV-401', 3750, 12, 0],
    ['17/08/2031', 'INV-409', 7500, 0, 144],
    ['20/08/2031', 'INV-412', 5625, 0, 60],
    ['25/08/2031', 'INV-415', 1875, 30, 0],
  ]);
  assert.deepEqual(columns(reading(packed)), [2, -1, -1]);
  assert.deepEqual(read(packed).amounts, [3750, 7500, 5625, 1875]);
});

void test('charges and payments that nothing proves still part the amount beside them', async () => {
  const file = await sheetOf(
    parted(['Net', 'Charges', 'Payments'], 3.75, false),
  );
  assert.deepEqual(columns(reading(file)), [-1, -1, -1]);
});

void test('a chosen amount is doubted where the two columns beside it say otherwise', async () => {
  const file = await sheetOf(parted(['Amount', 'Debit', 'Credit'], 1, false));
  const mapping = reading(file, {
    mode: 'signed',
    amount: 2,
    debit: -1,
    credit: -1,
  });
  const { warnings } = read(file, mapping);
  assert.match(warnings, /«Debit» و«Credit» يفصلان .*والصفوف 4 قُرئت بعكس/);
  assert.ok(english(warnings));
});

void test('two names that mean more and less are read without a balance', async () => {
  for (const [up, down] of [
    ['زيادة', 'نقص'],
    ['لنا', 'علينا'],
    ['Increase', 'Decrease'],
  ]) {
    const rows = (credit: Cell = 5625): Cell[][] => [
      ['التاريخ', 'رقم المستند', up, down],
      ['03/08/2031', 'INV-401', 3750, ''],
      ['17/08/2031', 'INV-409', 7500, ''],
      ['20/08/2031', 'PAY-77', '', credit],
      ['25/08/2031', 'INV-415', 1875, ''],
    ];
    const file = await sheetOf(rows());
    assert.deepEqual(columns(reading(file)), [-1, 2, 3]);
    assert.deepEqual(read(file).amounts, moved);
    // A line on both of them is neither, and one side alone proves nothing.
    const both = rows();
    both[1][3] = 100;
    assert.deepEqual(columns(reading(await sheetOf(both))), [-1, -1, -1]);
    assert.deepEqual(columns(reading(await sheetOf(rows('')))), [-1, -1, -1]);
  }
});

const daily = (names: [string, string], last = 9000): Cell[][] => [
  ['Date', 'Document No', ...names, 'EOD Balance'],
  ['03/08/2031', 'INV-401', 4000, 0, 4000],
  ['17/08/2031', 'INV-409', 7000, 0, ''],
  ['17/08/2031', 'PAY-77', 0, 5000, 6000],
  ['20/08/2031', 'INV-411', 1000, 0, 7000],
  ['25/08/2031', 'INV-415', 2500, 0, ''],
  ['25/08/2031', 'PAY-80', 0, 500, last],
];

void test('the balance names the two columns it moves by, even printed once a day or from the newest', async () => {
  const amounts = [4000, 7000, -5000, 1000, 2500, -500];
  const file = await sheetOf(daily(['Col A', 'Col B']));
  assert.deepEqual(columns(reading(file)), [-1, 2, 3]);
  assert.deepEqual(read(file).amounts, amounts);
  assert.equal(compared(file), 6);
  // Its figures say which of them raises it, whatever stands first.
  const turned = await sheetOf(
    daily(['Col A', 'Col B']).map(([d, n, a, b, e]) => [d, n, b, a, e]),
  );
  assert.deepEqual(columns(reading(turned)), [-1, 3, 2]);
  const newest = parted(['x', 'وارد', 'صادر']).map((row) =>
    row.toSpliced(2, 1),
  );
  const [head, ...body] = newest;
  const back = await sheetOf([head, ...body.reverse()]);
  assert.deepEqual(columns(reading(back)), [-1, 2, 3]);
  assert.deepEqual(read(back).amounts, moved.toReversed());
});

void test('one step that the two columns do not explain leaves them to the accountant', async () => {
  const file = await sheetOf(daily(['Col A', 'Col B'], 9100));
  assert.deepEqual(columns(reading(file)), [-1, -1, -1]);
  // Not even when every step before the last one is right.
  const long = (last: number): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'Col A', 'Col B', 'الرصيد'],
    ['03/08/2031', 'D-401', 3750, '', 3750],
    ['05/08/2031', 'D-409', 7500, '', 11250],
    ['08/08/2031', 'D-412', '', 5625, 5625],
    ['12/08/2031', 'D-415', 1875, '', 7500],
    ['19/08/2031', 'D-420', 2500, '', last],
  ];
  assert.deepEqual(columns(reading(await sheetOf(long(10000)))), [-1, 2, 3]);
  assert.deepEqual(columns(reading(await sheetOf(long(10100)))), [-1, -1, -1]);
  // Nor do two columns when others explain the balance as well.
  const twice = daily(['Col A', 'Col B']).map((row, i) => [
    ...row,
    i ? row[2] : 'Col C',
  ]);
  assert.deepEqual(columns(reading(await sheetOf(twice))), [-1, -1, -1]);
});

void test('one amount is known from the balance under any name, or with no name', async () => {
  for (const name of ['صافي الحركة', '+/-', '']) {
    const rows: Cell[][] = [
      ['التاريخ', 'رقم المستند', name, 'الرصيد'],
      ...moved.map((amount, i): Cell[] => [
        `${10 + i * 4}/08/2031`,
        `${amount < 0 ? 'PAY' : 'INV'}-40${i}`,
        amount,
        moved.slice(0, i + 1).reduce((sum, each) => sum + each, 0),
      ]),
    ];
    const file = await sheetOf(rows);
    assert.deepEqual(columns(reading(file)), [2, -1, -1], name);
    assert.deepEqual(read(file).amounts, moved);
  }
});

void test('of two columns with the same figures the one with a sign is the amount', async () => {
  const beside = (signed: (amount: number) => Cell): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'المبلغ', 'صافي الحركة'],
    ...moved.map((amount, i): Cell[] => [
      `${10 + i * 4}/08/2031`,
      `DOC-40${i}`,
      Math.abs(amount),
      signed(amount),
    ]),
  ];
  const same = await sheetOf(beside((amount) => amount));
  assert.deepEqual(columns(reading(same)), [3, -1, -1]);
  assert.deepEqual(read(same).amounts, moved);
  // With other figures, which of them is meant is not known.
  const other = await sheetOf(beside((amount) => amount / 1.15));
  assert.deepEqual(columns(reading(other)), [-1, -1, -1]);
  // Without any sign the first is read, and the other is named.
  const plain = await sheetOf(beside((amount) => Math.abs(amount) / 1.25));
  const { amounts, warnings } = read(plain);
  assert.deepEqual(amounts, moved.map(Math.abs));
  assert.match(warnings, /«المبلغ» عمود آخر «صافي الحركة» بأرقام مختلفة/);
  assert.ok(english(warnings));
});

void test('a tax column that explains the second amount leaves no doubt', async () => {
  const rows = (tax: number): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'قيمة البضاعة', 'الضريبة', 'المبلغ'],
    ['03/08/2031', 'INV-401', 1000, 150, 1150],
    ['17/08/2031', 'INV-409', 2000, 300, 2300],
    ['20/08/2031', 'INV-411', 3000, tax, 3450],
  ];
  const { mapping, ...clear } = await sheetOf(rows(450)).then((file) => ({
    mapping: reading(file),
    ...read(file),
  }));
  assert.deepEqual(columns(mapping), [4, -1, -1]);
  assert.doesNotMatch(clear.warnings, /عمود آخر/);
  assert.match(read(await sheetOf(rows(400))).warnings, /عمود آخر «قيمة/);
  // The same figures under a second name are no other amount.
  const [head, ...body] = rows(0);
  const twice = [head, ...body.map((row) => row.with(2, row[4]))];
  assert.doesNotMatch(read(await sheetOf(twice)).warnings, /عمود آخر/);
});

const unsigned = (notes: string[]): Cell[][] => [
  ['التاريخ', 'رقم المستند', 'البيان', 'المبلغ'],
  ...notes.map((note, i): Cell[] => [
    `${10 + i * 4}/08/2031`,
    `DOC-40${i}`,
    note,
    1000 * (i + 1),
  ]),
];

void test('payments printed like the invoices are named, a batch of goods is not', async () => {
  const doubt = /الصفوف 3 قد تكون سدادًا أو إشعارات/;
  for (const note of ['تحويل بنكي', 'دفعة نقدية', 'Bank transfer']) {
    const { warnings } = read(
      await sheetOf(unsigned(['توريد مواد', note, 'توريد أجهزة'])),
    );
    assert.match(warnings, doubt, note);
    assert.ok(english(warnings));
  }
  const goods = ['توريد مواد', 'دفعة ثانية من المواد', 'Receipt of goods'];
  assert.doesNotMatch(read(await sheetOf(unsigned(goods))).warnings, /سدادًا/);
  // The document number says it as well, and a list of payments is no doubt.
  const numbered = unsigned(['a', 'b', 'c']);
  numbered[2][1] = 'PAY-7';
  assert.match(read(await sheetOf(numbered)).warnings, doubt);
  const all = unsigned(['تحويل بنكي', 'سداد نقدي', 'تحويل بنكي']);
  assert.doesNotMatch(read(await sheetOf(all)).warnings, /سدادًا/);
});

void test('a balance that proves every amount leaves no doubt about the payments', async () => {
  const running = unsigned(['توريد', 'تحويل بضاعة', 'توريد', 'توريد']).map(
    (row, i) => [...row, i ? [1000, 3000, 6000, 10000][i - 1] : 'الرصيد'],
  );
  assert.equal(read(await sheetOf(running)).warnings, '');
  // Printed beside the last line alone, it proves none of them.
  running[1][4] = running[2][4] = running[3][4] = '';
  assert.match(read(await sheetOf(running)).warnings, /الصفوف 3 قد تكون سدادًا/);
  // Once a day it proves both lines of the day, and nothing after its end.
  const often = (balances: Cell[]) =>
    sheetOf(
      unsigned(['توريد', 'توريد', 'توريد', 'توريد', 'تحويل بضاعة']).map(
        (row, i) => [...row, ['الرصيد', ...balances][i]],
      ),
    );
  const daily = await often([1000, '', 6000, '', 15000]);
  assert.equal(read(daily).warnings, '');
  const short = await often([1000, 3000, 6000, '', '']);
  assert.match(read(short).warnings, /الصفوف 6 قد تكون سدادًا/);
});

void test('a balance that the amounts do not move is said, what is left of an invoice is not', async () => {
  const rows = (balance: number[]): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'المبلغ', 'الرصيد'],
    ...balance.map((left, i): Cell[] => [
      `${10 + i * 4}/08/2031`,
      `INV-40${i}`,
      1000 * (i + 1),
      left,
    ]),
  ];
  const loose = read(await sheetOf(rows([5000, 5200, 9100, 9900])));
  assert.match(loose.warnings, /«الرصيد» لا يتحرك بمقدار المبالغ المقروءة/);
  assert.ok(english(loose.warnings));
  const left = read(await sheetOf(rows([1000, 1500, 0, 4000])));
  assert.doesNotMatch(left.warnings, /لا يتحرك/);
});

const withheld = (balances: Cell[], name = 'WHT Deducted'): Cell[][] => [
  ['Date', 'Document No', 'Debit', 'Credit', name, 'Balance'],
  ['03/08/2031', 'INV-401', 10000, 0, 0, balances[0]],
  ['17/08/2031', 'PAY-77', 0, 5700, 300, balances[1]],
  ['20/08/2031', 'INV-411', 4500, 0, 0, balances[2]],
  ['25/08/2031', 'PAY-80', 0, 4275, 225, balances[3]],
  ['28/08/2031', 'INV-420', 1800, 0, 0, balances[4]],
];

void test('a third column that moves the balance is named with its rows', async () => {
  const file = await sheetOf(withheld([10000, 4000, 8500, 4000, 5800]));
  const { warnings } = read(file);
  assert.match(warnings, /أيضًا بالعمود «WHT Deducted» في الصفوف 3, 5،/);
  assert.doesNotMatch(warnings, /لا يتحرك/);
  assert.ok(english(warnings));
  // Counted in the payment already, it moves nothing and is no doubt.
  const net = read(await sheetOf(withheld([10000, 4300, 8800, 4525, 6325])));
  assert.equal(net.warnings, '');
  // Nor is it named for a step that it does not explain.
  const wrong = read(await sheetOf(withheld([10000, 4300, 8800, 4525, 6425])));
  assert.match(wrong.warnings, /بجانب الصفوف 6 لا يتحرك/);
  assert.doesNotMatch(wrong.warnings, /أيضًا بالعمود/);
});

void test('a deduction that no balance settles is named, another column is not', async () => {
  const bare = (name: string) =>
    sheetOf(withheld([0, 0, 0, 0, 0], name).map((row) => row.slice(0, 5)));
  const { warnings } = read(await bare('خصم مكتسب'));
  assert.match(warnings, /في العمود «خصم مكتسب» أرقام بجانب الصفوف 3, 5،/);
  assert.ok(english(warnings));
  assert.equal(read(await bare('وزن الشحنة')).warnings, '');
});

// Lines of a statement with one amount column and a running balance.
const running = (
  steps: [note: string, amount: Cell, balance: Cell][],
): Cell[][] => [
  ['التاريخ', 'رقم المستند', 'البيان', 'المبلغ', 'الرصيد'],
  ...steps.map(([note, amount, balance], i): Cell[] => [
    note.startsWith('رصيد') ? '' : `${10 + i * 2}/08/2031`,
    note.startsWith('رصيد') ? '' : `DOC-40${i}`,
    note,
    amount,
    balance,
  ]),
];

void test('payments after one invoice are known from the balance that they lower', async () => {
  const [supply, paid] = ['توريد', 'سداد'];
  for (const [amounts, steps] of [
    [
      [9000, -2000, -3500],
      [
        [supply, 9000, 9000],
        [paid, 2000, 7000],
        [paid, 3500, 3500],
      ],
    ],
    // It may be paid in full, and then begin again.
    [
      [9000, -2000, -7000, 4000, 1500],
      [
        [supply, 9000, 9000],
        [paid, 2000, 7000],
        [paid, 7000, 0],
        [supply, 4000, 4000],
        [supply, 1500, 5500],
      ],
    ],
  ] as [number[], [string, number, number][]][])
    for (const newest of [false, true]) {
      const [head, ...body] = running(steps);
      const file = await sheetOf([head, ...(newest ? body.reverse() : body)]);
      const found = read(file);
      assert.deepEqual(
        newest ? found.amounts.reverse() : found.amounts,
        amounts,
      );
      assert.match(found.warnings, /تنقص الرصيد/);
      assert.equal(compared(file), amounts.length);
    }
});

void test('a payment in advance after a balance of nothing is named', async () => {
  const steps = (last: Cell): [string, Cell, Cell][] => [
    ['توريد', 9000, 9000],
    ['سداد', 9000, 0],
    ['سداد', 1500, last],
  ];
  const doubt = /الصفوف 4 قد تكون سدادًا/;
  assert.match(read(await sheetOf(running(steps(1500)))).warnings, doubt);
  // A sign or a side beside the balance says it, and an invoice is no doubt.
  const signed = read(await sheetOf(running(steps(-1500))));
  assert.deepEqual(signed.amounts, [9000, -9000, -1500]);
  assert.doesNotMatch(signed.warnings, doubt);
  const sided = running(steps('1500 Dr'));
  assert.doesNotMatch(read(await sheetOf(sided)).warnings, doubt);
  const again = running(steps(1500));
  again[3][2] = 'توريد';
  assert.doesNotMatch(read(await sheetOf(again)).warnings, doubt);
});

void test('a balance without a sign that went to the other side proves no payment', async () => {
  // 9,500 less 16,750 is 7,250 owed the other way.
  const crossed: [string, number, number][] = [
    ['توريد', 9500, 9500],
    ['سداد', 16750, 7250],
    ['سداد', 18000, 25250],
    ['سداد', 1750, 27000],
  ];
  const doubt = /قد تكون سدادًا أو إشعارات/;
  assert.match(read(await sheetOf(running(crossed))).warnings, doubt);
  // The opening balance says on which side the first of them began.
  const opened = running([
    ['رصيد افتتاحي', 0, 4500],
    ['توريد', 4250, 8750],
    ['سداد', 10000, 1250],
    ['سداد', 15500, 16750],
    ['سداد', 9500, 26250],
  ]);
  assert.match(read(await sheetOf(opened)).warnings, doubt);
});

void test('a total under the newest line first does not break the proof of the columns', async () => {
  const [head, ...body] = daily(['Col A', 'Col B']);
  const file = await sheetOf([
    head,
    ...body.reverse(),
    ['', 'الإجمالي', 14500, 5500, 9000],
  ]);
  assert.deepEqual(columns(reading(file)), [-1, 2, 3]);
  assert.deepEqual(read(file).amounts, [-500, 2500, 1000, -5000, 7000, 4000]);
});

void test('a deduction stays a doubt where a line before it could not be read', async () => {
  const rows = withheld([10000, 4000, 8500, 4000, 5800]);
  const [head, ...body] = rows;
  const opened = [
    head,
    ['', '', '', '', '', 0].with(1, 'رصيد افتتاحي'),
    ...body.slice(0, 1),
    ['', 'صفحة أخرى 7', '', '', '', ''],
    ...body.slice(1),
  ];
  assert.match(read(await sheetOf(opened)).warnings, /WHT Deducted/);
});

void test('a balance that falls by every amount but the oldest is said', async () => {
  const doubt = /ينقص بمبالغ الصفوف 3, 4 وهي مكتوبة موجبة، .* هل الصف 2 يزيده/;
  const steps = (balances: number[]): [string, number, number][] =>
    [9000, 2000, 3500].map((amount, i) => ['أ', amount, balances[i]]);
  const said = async (balances: number[]) => {
    const file = await sheetOf(running(steps(balances)));
    // One step proves no column to be the balance and not the amount.
    const mapping = reading(file);
    assert.deepEqual(columns(mapping), [3, -1, -1]);
    return read(file, mapping).warnings;
  };
  const falling = await said([12000, 10000, 6500]);
  assert.match(falling, doubt);
  assert.ok(english(falling));
  // Through nothing to the other side as well, but not when it rises.
  assert.match(await said([4000, 2000, -1500]), doubt);
  assert.equal(await said([12000, 14000, 17500]), '');
  assert.equal(await said([-12000, -10000, -6500]), '');
  // The opening balance above them vouches for the oldest one.
  const opened = running([
    ['رصيد افتتاحي', '', 21000],
    ...steps([12000, 10000, 6500]),
  ]);
  assert.doesNotMatch(read(await sheetOf(opened)).warnings, /ينقص بمبالغ/);
});

void test('an opening balance vouches for the first line, and one between the pages for none', async () => {
  const steps: [string, Cell, Cell][] = [
    ['توريد', 1000, 1500],
    ['تحويل بضاعة', 2000, 3500],
    ['توريد', 3000, 6500],
    ['توريد', 4000, 10500],
    ['توريد', 2500, 13000],
  ];
  const opened = running([['رصيد افتتاحي', 0, 500], ...steps]);
  assert.equal(read(await sheetOf(opened)).warnings, '');
  // The first amount does not follow from it.
  const wrong = running([['رصيد افتتاحي', 0, 800], ...steps]);
  assert.match(read(await sheetOf(wrong)).warnings, /الصفوف 4 قد تكون سدادًا/);
  const paged = running([
    ...steps.slice(0, 3),
    ['رصيد سابق', 0, 6500],
    ...steps.slice(3),
  ]);
  const { warnings, aside } = read(await sheetOf(paged));
  assert.deepEqual([warnings, aside], ['', [5]]);
});

void test('a column that holds only a reversal is a side as well', async () => {
  const file = await sheetOf([
    ['التاريخ', 'رقم المستند', 'مبيعات', 'مرتجع وسداد', 'المبلغ'],
    ['03/08/2031', 'INV-401', 3750, 0, 1000],
    ['17/08/2031', 'INV-409', 7500, 0, 2000],
    ['20/08/2031', 'PAY-77', 0, -5625, 1500],
    ['25/08/2031', 'INV-415', 1875, 0, 500],
  ]);
  assert.deepEqual(columns(reading(file)), [-1, -1, -1]);
});

void test('a file that is stopped for one reason is not refused for another', async () => {
  // What is left of each document is no running balance: the file stops there.
  const file = await sheetOf(
    running([
      ['توريد', 9500, 9500],
      ['سداد', 3500, 6000],
      ['توريد', 1000, 7000],
      ['سداد', 500, 6500],
    ]).map((row, i) => (i ? row : row.with(3, 'المتبقي'))),
  );
  const mapping = reading(file, { amount: 3 });
  assert.deepEqual(read(file, mapping).errors, [0]);
  assert.equal(compared(file, mapping), 4);
});

void test('a longer name of a total is set aside when the balance stands still', async () => {
  const lines: [string, number, number][] = [
    ['توريد', 1500, 1500],
    ['دفعة', 500, 1000],
    ['توريد', 800, 1800],
    ['سداد', 300, 1500],
  ];
  const under = async (
    words: string,
    number: string,
    sum: number,
    at: number,
  ) => {
    const file = await sheetOf([
      ...running(lines),
      ['', number, words, sum, at],
    ]);
    assert.equal(compared(file), 4);
    return read(file);
  };
  for (const words of ['إجمالي الحركات', 'الإجمالي (شامل الافتتاحي)']) {
    const total = await under(words, '', 3100, 1500);
    assert.deepEqual([total.aside, total.errors], [[6], []]);
    assert.doesNotMatch(total.warnings, /المجموع المكتوب/);
    const off = await under(words, '', 3400, 1500);
    assert.deepEqual([off.aside, off.errors], [[6], []]);
    assert.match(off.warnings, /المجموع المكتوب في الصف 6 لا يساوي/);
  }
  // It moves the balance, or has a number of its own: the accountant is asked.
  assert.deepEqual((await under('إجمالي الحركات', '', 300, 1800)).errors, [6]);
  assert.deepEqual(
    (await under('إجمالي فاتورة', 'D-9', 300, 1500)).errors,
    [6],
  );
});

void test('one break in a short statement is said, but not among like amounts', async () => {
  const said = async (steps: [string, number, number][]) =>
    read(await sheetOf(running(steps))).warnings;
  const doubt = /بجانب الصفوف 4 لا يتحرك بمقدار مبلغها/;
  assert.match(
    await said([
      ['توريد', 2500, 2500],
      ['سداد', -1000, 1500],
      ['توريد', 1200, 2715],
      ['سداد', -700, 2015],
    ]),
    doubt,
  );
  assert.doesNotMatch(
    await said([
      ['إيجار', 1000, 1000],
      ['إيجار', 1000, 0],
      ['إيجار', 1000, 0],
      ['إيجار', 1000, 1000],
    ]),
    doubt,
  );
});

void test('a line read as nothing beside a figure that was not read is named', async () => {
  const unread =
    /الصفوف 4, 6 قُرئ مبلغها صفرًا، وبجانبها أرقام في العمود «مرتجع وسداد» لم تُقرأ/;
  // A correction below nothing, and a name that nobody here knows.
  const rows = (name: string, beside: (row: number) => Cell): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'البيان', 'مبيعات', name],
    ['05/05/2031', 'INV-1', 'توريد', 17500, beside(2)],
    ['08/05/2031', 'INV-2', 'توريد', -1750, beside(3)],
    ['11/05/2031', 'R-3', 'حركة', 0, beside(4)],
    ['14/05/2031', 'INV-4', 'توريد', 8250, beside(5)],
    ['21/05/2031', 'R-5', 'حركة', 0, beside(6)],
  ];
  // The accountant, or the engine, took the sales alone.
  const told = async (name: string, beside: (row: number) => Cell) => {
    const file = await sheetOf(rows(name, beside));
    const mapping = reading(file, { mode: 'signed', amount: 3 });
    return read(file, mapping).warnings;
  };
  const paid = (row: number) => ([4, 6].includes(row) ? 3000 : 0);
  const named = await told('مرتجع وسداد', paid);
  assert.match(named, unread);
  assert.doesNotMatch(
    localizeEngineText(named, 'en').replace(/“[^”]*”/g, ''),
    /[\u0600-\u06ff]/,
  );
  assert.match(await told('Paid', paid), /في العمود «Paid» لم تُقرأ/);
  // A code beside every line, a part of the document, or nothing at all.
  for (const [name, beside] of [
    ['الفرع', () => 12],
    ['ضريبة', paid],
    ['مرتجع وسداد', () => 0],
  ] as const)
    assert.doesNotMatch(await told(name, beside), /قُرئ مبلغها صفرًا/);
});
