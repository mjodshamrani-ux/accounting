import assert from 'node:assert/strict';
import test from 'node:test';
import { documentCodes } from '../lib/reconciliation/document-codes.ts';
import { templatePatch } from '../lib/reconciliation/mapping-template.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import {
  defaultMapping,
  type Mapping,
  type SourceFile,
} from '../lib/reconciliation/types.ts';
import { readFile } from '../lib/reconciliation/io.ts';

const open = async (name: string, rows: string[][]): Promise<SourceFile> =>
  readFile(
    name,
    new TextEncoder().encode(rows.map((r) => r.join(',')).join('\r\n'))
      .buffer as ArrayBuffer,
  );
const scope = {
  supplier: 'Palm Trading Co',
  entity: 'Noor Company',
  account: '2100',
  currency: 'SAR',
  decimals: 2,
  cutoff: '2026-08-31',
  dateWindow: 2,
  confirmed: true,
  coverageConfirmed: false,
};
const statement = [
  ['Date', 'Reference', 'Amount'],
  ['2026-08-13', 'INV-20413', '11500.00'],
  ['2026-08-24', 'CN-3071', '-575.00'],
];
const base: Partial<Mapping> = {
  header: 0,
  date: 0,
  reference: 1,
  amount: 2,
  mode: 'signed',
  multiplier: 1,
};
const run = async (
  ledger: string[][],
  extra: Partial<Mapping> = {},
  other = statement,
) => {
  const files = [
    await open('statement.csv', other),
    await open('ledger.csv', ledger),
  ] as const;
  return reconcileSupplierStatement({
    files,
    mappings: [
      { ...defaultMapping(), ...base },
      { ...defaultMapping(), ...base, ...extra },
    ],
    scope,
  } as Parameters<typeof reconcileSupplierStatement>[0]).result;
};
const sap = [
  ['Date', 'Reference', 'Amount', 'Document Type'],
  ['2026-08-13', 'INV-20413', '11500.00', 'KR'],
  ['2026-08-24', 'CN-3071', '-575.00', 'KG'],
];
const answered = {
  header: 'Document Type',
  meanings: { KR: 'Invoice', KG: 'Credit Note' },
} as const;

void test('codes the vocabulary does not know are listed once each, known labels are not', async () => {
  const file = await open('l.csv', [
    ...sap,
    ['2026-08-25', 'INV-9', '5.00', 'KR'],
    ['2026-08-26', 'INV-10', '5.00', 'Bill'],
    ['', 'note', '', 'ZZ'],
  ]);
  const mapping = { ...defaultMapping(), ...base } as Mapping;
  assert.deepEqual(documentCodes(file, mapping), {
    header: 'Document Type',
    codes: [
      { code: 'KR', rows: 2, usual: 'Invoice' },
      { code: 'KG', rows: 1, usual: 'Credit Note' },
    ],
  });
});

void test('the word beside a balance brought forward is not a kind of document', async () => {
  const file = await open('l.csv', [
    sap[0],
    ['2026-08-01', 'الرصيد الافتتاحي', '900.00', 'إفتتاحي'],
    ...sap.slice(1),
  ]);
  const found = documentCodes(file, {
    ...defaultMapping(),
    ...base,
  } as Mapping);
  assert.deepEqual(
    found?.codes.map(({ code }) => code),
    ['KR', 'KG'],
  );
});

void test('an unexplained code is never matched; the stated meaning lets it match', async () => {
  const before = await run(sap);
  assert.equal(before.matches.length, 0);
  assert.equal(before.caseCounts.needsReviewCases, 2);
  const after = await run(sap, { documentTypes: answered });
  assert.equal(after.matches.length, 2);
  assert.equal(after.ledger.transactions[1].documentType, 'Credit Note');
  assert.ok(
    after.ledger.transactions[0].retainedEvidence?.some(
      (e) => e.field === 'documentTypeLabel' && e.value === 'KR',
    ),
    'the code itself stays in the evidence',
  );
});

void test('an answer covers its own heading, its own code and a known role only', async () => {
  const none = async (documentTypes: unknown) =>
    (await run(sap, { documentTypes } as Partial<Mapping>)).matches.length;
  assert.equal(await none({ ...answered, header: 'Type' }), 0);
  assert.equal(await none({ ...answered, meanings: { KR: 'Invoice' } }), 1);
  assert.equal(await none({ ...answered, meanings: { KR: 'Anything' } }), 0);
  assert.equal(await none({ ...answered, meanings: { kr: 'Invoice' } }), 0);
  assert.equal(await none({ header: 'Document Type', meanings: null }), 0);
});

void test('a stated credit note over an invoice amount does not hide the difference', async () => {
  const wrong = sap.map((r) => [...r]);
  wrong[1][2] = '11500.01';
  const result = await run(wrong, { documentTypes: answered });
  assert.equal(result.matches.length, 1);
});

void test('the meaning of a code is never carried to another file by a template', () => {
  const patch = templatePatch({
    format: 'tarasuf-column-template',
    version: 2,
    columns: {
      sheet: 0,
      header: 0,
      date: 0,
      reference: 1,
      description: -1,
      amount: 2,
      debit: -1,
      credit: -1,
      currencyColumn: -1,
      mode: 'signed',
      numberFormat: 'dot',
      dateFormat: 'ymd',
      multiplier: 1,
      reportType: 'transactions',
    },
  } as unknown as Parameters<typeof templatePatch>[0]);
  assert.ok('documentTypes' in patch);
  assert.equal(patch.documentTypes, undefined);
});

const register = (over: Record<number, string[]> = {}) =>
  [
    ['Date', 'Reference', 'Amount', 'Vendor'],
    ['', '', '', 'Palm Trading Co'],
    ['2026-08-13', 'INV-20413', '11500.00', ''],
    ['2026-08-24', 'CN-3071', '-575.00', ''],
    ['', '', '10925.00', 'Total - Palm Trading Co'],
    ['', '', '10925.00', 'Total'],
  ].map((row, i) => over[i] ?? row);

void test('a party named once above its movements is the party of all of them', async () => {
  const good = await run(register());
  assert.equal(good.matches.length, 2);
  assert.equal(good.ledger.metadata?.supplierName, 'Palm Trading Co');
});

void test('a second party, a foreign total or a name among the movements is refused', async () => {
  for (const [what, over] of Object.entries({
    'second party': { 5: ['', '', '', 'Other Co'] },
    'foreign total': { 4: ['', '', '10925.00', 'Total - Other Co'] },
    'name beside one movement': {
      3: ['2026-08-24', 'CN-3071', '-575.00', 'Other Co'],
    },
    'party named only after the movements': {
      1: ['', '', '', ''],
      4: ['', '', '', 'Palm Trading Co'],
      5: ['', '', '', ''],
    },
    'heading below the first movement': {
      1: ['2026-08-13', 'INV-20413', '11500.00', ''],
      2: ['', '', '', 'Palm Trading Co'],
    },
  } as Record<string, Record<number, string[]>>)) {
    let matches = 0;
    try {
      matches = (await run(register(over))).matches.length;
    } catch {
      /* A whole-file refusal is as good. */
    }
    assert.equal(matches, 0, what);
  }
});

void test('the party on the heading line is compared with the statement like any vendor column', async () => {
  const named = (vendor: string) =>
    statement.map((row, i) => [...row, i ? vendor : 'Vendor']);
  assert.equal(
    (await run(register(), {}, named('Palm Trading Co'))).matches.length,
    2,
  );
  await assert.rejects(
    run(register(), {}, named('Other Co')),
    /تعارض هوية نطاق الملفين/,
  );
});

void test('a balance line in the type column is not a code to explain', async () => {
  const file = await open('l.csv', [
    sap[0],
    ['2026-08-01', 'B/F', '100.00', 'Opening Balance'],
    ['2026-08-13', 'INV-20413', '11500.00', 'Invoice'],
    ['2026-08-31', '', '11600.00', 'الرصيد الختامي'],
  ]);
  assert.equal(
    documentCodes(file, { ...defaultMapping(), ...base }),
    undefined,
  );
});
