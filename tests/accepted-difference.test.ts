import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import { inferMapping } from '../lib/reconciliation/core.ts';
import {
  ACCEPTED_DIFFERENCE_RULE,
  acceptedDifferences,
  leftOpenRows,
  mayAcceptDifference,
} from '../lib/reconciliation/accepted-difference.ts';
import { SAME_NUMBER_RULE } from '../lib/reconciliation/same-number.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { exportSupplierWorkpaper } from '../lib/reconciliation/supplier-sheet.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import { explainResult } from '../lib/reconciliation/assistant.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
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
async function pairOf(supplier: Line[], ledger: Line[]) {
  const files: [SourceFile, SourceFile] = [
    await book('Statement', supplier),
    await book('Ledger', ledger),
  ];
  const { result, mappings } = run(files);
  const on = (side: 'supplier' | 'ledger', number: string) =>
    result[side].transactions.find((t) => t.reference === number)!;
  const accept = (
    number: string,
    note = 'Agreed with the vendor',
  ): Decision => {
    const s = on('supplier', number),
      l = on('ledger', number);
    return {
      supplierId: s.id,
      ledgerId: l.id,
      note,
      accepted: { supplier: s.amount, ledger: l.amount },
    };
  };
  const caseOf = (number: string, r = result) =>
    r.cases.find((c) =>
      [...c.supplierMembers, ...c.ledgerMembers].some(
        (t) => t.reference === number,
      ),
    )!;
  return { files, result, mappings, on, accept, caseOf };
}
const plain: [Line[], Line[]] = [
  [
    ['2026-11-02', 'INV-5101', 1200.5],
    ['2026-11-05', 'INV-5102', 800],
    ['2026-11-09', 'INV-5103', 640.75],
    ['2026-11-20', 'PAY-771', -500],
  ],
  [
    ['2026-11-02', 'INV-5101', 1200.5],
    ['2026-11-05', 'INV-5102', 797.36],
    ['2026-11-09', 'INV-5103', 650.75],
    ['2026-11-20', 'PAY-771', -520],
  ],
];

void test('a difference is shown and never accepted by itself', async () => {
  const { result, caseOf } = await pairOf(...plain);
  for (const number of ['INV-5102', 'INV-5103', 'PAY-771']) {
    assert.equal(caseOf(number).status, 'Needs Review', number);
    assert.equal(caseOf(number).classification, 'AMOUNT_VARIANCE', number);
  }
  assert.equal(result.caseCounts.autoMatchedCases, 1);
  assert.deepEqual(acceptedDifferences(result.cases), {
    count: 0,
    supplierHigher: 0,
    ledgerHigher: 0,
    net: 0,
  });
});

void test('an accepted difference is matched by the accountant and stays in the balances', async () => {
  const { files, result, accept, caseOf } = await pairOf(...plain);
  let after = result;
  assert.doesNotThrow(() => {
    after = run(files, [
      accept('INV-5102'),
      accept('INV-5103'),
      accept('PAY-771'),
    ]).result;
  });
  const taken = caseOf('INV-5102', after);
  assert.equal(taken.status, 'Matched');
  assert.equal(taken.matchingRule, ACCEPTED_DIFFERENCE_RULE);
  assert.equal(taken.reviewerDecision, 'Accepted');
  assert.equal(taken.reviewerReason, 'Agreed with the vendor');
  assert.equal(taken.variance, 264);
  // What it adds to the balances does not change when it is accepted.
  const effect = (r: typeof result) =>
    r.cases.reduce((sum, c) => sum + c.bridgeEffect, 0);
  assert.equal(effect(after), effect(result));
  assert.equal(after.caseCounts.autoMatchedCases, 1);
  assert.equal(after.caseCounts.manualMatches, 3);
  // Both directions are said, not only what is left of them.
  assert.deepEqual(acceptedDifferences(after.cases), {
    count: 3,
    supplierHigher: 264 + 2000,
    ledgerHigher: 1000,
    net: 264 + 2000 - 1000,
  });
});

void test('an acceptance holds only for the two amounts the accountant saw', async () => {
  const { files, accept } = await pairOf(...plain);
  const decision = accept('INV-5102');
  const refusal = /لا ينطبق قبول الفرق/;
  const { supplier, ledger } = decision.accepted!;
  // The same difference between two other amounts is another invoice.
  for (const accepted of [
    { supplier: supplier + 5000, ledger: ledger + 5000 },
    { supplier, ledger: ledger + 1 },
    { supplier: ledger, ledger: supplier },
  ])
    assert.throws(() => run(files, [{ ...decision, accepted }]), refusal);
  // Without the amounts, two different amounts are still not one link.
  const { accepted: _, ...bare } = decision;
  assert.throws(() => run(files, [bare]), /تعذر اعتماد المطابقة اليدوية/);
  // Equal amounts are a plain link, not a difference.
  assert.throws(() => run(files, [accept('INV-5101')]), refusal);
  assert.throws(() => run(files, [{ ...decision, note: '  ' }]));
});

void test('opposite signs and empty amounts are never one document', async () => {
  const amount = (value: number) => ({ amount: value });
  assert.equal(mayAcceptDifference(amount(100), amount(-100)), false);
  assert.equal(mayAcceptDifference(amount(100), amount(0)), false);
  assert.equal(mayAcceptDifference(amount(0), amount(100)), false);
  assert.equal(mayAcceptDifference(amount(100), amount(100)), false);
  assert.equal(mayAcceptDifference(amount(-100), amount(-101)), true);
  const { files, accept, caseOf } = await pairOf(
    [
      ['2026-11-05', 'INV-6100', 300],
      ['2026-11-06', 'INV-6101', 50],
    ],
    [
      ['2026-11-05', 'INV-6100', -310],
      ['2026-11-06', 'INV-6101', 50],
    ],
  );
  assert.equal(caseOf('INV-6100').status, 'Unmatched');
  assert.throws(() => run(files, [accept('INV-6100')]), /لا ينطبق قبول الفرق/);
});

void test('one number held once by each book is shown as a pair however far the days', async () => {
  const { result, caseOf } = await pairOf(
    [
      ['2026-08-02', 'INV-7001', 900],
      ['2026-08-03', 'INV-7002', 410],
      ['2026-11-04', '3307', 75],
      ['2026-11-05', '88120', 60],
      ['2026-11-06', 'INV-7005', 20],
      ['2026-11-07', 'INV-7005', 21],
    ],
    [
      ['2026-11-15', 'INV-7001', 900],
      ['2026-11-16', 'INV-7002', 400],
      ['2026-11-25', '3307', 4100],
      ['2026-11-26', '88120', 66],
      ['2026-11-27', 'INV-7005', 20],
    ],
  );
  const equal = caseOf('INV-7001'),
    differs = caseOf('INV-7002');
  assert.equal(equal.matchingRule, SAME_NUMBER_RULE);
  assert.equal(equal.status, 'Needs Review');
  assert.equal(equal.ledgerMembers.length, 1);
  assert.match(equal.evidence.join(' '), /فرق التاريخ 105 يوم/);
  assert.equal(differs.classification, 'AMOUNT_VARIANCE');
  assert.equal(differs.status, 'Needs Review');
  assert.equal(differs.variance, 1000);
  assert.equal(caseOf('88120').ledgerMembers.length, 1);
  // A short number that agrees in neither amount nor day is another series.
  assert.notEqual(caseOf('3307').matchingRule, SAME_NUMBER_RULE);
  // A number one book repeats names no single row.
  assert.ok(
    result.cases.every(
      (c) =>
        c.matchingRule !== SAME_NUMBER_RULE ||
        c.supplierMembers[0].reference !== 'INV-7005',
    ),
  );
  assert.equal(result.caseCounts.autoMatchedCases, 0);
});

void test('a rejected pair is not proposed again', async () => {
  const { files, on } = await pairOf(
    [
      ['2026-08-02', 'INV-7001', 900],
      ['2026-11-01', 'INV-7100', 5],
    ],
    [
      ['2026-11-15', 'INV-7001', 900],
      ['2026-11-01', 'INV-7100', 5],
    ],
  );
  const { result } = run(
    files,
    [],
    [`${on('supplier', 'INV-7001').id}|${on('ledger', 'INV-7001').id}`],
  );
  assert.ok(result.cases.every((c) => c.matchingRule !== SAME_NUMBER_RULE));
});

void test('the workbook and the saved session keep the decision and its totals', async () => {
  const { files, mappings, accept } = await pairOf(...plain);
  const decisions = [accept('INV-5102'), accept('INV-5103')];
  const { result } = run(files, decisions);
  const time = '2026-11-30T10:00:00.000Z';
  const events: AuditEvent[] = [
    {
      time,
      action: 'accept-difference',
      ids: [decisions[0].supplierId, decisions[0].ledgerId],
      note: decisions[0].note,
    },
  ];
  const review = { checked: false, name: '', notes: '', events };
  for (const [lang, heading] of [
    ['ar', 'الفروقات التي قبلها المحاسب'],
    ['en', 'Differences the accountant accepted'],
  ] as const) {
    let bytes: ArrayBuffer | undefined;
    await assert.doesNotReject(async () => {
      bytes = await exportSupplierWorkpaper(result, files, review, lang);
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes!);
    const said = (sheet: ExcelJS.Worksheet) => {
      const words: unknown[] = [];
      sheet.eachRow((row) => row.eachCell((cell) => words.push(cell.value)));
      return words;
    };
    assert.ok(said(workbook.worksheets[0]).includes(heading), lang);
    const summary = new Map<unknown, unknown>();
    workbook
      .getWorksheet('Summary')!
      .eachRow((row) =>
        summary.set(row.getCell(1).value, row.getCell(2).value),
      );
    assert.equal(summary.get('Accepted Differences'), 2);
    assert.equal(summary.get('Accepted: Supplier Balance Higher By'), 2.64);
    assert.equal(summary.get('Accepted: Ledger Balance Higher By'), 10);
    assert.equal(summary.get('Accepted Differences, Net'), -7.36);
    const matches = workbook.getWorksheet('Matches')!;
    const column = (matches.getRow(1).values as unknown[]).indexOf(
      'Accepted Difference',
    );
    const listed: unknown[] = [];
    matches.eachRow(
      (row, n) => n > 1 && listed.push(row.getCell(column).value),
    );
    assert.deepEqual(
      listed
        .filter((v) => typeof v === 'number')
        .sort((a, b) => Number(a) - Number(b)),
      [-10, 2.64],
    );
  }
  await assert.doesNotReject(async () => {
    const saved = await saveSession({
      files,
      mappings,
      scope,
      decisions,
      rejected: [],
      events,
      review,
    } as Parameters<typeof saveSession>[0]);
    const restored = await restoreSession(saved);
    assert.deepEqual(restored.decisions, decisions);
    assert.equal(restored.events[0].action, 'accept-difference');
  });
});

void test('a workbook without accepted differences is not changed by them', async () => {
  const { files, result } = await pairOf(...plain);
  const review = { checked: false, name: '', notes: '', events: [] };
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    await exportSupplierWorkpaper(result, files, review, 'en'),
  );
  assert.ok(
    !(workbook.getWorksheet('Matches')!.getRow(1).values as unknown[]).includes(
      'Accepted Difference',
    ),
  );
});

void test('the assistant explains an accepted difference in both languages', async () => {
  const { files, accept } = await pairOf(...plain);
  const decision = accept('INV-5102');
  const { result } = run(files, [decision]);
  const answer = explainResult(result, 'اشرح الحركة', decision.supplierId);
  assert.notEqual(answer.kind, 'unsupported');
  assert.match(answer.text, /قبل المحاسب هذا المستند مع فرق 2\.64/);
  assert.doesNotMatch(localizeEngineText(answer.text, 'en'), /[\u0600-\u06ff]/);
});

void test('a pair left open is marked until another decision is taken', () => {
  const event = (action: AuditEvent['action'], ids: string[]): AuditEvent => ({
    time: '2026-11-30T10:00:00.000Z',
    action,
    ids,
    note: 'x',
  });
  assert.deepEqual(
    [...leftOpenRows([event('leave-open', ['a', 'b']), event('compare', [])])],
    ['a', 'b'],
  );
  assert.deepEqual(
    [
      ...leftOpenRows([
        event('leave-open', ['a', 'b']),
        event('review', ['a']),
        event('accept-difference', ['a', 'b']),
      ]),
    ],
    [],
  );
});
