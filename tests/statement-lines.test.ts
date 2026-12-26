import test from 'node:test';
import assert from 'node:assert/strict';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import { figure } from '../lib/reconciliation/balance-column.ts';
import { sameTable } from '../lib/reconciliation/header-abbreviations.ts';
import {
  columns,
  compared,
  read,
  reading,
  sheetOf,
  type Cell,
} from './helpers/statement-file.ts';

// Everything here is invented: no company, supplier or amount is real.
const HEAD = ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'];
const lines: Cell[][] = [
  ['13/08/2031', 'INV-401', 'توريد', 4000, '', 4000],
  ['17/08/2031', 'PAY-77', 'سداد', '', 1500, 2500],
  ['20/08/2031', 'INV-409', 'توريد', 2500, '', 5000],
  ['25/08/2031', 'INV-415', 'توريد', 1000, '', 6000],
];
const amounts = [4000, -1500, 2500, 1000];
const plain = (text: string) =>
  localizeEngineText(text, 'en').replace(/["«][^"»]*["»]/g, '');

void test('a heading printed again in other words does not drop the lines above it', async () => {
  const again = ['تاريخ الحركة', 'المستند', 'الشرح', 'مدين', 'دائن', 'الرصيد'];
  const file = await sheetOf([
    ['كشف حساب', '', '', '', '', ''],
    HEAD,
    ...lines.slice(0, 2),
    again,
    ...lines.slice(2),
  ]);
  const mapping = reading(file);
  assert.equal(mapping.header, 1);
  assert.deepEqual(read(file, mapping).amounts, amounts);
  assert.deepEqual(read(file, mapping).errors, []);
  assert.equal(compared(file, mapping), 4);
});

void test('nor does a heading printed again in words better known than the first', async () => {
  const under = (first: Cell[]) =>
    sheetOf([first, ...lines.slice(0, 2), HEAD, ...lines.slice(2)]);
  const file = await under([
    'تاريخ الحركة',
    'م',
    'الشرح',
    'زيادة',
    'نقص',
    'الرصيد',
  ]);
  assert.equal(reading(file).header, 0);
  assert.deepEqual(read(file).amounts, amounts);
  assert.equal(compared(file), 4);
  // Words that say too little are asked about, and no line is dropped.
  const unknown = ['Day', 'Doc', 'Details', 'In', 'Out', 'Balance'];
  assert.equal(reading(await under(unknown)).header, 0);
});

void test('only lines of the same table hold two headings together', () => {
  const row = (day: number, column = 0) =>
    ['', '', ''].with(column, `1${day}/08/2031`).with(2, '100.00');
  const [first, second] = [
    ['Date', 'No', 'Amount'],
    ['Day', 'Ref', 'Value'],
  ];
  assert.ok(sameTable([first, row(1), second, row(2)], 0, 2));
  // The day stands in another column, no line stands between them, or the
  // second is wider than the first.
  assert.ok(!sameTable([first, row(1, 1), second, row(2)], 0, 2));
  assert.ok(!sameTable([first, second, row(2)], 0, 1));
  assert.ok(!sameTable([['Date', '', 'Amount'], row(1), second, row(2)], 0, 2));
});

void test('lines with a day and an amount above the chosen heading are said', async () => {
  const file = await sheetOf([
    HEAD,
    ...lines.slice(0, 2),
    HEAD,
    ...lines.slice(2),
  ]);
  const mapping = reading(file);
  assert.equal(mapping.header, 0);
  assert.doesNotMatch(read(file, mapping).warnings, /فوق صف العناوين/);
  const { warnings } = read(file, { ...mapping, header: 3 });
  assert.match(warnings, /الصفوف 2, 3 فوق صف العناوين ولها تاريخ ومبلغ/);
  assert.doesNotMatch(plain(warnings), /\p{Script=Arabic}/u);
});

const withLine = async (
  line: Cell[] | Cell[][],
  at: 'inside' | 'under' = 'inside',
) => {
  const added = (Array.isArray(line[0]) ? line : [line]) as Cell[][];
  const file = await sheetOf(
    at === 'inside'
      ? [HEAD, ...lines.slice(0, 2), ...added, ...lines.slice(2)]
      : [HEAD, ...lines, ...added],
  );
  const found = read(file);
  assert.deepEqual(found.amounts, amounts);
  return found;
};

void test('a remark that calls itself one is set aside with its words', async () => {
  for (const words of [
    'ملاحظة: يرجى المطابقة قبل نهاية الشهر',
    'مرفق طيه الفواتير الأصلية',
    'Note: pending',
  ]) {
    const { errors, aside, reasons } = await withLine([
      '',
      '',
      words,
      '',
      '',
      '',
    ]);
    assert.deepEqual([errors, aside], [[], [4]], words);
    assert.ok(reasons.includes(`«${words}»`));
    assert.doesNotMatch(plain(reasons), /\p{Script=Arabic}/u);
  }
  // Any figure, day or number of its own makes it a line to ask about.
  for (const line of [
    ['', '', 'ملاحظة: فرق', 100, '', ''],
    ['', 'INV-9', 'ملاحظة: فرق', '', '', ''],
  ])
    assert.deepEqual((await withLine(line)).errors, [4]);
  const real = await sheetOf([
    HEAD,
    ['13/08/2031', 'INV-401', 'ملاحظة: رسوم شحن', 4000, '', 4000],
    ...lines.slice(1),
  ]);
  assert.deepEqual(read(real).amounts, amounts);
});

void test('nothing moved beside a balance that stands still, written as zeros or not', async () => {
  for (const zero of ['', '0.00', 0]) {
    const { errors, aside } = await withLine([
      '',
      '',
      'رصيد منقول من الصفحة السابقة',
      zero,
      zero,
      2500,
    ]);
    assert.deepEqual([errors, aside], [[], [4]], String(zero));
  }
  // A digit in other clothes is no zero.
  const odd = await withLine(['', '', 'رصيد منقول', '①.00', '', 2500]);
  assert.deepEqual(odd.errors, [4]);
});

void test('the ages of what is owed are set aside when they add up to the balance', async () => {
  const ages = [
    ['0-30 يوم', '31-60 يوم', 'أكثر من 90 يوم', '', '', ''],
    [3500, 2500, 0, '', '', ''],
  ];
  const listed = [
    ['', '', '0-30 days', 3500, '', ''],
    ['', '', '31-60 days', 2500, '', ''],
  ];
  const text =
    'أعمار الديون: 0-30 يوم: 3,500.00 | 31-60 يوم: 2,500.00 | أكثر من 90 يوم: 0.00';
  for (const [name, form, aside] of [
    ['a line of ages', ages, [6, 7]],
    ['one to a line', listed, [6, 7]],
    ['one text', [[text, '', '', '', '', '']], [6]],
  ] as [string, Cell[][], number[]][]) {
    const right = await withLine(form, 'under');
    assert.deepEqual([right.errors, right.aside], [[], aside], name);
    assert.match(right.reasons, /أعمار المستحق مثبتة حسابيًا/);
    assert.doesNotMatch(plain(right.reasons), /\p{Script=Arabic}/u);
    // One figure that does not add up, and they are asked about.
    const wrong = form.map((row) =>
      row.map((cell) =>
        cell === 3500
          ? 3600
          : typeof cell === 'string'
            ? cell.replace('3,500.00', '3,600.00')
            : cell,
      ),
    );
    assert.ok((await withLine(wrong, 'under')).errors.length, name);
  }
});

void test('movements that speak of ages stay movements', async () => {
  const file = await sheetOf([
    HEAD,
    ['13/08/2031', 'S-1', 'تسوية 0-30 يوم', 4000, '', 4000],
    ['17/08/2031', 'S-2', 'تسوية 31-60 يوم', '', 1500, 2500],
    ['20/08/2031', 'S-3', 'أكثر من 90 يوم', 2500, '', 5000],
  ]);
  assert.deepEqual(read(file).amounts, amounts.slice(0, 3));
});

void test('a total may be named where the document number stands', async () => {
  for (const name of ['المجموع', 'إجمالي الحركات']) {
    const { errors, aside, warnings } = await withLine(
      ['', name, '', 7500, 1500, 6000],
      'under',
    );
    assert.deepEqual([errors, aside, warnings], [[], [6], ''], name);
  }
  // A number of its own beside those words is a document.
  const own = await withLine(['', 'إجمالي 77', '', 7500, 1500, 6000], 'under');
  assert.deepEqual(own.errors, [6]);
});

void test('a printed total that the lines do not add up to is said', async () => {
  const under = (...totals: Cell[][]) =>
    withLine(
      totals.map((row) => ['', '', ...row]),
      'under',
    ).then(({ warnings }) => warnings);
  const wrong = await under(['المجموع', 7600, 1500, 6000]);
  assert.match(wrong, /المجموع المكتوب في الصف 6 .* في العمود «مدين»/);
  assert.doesNotMatch(plain(wrong), /\p{Script=Arabic}/u);
  assert.match(await under(['المجموع', 7500, 1400, 6000]), /العمود «دائن»/);
  for (const right of [
    // The closing balance is counted in, or only the last lines are.
    ['المجموع', 7500, 7500, ''],
    ['مجموع الشهر', 3500, 1500, 6000],
    ['المجموع', 7500, '', 6000],
  ])
    assert.equal(await under(right), '', right.join());
  // One of two totals is enough.
  assert.equal(
    await under(['الإجمالي', 7500, 1500, ''], ['إجمالي الفواتير', 9999, '', '']),
    '',
  );
});

void test('a total may count the opening balance in, and a computed one what sums leave behind', async () => {
  const rows = (total: Cell): Cell[][] => [
    HEAD,
    ['10/08/2031', '', 'رصيد افتتاحي', 7500, '', 7500],
    ['13/08/2031', 'INV-401', 'توريد', 1000, '', 8500],
    ['17/08/2031', 'PAY-77', 'سداد', '', 750, 7750],
    ['20/08/2031', 'INV-409', 'توريد', 1000, '', 8750],
    ['', '', 'المجموع', total, 750, 8750],
  ];
  const warned = async (total: Cell) =>
    /المجموع المكتوب/.test(read(await sheetOf(rows(total))).warnings);
  assert.equal(await warned(9500), false);
  assert.equal(await warned('9499.9999999998'), false);
  assert.equal(await warned(2000), false);
  assert.equal(await warned(9500.05), true);
});

void test('a figure keeps its size whatever a sum left behind it', () => {
  for (const [text, size] of [
    ['2471350.0999999999', 247135010],
    ['8412.994', 841299],
    ['0.12345', 12],
    ['1.234', 123400],
    ['1,234.50', 123450],
    ['1.234,50', 123450],
    ['(77.5)', -7750],
  ] as const)
    assert.equal(figure(text), size, text);
});

void test('an opening balance may carry its rate and its foreign amount, not a bare figure in the remarks', async () => {
  const rows = (name: string, zero: Cell): Cell[][] => [
    ['التاريخ', 'رقم المستند', 'البيان', name, 'مدين', 'دائن', 'الرصيد'],
    ['10/08/2031', '', 'رصيد افتتاحي', '2,000.00', zero, zero, 7500],
    ['13/08/2031', 'INV-401', 'توريد', 400, 1500, '', 9000],
    ['17/08/2031', 'PAY-77', 'سداد', 200, '', 750, 8250],
    ['20/08/2031', 'INV-409', 'توريد', 1000, 3750, '', 12000],
  ];
  const foreign = read(await sheetOf(rows('المبلغ (USD)', '0.00')));
  assert.deepEqual(foreign.amounts, [1500, -750, 3750]);
  assert.deepEqual([foreign.errors, foreign.aside], [[], [2]]);
  assert.deepEqual(read(await sheetOf(rows('ملاحظات', ''))).errors, [2]);
});

void test('a number beside a kind is the number of the document', async () => {
  const rows = (numbers: Cell[]): Cell[][] => [
    ['Date', 'Type', 'Number', 'Debit', 'Credit', 'Balance'],
    ...lines.map((row, i) => [
      row[0],
      i === 1 ? 'Payment' : 'Invoice',
      numbers[i],
      ...row.slice(3),
    ]),
  ];
  const file = await sheetOf(rows([7012, 881, 7019, 7044]));
  assert.equal(reading(file).reference, 2);
  assert.deepEqual(columns(reading(file)), [-1, 3, 4]);
  // Lines counted one by one are no documents.
  assert.equal(reading(await sheetOf(rows([1, 2, 3, 4]))).reference, -1);
});

void test('the heading of the ages goes with them, and a note beside zeros is asked about', async () => {
  const under = (...rows: Cell[][]) => withLine(rows, 'under');
  const { aside, errors } = await under(
    ['الفئة', 'العمر', 'المبلغ', '', '', ''],
    ['', '0-30 يوم', '', 3500, '', ''],
    ['', '31-60 يوم', '', 2500, '', ''],
  );
  assert.deepEqual([errors, aside], [[], [6, 7, 8]]);
  // Without a balance beside them, amounts of zero say nothing.
  const note = await under(['', '', 'ملاحظة: يرجى المطابقة', 0, 0, '']);
  assert.deepEqual(note.errors, [6]);
});
