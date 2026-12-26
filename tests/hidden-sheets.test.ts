import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { compare, normalizeSource } from '../lib/reconciliation/core.ts';
import { exportWorkbook, readFile } from '../lib/reconciliation/io.ts';
import {
  getMappedImportIssues,
  selectImportMapping,
} from '../lib/reconciliation/import-selection.ts';
import { suggestPreparation } from '../lib/reconciliation/prepare-table.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import {
  isHiddenSheet,
  sheetChoices,
} from '../lib/reconciliation/sheet-visibility.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';

// A company ledger printed from a template: one sheet in view, and the lists
// and older periods the template keeps hidden. All names and figures are made up.
type State = 'visible' | 'hidden' | 'veryHidden';
type Table = (string | number)[][];
const scope = { ...demoScope, confirmed: true, coverageConfirmed: true };
const head = ['Date', 'Reference', 'Description', 'Amount'];
const ledger: Table = [
  head,
  ['2026-08-01', 'SYN-101', 'Invoice', 1150],
  ['2026-08-05', 'SYN-102', 'Invoice', 230.5],
  ['2026-08-09', 'SYN-103', 'Invoice', 90],
];
const older: Table = [head, ['2025-01-01', 'SYN-101', 'Invoice', 7]];
const lists: Table = [
  ['Code', 'Name'],
  ['A', 'Synthetic'],
];

async function bytesOf(sheets: [string, State, Table][]) {
  const book = new ExcelJS.Workbook();
  for (const [name, state, rows] of sheets)
    book.addWorksheet(name, { state }).addRows(rows);
  return new Uint8Array(await book.xlsx.writeBuffer()).buffer as ArrayBuffer;
}
const read = async (sheets: [string, State, Table][]) =>
  readFile('synthetic-company.xlsx', await bytesOf(sheets));
const many = (n: number, state: State, rows: Table = lists) =>
  Array.from(
    { length: n },
    (_, i): [string, State, Table] => [`${state} ${i + 1}`, state, rows],
  );
const template: [string, State, Table][] = [
  ...many(25, 'hidden'),
  ['Ledger', 'visible', ledger],
  ...many(25, 'veryHidden', older),
];
const csv = async (rows: Table) =>
  readFile(
    'synthetic-supplier.csv',
    new TextEncoder().encode(rows.map((row) => row.join(',')).join('\n'))
      .buffer as ArrayBuffer,
  );

void test('a ledger among fifty hidden template sheets is read, matched, exported and restored', async () => {
  const files: [
    Awaited<ReturnType<typeof read>>,
    Awaited<ReturnType<typeof read>>,
  ] = [await csv(ledger), await read(template)];
  assert.equal(files[1].sheets.length, 51);
  assert.equal(files[1].sheets.filter(isHiddenSheet).length, 50);

  const selection = selectImportMapping(files[1], 'ledger');
  assert.equal(selection.kind, 'unique-table');
  assert.equal(selection.mapping.sheet, 25);
  assert.deepEqual(getMappedImportIssues(files[1], selection.mapping), []);

  const mappings = [
    selectImportMapping(files[0], 'supplier').mapping,
    selection.mapping,
  ] as const;
  const supplier = normalizeSource(files[0], mappings[0], scope, 'supplier');
  const company = normalizeSource(files[1], mappings[1], scope, 'ledger');
  assert.deepEqual([supplier.errors, company.errors], [[], []]);
  assert.equal(company.total, 147050);
  const result = compare(supplier, company, scope);
  assert.equal(result.matches.length, 3);

  const review = { checked: true, name: 'Synthetic reviewer', notes: '' };
  const exported = await exportWorkbook(result, files, review);
  assert.ok(exported.byteLength > 0);
  const saved = await saveSession({
    files,
    mappings: [mappings[0], mappings[1]],
    scope,
    decisions: [],
    rejected: [],
    events: [],
    review,
  });
  const restored = await restoreSession(saved);
  assert.equal(restored.files[1].sheets.length, 51);
  assert.equal(restored.mappings[1].sheet, 25);
});

void test('a hidden sheet is never chosen over one in view, and never relied on when chosen', async () => {
  const two = await read([
    ['Old', 'hidden', older],
    ['January', 'visible', ledger],
    ['February', 'visible', ledger],
  ]);
  assert.equal(selectImportMapping(two, 'ledger').kind, 'choose-sheet');
  assert.match(selectImportMapping(two, 'ledger').notice, /أكثر من ورقة/);

  const hiddenOnly = await read([
    ['Cover', 'visible', [['Read me']]],
    ['Old', 'hidden', older],
  ]);
  assert.equal(selectImportMapping(hiddenOnly, 'ledger').kind, 'choose-sheet');
  const { mapping } = selectImportMapping(await read([['Old', 'visible', older]]), 'ledger');
  const refused = normalizeSource(
    hiddenOnly,
    { ...mapping, sheet: 1 },
    scope,
    'ledger',
  );
  assert.equal(refused.transactions.length, 0);
  assert.ok(refused.errors.length);

  const headers = ['date', 'reference', 'amount'];
  const prepared = await read([
    ['Old', 'hidden', older],
    ['Ledger', 'visible', ledger],
  ]);
  assert.equal(suggestPreparation(prepared, headers).sheet, 1);
  assert.equal(suggestPreparation(hiddenOnly, headers).sheet, 1);
});

void test('the list of sheets shows those in view first and names the hidden ones', async () => {
  const file = await read([
    ['Lists', 'hidden', lists],
    ['Ledger', 'visible', ledger],
    ['Old', 'veryHidden', older],
    ['Blank', 'hidden', []],
    ['Notes', 'visible', [['Synthetic']]],
  ]);
  assert.deepEqual(sheetChoices(file.sheets, 'hidden'), [
    ['1', 'Ledger'],
    ['4', 'Notes'],
    ['0', 'Lists (hidden)'],
    ['2', 'Old (hidden)'],
    ['3', 'Blank'],
  ]);
});

void test('two hundred and fifty-five sheets are read; one more is refused, saying how many are hidden', async () => {
  const full = await read([
    ['Ledger', 'visible', ledger],
    ...many(254, 'hidden'),
  ]);
  assert.equal(full.sheets.length, 255);
  assert.equal(selectImportMapping(full, 'ledger').mapping.sheet, 0);

  const refusal = async (sheets: [string, State, Table][]) => {
    const bytes = await bytesOf(sheets);
    let message = '';
    await assert.rejects(readFile('synthetic-company.xlsx', bytes), (error) => {
      message = (error as Error).message;
      return true;
    });
    return message;
  };
  const visible = await refusal(many(256, 'visible'));
  assert.equal(visible, 'الحد 255 ورقة في الملف');
  assert.equal(localizeEngineText(visible, 'en'), 'The limit is 255 sheets per file');
  const hidden = await refusal([
    ...many(6, 'visible'),
    ...many(200, 'hidden'),
    ...many(54, 'veryHidden'),
  ]);
  assert.match(hidden, /255 ورقة في الملف، وعدد أوراق هذا الملف 260، منها 254 مخفية/);
  assert.equal(
    localizeEngineText(hidden, 'en'),
    'The limit is 255 sheets per file. This file has 260, of which 254 are hidden. Copy the statement sheet to a new file and upload that.',
  );
});
