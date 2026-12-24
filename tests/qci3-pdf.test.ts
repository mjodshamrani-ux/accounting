import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { arDemoReadings, arDemoScope } from '../lib/reconciliation/ar-demo.ts';
import { readArFile } from '../lib/reconciliation/ar-source.ts';
import { readArStatementPdf } from '../lib/reconciliation/ar-statement-pdf.ts';
import { reconcileAr, type ArInput } from '../lib/reconciliation/ar.ts';
import { readNativePdfWordSource } from '../lib/reconciliation/pdf.ts';
import { readBankStatementPdf } from '../lib/reconciliation/bank-statement-native.ts';
import { matchBankStatement } from '../lib/reconciliation/bank-statement-match.ts';
import { replayStockPdfOriginals } from '../lib/reconciliation/inventory-register.ts';
import {
  verifyAr,
  verifyArPdf,
} from '../lib/reconciliation/verification/receivables.ts';
import {
  verifyStatement,
  verifyStatementPdf,
} from '../lib/reconciliation/verification/statement.ts';
import { verifyStockPdf } from '../lib/reconciliation/verification/registers.ts';
import {
  detail,
  header,
  headings,
  page,
  source,
  top,
  text,
} from './helpers/ar-statement-pages.ts';
import { pdfLifecycleFixture } from './helpers/inventory-pdf-lifecycle-fixture.ts';

const columns = headings(670, [
  'Date',
  'Type',
  'Document No',
  'Original amount',
  'Open amount',
]);
const row = detail(655, ['2026-09-02', 'invoice', 'P-007', '91.08', '37.25']);
const statement = source([page(top(), header(730), columns, row)]);
async function comparison(reading: ReturnType<typeof readArStatementPdf>) {
  const ledger = await readArFile(
    'ledger.csv',
    new TextEncoder().encode(
      [
        'Posting ID,Document type,Own document number,Posting date,Original signed amount,Entity,Ledger,Customer,Account,Currency,Related invoice,Description',
        'L9,invoice,P-007,2026-09-02,37.25,Synthetic Seller Co,AR Book,C0001,1200,SAR,,',
      ].join('\n'),
    ).buffer,
  );
  const input = {
    files: [
      ledger,
      {
        kind: 'ar-statement-pdf',
        name: 'source.pdf',
        sha256: reading.sha256,
        reading,
      },
    ],
    scope: { ...arDemoScope, entity: 'Synthetic Seller Co' },
    readings: [
      arDemoReadings[0],
      {
        family: 'ar-statement-pdf-1',
        role: 'company-issued-customer-statement',
        perspective: 'seller-receivable',
        basis: 'original-movement',
        confirmed: true,
      },
    ],
    events: [],
  } as unknown as ArInput;
  return { input, result: reconcileAr(input) };
}
void test('AR original 91.08 remains a difference even when the open amount agrees with the ledger', async () => {
  const reading = readArStatementPdf(statement);
  verifyArPdf(statement, reading);
  const { input, result } = await comparison(reading);
  assert.deepEqual(result.totals, [3725, 9108]);
  assert.equal(result.cases[0].reason, 'amount-difference');
  verifyAr(input, result);
  const fault = structuredClone(reading);
  const d = fault.lines[9].detail!;
  [d.originalText, d.openText] = [d.openText, d.originalText];
  d.amount = 3725;
  const forged = await comparison(fault);
  assert.equal(forged.result.cases[0].status, 'matched');
  assert.throws(() => verifyArPdf(statement, fault), /QCI3_FAILED/);
  const removed = structuredClone(reading);
  removed.lines.pop();
  assert.throws(() => verifyArPdf(statement, removed), /QCI3_FAILED/);
});
void test('AR keeps a missing detail visible and binds an equal-looking document to its own section', async () => {
  const printed = source([
    page(
      top(),
      header(730),
      columns,
      row,
      header(630, { customer: 'C0002' }),
      headings(570),
      detail(550, ['2026-09-02', 'invoice', 'P-007', '37.25', '37.25']),
    ),
  ]);
  const reading = readArStatementPdf(printed);
  const { input, result } = await comparison(reading);
  assert.equal(result.statement!.outOfScopeLines, 1);
  assert.equal(result.cases[0].reason, 'amount-difference');
  verifyArPdf(printed, reading);
  verifyAr(input, result);
  const displaced = structuredClone(reading);
  displaced.sections[0].scope!.customer = 'C0002';
  displaced.sections[1].scope!.customer = 'C0001';
  assert.equal((await comparison(displaced)).result.status, 'matched');
  assert.throws(() => verifyArPdf(printed, displaced), /QCI3_FAILED/);
  const switched = structuredClone(reading);
  switched.lines[9].section = 1;
  switched.lines.at(-1)!.section = 0;
  assert.equal((await comparison(switched)).result.status, 'matched');
  assert.throws(() => verifyArPdf(printed, switched), /QCI3_FAILED/);
  result.inventory.find((i) => i.side === 1 && i.kind === 'movement')!.kind =
    'out-of-scope';
  result.rows.pop();
  result.cases[0].ids.pop();
  result.cases[0].reason = 'missing-counterpart';
  result.totals[1] = 0;
  assert.throws(() => verifyAr(input, result), /QCI3_FAILED/);
});
void test('AR excludes a detail under a new customer before that customer’s column headings', async () => {
  const printed = source([
    page(
      top(),
      header(730),
      columns,
      header(630, { customer: 'C0002' }),
      detail(570, ['2026-09-02', 'invoice', 'P-007', '37.25', '37.25']),
      headings(550),
    ),
  ]);
  const { input, result } = await comparison(readArStatementPdf(printed));
  assert.equal(result.status, 'source-error');
  assert.equal(
    result.inventory.filter((i) => i.side === 1 && i.kind === 'movement')
      .length,
    0,
  );
  assert.equal(
    result.cases.some((c) => c.status === 'matched'),
    false,
  );
  verifyAr(input, result);
});
void test('AR refuses a detail after a section total and preserves an abandoned customer header as an error', async () => {
  const later = detail(630, [
    '2026-09-02',
    'invoice',
    'P-007',
    '37.25',
    '37.25',
  ]);
  for (const tokens of [
    page(top(), header(730), columns, text(650, 'Section total: 0.00'), later),
    page(top(), text(746, 'Customer ID: C0002'), header(730), columns, later),
  ]) {
    const printed = source([tokens]);
    const reading = verifyArPdf(printed, readArStatementPdf(printed));
    const { input, result } = await comparison(reading);
    assert.equal(result.status, 'source-error');
    assert.equal(
      result.cases.some((c) => c.status === 'matched'),
      false,
    );
    verifyAr(input, result);
  }
});
const bank = async () =>
  readNativePdfWordSource(
    Uint8Array.from(
      await readFile(
        new URL(
          '../audit/bank-statement-foundation/frozen/BS04-statement.pdf',
          import.meta.url,
        ),
      ),
    ).buffer,
  );
const cashbook = [
  {
    id: 'V-9',
    row: 2,
    date: '2026-07-28',
    description: '',
    reference: 'OTHER',
    direction: 'in' as const,
    amount: 4855751,
  },
];
const scope = { currency: null, period: null, confirmedClosing: null };
void test('bank references cannot be invented jointly by the reader and matcher', async () => {
  const printed = await bank();
  const reading = readBankStatementPdf(printed);
  verifyStatementPdf(printed, reading);
  const last = reading.lines.at(-3)!;
  assert.deepEqual(
    [last.page, last.reference, last.deposit, last.balance],
    [2, 'TRF-S0400009', 4855751, 62237911],
  );
  assert.equal(matchBankStatement(reading, cashbook).auto.length, 0);
  const forged = structuredClone(reading);
  forged.closing = 57382160;
  assert.throws(
    () => verifyStatement(forged, scope, matchBankStatement(forged, cashbook)),
    /QCI3_FAILED/,
  );
  last.reference = 'OTHER';
  const m = matchBankStatement(reading, cashbook);
  assert.deepEqual(m.auto, [
    { statement: 'S11', cashbook: 'V-9', reference: 'OTHER' },
  ]);
  assert.throws(() => verifyStatementPdf(printed, reading), /QCI3_FAILED/);
});
void test('bank control and movement balances cannot shift by the same amount', async () => {
  const printed = await bank();
  const reading = readBankStatementPdf(printed);
  assert.deepEqual([reading.opening, reading.closing], [43996800, 62237911]);
  for (const line of reading.lines)
    if (line.balance !== undefined) line.balance += 1100;
  reading.opening! += 1100;
  reading.closing! += 1100;
  assert.throws(() => verifyStatementPdf(printed, reading), /QCI3_FAILED/);
  const control = readBankStatementPdf(printed);
  control.lines.at(-2)!.balance! += 1100;
  control.closing! += 1100;
  assert.throws(() => verifyStatementPdf(printed, control), /QCI3_FAILED/);
});
void test('bank closing must prove the final balance even if the totals and every running balance agree', async () => {
  const printed = await bank();
  // Put the closing line before the final deposit. Its amount now agrees
  // with the preceding movement, but understates the close by 48,557.51.
  for (const t of printed.pages[1].tokens) {
    if (t.item === 47 || t.item === 49) t.y = 708;
    if (t.item === 49) t.text = '573,821.60';
  }
  const reading = readBankStatementPdf(printed);
  assert.equal(reading.closing, 57382160);
  assert.equal(reading.status, 'balance-broken');
  const m = matchBankStatement(reading, [
    { ...cashbook[0], reference: 'TRF-S0400009' },
  ]);
  assert.ok(m.held);
  assert.equal(m.auto.length, 0);
  verifyStatement(reading, scope, m);
});
void test('G4 stock quantity remains bound to its literal when the record and its cached raw text drift together', async (t) => {
  const fixture = await pdfLifecycleFixture();
  t.after(fixture.close);
  const { result: r, state } = await replayStockPdfOriginals(
    await fixture.input('P02'),
  );
  assert.equal(r.financial, 'ready');
  assert.equal(r.totals!.glMinor, 1285750);
  assert.deepEqual(r.records[0][0].values, [
    '0008',
    'warehouse=NORTH;batch=LOT-X',
    1250,
    'KG',
    3,
    410125,
    'VAL-FA',
  ]);
  verifyStockPdf(state.files[0].sha256, r);
  const missing = structuredClone(r);
  assert.equal(missing.records[0][1].values[5], 0);
  missing.records[0].splice(1, 1);
  missing.pdfEvidence!.reading.records.splice(1, 1);
  missing.pdfEvidence!.records.splice(1, 1);
  missing.memberIds.splice(1, 1);
  assert.throws(
    () => verifyStockPdf(state.files[0].sha256, missing),
    /QCI3_FAILED/,
  );
  r.records[0][0].values[2] = 1251;
  r.pdfEvidence!.records[0].raw.Quantity = '1.251';
  assert.throws(() => verifyStockPdf(state.files[0].sha256, r), /QCI3_FAILED/);
});
