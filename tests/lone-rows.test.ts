import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  EQUAL_PAYMENT_RULE,
  NEAR_NUMBER_RULE,
  equalPayments,
  namedReturns,
  nearNumbers,
  shortNumbers,
  slipsOf,
} from '../lib/reconciliation/lone-rows.ts';
import { PRINTED_DOCUMENT_RULE } from '../lib/reconciliation/printed-document.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import type {
  ReconciliationCase,
  Transaction,
} from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, document or amount is real.
type Line = [number: string, date: string, amount: number, tie?: string];
async function book(
  name: string,
  heads: string[],
  lines: Line[],
  before: string[][] = [],
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  for (const row of before) sheet.addRow(row);
  sheet.addRow([...heads, 'Assignment']);
  for (const [number, date, amount, tie] of lines)
    sheet.addRow([
      number,
      date,
      amount > 0 ? amount : '',
      amount < 0 ? -amount : '',
      tie ?? '',
    ]);
  return readFile(
    `${name}.xlsx`,
    new Uint8Array(await workbook.xlsx.writeBuffer()).buffer,
  );
}
async function cases(supplier: Line[], ledger: Line[], from = '') {
  const files = [
    await book(
      'Statement',
      ['المرجع', 'التاريخ', 'المدين', 'الدائن'],
      supplier,
    ),
    await book(
      'Ledger',
      ['Doc. No', 'Doc Date', 'Credit', 'Debit'],
      ledger,
      from ? [['From Date', from, 'To Date', '2026-11-30'], []] : [],
    ),
  ] as const;
  const input = {
    files: [files[0], files[1]],
    mappings: [
      { ...inferMapping(files[0], 0), multiplier: 1 as const },
      { ...inferMapping(files[1], 0), multiplier: -1 as const },
    ],
    scope: {
      ...demoScope,
      cutoff: '2026-11-30',
      confirmed: true,
      coverageConfirmed: false,
    },
  } as Parameters<typeof reconcileSupplierStatement>[0];
  const { result } = reconcileSupplierStatement(input);
  assert.doesNotThrow(() => verifySupplier(input, result));
  // Nothing in these rules may ever approve a pair.
  for (const c of result.cases)
    if (
      c.matchingRule === EQUAL_PAYMENT_RULE ||
      c.matchingRule === NEAR_NUMBER_RULE
    )
      assert.equal(c.status, 'Needs Review');
  const rows = result.cases.flatMap((c) => [
    ...c.supplierMembers,
    ...c.ledgerMembers,
  ]);
  assert.equal(new Set(rows.map((t) => t.id)).size, rows.length);
  assert.equal(rows.length, supplier.length + ledger.length);
  return result.cases;
}
const rules = async (...input: Parameters<typeof cases>) =>
  (await cases(...input))
    .filter((c) => c.supplierMembers.length && c.ledgerMembers.length)
    .map((c) => [c.matchingRule, c.status]);
const english = (texts: string[]) =>
  texts.map((text) => localizeEngineText(text, 'en')).join('\n');

const paid: Line = ['PBNK1/2026/90417', '2026-11-20', -8250.75];
void test('one payment the two books number apart is shown for review', async () => {
  const found = await cases([paid], [['900123456', '2026-11-18', -8250.75]]);
  assert.deepEqual(
    [found.length, found[0].matchingRule, found[0].status],
    [1, EQUAL_PAYMENT_RULE, 'Needs Review'],
  );
  assert.match(english(found[0].evidence), /is the same on both sides/);
  assert.doesNotMatch(english(found[0].evidence), /[\u0600-\u06FF]/);
});

// The rules by themselves, before anything after them can object.
const row = (
  side: 'supplier' | 'ledger',
  id: string,
  reference: string,
  amount: number,
) =>
  ({
    id,
    side,
    reference,
    normalizedReference: reference,
    amount,
    date: '2026-11-10',
  }) as Transaction;
void test('an amount or a number that stands twice names no pair', () => {
  const [a, b] = [
    row('supplier', 'a', 'X-1', -500),
    row('supplier', 'b', 'X-2', -500),
  ];
  const [c, d] = [
    row('ledger', 'c', 'Y-1', -500),
    row('ledger', 'd', 'Y-2', -500),
  ];
  const all = () => true;
  assert.equal(equalPayments([a], [c], all).length, 1);
  assert.equal(equalPayments([a, b], [c], all).length, 0);
  assert.equal(equalPayments([a], [c, d], all).length, 0);
  assert.equal(equalPayments([a], [c], (t) => t !== c).length, 0);
  const one = row('supplier', 'e', 'INV/2026/70369', 900);
  const near = row('ledger', 'f', 'INV-2026-70360', 900);
  const other = row('ledger', 'g', 'INV-2026-70368', 900);
  assert.equal(nearNumbers([one], [near], all).length, 1);
  assert.equal(nearNumbers([one], [near, other], all).length, 0);
  assert.equal(nearNumbers([one], [near], (t) => t !== near).length, 0);
});

void test('a payment that could be another one is left alone', async () => {
  const other: Line = ['900123456', '2026-11-18', -8250.75];
  const none = async (a: Line[], b: Line[], why: string) =>
    assert.deepEqual(await rules(a, b), [], why);
  await none([paid], [['900123456', '2026-11-12', -8250.75]], 'eight days');
  await none([paid], [['900123456', '2026-11-18', -8250.74]], 'one halala');
  await none([paid], [other, ['900123457', '2026-11-19', -8250.75]], 'twice');
  await none([paid, ['X-9', '2026-11-20', -8250.75]], [other], 'twice here');
  await none(
    [['A-1', '2026-11-20', 8250.75]],
    [['900123456', '2026-11-18', 8250.75]],
    'an invoice',
  );
  await none(
    [['RINV/2026/70010', '2026-11-20', -500]],
    [['RINV/2026/70099', '2026-11-20', -500]],
    'two numbers of one series',
  );
});

void test('a number typed one slip wrong is shown for review', async () => {
  const a: Line = ['INV/2026/70369 (PO 1)', '2026-11-11', 5130.4];
  for (const [number, amount] of [
    ['INV-2026-70360', 5129.9],
    ['INV-2026-70396', 5130.4],
  ] as const)
    assert.deepEqual(await rules([a], [[number, '2026-11-19', amount]]), [
      [NEAR_NUMBER_RULE, 'Needs Review'],
    ]);
  // Two digits, a far amount, or two candidates: nothing is suggested.
  for (const ledger of [
    [['INV-2026-70478', '2026-11-19', 5130.4]],
    [['INV-2026-70360', '2026-11-19', 4000]],
    [
      ['INV-2026-70360', '2026-11-19', 5130.4],
      ['INV-2026-70368', '2026-11-19', 5130.3],
    ],
    [['BIL-2026-70360', '2026-11-19', 5130.4]],
  ] as Line[][])
    assert.deepEqual(await rules([a], ledger), [], ledger[0][0]);
  assert.deepEqual(slipsOf('123'), [], 'too short to say anything');
  const slips = slipsOf('1224');
  // Nine other digits in each of four places, and two pairs that can swap.
  assert.equal(new Set(slips).size, 38);
  for (const slip of ['1225', '2124', '1242']) assert.ok(slips.includes(slip));
  for (const other of ['1224', '2142', '122', '12240'])
    assert.ok(!slips.includes(other), other);
});

void test('long books of lone rows are read without comparing every two', () => {
  const day = (i: number) =>
    new Date(Date.UTC(2026, 5, 1) + (i % 150) * 86400000)
      .toISOString()
      .slice(0, 10);
  const row = (side: 'supplier' | 'ledger', i: number, more: object) =>
    ({
      id: `${side}:${i}`,
      side,
      row: i,
      date: day(i),
      description: '',
      normalizedReference: '',
      ...more,
    }) as unknown as Transaction;
  const book = (each: (i: number) => Transaction[]) =>
    Array.from({ length: 20000 }, (_, i) => each(i)).flat();
  // Neighbours differ widely in amount, so a slip has one counterpart.
  const owed = (i: number) => 100000 * (1 + (i % 10));
  const invoiced = book((i) => [
    row('supplier', i, {
      reference: `INV/2026/${200000 + i * 10}`,
      amount: owed(i),
    }),
    row('supplier', i + 50000, {
      reference: `RINV/2026/${700000 + i} (INV/2026/${200000 + i * 10})`,
      amount: -5000 - i,
    }),
  ]);
  const start = performance.now();
  const typed = book((i) => [
    row('ledger', i, {
      reference: `INV/2026/${200000 + i * 10 + 1}`,
      amount: owed(i),
    }),
  ]);
  assert.equal(nearNumbers(invoiced, typed, () => true).length, 20000);
  // Each needs the returns that name it before the amounts come near.
  const short = book((i) => [
    row('ledger', i, {
      reference: String(200000 + i * 10),
      amount: owed(i) - 5000 - i,
    }),
  ]);
  const pairs = shortNumbers(invoiced, short, () => true);
  assert.equal(pairs.filter((p) => p.returns).length, 20000);
  const alone = (t: Transaction) => ({
    status: 'Unmatched',
    classification: 'NO_CANDIDATE',
    supplierMembers: [t],
    ledgerMembers: [],
  });
  const books = [
    ...pairs.map(({ supplier: s, ledger: l }) => ({
      status: 'Needs Review',
      classification: 'AMOUNT_VARIANCE',
      supplierMembers: [s],
      ledgerMembers: [l],
      supplierTotal: s.amount,
      ledgerTotal: l.amount,
      variance: s.amount - l.amount,
    })),
    ...invoiced.filter((t) => t.amount < 0).map(alone),
  ] as unknown as ReconciliationCase[];
  assert.equal(namedReturns(books).size, 20000);
  // About a second here; every two rows compared would take minutes.
  assert.ok(performance.now() - start < 6000);
});

const invoice: Line = ['INV/2026/70001', '2026-11-05', 10000];
const booked: Line = ['INV-2026-70001', '2026-11-07', 9500];
const returned: Line = [
  'RINV/2026/80002 (Reversal of: INV/2026/70001)',
  '2026-11-09',
  -490,
];
void test('a return that names the invoice shows what is left of the difference', async () => {
  const found = await cases([invoice, returned], [booked]);
  const pair = found.find((c) => c.matchingRule === PRINTED_DOCUMENT_RULE)!;
  // The pair keeps its own sums: the return stays a case of its own.
  assert.deepEqual(
    [pair.status, pair.variance, pair.supplierMembers.length, found.length],
    ['Needs Review', 50000, 1, 2],
  );
  assert.deepEqual(
    [
      pair.returns?.ids.length,
      pair.returns?.supplierTotal,
      pair.returns?.ledgerTotal,
    ],
    [1, 951000, 950000],
  );
  assert.match(english(pair.evidence), /the difference becomes 10\.00 SAR/);
});

void test('a return tied by one assignment counts; a shared or matched one does not', async () => {
  const pairOf = async (a: Line[], b: Line[]) =>
    (await cases(a, b)).find((c) => c.matchingRule === PRINTED_DOCUMENT_RULE)!;
  const tie = (line: Line, to: string): Line => [line[0], line[1], line[2], to];
  const lone: Line = ['CR-55', '2026-11-09', -490, 'T-7001'];
  assert.ok((await pairOf([tie(invoice, 'T-7001'), lone], [booked])).returns);
  // The assignment is on another document too, so it ties nothing.
  const other: Line = ['INV/2026/70500', '2026-11-05', 77, 'T-7001'];
  assert.equal(
    (
      await pairOf(
        [tie(invoice, 'T-7001'), lone, other],
        [booked, ['INV-2026-70500', '2026-11-05', 77]],
      )
    ).returns,
    undefined,
  );
  // On the lower side it would widen the difference.
  assert.equal(
    (await pairOf([invoice], [booked, ['CR INV/2026/70001', '2026-11-09', -5]]))
      .returns,
    undefined,
  );
  assert.equal((await pairOf([invoice], [booked])).returns, undefined);
});

void test('a lone line before the other statement begins says so and is never left out', async () => {
  const old: Line = ['INV/2026/60001', '2026-08-30', 700];
  const said = /dated before the other statement begins/;
  const other: Line = ['X-1', '2026-11-01', 31];
  const lone = async (date: string, from: string) =>
    (await cases([[old[0], date, old[2]]], [other], from)).find(
      (c) => c.supplierMembers.length,
    )!;
  const found = await lone(old[1], '2026-09-01');
  assert.deepEqual(
    [found.classification, found.status],
    ['SUPPLIER_ONLY', 'Unmatched'],
  );
  assert.match(english(found.evidence), said);
  assert.equal(found.otherBegins, '2026-09-01');
  for (const [date, from] of [
    ['2026-09-01', '2026-09-01'],
    ['2026-08-30', ''],
  ]) {
    const none = await lone(date, from);
    assert.doesNotMatch(english(none.evidence), said);
    assert.equal(none.otherBegins, undefined);
  }
});

void test('a list that states no balance is said to have none, not to be unread', async () => {
  const about = async (heads: string[]) => {
    const files = [
      await book('Statement', heads, [['INV/2026/60001', '2026-11-01', 700]]),
      await book(
        'Ledger',
        ['Doc. No', 'Doc Date', 'Credit', 'Debit'],
        [['X-1', '2026-11-01', 31]],
      ),
    ];
    const { result } = reconcileSupplierStatement({
      files: [files[0], files[1]],
      mappings: [inferMapping(files[0], 0), inferMapping(files[1], 0)],
      scope: { ...demoScope, cutoff: '2026-11-30', confirmed: true },
    });
    return result.diagnostics.map((d) =>
      localizeEngineText(d.message, 'en'),
    )[0];
  };
  assert.match(
    await about(['المرجع', 'التاريخ', 'المدين', 'الدائن']),
    /states no opening or closing balance/,
  );
  assert.doesNotMatch(
    await about(['المرجع', 'التاريخ', 'المدين', 'الدائن', 'الرصيد']),
    /states no opening or closing balance/,
  );
});
