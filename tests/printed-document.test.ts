import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { exportWorkbook, readFile } from '../lib/reconciliation/io.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import { inferMapping, normalizeSource } from '../lib/reconciliation/core.ts';
import { suggestFormats } from '../lib/reconciliation/format-inference.ts';
import {
  PRINTED_DOCUMENT_RULE,
  printedDocumentNumber,
} from '../lib/reconciliation/printed-document.ts';
import {
  getMappedImportIssues,
  readSheetMapping,
  selectImportMapping,
} from '../lib/reconciliation/import-selection.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type { Mapping, Scope, SourceFile } from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, document or amount is real. The
// shape is what Odoo prints for a customer, and what a buyer's own books show.
type Row = (string | number)[];
const scope: Scope = {
  ...demoScope,
  cutoff: '2026-11-30',
  confirmed: true,
  coverageConfirmed: true,
};
async function book(name: string, rows: Row[], cells: Record<string, string> = {}): Promise<SourceFile> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  for (const row of rows) sheet.addRow(row);
  const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
  const path = 'xl/worksheets/sheet1.xml';
  let xml = await zip.file(path)!.async('string');
  for (const [cell, stored] of Object.entries(cells)) {
    const at = new RegExp(`(<c r="${cell}"[^>]*><v>)[^<]*`);
    assert.match(xml, at);
    xml = xml.replace(at, `$1${stored}`);
  }
  zip.file(path, xml);
  return readFile(`${name}.xlsx`, await zip.generateAsync({ type: 'arraybuffer' }));
}
const statementHead = ['المرجع', 'دفتر اليومية', 'تاريخ الفاتورة', 'المدين', 'الدائن', 'الرصيد'];
const ledgerHead = ['Doc. Type', 'Doc Date', 'Doc. No', 'Debit', 'Credit', 'Balance'];
const statement = (rows: Row[], cells?: Record<string, string>) =>
  book('Statement', [statementHead, ...rows], cells);
const ledger = (rows: Row[], cells?: Record<string, string>) =>
  book('Ledger', [ledgerHead, ...rows], cells);
const invoice = (number: string, date: string, amount: number): Row => [number, 'INV', date, amount, '', ''];
const posted = (number: string, date: string, amount: number): Row => ['INV', date, number, 0, amount, ''];
const read = (file: SourceFile, change: Partial<Mapping> = {}) => {
  const mapping = { ...inferMapping(file, 0), multiplier: 1 as const, ...change };
  return normalizeSource(file, mapping, scope, 'supplier');
};
// The independent check refuses a result that approves more than the rows
// prove. That refusal is a failed expectation here, not an accident of the test.
const compared = (a: SourceFile, b: SourceFile, rejected: string[] = []) => {
  let result!: ReturnType<typeof reconcileSupplierStatement>['result'];
  assert.doesNotThrow(() => {
    result = reconcileSupplierStatement({
      files: [a, b],
      mappings: [
        { ...inferMapping(a, 0), multiplier: 1 },
        { ...inferMapping(b, 0), reference: 2, multiplier: -1 },
      ],
      scope,
      decisions: [],
      rejected,
    }).result;
  });
  return result;
};

void test('an amount Excel spells with its 17 digits is the amount it shows', async () => {
  const file = await statement(
    [
      invoice('INV/2026/70001', '2026-11-02', 734125.3),
      invoice('INV/2026/70002', '2026-11-03', 9241.56),
      ['RFND/2026/70003', 'INV', '2026-11-04', '', 731.19, ''],
    ],
    { D2: '734125.30000000005', D3: '9241.5599999999995', E4: '731.19000000000005' },
  );
  assert.ok(file.sheets[0].cellIssues?.['2:4']?.length, 'the note stays on record');
  const result = read(file);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.transactions.map((t) => t.amount), [73412530, 924156, -73119]);
  assert.deepEqual(getMappedImportIssues(file, inferMapping(file, 0)), []);
  assert.equal(getMappedImportIssues(file, { ...inferMapping(file, 0), reference: 3 }).length, 2);
  const formats = suggestFormats(file, inferMapping(file, 0), 2).numberFormat;
  assert.deepEqual(formats.unreadRows, []);
});

void test('digits Excel would not write, extra decimals and document numbers stay refused', async () => {
  const one = (stored: string) =>
    statement([invoice('INV/2026/70001', '2026-11-02', 1), invoice('INV/2026/70002', '2026-11-03', 5)], { D2: stored });
  for (const stored of [
    '734125.3000000000099',
    '734125.29999999999',
    '123.4500000000000001',
    '9007199254740.991',
    '90071992547409936',
    // The full spelling of 10.005: one decimal more than the currency has.
    '10.005000000000001',
  ]) {
    const file = await one(stored);
    if (stored === '90071992547409936')
      assert.equal(file.sheets[0].numericCells?.['2:4']?.fullSpelling, undefined);
    const result = read(file);
    assert.deepEqual(result.transactions.map((t) => t.amount), [500], stored);
    assert.equal(result.errors.length, 1, stored);
  }
  const numbered = await statement(
    [[1, 'INV', '2026-11-02', 10, '', ''], [2, 'INV', '2026-11-03', 20, '', '']],
    { A2: '1709.0999999999999' },
  );
  const refusals = read(numbered).errors.map((e) => e.message);
  assert.equal(refusals.length, 1);
  assert.match(refusals[0], /دقة القيمة الأصلية في A2/);
});

void test('an opening balance printed where a document number belongs is not a movement', async () => {
  const opening = (balance: string | number, label = 'الرصيد الافتتاحي'): Row => [label, 'إفتتاحي', '2026-11-01', 979.5, '', balance];
  const movement: Row = ['INV/2026/70001', 'INV', '2026-11-02', 100, '', 1079.5];
  const result = read(await statement([opening(979.5), movement]));
  assert.deepEqual(result.transactions.map((t) => t.amount), [10000]);
  assert.ok(result.excluded.some((e) => e.row === 2 && e.kind === 'non-movement'));
  // Without the balance to prove it, after a movement, or under another name,
  // it stays in front of the accountant.
  for (const rows of [
    [opening(900), movement],
    [opening(''), movement],
    [movement, opening(979.5)],
    [opening(979.5, 'INV/2026/70000'), movement],
  ])
    assert.equal(read(await statement(rows)).transactions.length, 2);
});

void test('only a full number of letters, year and serial is a printed document number', () => {
  for (const [text, number] of [
    ['INV/2026/70011', 'INV/2026/70011'],
    ['INV/2026/70011 (5550001)', 'INV/2026/70011'],
    ['inv-2026-70011', 'INV/2026/70011'],
    ['RTV-RFND/2026/70012', 'RFND/2026/70012'],
    ['RFND/2026/70013 (مردود من الفاتورة INV/2026/70014)', 'RFND/2026/70013'],
    ['BNK/2026/03/70015', 'BNK/2026/03/70015'],
  ])
    assert.equal(printedDocumentNumber(text), number, text);
  for (const text of [
    '',
    '4417',
    '2026/70016',
    'INV-70011',
    'INV/2026/71',
    'INV/1826/70011',
    'INV/2026-70011',
    'INV/2026/70011-A',
    'INV/2026/70011 5550001',
    'مردود INV/2026/70011',
    'AB-INV-RTV/2026/70011',
    'INV/2026/70011/2',
  ])
    assert.equal(printedDocumentNumber(text), undefined, text);
});

void test('two rows that print one number differently come up together, never approved', async () => {
  const result = compared(
    await statement([
      invoice('INV/2026/70001 (5550001)', '2026-11-02', 100),
      invoice('INV/2026/70002 (3041414)', '2026-11-03', 200),
      ['RFND/2026/70003 (مردود INV/2026/70001)', 'INV', '2026-11-05', '', 30, ''],
      invoice('INV/2026/70004 (5550002)', '2026-11-06', 400),
    ]),
    await ledger([
      posted('INV/2026/70001', '2026-11-28', 100),
      posted('INV-2026-70002', '2026-11-04', 201.5),
      ['CM', '2026-11-05', 'RTV-RFND/2026/70003', 30, 0, ''],
      posted('INV/2026/70044', '2026-11-06', 400),
    ]),
  );
  assert.equal(result.matches.length, 0);
  const together = result.cases.filter((c) => c.matchingRule === PRINTED_DOCUMENT_RULE);
  assert.deepEqual(
    together.map((c) => [c.classification, c.status, c.variance]),
    [
      ['AMBIGUOUS_CANDIDATE', 'Needs Review', 0],
      ['AMOUNT_VARIANCE', 'Needs Review', -150],
      ['AMBIGUOUS_CANDIDATE', 'Needs Review', 0],
    ],
  );
  assert.match(together[0].evidence[0], /فرق التاريخ 26 يوم/);
  assert.match(together[1].evidence[1], /فرق المبلغ -1\.50 SAR/);
  for (const line of together.flatMap((c) => c.evidence))
    assert.doesNotMatch(
      localizeEngineText(line, 'en').replace(/RFND[^/]*[/]2026[/]70003 \([^)]*\)/g, ''),
      /\p{Script=Arabic}/u,
      line,
    );
  assert.equal(result.supplierOnly.length, 1);
});

void test('a repeated number, an opposite sign or a refusal leaves the rows apart', async () => {
  const pairs = async (a: Row[], b: Row[], rejected: string[] = []) =>
    compared(await statement(a), await ledger(b), rejected).cases;
  const together = (cases: Awaited<ReturnType<typeof pairs>>) =>
    cases.filter((c) => c.matchingRule === PRINTED_DOCUMENT_RULE).length;
  const a = invoice('INV/2026/70001 (5550001)', '2026-11-02', 100);
  const b = posted('INV/2026/70001', '2026-11-28', 100);
  assert.equal(together(await pairs([a], [b])), 1);
  assert.equal(together(await pairs([a, invoice('INV/2026/70001 (x)', '2026-11-09', 7)], [b])), 0);
  assert.equal(together(await pairs([a], [b, posted('RTV-INV/2026/70001', '2026-11-29', 7)])), 0);
  assert.equal(together(await pairs([a], [['CM', '2026-11-28', 'INV/2026/70001', 100, 0, '']])), 0);
  const refused = await pairs([a], [b], ['supplier:0:2|ledger:0:2']);
  assert.equal(together(refused), 0);
  assert.deepEqual(refused.map((c) => c.status), ['Rejected']);
  // The same text on both sides is not this rule's: near in date the
  // usual rules hold, and far from it the number alone shows the two rows as one pair (0.4.73).
  for (const [date, statuses] of [
    ['2026-11-28', ['Needs Review']],
    ['2026-11-02', ['Needs Review']],
  ] as const) {
    const same = await pairs([invoice('INV/2026/70001', date, 100)], [b]);
    assert.equal(together(same), 0);
    assert.deepEqual(same.map((c) => c.status), [...statuses]);
  }
});

const plainFile = (...sheets: [string, Row[]][]): SourceFile => ({
  name: 'books.csv',
  sheets: sheets.map(([name, rows]) => ({
    name,
    rows: rows.map((row) => row.map(String)),
    formulaRows: [],
    hiddenRows: [],
  })),
});
void test('beside a voucher number the column of document numbers is the reference', () => {
  const chosen = (heading: string[], documents = ['INV-1', 'INV-2']) => {
    const rows: Row[] = [
      ['Date', ...heading, 'Debit', 'Credit'],
      ...documents.map((number, i) => [
        `2026-11-0${i + 1}`,
        `V-${i}`,
        number,
        ...heading.slice(2).map((_, n) => `X-${n}${i}`),
        10 + i,
        '',
      ]),
    ];
    const { reference } = readSheetMapping(plainFile(['Books', rows]), 'ledger', 0);
    return reference < 0 ? undefined : rows[0][reference];
  };
  assert.equal(chosen(['Voucher No.', 'Doc. No']), 'Doc. No');
  assert.equal(chosen(['AP Voucher', 'Invoice No']), 'Invoice No');
  assert.equal(chosen(['رقم السند', 'رقم المستند']), 'رقم المستند');
  // A gap in the numbers, another column that could name the document, or no
  // voucher number beside it: left to the accountant.
  assert.equal(chosen(['Voucher No.', 'Doc. No'], ['INV-1', '']), undefined);
  assert.equal(chosen(['Voucher No.', 'Doc. No', 'Reference']), undefined);
  assert.equal(chosen(['Voucher No.', 'Doc. No', 'Invoice No']), undefined);
  assert.equal(chosen(['Voucher', 'Reference']), undefined);
  // A stretched Arabic heading is the same heading.
  assert.equal(chosen(['رقم السنـد', 'رقم المستنـد']), 'رقم المستنـد');
  assert.equal(chosen(['رقم السند', 'رقم المستند', 'المرجـع']), undefined);
});

void test('stretched Arabic headings are read as the plain ones', () => {
  const read = (heading: string[]) =>
    selectImportMapping(
      plainFile(['كشف', [heading, ['2026-11-01', 'ف-1', 'توريد', 10, ''], ['2026-11-02', 'ف-2', 'سداد', '', 5]]]),
      'ledger',
    ).mapping;
  const plain = read(['التاريخ', 'المرجع', 'البيان', 'مدين', 'دائن']);
  assert.deepEqual([plain.date, plain.reference, plain.description, plain.debit, plain.credit], [0, 1, 2, 3, 4]);
  assert.deepEqual(read(['التـاريـخ', 'المرجـع', 'البيـان', 'مـديـن', 'دائـن']), plain);
});

void test('a sheet picked among many reads as it does alone', () => {
  const rows: Row[] = [
    ['Date', 'Voucher No.', 'Doc. No', 'Supplier Inv No', 'Debit', 'Credit'],
    ['2026-11-01', 'V-1', 'D-1', 'INV-1', 10, ''],
    ['2026-11-02', 'V-2', 'D-2', 'INV-2', 20, ''],
  ];
  const many = plainFile(['One', rows], ['Two', rows]);
  assert.equal(selectImportMapping(many, 'ledger').kind, 'choose-sheet');
  const alone = selectImportMapping(plainFile(['One', rows]), 'ledger').mapping;
  assert.equal(alone.reference, 3);
  assert.deepEqual(readSheetMapping(many, 'ledger', 1), { ...alone, sheet: 1 });
});

void test('the session and the workpaper keep the pair and the amount Excel spelled out', async () => {
  const files: [SourceFile, SourceFile] = [
    await statement([invoice('INV/2026/70001 (5550001)', '2026-11-02', 9241.56)], { D2: '9241.5599999999995' }),
    await ledger([posted('INV-2026-70001', '2026-11-28', 9241.56)], { E2: '9241.5599999999995' }),
  ];
  const mappings: [Mapping, Mapping] = [
    { ...inferMapping(files[0], 0), multiplier: 1 },
    { ...inferMapping(files[1], 0), reference: 2, multiplier: -1 },
  ];
  const state = { files, mappings, scope, decisions: [], rejected: [] };
  const { result } = reconcileSupplierStatement(state);
  assert.deepEqual(result.cases.map((c) => c.matchingRule), [PRINTED_DOCUMENT_RULE]);
  const review = { checked: false, name: '', notes: '' };
  const restored = await restoreSession(await saveSession({ ...state, events: [], review }));
  assert.deepEqual(restored.result.cases, result.cases);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await exportWorkbook(result, files, review));
  const cells: unknown[] = [];
  workbook.eachSheet((sheet) => sheet.eachRow((row) => row.eachCell((cell) => cells.push(cell.value))));
  assert.ok(cells.includes(PRINTED_DOCUMENT_RULE));
  assert.ok(cells.includes(9241.56));
  // The accountant confirms it, and only then is it a match.
  const confirmed = reconcileSupplierStatement({
    ...state,
    decisions: [{ supplierId: 'supplier:0:2', ledgerId: 'ledger:0:2', note: 'Same invoice' }],
  }).result;
  assert.deepEqual(confirmed.matches.map((m) => m.kind), ['manual']);
});

void test('a workbook without the text of its cells is refused, not read as numbers', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Ledger');
  sheet.addRow(['Date', 'Reference', 'Debit', 'Credit']);
  sheet.addRow(['2026-11-01', 'INV-1', 10, null]);
  const bytes = await workbook.xlsx.writeBuffer();
  const read = async (change: (zip: JSZip) => unknown) => {
    const zip = await JSZip.loadAsync(bytes);
    await change(zip);
    return readFile('ledger.xlsx', await zip.generateAsync({ type: 'arraybuffer' }));
  };
  assert.equal((await read(() => undefined)).sheets[0].rows[1][1], 'INV-1');
  const missing = /^نصوص الخلايا ناقصة/;
  await assert.rejects(read((zip) => zip.remove('xl/sharedStrings.xml')), (e: Error) => missing.test(e.message));
  // One text fewer than the sheet asks for: the last cell would read as empty.
  const part = 'xl/sharedStrings.xml';
  await assert.rejects(
    read(async (zip) =>
      zip.file(part, (await zip.file(part)!.async('string')).replace(/<si>(?:(?!<si>).)*<\/si>(?=<\/sst>)/s, '')),
    ),
    (e: Error) => missing.test(e.message),
  );
  const english = localizeEngineText('نصوص الخلايا ناقصة في ملف Excel؛ لا يمكن قراءة الجدول دونها. احفظ الملف من جديد ثم ارفعه.', 'en');
  assert.match(english, /missing the text of its cells/);
});
