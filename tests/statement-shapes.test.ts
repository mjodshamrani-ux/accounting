import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceColumns } from '../lib/reconciliation/balance-column.ts';
import { inferMapping, normalizeSource } from '../lib/reconciliation/core.ts';
import { suggestFormats } from '../lib/reconciliation/format-inference.ts';
import { readSheetMapping } from '../lib/reconciliation/import-selection.ts';
import { provenNonMovements } from '../lib/reconciliation/non-movement.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import type {
  Mapping,
  Scope,
  SourceFile,
} from '../lib/reconciliation/types.ts';

// Everything here is invented. The shapes are those that accounting programs
// print, and that accountants then change by hand: the same company sends a
// different one from month to month.
const scope: Scope = {
  ...demoScope,
  cutoff: '2031-12-31',
  confirmed: true,
  coverageConfirmed: true,
};
const file = (
  rows: string[][],
  rowIssues?: Record<string, string[]>,
  cellIssues?: Record<string, string[]>,
): SourceFile => ({
  name: 'invented.xlsx',
  sheets: [
    {
      name: 'Statement',
      rows: rows.map((row) => [...row]),
      formulaRows: [],
      hiddenRows: [],
      ...(rowIssues ? { rowIssues } : {}),
      ...(cellIssues ? { cellIssues } : {}),
    },
  ],
});
const read = (source: SourceFile, change: Partial<Mapping> = {}) => {
  let mapping = inferMapping(source);
  mapping = { ...mapping, ...change };
  mapping = {
    ...mapping,
    ...suggestFormats(source, mapping, 2).patch,
    ...change,
  };
  const result = normalizeSource(source, mapping, scope, 'supplier');
  return {
    mapping,
    result,
    rows: result.transactions.map(({ row }) => row),
    asked: result.errors.map(({ row }) => row).filter(Boolean),
    aside: [...provenNonMovements(source, mapping, 2).keys()],
    doubts: result.warnings.filter((text) => text.includes('الصفوف')),
  };
};

const AR = ['التاريخ', 'دفتر اليومية', 'المرجع', 'مدين', 'دائن', 'الرصيد'];
const opened = (line: string[], first = '5300.00') =>
  file([
    AR,
    line,
    ['06 أغسطس, 2031', 'INV', 'INV/2031/70011', '300.00', '', first],
    ['20 أغسطس, 2031', 'BNK1', 'BNK1/2031/70777', '', '1000.00', '4300.00'],
    ['25 أغسطس, 2031', 'INV', 'INV/2031/70012', '200.00', '', '4500.00'],
  ]);

void test('the balance brought forward is no movement, however its words are spelled', () => {
  for (const [journal, reference] of [
    ['', 'رصيد إفتتاحي'],
    ['رصيد إفتتاحي', 'الرصيد الإفتتاحي'],
    ['إفتتاحي', 'الرصيد الافتتاحي'],
    ['رصيد أفتتاحي', ''],
    ['رصيد مرحّل من يوليو 2031', '-'],
    ['رصيد مدوّر من يوليو 2031', '-'],
    ['رصيد منقول من يوليو 2031', '-'],
    ['رصيد بداية الفترة من يوليو 2031', '-'],
    ['رصيد أول المدة من يوليو 2031', '-'],
    ['الرصيد السابق', 'OB-2031'],
    ['Opening Balance', 'OPN-08'],
    ['Balance Before : 01-08-2031', ''],
  ])
    for (const [day, debit, credit] of [
      ['01 أغسطس, 2031', '5000.00', ''],
      ['01 أغسطس, 2031', '5000.00', '0.00'],
      ['01 أغسطس, 2031', '', ''],
      ['01 أغسطس, 2031', '0.00', '0.00'],
      ['', '5000.00', ''],
      ['', '', ''],
    ]) {
      const { rows, asked, doubts } = read(
        opened([day, journal, reference, debit, credit, '5000.00']),
      );
      assert.deepEqual(
        [rows, asked, doubts],
        [[3, 4, 5], [], []],
        `${journal}|${reference}|${day}|${debit}`,
      );
    }
});

void test('a remark beside an opening balance matters only when the line has a figure', () => {
  const noted = (debit: string, note: string, number = 'OB-2031') =>
    read(
      file([
        [...CHAIN, 'ملاحظات'],
        ['13/08/2031', number, 'رصيد افتتاحي', debit, '0.00', '5,000.00', note],
        ['14/08/2031', 'S-101', 'فاتورة', '2,400.00', '', '7,400.00', 'دفعة 3'],
        ['17/08/2031', 'P-801', 'سداد', '', '3,000.00', '4,400.00', ''],
      ]),
    );
  assert.deepEqual(noted('0.00', 'مرحل من 2030').rows, [3, 4]);
  assert.ok(noted('0.00', 'مرحل من 2030').aside.includes(2));
  // A figure on the line, or a bare one in the remark, may be a movement's.
  const own = noted('5,000.00', 'مرحل من 2030');
  assert.deepEqual([own.rows, own.doubts.length], [[2, 3, 4], 1]);
  assert.ok(!noted('0.00', '5,000.00').aside.includes(2));
  assert.ok(!noted('0.00', 'مرحل من 2030', 'INV-7').aside.includes(2));
});

void test('an opening line keeps its place when the arithmetic or its number says otherwise', () => {
  const day = '01 أغسطس, 2031';
  for (const [name, source] of Object.entries({
    'its amount is not the balance beside it': opened([
      day,
      'رصيد سابق',
      '-',
      '4000.00',
      '',
      '5000.00',
    ]),
    'the next movement does not start from it': opened(
      [day, 'رصيد سابق', '-', '5000.00', '', '5000.00'],
      '9300.00',
    ),
    'a halala away': opened(
      [day, 'رصيد سابق', '-', '5000.00', '', '5000.00'],
      '5300.01',
    ),
    'a document number belongs to it': opened([
      day,
      'رصيد سابق',
      'INV/2031/60001',
      '5000.00',
      '',
      '5000.00',
    ]),
  })) {
    const { rows, aside, doubts } = read(source);
    assert.equal(aside.includes(2), false, name);
    assert.equal(rows.includes(2), true, name);
    // It is read, and it is said.
    assert.equal(doubts.length, 1, name);
    assert.match(doubts[0], /^الصفوف 2 مكتوب فيها رصيد افتتاحي/, name);
  }
  // Words alone, on a later line, set nothing aside.
  const later = opened([
    day,
    'INV',
    'INV/2031/70010',
    '5000.00',
    '',
    '5000.00',
  ]);
  later.sheets[0].rows[3][1] = 'رصيد سابق';
  assert.deepEqual(read(later).rows, [2, 3, 4, 5]);
});

const EN = ['Date', 'Reference', 'Description', 'Debit', 'Credit', 'Balance'];
const monthly = (total: string[], next = '900.00') =>
  file([
    EN,
    ['2031-01-05', 'INV-1', 'Goods', '400.00', '', '400.00'],
    ['2031-01-09', 'INV-2', 'Goods', '300.00', '', '700.00'],
    total,
    ['2031-02-03', 'INV-3', 'Goods', '200.00', '', next],
  ]);

void test('a dated total does not move the balance; an invoice does', () => {
  for (const words of ['Total for January', 'مجموع حركات يناير', 'الاجمالي'])
    assert.deepEqual(
      read(monthly(['2031-01-31', 'TOT-01', words, '700.00', '', '700.00']))
        .rows,
      [2, 3, 5],
      words,
    );
  // A supplier called Total sells something: the balance moves.
  const sold = read(
    monthly(
      ['2031-01-31', 'INV-9', 'Total Energies fuel', '50.00', '', '750.00'],
      '950.00',
    ),
  );
  assert.deepEqual([sold.rows, sold.doubts], [[2, 3, 4, 5], []]);
  const unnumbered = read(
    monthly(
      ['2031-01-31', '', 'Total cleaning of the site', '50.00', '', '750.00'],
      '950.00',
    ),
  );
  assert.deepEqual(unnumbered.rows, [2, 3, 4, 5]);
  // With its own document number and another amount, it is read, and it is said.
  const unsure = read(
    monthly([
      '2031-01-31',
      'INV-9',
      'Total Energies fuel',
      '50.00',
      '',
      '700.00',
    ]),
  );
  assert.deepEqual(unsure.rows, [2, 3, 4, 5]);
  assert.match(unsure.doubts[0], /^الصفوف 4 مكتوب فيها مجموع/);
  // The balance stands still beside a line that is not called a total: it stays.
  assert.deepEqual(
    read(monthly(['2031-01-31', 'INV-9', 'Goods', '700.00', '', '700.00']))
      .rows,
    [2, 3, 4, 5],
  );
});

void test('without a balance, a dated total needs the exact sum and no number of its own', () => {
  const plain = (line: string[]) => {
    const source = monthly(line);
    for (const row of source.sheets[0].rows) row.pop();
    return read(source);
  };
  assert.deepEqual(
    plain(['2031-01-31', '', 'Total', '700.00', '', '']).rows,
    [2, 3, 5],
  );
  assert.deepEqual(
    plain(['2031-01-31', '', 'Total', '700.01', '', '']).rows,
    [2, 3, 4, 5],
  );
  assert.deepEqual(
    plain(['2031-01-31', '', 'Total', '', '700.00', '']).rows,
    [2, 3, 4, 5],
  );
  const numbered = plain([
    '2031-01-31',
    'INV-9',
    'Total of both orders',
    '700.00',
    '',
    '',
  ]);
  assert.deepEqual(numbered.rows, [2, 3, 4, 5]);
  assert.match(numbered.doubts[0], /^الصفوف 4 مكتوب فيها مجموع/);
});

void test('each branch may be totalled by itself', () => {
  const source = (second: string) =>
    file([
      EN,
      ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
      ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
      ['', '', 'Subtotal - north', '700.00', '', ''],
      ['2031-02-03', 'INV-3', '', '200.00', '', '900.00'],
      ['2031-02-07', 'INV-4', '', '50.00', '', '950.00'],
      ['', '', 'Subtotal - south', second, '', ''],
      ['', '', 'Grand total', '950.00', '', '950.00'],
    ]);
  assert.deepEqual(read(source('250.00')).asked, []);
  assert.deepEqual(read(source('250.01')).asked, [7]);
  // The sum may stand under the name of the branch alone, or under one line.
  // No balance is printed here, so nothing but the sum can prove it.
  const branch = (name: string, sum: string, ...south: string[][]) =>
    read(
      file([
        EN,
        ['2031-01-15', 'INV-1', '', '400.00', '', ''],
        ['2031-01-19', 'INV-2', '', '300.00', '', ''],
        ['', '', 'North', '700.00', '', ''],
        ...south,
        ['', '', name, sum, '', ''],
      ]),
    ).asked;
  const third = ['2031-02-13', 'INV-3', '', '200.00', '', ''];
  const fourth = ['2031-02-17', 'INV-4', '', '50.00', '', ''];
  assert.deepEqual(branch('South', '250.00', third, fourth), []);
  assert.deepEqual(branch('South', '250.01', third, fourth), [7]);
  assert.deepEqual(branch('Subtotal - south', '200.00', third), []);
  // One line and a name alone may agree by chance.
  assert.deepEqual(branch('South', '200.00', third), [6]);
});

const pages = (between: string[][], next = '4600.00') =>
  file([
    ['Customer : 700001 Invented Trading', '', '', '', '', ''],
    EN,
    ['', '', 'Balance Before : 01-10-2031', '', '', '4000.00'],
    ['2031-10-02', 'INV-1', '', '500.00', '', '4500.00'],
    ...between,
    ['2031-10-09', 'INV-2', '', '100.00', '', next],
    ['2031-10-12', 'PAY-1', '', '', '600.00', '4000.00'],
    ['Balance As On 31-10-2031', '', '', '', '', ''],
    ['FOUR THOUSAND SR. AND 00/100', '', '', '', '', ''],
    ['Reviewed By:     Approved By:', '', '', '', '', ''],
  ]);

void test('what a program prints between two pages is set aside on an unbroken balance', () => {
  const page = [
    ['Balance As On 02-10-2031', '', '', '', '', ''],
    ['', '', '', '', '', '4500.00'],
    // The program pads it by the width of the page number.
    ['Customer : 700001   Invented Trading ', '', '', '', '', ''],
    EN,
    ['', '', 'Balance Before : 03-10-2031', '', '', '4500.00'],
  ];
  const whole = read(pages(page));
  assert.deepEqual([whole.rows, whole.asked], [[4, 10, 11], []]);
  // A movement lost between the pages breaks the balance: every line is asked
  // about but the column names, which are the same word for word.
  const lost = read(pages(page, '5100.00'));
  assert.deepEqual(lost.asked, [5, 6, 7, 9]);
  // The balance printed again is not the one before it.
  const other = page.map((row) => [...row]);
  other[1][5] = '4400.00';
  assert.deepEqual(read(pages(other)).asked, [6]);
});

void test('a second party named among the lines is never a page heading', () => {
  // One running balance over both, so the arithmetic alone sees nothing.
  for (const name of [
    'Second Invented Supplier',
    'Customer : 700002 Another Trading',
  ]) {
    const two = read(pages([[name, '', '', '', '', '']]));
    assert.deepEqual(two.asked, [5], name);
  }
});

void test('a sentence across merged cells is one text; a sum written in words stays in view', () => {
  const merged = (text: string) => {
    const rows = [
      EN,
      ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
      ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
      Array.from({ length: 6 }, () => text),
    ];
    const issue = (column: string) =>
      `خلية مدمجة في ${column}4؛ استخدم جدولًا دون دمج في الأعمدة المختارة`;
    return file(
      rows,
      {},
      Object.fromEntries(
        ['A', 'B', 'C', 'D', 'E', 'F'].map((column, i) => [
          `4:${i + 1}`,
          [issue(column)],
        ]),
      ),
    );
  };
  for (const text of [
    'Note: without an objection within 15 days, the balance is correct.',
    'Amount in Words : Seven Hundred Riyals Only',
  ])
    assert.deepEqual(read(merged(text)).asked, [], text);
  assert.deepEqual(
    read(merged('Unallocated receipt 5,000.00 not shown above')).asked,
    [4],
  );
});

void test('a note under the last movement that states a sum is asked about', () => {
  const under = (...notes: string[]) =>
    read(
      file([
        EN,
        ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
        ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
        ...notes.map((note) => ['', '', note, '', '', '']),
      ]),
    ).asked;
  for (const note of [
    'ملاحظة: شيك آجل بمبلغ 2,500.00 لم يُدرج بعد',
    'شيك بمبلغ ٢٥٠٠٫٠٠ لم يصل',
    'Cheque of SAR 2500 is not posted yet',
    'خصم 2,500 لم يعتمد',
    'خصم 2500 ريال لم يعتمد',
  ])
    assert.deepEqual(under(note, 'Printed by the system, page 1'), [4], note);
  // A day, a page or an account number is no sum.
  assert.deepEqual(
    under(
      'طُبع في 31.01.2031 - صفحة 1 من 3',
      'Printed on 31/01/2031 10:22',
      'IBAN SA00 1234 5678',
      'هاتف: 920000000',
    ),
    [],
  );
});

void test('the last balance printed once more is recognised under any words', () => {
  const closed = (words: string, balance: string) =>
    read(
      file([
        EN,
        ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
        ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
        ['', '', words, '', '', balance],
      ]),
    ).asked;
  assert.deepEqual(closed('صافي المستحق للمورد', '700.00'), []);
  assert.deepEqual(closed('Net due to supplier', '700.01'), [4]);
});

void test('lines typed the other way round are doubted together, and only then', () => {
  const dated = (days: string[]) =>
    read(
      file([
        EN,
        ...days.map((day, i) => [day, `INV-${i + 1}`, '', '10.00', '', '']),
      ]),
    ).doubts;
  const month = ['15/03/2031', '19/03/2031', '24/03/2031', '28/03/2031'];
  assert.match(
    dated([...month, '04/02/2031', '04/06/2031'])[0],
    /^ترتيب اليوم والشهر في الصفوف 6, 7 /,
  );
  assert.deepEqual(dated([...month, '02/04/2031', '06/04/2031']), []);
  // A statement that is not in order proves nothing about one line.
  assert.deepEqual(
    dated(['24/03/2031', '15/03/2031', '28/03/2031', '04/02/2031']),
    [],
  );
});

void test('a day from the last century is read and said', () => {
  const rows = [
    EN,
    ['2031-04-05', 'INV-1', '', '10.00', '', ''],
    ['1911-06-14', 'INV-2', '', '20.00', '', ''],
  ];
  const { doubts, result } = read(file(rows));
  assert.match(doubts[0], /^تاريخ الصفوف 3 قديم جدًا \(1911-06-14\)/);
  assert.equal(result.transactions.length, 2);
  for (const doubt of doubts)
    assert.doesNotMatch(localizeEngineText(doubt, 'en'), /[\u0600-\u06ff]/);
});

void test('beside a column of document numbers headed only "No.", the reference is asked about', () => {
  const column = (heads: string[], rows: string[][]) =>
    readSheetMapping(file([heads, ...rows]), 'supplier', 0).reference;
  const lines = [
    ['2031-04-14', 'SI-310088', 'PO-9901', '18000.00'],
    ['2031-04-21', 'CR-310019', 'TT-5521', '-10000.00'],
  ];
  assert.equal(column(['Date', 'No.', 'Reference', 'Amount'], lines), -1);
  assert.equal(column(['Date', 'Document', 'Voucher', 'Amount'], lines), -1);
  // A serial beside each row, or a type, numbers nothing.
  const serial = lines.map((row, i) => [
    row[0],
    String(i + 1),
    ...row.slice(2),
  ]);
  assert.equal(column(['Date', 'No.', 'Reference', 'Amount'], serial), 2);
  const type = lines.map((row) => [row[0], 'Invoice', ...row.slice(2)]);
  assert.equal(column(['Date', 'Document', 'Reference', 'Amount'], type), 2);
});

void test('one unnamed column of days is the date, and the accountant is told', () => {
  const rows = (
    change: (row: string[], i: number) => string[] = (row) => row,
  ) =>
    [
      ['', 'Journal', 'Reference', 'Debit', 'Credit', 'Balance'],
      ['رصيد إفتتاحي', '', '', '5000.00', '', '5000.00'],
      ['06 أغسطس, 2031', 'INV', 'INV/2031/70011', '300.00', '', '5300.00'],
      ['20 أغسطس, 2031', 'BNK1', 'BNK1/2031/70777', '', '1000.00', '4300.00'],
      ['25 أغسطس, 2031', 'INV', 'INV/2031/70012', '200.00', '', '4500.00'],
    ].map(change);
  const picked = (source: string[][]) =>
    readSheetMapping(file(source), 'supplier', 0).date;
  assert.equal(picked(rows()), 0);
  const { rows: read_, asked, doubts } = read(file(rows()), { date: 0 });
  assert.deepEqual([read_, asked], [[3, 4, 5], []]);
  assert.match(
    doubts.concat(read(file(rows()), { date: 0 }).result.warnings).join(),
    /^عمود التاريخ بلا عنوان/,
  );
  // A due date beside it, named or not: which is meant is the accountant's to say.
  for (const [heading, date] of [
    ['', -1],
    ['Posted', -1],
    // This one says that it is not the document date.
    ['Due Date', 0],
    ['تاريخ الاستحقاق', 0],
  ] as const)
    assert.equal(
      picked(rows((row, i) => [...row, i ? '30/09/2031' : heading])),
      date,
      heading,
    );
  // The heading may stand one row above.
  assert.equal(picked([['Due on', '', '', '', '', ''], ...rows()]), -1);
  assert.equal(
    picked([['Invented Trading', '', '', '', '', ''], ...rows()]),
    0,
  );
  // Days on few of the lines are notes.
  assert.equal(
    picked(rows((row, i) => (i > 3 ? ['ملاحظة', ...row.slice(1)] : row))),
    -1,
  );
  // A heading this program does not know is still a heading.
  assert.equal(
    picked(rows((row, i) => (i ? row : ['Posted', ...row.slice(1)]))),
    -1,
  );
  // A named date is never replaced.
  assert.equal(
    picked(rows((row, i) => [...row, i ? '30/09/2031' : 'Date'])),
    6,
  );
});

void test('a currency written by a name that several share is the scope currency, and it is said', () => {
  const stated = (value: string, currency = 'SAR') => {
    const source = file([
      [`العملة: ${value}`, '', '', '', '', ''],
      EN,
      ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
      ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
    ]);
    const mapping = inferMapping(source);
    const { errors, warnings, metadata } = normalizeSource(
      source,
      { ...mapping, ...suggestFormats(source, mapping, 2).patch },
      { ...scope, currency },
      'supplier',
    );
    return [
      errors.length > 0,
      warnings.some((text) => text.startsWith('العملة المكتوبة فوق الجدول')),
      metadata?.currency,
    ];
  };
  for (const value of ['ريال', 'الريال', 'Riyal'])
    assert.deepEqual(stated(value), [false, true, ''], value);
  for (const value of [
    'ريال سعودي',
    'ر.س',
    'SR',
    'S.R.',
    'SAR',
    'ريال سعودي (SAR)',
    'SAR - ريال',
    'SAR / ر.س',
  ])
    assert.deepEqual(stated(value), [false, false, 'SAR'], value);
  assert.deepEqual(stated('جنيه مصري (ج.م)', 'EGP'), [false, false, 'EGP']);
  // Another currency, two that disagree, or a word that is none: not accepted.
  for (const value of [
    'دينار',
    'دولار',
    'SAR (USD)',
    'ريال سعودي / USD',
    'نقدًا',
  ])
    assert.equal(stated(value)[0], true, value);
  assert.equal(stated('ريال', 'USD')[0], true);
});

void test('in a sheet from right to left the currency stands before its label', () => {
  const stated = (row: string[], currency = 'SAR') => {
    const source = file([
      row,
      EN,
      ['2031-01-05', 'INV-1', '', '400.00', '', '400.00'],
      ['2031-01-09', 'INV-2', '', '300.00', '', '700.00'],
    ]);
    const mapping = inferMapping(source);
    const { errors, metadata } = normalizeSource(
      source,
      { ...mapping, ...suggestFormats(source, mapping, 2).patch },
      { ...scope, currency },
      'supplier',
    );
    return [errors.length > 0, metadata?.currency];
  };
  for (const row of [
    ['SAR', 'العملة:', '', 'شركة تجريبية', '', ''],
    ['ريال سعودي', 'العملة', 'شركة تجريبية', '', '', ''],
    ['', 'شركة تجريبية', '', '', 'SAR', 'Currency:'],
    // The value after the label comes first where it is a currency.
    ['USD', 'العملة:', 'SAR', '', '', ''],
  ])
    assert.deepEqual(stated(row), [false, 'SAR'], row.join('|'));
  // Another one there is still another one, and a word is none.
  assert.equal(stated(['USD', 'العملة:', '', 'شركة', '', ''])[0], true);
  assert.equal(stated(['شركة', 'العملة:', 'نقدًا', '', '', ''])[0], true);
});

void test('two names of the number with a stroke between them are one heading', () => {
  const picked = (name: string) =>
    readSheetMapping(
      file([
        ['No.', 'Date', name, 'Description', 'Debit', 'Credit'],
        ['1001', '2031-05-03', 'SYN-3101', 'Goods', '', '100.00'],
        ['1002', '2031-05-09', 'SYN-8812', 'Goods', '', '50.00'],
        ['1003', '2031-05-11', 'SYN-3177', 'Goods', '', '70.00'],
      ]),
      'supplier',
      0,
    ).reference;
  for (const name of ['Inv/Voucher', 'Inv / Voucher', 'Invoice/Voucher'])
    assert.equal(picked(name), 2, name);
  // One that is no number beside it says nothing.
  assert.equal(picked('Voucher/Branch'), -1);
});

void test('headings that say one side, one number or one day are known', () => {
  const picked = (heads: string[]) => {
    const { date, reference, debit, credit, amount } = readSheetMapping(
      file([
        heads,
        ['2031-05-03', 'INV-3101', '100.00', '', '100.00'],
        ['2031-05-09', 'RV-8812', '', '50.00', '50.00'],
      ]),
      'supplier',
      0,
    );
    return [date, reference, debit, credit, amount];
  };
  assert.deepEqual(
    picked([
      'التاريخ الميلادي',
      'رقم الفاتورة/السند',
      'حركة مدينة',
      'حركة دائنة',
      'الرصيد بعد الحركة',
    ]),
    [0, 1, 2, 3, -1],
  );
  // The Hijri day beside it is the same day in another calendar.
  assert.equal(
    readSheetMapping(
      file([
        ['التاريخ الهجري', 'التاريخ الميلادي', 'رقم المستند', 'صافي المبلغ'],
        ['1452/07/10', '2031-05-03', 'INV-3101', '100.00'],
        ['1452/07/16', '2031-05-09', 'RV-8812', '-50.00'],
      ]),
      'supplier',
      0,
    ).date,
    1,
  );
  // A net amount beside the amount before tax is the accountant's to choose.
  assert.equal(
    readSheetMapping(
      file([
        ['التاريخ', 'رقم المستند', 'المبلغ', 'صافي المبلغ'],
        ['2031-05-03', 'INV-3101', '115.00', '100.00'],
        ['2031-05-09', 'RV-8812', '-57.50', '-50.00'],
      ]),
      'supplier',
      0,
    ).amount,
    -1,
  );
});

const SPLIT = ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'];
void test('the items printed under an invoice are parts of it, proven by its sum and the balance', () => {
  const invoice = (
    items: string[][],
    after = '1000.00',
    tail: string[][] = [],
  ) =>
    file([
      SPLIT,
      ['13/04/2031', 'INV-701', 'فاتورة', '2400.00', '', '2400.00'],
      ...items,
      ['17/04/2031', 'RV-301', 'سند قبض', '', '1400.00', after],
      ['20/04/2031', 'INV-709', 'فاتورة', '500.00', '', '1500.00'],
      ...tail,
    ]);
  const item = (amount: string, day = '', number = '', balance = '') => [
    day,
    number,
    'صنف',
    amount,
    '',
    balance,
  ];
  for (const [day, number] of [
    ['', ''],
    ['', 'INV-701'],
    ['13/04/2031', 'INV-701'],
  ]) {
    const { rows, asked, aside } = read(
      invoice([item('1800.00', day, number), item('600.00', day, number)]),
    );
    assert.deepEqual([rows, asked, aside], [[2, 5, 6], [], [3, 4]], day);
  }
  // Under the last invoice, nothing follows: its own step proves the balance.
  assert.deepEqual(
    read(invoice([], '1000.00', [item('300.00'), item('200.00')])).aside,
    [5, 6],
  );
  for (const [name, source] of Object.entries({
    'they do not add up to it': invoice([item('1800.00'), item('599.99')]),
    'the balance after them does not go on': invoice(
      [item('1800.00'), item('600.00')],
      '1000.01',
    ),
    'a balance stands beside one': invoice([
      item('1800.00'),
      item('600.00', '', '', '4800.00'),
    ]),
    'one has a document of its own': invoice([
      item('1800.00'),
      item('600.00', '', 'INV-702'),
    ]),
    'one has another day': invoice([
      item('1800.00'),
      item('600.00', '14/04/2031'),
    ]),
  }))
    assert.deepEqual(
      read(source).aside.filter((row) => row < 5),
      [],
      name,
    );
});

void test('two invoices that add up to the one before them are not its items', () => {
  // Their balances were left empty, and the payment after them is half their
  // sum: the balance could go on without them only the other way round.
  const { rows, asked, aside, doubts } = read(
    file([
      SPLIT,
      ['05/01/2031', 'INV-3101', 'فاتورة', '10000.00', '', '25000.00'],
      ['05/01/2031', '', 'فاتورة فرعية', '6000.00', '', ''],
      ['05/01/2031', '', 'فاتورة تكميلية', '4000.00', '', ''],
      ['12/01/2031', 'REC-3104', 'سند قبض', '', '5000.00', '30000.00'],
      ['18/01/2031', 'INV-3105', 'فاتورة', '8500.00', '', '38500.00'],
    ]),
  );
  assert.deepEqual([rows, asked, aside, doubts], [[2, 3, 4, 5, 6], [], [], []]);
});

void test('after a heading that changes the columns no line is read by the old order', () => {
  const second = (heading: string[], back?: string[]) =>
    read(
      file([
        SPLIT,
        ['05/03/2031', 'INV-401', 'فاتورة', '12000.00', '', '32000.00'],
        ['10/03/2031', 'PV-402', 'سداد', '', '8000.00', '24000.00'],
        heading,
        ['18/03/2031', 'INV-404', 'فاتورة', '', '9000.00', '33000.00'],
        ['22/03/2031', 'PV-405', 'حوالة', '15000.00', '', '18000.00'],
        ...(back
          ? [
              back,
              ['28/03/2031', 'INV-406', 'فاتورة', '4500.00', '', '22500.00'],
            ]
          : []),
      ]),
    );
  for (const [debit, credit] of [
    ['دائن', 'مدين'],
    ['له', 'عليه'],
    ['Credit', 'Debit'],
    ['الرصيد', 'دائن'],
  ]) {
    const turned = [
      'تاريخ القيد',
      'رقم السند',
      'التفاصيل',
      debit,
      credit,
      'الرصيد الجاري',
    ];
    const { rows, asked, result } = second(turned);
    assert.deepEqual(
      [rows, asked],
      [
        [2, 3],
        [4, 5, 6],
      ],
      debit,
    );
    const said = result.errors.find(({ row }) => row === 5)!.message;
    assert.match(said, /تغيّرت في الصف 4/);
    assert.doesNotMatch(localizeEngineText(said, 'en'), /\p{Script=Arabic}/u);
    // Setting that row aside by hand does not bring the old order back.
    const again = read(
      file([
        SPLIT,
        ['05/03/2031', 'INV-401', 'فاتورة', '12000.00', '', '32000.00'],
        turned,
        ['18/03/2031', 'INV-404', 'فاتورة', '', '9000.00', '41000.00'],
      ]),
      { excluded: { '3': 'عنوان' } },
    );
    assert.deepEqual([again.rows, again.asked], [[2], [4]]);
  }
  // The first order, printed again, is read again.
  assert.deepEqual(
    second(['تاريخ', 'رقم السند', 'بيان', 'دائن', 'مدين', 'الرصيد'], SPLIT)
      .rows,
    [2, 3, 8],
  );
  // A line of words that is no heading changes nothing.
  assert.deepEqual(second(['', '', '', 'له', '', '']).rows, [2, 3, 5, 6]);
});

void test('a heading in another currency is refused however it is written', () => {
  const errors = (...heads: string[]) =>
    read(
      file([
        ['التاريخ', 'رقم المستند', ...heads],
        ['2031-05-03', 'INV-3101', '450.50', ...(heads.length > 1 ? [''] : [])],
        [
          '2031-05-09',
          'RV-8812',
          ...(heads.length > 1 ? ['', '300.00'] : ['-300.00']),
        ],
      ]),
    );
  for (const heads of [
    ['المبلغ (ر.ع.)'],
    ['المبلغ ر.ع'],
    ['Amount (OMR)'],
    ['Amount OMR'],
    ['مدين (ر.ع.)', 'دائن (ر.ع.)'],
    ['مدين', 'دائن (ر.ع.)'],
    ['debit_omr', 'credit_omr'],
  ])
    assert.throws(() => errors(...heads), /عملة عنوان المبلغ/, heads.join());
  for (const heads of [
    ['المبلغ (ر.س)'],
    ['Amount SAR'],
    ['مدين (ر.س.)', 'دائن (ر.س.)'],
  ])
    assert.deepEqual(errors(...heads).rows, [2, 3], heads.join());
});

const UNSIGNED = ['التاريخ', 'رقم المستند', 'نوع الحركة', 'المبلغ', 'الرصيد'];
const kinds = [
  ['2031-09-02', 'TR-901', 'فاتورة', '14000.00', '14000.00'],
  ['2031-09-07', 'TR-905', 'سداد', '6000.00', '8000.00'],
  ['2031-09-14', 'TR-912', 'فاتورة', '5500.00', '13500.00'],
  ['2031-09-19', 'TR-918', 'مرتجع', '1500.00', '12000.00'],
  ['2031-09-25', 'TR-925', 'سداد', '7000.00', '5000.00'],
  ['2031-09-29', 'TR-930', 'فاتورة', '3200.00', '8200.00'],
];
const signs = (source: SourceFile, change: Partial<Mapping> = {}) => {
  const { result } = read(source, change);
  return {
    amounts: result.transactions.map(({ amount }) => amount / 100),
    stop: result.errors.find(({ row }) => row === 0)?.message,
    told: result.warnings.join(' '),
    messages: [
      ...result.errors.map(({ message }) => message),
      ...result.warnings,
    ],
  };
};

void test('an amount printed without a sign goes the way the balance beside it goes', () => {
  const by = [14000, -6000, 5500, -1500, -7000, 3200];
  // One step that meets another figure of its line does not make a balance.
  assert.equal(inferMapping(file([UNSIGNED, ...kinds])).amount, 3);
  const plain = signs(file([UNSIGNED, ...kinds]));
  assert.deepEqual([plain.amounts, plain.stop], [by, undefined]);
  assert.match(plain.told, /الصفوف 3, 5, 6 تنقص الرصيد/);
  for (const message of plain.messages)
    assert.doesNotMatch(
      localizeEngineText(message, 'en'),
      /\p{Script=Arabic}/u,
    );
  // Newest first, with a balance brought forward, or with no kind at all.
  const newest = signs(file([UNSIGNED, ...[...kinds].reverse()]));
  assert.deepEqual(
    [newest.amounts, newest.stop],
    [[...by].reverse(), undefined],
  );
  const brought = signs(
    file([
      UNSIGNED,
      ['', '', 'رصيد سابق', '', '2000.00'],
      ...kinds.map(([day, number, kind, amount, balance]) => [
        day,
        number,
        kind,
        amount,
        String(Number(balance) + 2000),
      ]),
    ]),
  );
  assert.deepEqual([brought.amounts, brought.stop], [by, undefined]);
  const words = kinds.map((row, i) => row.with(2, `سطر ${'أبتثجح'[i]}`));
  assert.deepEqual(signs(file([UNSIGNED, ...words])).amounts, by);
  // A minus on some of the payments, and none on the others.
  const mixed = signs(
    file([
      UNSIGNED,
      ...kinds.map((row, i) => (i === 1 ? row.with(3, '-6000.00') : row)),
    ]),
  );
  assert.deepEqual([mixed.amounts, mixed.stop], [by, undefined]);
  assert.match(mixed.told, /الصفوف 3, 5, 6 تنقص الرصيد/);
  // The oldest line has no balance before it. Its kind says its way.
  const middle = signs(
    file([
      UNSIGNED,
      ...kinds.slice(1).map((row, i) => (i ? row : row.with(4, '6000.00'))),
    ]),
  );
  assert.ok(middle.stop);
  const paid = signs(
    file([
      UNSIGNED,
      ['2031-09-01', 'TR-900', 'سداد', '5000.00', '5000.00'],
      ['2031-09-02', 'TR-901', 'فاتورة', '14000.00', '19000.00'],
      ['2031-09-07', 'TR-905', 'سداد', '6000.00', '13000.00'],
    ]),
  );
  assert.deepEqual(
    [paid.amounts, paid.stop],
    [[-5000, 14000, -6000], undefined],
  );
});

void test('the final check follows the balance by itself', () => {
  const supplier = file([UNSIGNED, ...kinds]);
  const ledger = file([
    ['التاريخ', 'رقم المستند', 'المبلغ'],
    ...kinds.map(([day, number, kind, amount]) => [
      day,
      number,
      (kind === 'فاتورة' ? '' : '-') + amount,
    ]),
  ]);
  const input = {
    files: [supplier, ledger] as [SourceFile, SourceFile],
    mappings: [read(supplier).mapping, read(ledger).mapping] as [
      Mapping,
      Mapping,
    ],
    scope,
  };
  let result!: ReturnType<typeof reconcileSupplierStatement>['result'];
  assert.doesNotThrow(() => {
    result = reconcileSupplierStatement(input).result;
  });
  assert.equal(result.supplier.total, result.ledger.total);
  // The same lines, read as printed by an engine that never saw the balance.
  const blind = structuredClone(input);
  blind.files[0].sheets[0].rows[0] = [
    'التاريخ',
    'رقم المستند',
    'أ',
    'المبلغ',
    'ب',
  ];
  blind.files[0].sheets[0].rows.forEach((row, i) => {
    if (i) row[2] = 'س';
  });
  const forged = reconcileSupplierStatement(blind).result;
  forged.supplier.transactions.forEach((line, i) => {
    line.documentType = result.supplier.transactions[i].documentType;
  });
  forged.supplier.excluded = result.supplier.excluded;
  forged.supplier.sourceOrigin = result.supplier.sourceOrigin;
  assert.equal(forged.supplier.transactions[1].amount, 600000);
  assert.throws(() => verifySupplier(input, forged), /QCI3_FAILED/);
});

void test('without that proof an amount without a sign stops the file', () => {
  // One balance is wrong, so not every amount is proven.
  const broken = signs(
    file([
      UNSIGNED,
      ...kinds.map((row, i) => (i === 3 ? row.with(4, '12000.10') : row)),
    ]),
  );
  assert.match(broken.stop!, /الرصيد يزيد مع بعض المبالغ وينقص/);
  // One amount is typed wrongly, and every other one is proven.
  const typed = signs(
    file([
      UNSIGNED,
      ['', '', 'رصيد سابق', '', '0.00'],
      ...kinds.map((row, i) => (i === 3 ? row.with(3, '1500.10') : row)),
    ]),
  );
  assert.match(typed.stop!, /الرصيد يزيد مع بعض المبالغ وينقص/);
  // No balance: the kinds say that some of the amounts go the other way.
  const bare = signs(
    file([UNSIGNED.slice(0, 4), ...kinds.map((row) => row.slice(0, 4))]),
  );
  assert.match(bare.stop!, /المبالغ كلها موجبة/);
  for (const message of [...broken.messages, ...bare.messages])
    assert.doesNotMatch(
      localizeEngineText(message, 'en'),
      /\p{Script=Arabic}/u,
    );
  // The kind may only open a longer text, under any heading.
  const worded = (rows: string[][], heading = 'البيان') =>
    signs(file([['التاريخ', 'رقم المستند', heading, 'المبلغ'], ...rows]));
  const texts = [
    'فاتورة توريد أجهزة',
    'سداد جزئي',
    'فاتورة صيانة',
    'مرتجع بضاعة',
  ];
  const long = kinds
    .slice(0, 4)
    .map((row, i) => row.slice(0, 4).with(2, texts[i]));
  assert.match(worded(long).stop!, /المبالغ كلها موجبة.*الصفوف 3, 5/);
  assert.match(worded(long, 'النوع').stop!, /المبالغ كلها موجبة/);
  // A batch of goods is no payment, and a minus says enough.
  const batch = long.map((row, i) =>
    i % 2 ? row.with(2, 'دفعة ثانية من المواد') : row,
  );
  assert.deepEqual([worded(batch).stop, worded(batch).told], [undefined, '']);
  const minus = long.map((row, i) => (i % 2 ? row.with(3, `-${row[3]}`) : row));
  assert.deepEqual(worded(minus).amounts, [14000, -6000, 5500, -1500]);
  // The balance beside such a line may prove that it does raise it.
  const raised = signs(
    file([
      UNSIGNED,
      ['2031-09-02', 'TR-901', 'فاتورة', '1000.00', '1000.00'],
      ['2031-09-07', 'TR-905', 'سداد', '200.00', '1200.00'],
      ['2031-09-14', 'TR-912', 'سداد', '300.00', '1500.00'],
    ]),
  );
  assert.deepEqual(
    [raised.amounts, raised.stop, raised.told],
    [[1000, 200, 300], undefined, ''],
  );
  // One such line may only be labelled wrongly: it is read, and said.
  const one = signs(
    file([
      UNSIGNED.slice(0, 4),
      ...kinds.slice(0, 3).map((row) => row.slice(0, 4)),
    ]),
  );
  assert.deepEqual([one.amounts, one.stop], [[14000, 6000, 5500], undefined]);
  assert.match(one.told, /الصف 3 سداد أو إشعار ومبلغه موجب/);
  assert.doesNotMatch(
    localizeEngineText(one.messages[0], 'en'),
    /\p{Script=Arabic}/u,
  );
});

void test('amounts that carry their own sign are read as printed', () => {
  // The balance falls to nothing and goes on at the other side, unmarked.
  const across = signs(
    file([
      UNSIGNED,
      ['2031-09-02', 'TR-901', 'فاتورة', '1000.00', '1000.00'],
      ['2031-09-07', 'TR-905', 'سداد', '-1000.00', '0.00'],
      ['2031-09-14', 'TR-912', 'سداد', '-500.00', '500.00'],
      ['2031-09-19', 'TR-918', 'فاتورة', '200.00', '300.00'],
    ]),
  );
  assert.deepEqual(
    [across.amounts, across.stop, across.told],
    [[1000, -1000, -500, 200], undefined, ''],
  );
  const invoices = signs(
    file([
      UNSIGNED,
      ['2031-09-02', 'TR-901', 'فاتورة', '1000.00', '1000.00'],
      ['2031-09-14', 'TR-912', 'فاتورة', '500.00', '1500.00'],
      ['2031-09-19', 'TR-918', 'فاتورة', '200.00', '1700.00'],
    ]),
  );
  assert.deepEqual(
    [invoices.amounts, invoices.stop, invoices.told],
    [[1000, 500, 200], undefined, ''],
  );
});

void test('what remains unpaid is not taken for the value of the movement', () => {
  for (const [value, rest] of [
    ['قيمة الحركة', 'المتبقي'],
    ['Transaction Amount', 'Remaining'],
  ])
    assert.equal(
      inferMapping(
        file([
          ['التاريخ', 'رقم المستند', value, rest],
          ['2031-05-18', 'INV-119', '8000.00', '3000.00'],
          ['2031-06-05', 'PAY-088', '-5000.00', '0.00'],
        ]),
      ).amount,
      -1,
    );
});

void test('lines the running balance does not count are read, and the doubt is said', () => {
  const day = '13/04/2031';
  const lines = (next: string, beside = '') =>
    read(
      file([
        SPLIT,
        ['10/04/2031', 'INV-700', 'فاتورة', '850.00', '', '850.00'],
        [day, 'INV-701', 'فاتورة شاملة الضريبة', '1150.00', '', '2000.00'],
        [day, 'INV-701', 'صنف', '400.00', '', beside],
        [day, 'INV-701', 'صنف', '600.00', '', ''],
        ['17/04/2031', 'RV-301', 'سند قبض', '', '1400.00', next],
      ]),
    );
  const { rows, doubts } = lines('600.00');
  assert.deepEqual(rows, [2, 3, 4, 5, 6]);
  assert.equal(doubts.length, 1);
  assert.match(doubts[0], /^الصفوف 4, 5 .*الرصيد الجاري متصل من دونها/);
  assert.doesNotMatch(
    localizeEngineText(doubts[0], 'en'),
    /\p{Script=Arabic}/u,
  );
  // A program that prints the balance once for several lines counts them all.
  assert.deepEqual(lines('1600.00').doubts, []);
});

void test('the heading printed again in other words is no movement while the balance goes on', () => {
  const again = (heading: string[], after = '1300.00') =>
    read(
      file([
        SPLIT,
        ['18/05/2031', 'PAY-401', 'دفعة', '2000.00', '', '2000.00'],
        ['21/05/2031', 'INV-811', 'فاتورة', '800.00', '', '2800.00'],
        heading,
        ['24/05/2031', 'PAY-409', 'تحويل', '', '1500.00', after],
      ]),
    );
  const reworded = [
    'تاريخ الحركة',
    'المرجع',
    'التفاصيل',
    'المدين',
    'الدائن',
    'الرصيد الحالي',
  ];
  assert.deepEqual(
    [again(reworded).rows, again(reworded).asked],
    [[2, 3, 5], []],
  );
  // Lines may be missing, or the columns may have changed places.
  assert.deepEqual(again(reworded, '1300.01').asked, [4]);
  const turned = [...reworded];
  [turned[3], turned[4]] = [turned[4], turned[3]];
  // … and then nothing after it is read by the old order either.
  assert.deepEqual(again(turned).asked, [4, 5]);
  assert.deepEqual(again(['المندوب', ...reworded.slice(1)]).asked, [4]);
});

void test('a statement printed from the newest line ends with the balance brought forward', () => {
  const ends = (last: string[], oldest = '27000.00', newest = '19900.00') =>
    read(
      file([
        SPLIT,
        ['2031/10/26', 'RC-452', 'حوالة', '', '7100.00', newest],
        ['2031/10/02', 'SI-940', 'توريد', '4600.00', '', oldest],
        last,
      ]),
    );
  for (const amount of ['', '22400.00']) {
    const { rows, asked, aside } = ends([
      '2031/10/01',
      'OB-10',
      'الرصيد الافتتاحي المرحل من سبتمبر 2031',
      amount,
      '',
      '22400.00',
    ]);
    assert.deepEqual([rows, asked, aside], [[2, 3], [], [4]], amount);
  }
  const last = ['2031/10/01', 'OB-10', 'رصيد سابق', '22400.00', '', '22400.00'];
  assert.deepEqual(ends(last, '27000.01').rows, [2, 3, 4]);
  assert.equal(ends(last, '27000.01').doubts.length, 1);
  // The order of the lines is part of the proof.
  assert.deepEqual(ends(last, '27000.00', '19900.01').rows, [2, 3, 4]);
});

void test('one end of the stated period proves the order of both', () => {
  const period = (text: string) => {
    const source = file([
      [`الفترة: ${text}`, '', '', '', '', ''],
      SPLIT,
      ['13/05/2031', 'INV-801', 'فاتورة', '1000.00', '', '1000.00'],
      ['15/05/2031', 'INV-805', 'فاتورة', '2200.00', '', '3200.00'],
      ['16/05/1911', 'INV-806', 'فاتورة', '100.00', '', '3300.00'],
    ]);
    const { result, rows } = read(source);
    return {
      stated: [result.metadata?.periodStart, result.metadata?.periodEnd],
      unsure: result.warnings.some((text) => text.startsWith('PERIOD_INVALID')),
      early: result.warnings.filter((text) =>
        text.includes('قبل بداية الفترة'),
      ),
      rows,
    };
  };
  const may = period('01/05/2031 إلى 31/05/2031');
  assert.deepEqual(may.stated, ['2031-05-01', '2031-05-31']);
  assert.equal(may.unsure, false);
  // The line left out because of it is named.
  assert.deepEqual(may.rows, [3, 4]);
  assert.equal(may.early.length, 1);
  assert.match(may.early[0], /الصفوف 5 .*2031-05-01/);
  assert.doesNotMatch(
    localizeEngineText(may.early[0], 'en'),
    /\p{Script=Arabic}/u,
  );
  assert.deepEqual(period('05/01/2031 إلى 05/31/2031').stated, [
    '2031-05-01',
    '2031-05-31',
  ]);
  // A period does not run backwards: only one order is left.
  assert.deepEqual(period('12/05/2031 إلى 05/06/2031').stated, [
    '2031-05-12',
    '2031-06-05',
  ]);
  // Both ends read well either way, or run backwards: still not known.
  for (const text of ['01/05/2031 إلى 10/05/2031', '31/05/2031 إلى 01/05/2031'])
    assert.equal(period(text).unsure, true, text);
});

void test('a currency beside an amount in brackets is part of neither', () => {
  const { rows, asked, result } = read(
    file([
      ['التاريخ', 'رقم المستند', 'المبلغ'],
      ['2031-03-01', 'INV-501', 'SAR 3,200.00'],
      ['2031-03-10', 'RCP-088', '(2,100.00) SAR'],
      ['2031-03-22', 'CN-019', 'SAR (350.00)'],
      ['2031-03-28', 'CN-020', '(USD 10.00) SAR'],
    ]),
  );
  assert.deepEqual([rows, asked], [[2, 3, 4], [5]]);
  assert.deepEqual(
    result.transactions.map(({ amount }) => amount),
    [320000, -210000, -35000],
  );
});

void test('an empty date cell is said to be empty', () => {
  const { result } = read(
    file([
      SPLIT,
      ['14/02/2031', 'PO-301', 'فاتورة', '6000.00', '', '6000.00'],
      ['', 'PO-302', 'فاتورة', '1500.00', '', '7500.00'],
      ['19/02/2031', 'PO-310', 'فاتورة', '4200.00', '', '11700.00'],
    ]),
  );
  assert.deepEqual(result.errors.map(({ row }) => row).filter(Boolean), [3]);
  assert.match(
    result.errors.find(({ row }) => row === 3)!.message,
    /خلية التاريخ فارغة/,
  );
});

// The balance a company prints beside its lines is its own arithmetic. What
// follows holds the reading against it, under any of the names it is given.
const BOTH = [
  'التاريخ / Date',
  'المرجع / Ref No',
  'مدين / Debit',
  'دائن / Credit',
];
const both = (heading: string) =>
  file([
    [...BOTH, heading],
    ['01/01/2031', 'OB', '0.00', '0.00', '25,000.00 DR'],
    ['06/01/2031', 'INV-701', '15,000.00', '0.00', '40,000.00 DR'],
    ['15/01/2031', 'REC-210', '0.00', '25,000.00', '15,000.00 DR'],
    ['29/01/2031', 'INV-749', '9,500.00', '0.00', '24,500.00 DR'],
  ]);

void test('the running balance is known by a heading in two languages or with its currency', () => {
  for (const heading of [
    'الرصيد / Balance',
    'الرصيد Balance',
    'Balance\nالرصيد',
    'Running Balance | الرصيد الجاري',
    'Cumulative Bal.',
    'Balance SAR',
    'الرصيد (ر.س)',
    'الرصيد (ريال سعودي)',
    'الرصيد المتبقي',
  ]) {
    const source = both(heading);
    source.sheets[0].rows[1][1] = 'رصيد افتتاحي';
    const { rows, aside } = read(source);
    assert.deepEqual([rows, aside], [[3, 4, 5], [2]], heading);
  }
  // A name that is not the balance alone proves nothing.
  for (const heading of [
    'Balance / Quantity',
    'رصيد المخزون',
    'Balance Sheet',
  ]) {
    const source = both(heading);
    source.sheets[0].rows[1][1] = 'رصيد افتتاحي';
    assert.deepEqual(read(source).aside, [], heading);
  }
});

void test('a second balance in another currency does not hide the first', () => {
  const names = ['Date', 'Debit', 'Balance USD', 'الرصيد', 'Balance'];
  assert.deepEqual(balanceColumns(names.slice(0, 4), [1]), [3]);
  assert.deepEqual(balanceColumns(names.slice(0, 3), [1]), [2]);
  assert.deepEqual(balanceColumns(names.slice(0, 4), [3]), [2]);
  assert.deepEqual(balanceColumns(names, [1]), [3, 4]);
});

const CHAIN = ['التاريخ', 'رقم المستند', 'البيان', 'مدين', 'دائن', 'الرصيد'];
const chain = [
  CHAIN,
  ['14/08/2031', 'S-101', 'فاتورة', '', '5,000.00', '5,000.00'],
  ['15/08/2031', 'S-108', 'فاتورة', '', '3,000.00', '8,000.00'],
  ['20/08/2031', 'CHQ-55', 'سداد بشيك', '4,000.00', '', '4,000.00'],
  ['24/08/2031', 'S-115', 'فاتورة', '', '2,400.00', '6,400.00'],
  ['29/08/2031', 'CN-09', 'إشعار خصم', '400.00', '', '6,000.00'],
];
const note = ['15/09/2031', 'CHQ-77', 'ملاحظة: شيك مؤجل', '6,000.00', '', ''];
const last = 'بعد آخر رصيد في الكشف';
const under = 'تحت سطر المجموع';
const off = 'لا يتحرك بمقدار مبلغها';

void test('a note under the table that looks like a movement is read, and doubted', () => {
  const total = ['', '', 'الإجمالي', '4,400.00', '10,400.00', '6,000.00'];
  const blank = ['', '', '', '', '', ''];
  const { rows, doubts } = read(file([...chain, total, blank, note]));
  assert.deepEqual(rows, [2, 3, 4, 5, 6, 9]);
  assert.equal(doubts.length, 1);
  assert.match(doubts[0], /الصفوف 9 مكتوبة بعد آخر رصيد في الكشف/);
  // Posted lines have their balance: nothing is said of them.
  const posted = note.with(5, '0.00');
  assert.deepEqual(read(file([...chain, posted])).doubts, []);
  // Without a balance column, only the total stands between them.
  const bare = [...chain, total, blank, note].map((row) => row.slice(0, 5));
  const plain = read(file(bare));
  assert.equal(plain.doubts.length, 1);
  assert.match(plain.doubts[0], /الصفوف 9 مكتوبة تحت سطر المجموع/);
  // Lines after a total of a month go on to the next one.
  const months = [
    ...bare.slice(0, 7),
    bare[8],
    ['', '', 'إجمالي الشهر', '6,000.00', ''],
  ];
  assert.ok(!read(file(months)).doubts.some((text) => text.includes(under)));
});

void test('a line the balance does not move with is doubted, and only that line', () => {
  const at = (row: number, column: number, value: string) =>
    chain.map((cells, i) => (i === row ? cells.with(column, value) : cells));
  assert.deepEqual(read(file(chain)).doubts, []);
  // An amount typed over, and a line that fell out.
  const typed = read(file(at(3, 3, '4,500.00')));
  assert.deepEqual(typed.rows, [2, 3, 4, 5, 6]);
  assert.match(typed.doubts.join(), /بجانب الصفوف 4 لا يتحرك/);
  const long = [
    ...chain,
    ['30/08/2031', 'S-118', 'فاتورة', '', '250.00', '6,250.00'],
  ];
  const without = (table: string[][]) => table.filter((_, i) => i !== 3);
  const fallen = read(file(without(long)));
  assert.match(fallen.doubts.join(), /بجانب الصفوف 4 لا يتحرك/);
  // Of a short one, the first line that begins it from nothing counts as well.
  const short = without(chain);
  assert.match(read(file(short)).doubts.join(), /بجانب الصفوف 4 لا يتحرك/);
  // Without it, two steps are too few to call the third one wrong.
  const more = (cells: string[], i: number) =>
    i ? cells.with(5, cells[5].replace(/^/, '1')) : cells;
  assert.deepEqual(read(file(short.map(more))).doubts, []);
  // An amount in the other column moves the balance the other way.
  const turned = at(3, 3, '').map((cells, i) =>
    i === 3 ? cells.with(4, '4,000.00') : cells,
  );
  assert.match(read(file(turned)).doubts.join(), /بجانب الصفوف 4 لا يتحرك/);
  // Newest line first, and a balance that passes zero without its sign.
  const newest = [CHAIN, ...long.slice(1).reverse()];
  assert.deepEqual(read(file(newest)).doubts, []);
  const wrong = newest.map((cells, i) =>
    i === 4 ? cells.with(3, '4,500.00') : cells,
  );
  assert.match(read(file(wrong)).doubts.join(), /بجانب الصفوف 5 لا يتحرك/);
  const over = [
    CHAIN,
    ['14/08/2031', 'S-101', 'فاتورة', '', '5,000.00', '5,000.00'],
    ['15/08/2031', 'P-1', 'سداد', '8,000.00', '', '3,000.00'],
    ['20/08/2031', 'P-2', 'سداد', '1,000.00', '', '4,000.00'],
    ['24/08/2031', 'S-115', 'فاتورة', '', '4,500.00', '500.00'],
    ['29/08/2031', 'S-116', 'فاتورة', '', '100.00', '600.00'],
    ['30/08/2031', 'S-117', 'فاتورة', '', '100.00', '700.00'],
    ['30/08/2031', 'S-118', 'فاتورة', '', '100.00', '800.00'],
    ['30/08/2031', 'S-119', 'فاتورة', '', '100.00', '900.00'],
    ['31/08/2031', 'S-120', 'فاتورة', '', '100.00', '1,000.00'],
  ];
  assert.deepEqual(read(file(over)).doubts, []);
});

void test('one balance for the lines of a day, and a line left out, are no fault', () => {
  const daily = [
    ...chain,
    ['30/08/2031', 'S-120', 'فاتورة', '', '100.00', ''],
    ['30/08/2031', 'S-121', 'فاتورة', '', '200.00', '6,300.00'],
  ];
  assert.deepEqual(read(file(daily)).doubts, []);
  const more = ['31/08/2031', 'S-122', 'فاتورة', '', '100.00', '6,100.00'];
  const out = read(file([...chain, more]), {
    excluded: { '4': 'استبعده المحاسب' },
  });
  assert.deepEqual(out.rows, [2, 3, 5, 6, 7]);
  assert.ok(!out.doubts.some((text) => text.includes(off)));
  // The balance of each invoice is not a running balance.
  const open = [
    CHAIN,
    ['14/08/2031', 'S-101', 'فاتورة', '', '5,000.00', '1,000.00'],
    ['15/08/2031', 'S-108', 'فاتورة', '', '3,000.00', '3,000.00'],
    ['20/08/2031', 'S-109', 'فاتورة', '', '4,000.00', '250.00'],
    ['24/08/2031', 'S-115', 'فاتورة', '', '2,400.00', '2,400.00'],
    ['25/08/2031', 'S-116', 'فاتورة', '', '900.00', ''],
  ];
  const each = read(file(open)).doubts.join();
  assert.ok(![off, last].some((text) => each.includes(text)), each);
});

void test('a running balance is never taken as the amount, whatever its name', () => {
  const rows = [
    ['التاريخ', 'البيان', 'مسحوبات', 'مدفوعات', 'الرصيد المتبقي'],
    ['2031/11/04', 'فاتورة رقم 512', '4,800', '', '8,300'],
    ['2031/11/10', 'استلام نقدي', '', '3,500', '4,800'],
    ['2031/11/16', 'فاتورة رقم 539', '2,750', '', '7,550'],
    ['2031/11/29', 'تحويل رقم 8810', '', '5,000', '2,550'],
  ];
  const mapping = inferMapping(file(rows));
  assert.deepEqual(
    [mapping.amount, mapping.debit, mapping.credit],
    // The two columns it moves by are the movements.
    [-1, 2, 3],
  );
  // What remains of each invoice is still the amount of an open statement.
  const open = [
    ['التاريخ', 'رقم الفاتورة', 'قيمة الفاتورة', 'المسدد منها', 'المتبقي'],
    ['2031/11/04', 'S-512', '4,800', '800', '4,000'],
    ['2031/11/10', 'S-513', '3,500', '', '3,500'],
    ['2031/11/16', 'S-539', '2,750', '750', '2,000'],
  ];
  assert.equal(inferMapping(file(open)).amount, 4);
  // So is the same rent, paid one month and not the next.
  const rent = [
    open[0],
    ...['0', '500', '0', '500', '0', '500'].map((left, i) => [
      `2031/${i + 1}/01`,
      `S-${600 + i}`,
      '500',
      left === '0' ? '500' : '',
      left,
    ]),
  ];
  assert.equal(inferMapping(file(rent)).amount, 4);
  // A balance that falls below zero is still one.
  const below = [
    rows[0],
    ['2031/11/04', 'فاتورة رقم 512', '300', '', '300'],
    ['2031/11/10', 'استلام نقدي', '', '500', '-200'],
    ['2031/11/16', 'استلام نقدي', '', '450', '-650'],
  ];
  assert.equal(inferMapping(file(below)).amount, -1);
});

void test('a balance carried over by any of its words is doubted when it is read', () => {
  const carried = ['24/08/2031', '', 'رصيد مدوّر', '', '4,000.00', '4,000.00'];
  const { rows, doubts } = read(
    file([...chain.slice(0, 4), carried, ...chain.slice(4)]),
  );
  assert.deepEqual(rows, [2, 3, 4, 5, 6, 7]);
  assert.match(doubts.join(), /الصفوف 5 مكتوب فيها رصيد افتتاحي أو سابق/);
  for (const text of doubts)
    assert.doesNotMatch(localizeEngineText(text, 'en'), /[ء-ي]/, text);
});

void test('the heading printed again over the same columns changes nothing', () => {
  const HEAD = ['التاريخ', 'رقم الفاتورة', 'الرصيد المتبقي'];
  const { rows, asked } = read(
    file([
      HEAD,
      ['2031/11/04', 'S-512', '4,000'],
      ['2031/11/10', 'S-513', '3,500'],
      HEAD,
      ['2031/11/16', 'S-539', '2,000'],
    ]),
  );
  assert.deepEqual([rows, asked], [[2, 3, 5], []]);
});

void test('a heading in two languages is known however its parts are joined', () => {
  const joined: [string, (a: string, b: string) => string][] = [
    ['a mark', (a, b) => `${a}/${b}`],
    ['a new line', (a, b) => `${a}\n${b}`],
    ['a space', (a, b) => `${a} ${b}`],
    ['a dash', (a, b) => `${a} - ${b}`],
    ['brackets', (a, b) => `${a} (${b})`],
    ['a bar', (a, b) => `${b} | ${a}`],
    ['the other order', (a, b) => `${b}\n${a}`],
  ];
  const line = ['14/08/2031', 'S-101', 'توريد', '100.00', '', '100.00'];
  for (const [name, join] of joined) {
    const heading = [
      join('التاريخ', 'Date'),
      join('رقم المستند', 'Doc No.'),
      join('البيان', 'Description'),
      join('مدين (ر.س)', 'Debit (SAR)'),
      join('دائن', 'Credit SAR'),
      join('الرصيد', 'Balance'),
    ];
    const m = inferMapping(file([heading, line]));
    assert.deepEqual(
      [m.header, m.date, m.reference, m.description, m.debit, m.credit, m.mode],
      [0, 0, 1, 2, 3, 4, 'split'],
      name,
    );
    assert.deepEqual(balanceColumns(heading, [3, 4]), [5], name);
  }
});

void test('the number of the supplier is known in two languages beside an own one', () => {
  const rows = [
    ['التاريخ', 'رقم المستند', 'مرجع المورد\nSupplier Reference', 'المبلغ'],
    ['14/08/2031', 'JV-1', 'S-101', '100.00'],
  ];
  assert.equal(inferMapping(file(rows)).reference, 2);
});

void test('a heading whose two languages disagree names nothing', () => {
  const amount = (heading: string) =>
    inferMapping(
      file([
        ['التاريخ', 'رقم المستند', heading],
        ['14/08/2031', 'S-101', '100.00'],
      ]),
    ).amount;
  assert.equal(amount('المبلغ\nAmount'), 2);
  for (const heading of [
    'المبلغ\nQuantity',
    'الكمية\nAmount',
    'المبلغ Date',
    'المبلغ Amount المبلغ',
    'المبلغ (ر.س)\nAmount (USD)',
  ])
    assert.equal(amount(heading), -1, heading);
  // The currency in the first part is held against the scope like any other.
  const rial = file([
    ['التاريخ', 'رقم المستند', 'المبلغ (ر.ع.)\nAmount'],
    ['14/08/2031', 'S-101', '100.00'],
  ]);
  assert.throws(() => read(rial), /عملة عنوان المبلغ/);
  // "Net" beside a company's own amount stays a question in two languages too.
  const net = file([
    ['التاريخ\nDate', 'رقم المستند', 'الصافي\nNet', 'Betrag'],
    ['14/08/2031', 'S-101', '100.00', '115.00'],
    ['15/08/2031', 'S-102', '200.00', '230.00'],
  ]);
  assert.equal(inferMapping(net).amount, -1);
});

const TALLY = ['Date', 'Particulars', 'Vch Type', 'Vch No.', 'Debit', 'Credit'];
const tally = [
  TALLY,
  ['13-May-2031', 'To Opening Balance', '', '', '45,000.00', ''],
  ['16-May-2031', 'By Sales', 'Sales', 'INV/104', '28,500.00', ''],
  ['21-May-2031', 'To Bank', 'Receipt', 'RCP/042', '', '40,000.00'],
  ['14-Jun-2031', 'By Sales', 'Sales', 'INV/158', '19,250.00', ''],
  ['', 'Total', '', '', '92,750.00', '40,000.00'],
  ['28-Jun-2031', 'By Closing Balance', '', '', '', '52,750.00'],
  ['', '', '', '', '92,750.00', '92,750.00'],
];

void test('the two balances of a ledger printed as lines prove each other', () => {
  const { rows, asked, aside, doubts } = read(file(tally));
  assert.deepEqual([rows, asked], [[3, 4, 5], []]);
  assert.deepEqual(
    aside.toSorted((a, b) => a - b),
    [2, 6, 7, 8],
  );
  assert.deepEqual(doubts, []);
  // A figure that does not close the ledger proves neither: both are doubted.
  const off = tally
    .slice(0, 7)
    .map((row, i) => (i === 6 ? row.with(5, '52,000.00') : row));
  const open = read(file(off));
  assert.deepEqual(open.rows, [2, 3, 4, 5, 7]);
  assert.match(open.doubts.join(), /الصفوف 2 مكتوب فيها رصيد افتتاحي/);
  assert.match(open.doubts.join(), /الصفوف 7 مكتوب فيها رصيد ختامي/);
  assert.equal(open.doubts.length, 2);
  for (const text of open.doubts)
    assert.doesNotMatch(localizeEngineText(text, 'en'), /[ء-ي]/, text);
  // A document number of its own keeps a line, whatever its words.
  const numbered = tally.map((row, i) => (i === 1 ? row.with(3, 'JV-9') : row));
  assert.ok(read(file(numbered)).rows.includes(2));
});

void test('an opening balance is proven where the balance is printed once a day', () => {
  const day = (first: string) => [
    CHAIN,
    ['13/08/2031', '0', 'رصيد افتتاحي', '', '', first],
    ['14/08/2031', 'S-101', 'فاتورة', '2,400.00', '', ''],
    ['14/08/2031', 'S-102', 'فاتورة', '1,600.00', '', ''],
    ['14/08/2031', 'P-801', 'سداد', '', '3,000.00', '6,000.00'],
    ['17/08/2031', 'S-109', 'فاتورة', '4,500.00', '', '10,500.00'],
  ];
  const { rows, asked, aside } = read(file(day('5,000.00')));
  assert.deepEqual([rows, asked, aside], [[3, 4, 5, 6], [], [2]]);
  assert.deepEqual(read(file(day('5,100.00'))).asked, [2]);
  // A hidden line before the first printed balance is not part of a proof.
  const veiled = file(day('5,000.00'));
  veiled.sheets[0].hiddenRows = [4];
  assert.ok(!read(veiled).aside.includes(2));
  // Newest line first, with a total under the opening balance.
  const newest = [
    CHAIN,
    ...day('5,000.00').slice(2).reverse(),
    ['13/08/2031', 'OB', 'رصيد افتتاحي', '', '', '5,000.00'],
    ['', '', 'مجاميع الفترة', '8,500.00', '3,000.00', '10,500.00'],
  ]
    .map((row) => (row[1] === 'S-101' ? row.with(5, '7,400.00') : row))
    .map((row) => (row[1] === 'S-102' ? row.with(5, '9,000.00') : row));
  const up = read(file(newest));
  assert.deepEqual(
    [up.rows, up.asked, up.aside.includes(6)],
    [[2, 3, 4, 5], [], true],
  );
});
