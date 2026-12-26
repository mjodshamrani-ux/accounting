import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { selectImportMapping } from '../lib/reconciliation/import-selection.ts';
import { suggestFormats } from '../lib/reconciliation/format-inference.ts';
import { inferStatementDirection } from '../lib/reconciliation/statement-direction.ts';
import { openReadings } from '../lib/reconciliation/confirmed-readings.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import {
  templateOf,
  templatePatch,
} from '../lib/reconciliation/mapping-template.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type { Mapping, SourceFile } from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, supplier or amount is real.
const scope = {
  ...demoScope,
  confirmed: true,
  coverageConfirmed: true,
  currency: 'SAR',
  decimals: 2,
  cutoff: '2031-12-31',
  periodStart: '',
};
type Cell = string | number;
async function sheetOf(
  rows: Cell[][],
  merges: string[] = [],
  name = 'x.xlsx',
): Promise<SourceFile> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Statement');
  for (const row of rows) sheet.addRow(row);
  for (const merge of merges) sheet.mergeCells(merge);
  const out = new Uint8Array(await book.xlsx.writeBuffer());
  return readFile(name, out.buffer.slice(out.byteOffset) as ArrayBuffer);
}
function reading(file: SourceFile, patch: Partial<Mapping> = {}): Mapping {
  const { mapping } = selectImportMapping(file, 'supplier');
  const own = {
    ...mapping,
    ...suggestFormats(file, mapping, 2).patch,
    ...patch,
  };
  const proof = inferStatementDirection(file, own, 2);
  return proof
    ? { ...own, multiplier: proof.multiplier, directionEvidence: proof }
    : own;
}
const read = (file: SourceFile, mapping: Mapping) => {
  const { transactions, errors, warnings, excluded } = normalizeSource(
    file,
    mapping,
    scope,
    'supplier',
  );
  return {
    amounts: transactions.map((t) => [t.row, t.date.slice(8), t.amountMinor]),
    errors: errors.map(({ row }) => row),
    warnings,
    excluded,
  };
};
/** The whole comparison, so that the independent check reads the file too. */
const compared = (file: SourceFile, mapping: Mapping) => {
  let sources = 0;
  assert.doesNotThrow(() => {
    const { supplier } = reconcileSupplierStatement({
      files: [file, file],
      mappings: [mapping, mapping],
      scope,
    }).result;
    sources = supplier.transactions.length;
  });
  return sources;
};
const columns = (m: Mapping) => [m.amount, m.debit, m.credit];

const charges = (blank: Cell): Cell[][] => [
  ['Date', 'Document No', 'Amount', 'Payments', 'Balance'],
  ['01/08/2031', 'Opening Balance', blank, blank, 2000],
  ['03/08/2031', 'INV-401', 1500, blank, 3500],
  ['09/08/2031', 'PAY-77', blank, 2000, 1500],
  ['14/08/2031', 'CR-12', -250, blank, 1250],
  ['20/08/2031', 'INV-409', 900.5, blank, 2150.5],
];
const movements = [
  [3, '03', 150000],
  [4, '09', -200000],
  [5, '14', -25000],
  [6, '20', 90050],
];

void test('what was charged and what was paid are read together, with 0.00 or nothing in the unused cell', async () => {
  for (const blank of ['', 0, '0.00']) {
    const file = await sheetOf(charges(blank));
    const mapping = reading(file);
    assert.deepEqual(columns(mapping), [-1, 2, 3], String(blank));
    assert.equal(mapping.mode, 'split');
    assert.deepEqual(read(file, mapping).amounts, movements, String(blank));
    assert.deepEqual(read(file, mapping).errors, []);
    assert.equal(compared(file, mapping), movements.length);
  }
});

void test('charges raise what is owed and payments lower it, without asking', async () => {
  const file = await sheetOf(charges(0));
  const { directionEvidence } = reading(file);
  assert.equal(directionEvidence?.multiplier, 1);
  assert.equal(directionEvidence?.balanceColumn, 4);
  assert.match(
    directionEvidence!.reason,
    /«Amount» يزيد الرصيد.*«Payments» ينقصه/,
  );
  // The same table under debit and credit headings says neither.
  const sides = await sheetOf(
    charges('').map((row, i) =>
      i ? row : ['Date', 'Document No', 'Debit', 'Credit', 'Balance'],
    ),
  );
  assert.equal(reading(sides).directionEvidence, undefined);
});

void test('a statement printed from the newest line is proven the same way', async () => {
  const [heading, ...body] = charges(0);
  const file = await sheetOf([heading, ...body.reverse()]);
  const mapping = reading(file);
  assert.deepEqual(columns(mapping), [-1, 2, 3]);
  // The proof says which column raises what is owed: nothing is asked.
  assert.equal(mapping.directionEvidence?.multiplier, 1);
  assert.equal(mapping.directionEvidence?.balanceColumn, 4);
  assert.deepEqual(
    read(file, mapping).amounts.map(([, , amount]) => amount),
    [90050, -25000, -200000, 150000],
  );
});

void test('payments that the balance does not prove are asked about, never read as nothing', async () => {
  const wrong = charges(0);
  wrong[3][4] = 5500;
  const none = charges(0).map((row) => row.slice(0, 4));
  const two = charges(0).map((row, i) => [...row, i ? row[3] : 'Paid']);
  for (const rows of [wrong, none, two])
    assert.deepEqual(columns(reading(await sheetOf(rows))), [-1, -1, -1]);
  // With no payment at all, the amount column holds every movement.
  const unpaid = charges(0).filter((_, i) => i !== 3);
  unpaid.forEach((row, i) => i > 2 && (row[4] = Number(row[4]) + 2000));
  assert.deepEqual(columns(reading(await sheetOf(unpaid))), [2, -1, -1]);
});

const sided = (credits: Cell[], balances: number[]): Cell[][] => [
  ['Date', 'Document No', 'Debit', 'Credit', 'Balance'],
  ['01/08/2031', 'INV-1', 1000, '', balances[0]],
  ['05/08/2031', 'INV-2', 500, '', balances[1]],
  ['09/08/2031', 'PAY-3', '', credits[0], balances[2]],
  ['22/08/2031', 'INV-4', 200, '', balances[3]],
];
void test('charges and payments are proven when each day is printed once', async () => {
  const rows = charges('');
  rows[3][0] = '';
  rows.push(['', 'الإجمالي', 2150.5, 2000, 2150.5]);
  const file = await sheetOf(rows);
  const mapping = reading(file);
  assert.deepEqual(columns(mapping), [-1, 2, 3]);
  const { datesAbove } = openReadings(file, mapping, 2);
  assert.deepEqual(datesAbove, [4]);
  const confirmed = reading(file, { confirmed: { datesAbove } });
  const { amounts, errors } = read(file, confirmed);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    amounts.map(([, day, amount]) => [day, amount]),
    [
      ['03', 150000],
      ['03', -200000],
      ['14', -25000],
      ['20', 90050],
    ],
  );
  assert.equal(compared(file, confirmed), 4);
});
void test('the words of a total may stand under the document number', async () => {
  const total = (words: string, debit = 700) =>
    sheetOf([
      ['Date', 'Document No', 'Debit', 'Credit'],
      ['15/01/2031', 'INV-1', 400, ''],
      ['19/01/2031', 'INV-2', 300, ''],
      ['21/01/2031', 'PAY-2', '', 100],
      ['', words, debit, 100],
    ]);
  const asked = async (words: string, debit?: number) => {
    const file = await total(words, debit);
    return read(file, reading(file)).errors;
  };
  for (const words of ['Total for January', 'مجموع حركات يناير'])
    assert.deepEqual(await asked(words), [], words);
  // The sum decides, and a number there may be a document's own.
  assert.deepEqual(await asked('Total for January', 701), [5]);
  assert.deepEqual(await asked('Total-881'), [5]);
  assert.deepEqual(await asked('North branch'), [5]);
});
void test('a payment outside the proven lines, or one proven line alone, proves nothing', async () => {
  const names = charges(0)[0];
  // The payment stands on the first line, where no balance was printed before it.
  const first: Cell[][] = [
    names,
    ['01/08/2031', 'PAY-1', 0, 500, 1000],
    ['14/08/2031', 'INV-2', 1500, 0, 2500],
    ['20/08/2031', 'INV-3', 900, 0, 3400],
  ];
  const short: Cell[][] = [
    names,
    ['14/08/2031', 'INV-2', 1500, 0, 1500],
    ['20/08/2031', 'PAY-3', 0, 500, 1000],
  ];
  for (const rows of [first, short])
    assert.deepEqual(columns(reading(await sheetOf(rows))), [-1, -1, -1]);
});
void test('a negative figure in the credit column goes the way the balance goes', async () => {
  // Some programs print every credit negative; others print a returned payment so.
  for (const [balances, amount] of [
    [[1000, 1500, 1100, 1300], -40000],
    [[1000, 1500, 1900, 2100], 40000],
  ] as const) {
    const file = await sheetOf(sided([-400], [...balances]));
    const mapping = reading(file);
    const { amounts, errors } = read(file, mapping);
    assert.deepEqual(errors, []);
    assert.equal(amounts[2][2], amount);
    assert.equal(compared(file, mapping), 4);
  }
});
void test('a balance that counts both ways settles no negative figure', async () => {
  const rows = sided([300], [1000, 1500, 1800, 2000]);
  rows.push(['24/08/2031', 'ADJ-5', '', -400, 2400]);
  const file = await sheetOf(rows);
  assert.deepEqual(read(file, reading(file)).errors, [6]);
});
void test('one negative figure among positive ones that the balance contradicts is asked about', async () => {
  // -400 raised the balance as a charge does, though the other charges are positive.
  const rows = sided([''], [1000, 1500, 1900, 2100]);
  rows[3] = ['09/08/2031', 'ADJ-3', -400, '', 1900];
  const file = await sheetOf(rows);
  assert.deepEqual(read(file, reading(file)).errors, [4]);
});
void test('a negative figure that the balance does not follow stays with the accountant', async () => {
  for (const balances of [
    [1000, 1500, 1200, 1400],
    [1000, 1700, 1300, 1500],
  ]) {
    const file = await sheetOf(sided([-400], balances));
    assert.deepEqual(read(file, reading(file)).errors, [4]);
  }
  const bare = sided([-400], [0, 0, 0, 0]).map((row) => row.slice(0, 4));
  const file = await sheetOf(bare);
  assert.deepEqual(read(file, reading(file)).errors, [4]);
});

const twoRows: Cell[][] = [
  ['التاريخ', 'رقم المستند', 'البيان', 'المبلغ', '', 'الرصيد', ''],
  ['', '', '', 'دائن', 'مدين', 'مدين', 'دائن'],
  ['01/04/2031', '', 'رصيد أول المدة', '', '', '', 4000],
  ['03/04/2031', 'BILL-801', 'فاتورة', 2400, '', '', 6400],
  ['08/04/2031', 'PAY-310', 'سداد', '', 1500, '', 4900],
  ['14/04/2031', 'BILL-819', 'فاتورة', 3100, '', '', 8000],
];
const over = ['A1:A2', 'B1:B2', 'C1:C2', 'D1:E1', 'F1:G1'];
void test('a heading merged over two rows names debit and credit, and the balance beside them is not taken for them', async () => {
  const file = await sheetOf(twoRows, over);
  const mapping = reading(file);
  assert.deepEqual(
    [mapping.header, mapping.date, mapping.reference, ...columns(mapping)],
    [1, 0, 1, -1, 4, 3],
  );
  const { amounts, errors, excluded } = read(file, mapping);
  assert.deepEqual(errors, []);
  assert.deepEqual(amounts, [
    [4, '03', -240000],
    [5, '08', 150000],
    [6, '14', -310000],
  ]);
  assert.match(excluded.find(({ row }) => row === 3)!.reason, /رصيد افتتاحي/);
  assert.equal(compared(file, mapping), 3);
  // Two groups that could each hold the movement: neither is chosen.
  const rival = twoRows.map((row) => [...row]);
  rival[0][5] = 'القيمة';
  const asked = reading(await sheetOf(rival, over));
  assert.deepEqual(columns(asked), [-1, -1, -1]);
});

void test('«المستند» alone names the document only over numbers of its own', async () => {
  const rows = (values: Cell[], heading = 'المستند'): Cell[][] => [
    ['التاريخ', heading, 'مدين', 'دائن'],
    ...values.map((value, i) => [`0${i + 1}/05/2031`, value, 100 + i, '']),
  ];
  const reference = async (values: Cell[], heading?: string) =>
    reading(await sheetOf(rows(values, heading))).reference;
  assert.equal(await reference(['S-101', 'S-112', 'R-201', 'C-015']), 1);
  for (const values of [
    ['فاتورة', 'فاتورة', 'سداد', 'فاتورة'],
    ['نوع 1', 'نوع 1', 'نوع 1', 'نوع 1'],
    ['1,250.00', '980.50', '300.00', '75.25'],
  ])
    assert.equal(await reference(values), -1, values[0]);
});

void test('kinds that never repeat, and a column beside another number, are no document number', async () => {
  const reference = async (rows: Cell[][]) =>
    reading(await sheetOf(rows)).reference;
  const kindsOnly = ['فاتورة', 'سداد', 'إشعار', 'مرتجع'].map(
    (kind, i): Cell[] => [`1${i + 3}/05/2031`, kind, 100 + i, ''],
  );
  assert.equal(
    await reference([['التاريخ', 'المستند', 'مدين', 'دائن'], ...kindsOnly]),
    -1,
  );
  const rival = ['S-101', 'S-112', 'R-201', 'C-015'].map((code, i): Cell[] => [
    `1${i + 3}/05/2031`,
    code,
    `PO-${900 + i}`,
    100 + i,
    '',
  ]);
  assert.equal(
    await reference([
      ['التاريخ', 'المستند', 'رقم أمر الشراء', 'مدين', 'دائن'],
      ...rival,
    ]),
    -1,
  );
});
void test('two tables beside each other are never read as one', async () => {
  const rows: Cell[][] = [
    ['التاريخ', 'المستند', 'مدين', 'دائن', '', 'التاريخ', 'المرجع', 'الرصيد'],
    ['01/11/2031', 'S-101', 2000, '', '', '03/11/2031', 'B-501', 2000],
    ['08/11/2031', 'R-201', '', 1500, '', '09/11/2031', 'P-301', 500],
  ];
  const beside = reading(await sheetOf(rows));
  assert.deepEqual(
    [beside.date, beside.reference, ...columns(beside)],
    [-1, -1, -1, -1, -1],
  );
});
void test('once one of two tables is chosen the other is named, and columns of both are refused', async () => {
  const rows: Cell[][] = [
    [
      'تاريخ الفاتورة',
      'رقم الفاتورة',
      'قيمة الفاتورة',
      '',
      'تاريخ السداد',
      'رقم السند',
      'قيمة السداد',
    ],
    ['14/01/2031', 'INV-01', 2500, '', '16/01/2031', 'REC-01', 1500],
    ['19/01/2031', 'INV-02', 1800, '', '21/01/2031', 'REC-02', 1000],
  ];
  const file = await sheetOf(rows);
  const open = reading(file);
  assert.deepEqual(
    [open.date, open.reference, ...columns(open)],
    [-1, -1, -1, -1, -1],
  );
  const left = {
    ...open,
    date: 0,
    reference: 1,
    amount: 2,
    mode: 'signed',
    dateFormat: 'dmy',
  } as const;
  const one = read(file, left);
  assert.deepEqual(one.errors, []);
  assert.ok(
    one.warnings.some((text) =>
      text.includes('جدولان متجاوران، وقُرئ الجدول المختار وحده'),
    ),
  );
  assert.deepEqual(read(file, { ...left, amount: 6 }).errors, [0]);
  // A due date after an empty column belongs to the same table.
  const due = rows.map((row, i) => [
    ...row.slice(0, 4),
    i ? '20/02/2031' : 'تاريخ الاستحقاق',
    'x',
    'y',
  ]);
  assert.equal(reading(await sheetOf(due)).date, 0);
});

const branches = (name: string, next = 5700): Cell[][] => [
  ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'],
  ['02/09/2031', 'INV-1', 'فاتورة', 3300, '', 3300],
  [name, '', '', '', '', ''],
  ['18/09/2031', 'INV-2', 'فاتورة', 2400, '', next],
];
void test('a branch heading is set aside only where the balance goes on across it', async () => {
  const errors = async (rows: Cell[][]) => {
    const file = await sheetOf(rows);
    return read(file, reading(file)).errors;
  };
  assert.deepEqual(await errors(branches('الفرع: فرع جدة')), []);
  // The balance starts again, or the name could be another party's.
  assert.deepEqual(await errors(branches('الفرع: فرع جدة', 2400)), [3]);
  assert.deepEqual(await errors(branches('شركة النخيل للتوريدات')), [3]);
});

void test('a name above the lines is no lone heading when a branch starts its own balance', async () => {
  const [names, ...body] = branches('الفرع: فرع جدة', 2400);
  const file = await sheetOf([
    names,
    ['شركة الندى', '', '', '', '', ''],
    ...body,
  ]);
  assert.deepEqual(read(file, reading(file)).errors, [2, 4]);
});

const oneDay = (third: Cell[] = ['', 'RCV-301', '', 1000, 4000]): Cell[][] => [
  ['التاريخ', 'رقم المستند', 'مدين', 'دائن', 'الرصيد'],
  ['05/07/2031', 'INV-701', 4400, '', 4400],
  ['', 'INV-702', 600, '', 5000],
  third,
  ['14/07/2031', 'INV-710', 2500, '', Number(third[4]) + 2500],
];
void test('a day printed once is asked about, and its lines take it only when the accountant says so', async () => {
  const file = await sheetOf(oneDay());
  const mapping = reading(file);
  assert.deepEqual(read(file, mapping).errors, [3, 4]);
  const { datesAbove } = openReadings(file, mapping, 2);
  assert.deepEqual(datesAbove, [3, 4]);
  const confirmed = reading(file, { confirmed: { datesAbove } });
  const { amounts, errors, warnings } = read(file, confirmed);
  assert.deepEqual(errors, []);
  assert.deepEqual(amounts, [
    [2, '05', 440000],
    [3, '05', 60000],
    [4, '05', -100000],
    [5, '14', 250000],
  ]);
  assert.ok(
    warnings.some((text) => text.includes('الصفوف 3, 4 مكتوبة بلا تاريخ')),
  );
  assert.equal(file.sheets[0].rows[2][0], '', 'the source stays as it is');
  assert.equal(compared(file, confirmed), 4);
});
void test('one day merged over its lines is the same question', async () => {
  const file = await sheetOf(oneDay(), ['A2:A4']);
  const mapping = reading(file);
  const { datesAbove } = openReadings(file, mapping, 2);
  assert.deepEqual(datesAbove, [3, 4]);
  const confirmed = reading(file, { confirmed: { datesAbove } });
  assert.equal(read(file, confirmed).amounts.length, 4);
  assert.equal(compared(file, confirmed), 4);
});
void test('a line that the balance does not move by, or a total, is not offered a day', async () => {
  for (const third of [
    ['', 'RCV-301', '', 1000, 5000],
    ['', 'مجموع اليوم', 5000, '', 5000],
  ]) {
    const file = await sheetOf(oneDay(third));
    assert.deepEqual(openReadings(file, reading(file), 2).datesAbove, [3]);
  }
});
void test('an answer holds only for the rows it was given for', async () => {
  const file = await sheetOf(oneDay());
  for (const confirmed of [
    { datesAbove: [3] },
    { datesAbove: [3, 4, 5] },
    { lowers: [4] },
    { datesAbove: 'all' },
  ]) {
    const { amounts, errors } = read(
      file,
      reading(file, { confirmed } as Partial<Mapping>),
    );
    assert.equal(errors[0], 0, JSON.stringify(confirmed));
    assert.deepEqual(
      amounts.map(([row]) => row),
      [2, 5],
    );
  }
});

const kinds = (third = 'سداد'): Cell[][] => [
  ['التاريخ', 'النوع', 'رقم المستند', 'المبلغ'],
  ['03/12/2031', 'فاتورة', 'INV-1201', 4500],
  ['08/12/2031', third, 'REC-410', 2000],
  ['14/12/2031', 'فاتورة', 'INV-1215', 1800],
  ['17/12/2031', 'إشعار دائن', 'CN-122', 300],
  ['22/12/2031', 'دفعة بنكية', 'REC-429', 2500],
];
void test('payments printed without a minus are subtracted only when the accountant says so', async () => {
  const file = await sheetOf(kinds());
  const mapping = reading(file);
  assert.ok(read(file, mapping).errors.includes(0));
  const { lowers } = openReadings(file, mapping, 2);
  assert.deepEqual(lowers, [3, 5, 6]);
  const confirmed = reading(file, { confirmed: { lowers } });
  const { amounts, errors, warnings } = read(file, confirmed);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    amounts.map(([, , amount]) => amount),
    [450000, -200000, 180000, -30000, -250000],
  );
  assert.ok(
    warnings.some((text) => text.includes('الصفوف 3, 5, 6 سداد أو إشعارات')),
  );
  assert.equal(compared(file, confirmed), 5);
});
void test('a total of the amounts as printed is no question once the payments are subtracted', async () => {
  const total = async (figure: number) => {
    const file = await sheetOf([
      ...kinds().map((row, i) => [...row, i ? 'توريد' : 'البيان']),
      ['', 'الإجمالي', '', figure, 'مجموع المبالغ'],
    ]);
    const { lowers } = openReadings(file, reading(file), 2);
    assert.deepEqual(lowers, [3, 5, 6]);
    const confirmed = reading(file, { confirmed: { lowers } });
    const { amounts, errors } = read(file, confirmed);
    assert.equal(amounts.length, 5);
    return errors;
  };
  assert.deepEqual(await total(11100), []);
  assert.deepEqual(await total(11000), [7]);
});
void test('without a balance a line needs a day above it and a number of its own', async () => {
  const rows: Cell[][] = [
    ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن'],
    ['', 'INV-700', 'توريد', 900, ''],
    ['13/07/2031', 'INV-701', 'توريد', 4400, ''],
    ['', 'INV-702', 'توريد', 600, ''],
    ['', '', 'خصم متفق عليه', '', 300],
    ['', 'إجمالي يوم 13', '', 5000, ''],
    ['14/07/2031', 'INV-710', 'توريد', 2500, ''],
  ];
  const file = await sheetOf(rows);
  assert.deepEqual(openReadings(file, reading(file), 2).datesAbove, [4]);
});
void test('an answer about rows is never saved with the layout', async () => {
  const file = await sheetOf(oneDay());
  const mapping = reading(file, { confirmed: { datesAbove: [3, 4] } });
  const template = templateOf(file, mapping);
  assert.doesNotMatch(JSON.stringify(template), /confirmed|datesAbove/);
  const patch = templatePatch(template!);
  assert.ok('confirmed' in patch && patch.confirmed === undefined);
});
void test('payments among the lines of a day are asked about after the day itself', async () => {
  const rows = kinds();
  rows[4][0] = '';
  const file = await sheetOf(rows);
  const first = openReadings(file, reading(file), 2);
  assert.deepEqual(first, { datesAbove: [5], lowers: [] });
  const { datesAbove } = first;
  const { lowers } = openReadings(
    file,
    reading(file, { confirmed: { datesAbove } }),
    2,
  );
  assert.deepEqual(lowers, [3, 5, 6]);
  const both = reading(file, { confirmed: { datesAbove, lowers } });
  const { amounts, errors } = read(file, both);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    amounts.map(([, day, amount]) => [day, amount]),
    [
      ['03', 450000],
      ['08', -200000],
      ['14', 180000],
      ['14', -30000],
      ['22', -250000],
    ],
  );
  assert.equal(compared(file, both), 5);
});
void test('a kind nobody knows leaves the signs with the accountant', async () => {
  const file = await sheetOf(kinds('تسوية خاصة'));
  assert.deepEqual(openReadings(file, reading(file), 2).lowers, []);
});

void test('a figure alone under two balance columns is no movement and no question', async () => {
  const rows: Cell[][] = [
    ['Date', 'Document No', 'Debit', 'Credit', 'Balance', 'Balance'],
    ['03/08/2031', 'INV-1', 1000, '', 1000, 1000],
    ['19/08/2031', 'PAY-2', '', 400, 600, 600],
    ['', '', '', '', '', ''],
    ['', '', '', '', 600.0000000001, ''],
  ];
  const file = await sheetOf(rows);
  const { amounts, errors } = read(file, reading(file));
  assert.equal(amounts.length, 2);
  assert.deepEqual(errors, []);
});
