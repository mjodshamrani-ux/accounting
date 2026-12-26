import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { leftOpenRows } from '../lib/reconciliation/accepted-difference.ts';
import {
  objectedRows,
  objectedWith,
  RESULT_KINDS,
  resultKind,
  type ResultKind,
  unsavedDecisions,
} from '../lib/reconciliation/objection.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { exportSupplierWorkpaper } from '../lib/reconciliation/supplier-sheet.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type {
  AuditEvent,
  Decision,
  Scope,
  SourceFile,
} from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, document or amount is real.
type Line = [date: string, number: string, amount: number];
const scope: Scope = {
  ...demoScope,
  cutoff: '2026-11-30',
  confirmed: true,
  coverageConfirmed: false,
};
async function book(name: string, lines: Line[]): Promise<SourceFile> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(['Date', 'Document No', 'Description', 'Debit', 'Credit']);
  for (const [date, number, amount] of lines)
    sheet.addRow([
      date,
      number,
      amount > 0 ? 'Goods' : 'Transfer',
      amount > 0 ? amount : '',
      amount < 0 ? -amount : '',
    ]);
  return readFile(
    `${name}.xlsx`,
    new Uint8Array(await workbook.xlsx.writeBuffer()).buffer,
  );
}
const run = (
  files: [SourceFile, SourceFile],
  decisions: Decision[] = [],
  rejected: string[] = [],
) =>
  reconcileSupplierStatement({
    files,
    mappings: files.map((f) => ({
      ...inferMapping(f, 0),
      multiplier: 1 as const,
    })) as unknown as Parameters<
      typeof reconcileSupplierStatement
    >[0]['mappings'],
    scope,
    decisions,
    rejected,
  });

const event = (action: AuditEvent['action'], ids: string[]): AuditEvent => ({
  time: '2026-11-30T10:00:00.000Z',
  action,
  ids,
  note: 'x',
});
/** Two books with one of each result: a match, a difference, a pair for
 * review, and a document that stands in one book only. */
const books = async (): Promise<[SourceFile, SourceFile]> => [
  await book('Statement', [
    ['2026-11-02', 'INV-6101', 1200.5],
    ['2026-11-05', 'INV-6102', 800],
    ['2026-11-09', 'INV-6103', 640.75],
    ['2026-11-20', 'INV-6104', 75],
  ]),
  await book('Ledger', [
    ['2026-11-02', 'INV-6101', 1200.5],
    ['2026-11-05', 'INV-6102', 797.36],
    ['2026-11-28', 'INV-6103', 640.75],
  ]),
];
const kinds = ({ result }: ReturnType<typeof run>) =>
  Object.fromEntries(
    result.cases.map((c) => [
      (c.supplierMembers[0] ?? c.ledgerMembers[0]).reference,
      resultKind(c),
    ]),
  );
const pair = (r: ReturnType<typeof run>, number: string) =>
  (['supplier', 'ledger'] as const).map((side) =>
    r.result[side].transactions.find((t) => t.reference === number)!,
  );

void test('an objection stands until the accountant withdraws it', () => {
  const stated = event('object', ['a', 'b']);
  assert.deepEqual([...objectedRows([stated])], ['a', 'b']);
  // No other decision answers it, and running the comparison again does not.
  for (const action of [
    'compare',
    'link',
    'unlink',
    'review',
    'accept-difference',
    'withdraw-difference',
    'leave-open',
  ] as const)
    assert.deepEqual(
      [...objectedRows([stated, event(action, ['a', 'b'])])],
      ['a', 'b'],
      action,
    );
  const withdrawn = event('withdraw-objection', ['a', 'b']);
  assert.deepEqual([...objectedRows([stated, withdrawn])], []);
  assert.deepEqual([...objectedRows([stated, withdrawn, stated])], ['a', 'b']);
  // Rows doubted together are withdrawn together, and no others with them.
  const other = event('object', ['c']);
  assert.deepEqual(objectedWith([stated, other], 'b'), ['a', 'b']);
  assert.deepEqual(objectedWith([stated, other], 'c'), ['c']);
  assert.deepEqual(objectedWith([stated, withdrawn, other], 'a'), []);
  assert.deepEqual(
    objectedWith([stated, event('withdraw-objection', ['a'])], 'b'),
    ['b'],
  );
  // It decides nothing: a difference left open stays marked so.
  for (const each of [stated, withdrawn])
    assert.deepEqual(
      [...leftOpenRows([event('leave-open', ['a', 'b']), each])],
      ['a', 'b'],
    );
});

void test('decisions are counted until a session file holds them', () => {
  const first = [event('compare', []), event('link', ['a', 'b'])];
  assert.equal(unsavedDecisions([], []), 0);
  assert.equal(unsavedDecisions(first, []), 1);
  assert.equal(unsavedDecisions(first, first), 0);
  // The same words again are another decision, and only they are unsaved.
  const later = [...first, event('compare', []), event('link', ['a', 'b'])];
  assert.equal(unsavedDecisions(later, first), 1);
  // A new comparison starts another record: what was saved does not cover it.
  assert.equal(unsavedDecisions([event('object', ['a'])], first), 1);
});

void test('the kind of a result is one fixed word, and holds nothing of the rows', async () => {
  const files = await books();
  const first = run(files);
  assert.deepEqual(kinds(first), {
    'INV-6101': 'engine_match',
    'INV-6102': 'amount_difference',
    'INV-6103': 'needs_review',
    'INV-6104': 'no_counterpart',
  } satisfies Record<string, ResultKind>);
  const [s, l] = pair(first, 'INV-6102');
  const [s3, l3] = pair(first, 'INV-6103');
  const decided = kinds(
    run(files, [
      {
        supplierId: s.id,
        ledgerId: l.id,
        note: 'Agreed',
        accepted: { supplier: s.amount, ledger: l.amount },
      },
      { supplierId: s3.id, ledgerId: l3.id, note: 'Posted late' },
    ]),
  );
  assert.equal(decided['INV-6102'], 'accepted_difference');
  assert.equal(decided['INV-6103'], 'accountant_match');
  // A pair the accountant rejected keeps a case of its own where its amounts
  // are equal; otherwise its two rows stand alone again.
  const refused = ([a, b]: typeof first.result.supplier.transactions) =>
    kinds(run(files, [], [`${a.id}|${b.id}`]));
  assert.equal(refused(pair(first, 'INV-6101'))['INV-6101'], 'rejected');
  assert.equal(refused([s, l])['INV-6102'], 'no_counterpart');
  for (const kind of RESULT_KINDS) assert.match(kind, /^[a-z_]{8,20}$/);
});

void test('an objection is kept in the session and named in the workbook', async () => {
  const files = await books();
  const { result, mappings } = run(files);
  const ids = result.cases
    .find((c) => c.classification === 'EXACT_1_TO_1')!
    .sourceTrace.map(({ sourceRowId }) => sourceRowId);
  const events = [event('object', ids), event('withdraw-objection', [ids[0]])];
  const state = {
    files,
    mappings,
    scope,
    decisions: [],
    rejected: [],
    events,
    review: { name: '', notes: '', checked: false },
  } as unknown as Parameters<typeof saveSession>[0];
  await assert.doesNotReject(async () => {
    const restored = await restoreSession(await saveSession(state));
    assert.deepEqual([...objectedRows(restored.events)], [ids[1]]);
    // The comparison is the same with an objection as without it.
    assert.deepEqual(restored.result.cases, result.cases);
  });
  for (const [lang, stated, withdrawn] of [
    ['ar', 'اعترض المحاسب على النتيجة', 'سُحب الاعتراض'],
    ['en', 'The accountant objects to this result', 'Objection withdrawn'],
  ] as const) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      await exportSupplierWorkpaper(
        result,
        files,
        { checked: false, name: '', notes: '', events },
        lang,
      ),
    );
    const words: unknown[] = [];
    workbook.worksheets[0].eachRow((row) =>
      row.eachCell((cell) => words.push(cell.value)),
    );
    assert.ok(words.includes(stated), lang);
    assert.ok(words.includes(withdrawn), lang);
  }
});
