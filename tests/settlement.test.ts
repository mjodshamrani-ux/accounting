import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import { SHORT_NUMBER_RULE } from '../lib/reconciliation/lone-rows.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import { settlementOf } from '../lib/reconciliation/settlement.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import type { AuditEvent, Comparison } from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, document or amount is real. Amounts
// are whole halalas, written into the files as riyals.
type Line = [number: string, date: string, halalas: number];
type Book = {
  lines: Line[];
  opening?: number;
  closing?: number;
  from?: string;
};
const riyals = (n: number) => (n / 100).toFixed(2);
const total = (lines: Line[]) => lines.reduce((sum, [, , n]) => sum + n, 0);

async function file(name: string, heads: string[], lines: Line[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(heads);
  for (const [number, date, n] of lines)
    sheet.addRow([number, date, n > 0 ? n / 100 : '', n < 0 ? -n / 100 : '']);
  return readFile(
    `${name}.xlsx`,
    new Uint8Array(await workbook.xlsx.writeBuffer()).buffer,
  );
}
const compared = async (supplier: Book, ledger: Book): Promise<Comparison> =>
  (await reconciled(supplier, ledger)).result;
async function reconciled(supplier: Book, ledger: Book) {
  const files = [
    await file('S', ['المرجع', 'التاريخ', 'المدين', 'الدائن'], supplier.lines),
    await file('L', ['Doc. No', 'Doc Date', 'Credit', 'Debit'], ledger.lines),
  ] as const;
  // A balance typed in the settings is what is owed, on both sides.
  const stated = (book: Book) =>
    book.opening === undefined
      ? { periodStart: book.from ?? '' }
      : {
          opening: riyals(book.opening),
          closing: riyals(book.closing ?? book.opening + total(book.lines)),
          periodStart: book.from ?? '',
        };
  const input = {
    files: [files[0], files[1]],
    mappings: [
      { ...inferMapping(files[0], 0), multiplier: 1, ...stated(supplier) },
      { ...inferMapping(files[1], 0), multiplier: -1, ...stated(ledger) },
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
  return { input, result };
}
const event = (action: AuditEvent['action'], ...ids: string[]): AuditEvent => ({
  time: '2026-12-01T08:00:00.000Z',
  action,
  ids,
  note: 'x',
});
const idOf = (result: Comparison, side: 0 | 1, reference: string) =>
  [result.supplier, result.ledger][side].transactions.find(
    (t) => t.reference === reference,
  )!.id;
const figures = (...input: Parameters<typeof settlementOf>) => {
  const found = settlementOf(...input);
  assert.ok(found, 'a figure is given');
  return found;
};
const start = '2026-11-01';

void test('the overall difference is what was carried and what the documents differ by, to the halala', async () => {
  const result = await compared(
    {
      opening: 5000000,
      from: start,
      lines: [
        ['INV/2026/40011', '2026-11-03', 812500],
        ['INV/2026/40012', '2026-11-05', 640075],
        ['INV/2026/40013', '2026-11-20', 233300],
      ],
    },
    {
      opening: 5010645,
      from: start,
      lines: [
        ['INV/2026/40011', '2026-11-04', 812500],
        ['INV-2026-40012', '2026-11-09', 640000],
        ['RTV-7781', '2026-11-12', -41000],
      ],
    },
  );
  const found = figures(result);
  // Carried −106.45; one document differs by 0.75; one invoice and one return
  // stand in one book each.
  assert.equal(found.before, -10645);
  assert.deepEqual(found.inDocuments, { count: 1, amount: 75 });
  assert.equal(found.final, -10570);
  assert.deepEqual(found.open.supplierRaises, { count: 1, amount: 233300 });
  assert.deepEqual(found.open.ledgerLowers, { count: 1, amount: -41000 });
  assert.equal(found.gap, found.final + 233300 + 41000);
  assert.equal(found.waiting, 1);
});

void test('older rows sit inside the other opening until the accountant says they are still open', async () => {
  const result = await compared(
    {
      opening: 100000,
      from: '2026-09-01',
      lines: [
        ['INV/2026/40021', '2026-09-10', 500000],
        ['RINV/2026/40022', '2026-10-02', -80000],
        ['INV/2026/40023', '2026-11-06', 300000],
      ],
    },
    {
      opening: 599706,
      from: start,
      lines: [['INV/2026/40023', '2026-11-08', 300000]],
    },
  );
  const taken = figures(result);
  assert.deepEqual(taken.earlier, { count: 2, amount: 420000 });
  assert.equal(taken.final, -79706);
  assert.deepEqual(
    taken.older.map((o) => [o.row.reference, o.open]),
    [
      ['INV/2026/40021', false],
      ['RINV/2026/40022', false],
    ],
  );
  const id = idOf(result, 0, 'RINV/2026/40022');
  const marked = figures(result, { events: [event('leave-open', id)] });
  assert.equal(marked.final, 294);
  assert.deepEqual(marked.open.supplierLowers, { count: 1, amount: -80000 });
  assert.equal(marked.older[1].open, true);
  assert.equal(marked.gap, taken.gap);
  const back = figures(result, {
    events: [event('leave-open', id), event('withdraw-open', id)],
  });
  assert.equal(back.final, -79706);
});

void test('a pair left open is open in both books, and so is the return that names it', async () => {
  const result = await compared(
    {
      opening: 0,
      from: start,
      lines: [
        ['INV/2026/40031', '2026-11-03', 554600],
        ['RINV/2026/40032 (INV/2026/40031)', '2026-11-26', -44880],
        ['INV/2026/40033', '2026-11-04', 772200],
      ],
    },
    {
      opening: 0,
      from: start,
      lines: [
        ['INV/2026/40031', '2026-11-18', 509680],
        ['INV-2026-40033', '2026-11-18', 772100],
      ],
    },
  );
  const taken = figures(result);
  assert.equal(taken.final, 140);
  assert.deepEqual(taken.inDocuments, { count: 2, amount: 140 });
  assert.deepEqual(taken.rows.returns.length, 1);
  const left = figures(result, {
    events: [
      event(
        'leave-open',
        idOf(result, 0, 'INV/2026/40031'),
        idOf(result, 1, 'INV/2026/40031'),
      ),
    ],
  });
  assert.equal(left.final, 100);
  assert.deepEqual(left.open, {
    supplierRaises: { count: 1, amount: 554600 },
    supplierLowers: { count: 1, amount: -44880 },
    ledgerRaises: { count: 1, amount: 509680 },
    ledgerLowers: { count: 0, amount: 0 },
  });
  assert.equal(left.waiting, 1);
});

void test('a list that states no balance is worth the sum of its lines, and it says so', async () => {
  const result = await compared(
    {
      lines: [
        ['INV/2026/40041', '2026-10-07', 700000],
        ['INV/2026/40042', '2026-10-19', 250000],
        ['INV/2026/40043', '2026-11-10', 90000],
      ],
    },
    {
      opening: 949750,
      from: start,
      lines: [['INV/2026/40043', '2026-11-12', 90000]],
    },
  );
  const found = figures(result);
  assert.deepEqual(found.summed, ['supplier']);
  assert.equal(found.supplierClosing, 1040000);
  assert.equal(found.final, 250);
});

void test('what last period left open and stands in neither file leaves the figure', async () => {
  const result = await compared(
    {
      opening: 1000000,
      from: start,
      lines: [['INV/2026/40051', '2026-11-02', 5000]],
    },
    {
      opening: 201500,
      from: start,
      lines: [['INV/2026/40051', '2026-11-03', 5000]],
    },
  );
  assert.equal(figures(result).final, 798500);
  const found = figures(result, { carried: 800000 });
  assert.deepEqual(
    [found.before, found.final, found.carried],
    [-1500, -1500, 800000],
  );
  assert.equal(found.gap, 798500);
});

void test('no figure is given where a balance does not follow from its rows', async () => {
  const lines: Line[] = [['INV/2026/40061', '2026-11-02', 5000]];
  const good = { opening: 100, from: start, lines };
  assert.ok(settlementOf(await compared(good, good)));
  assert.equal(
    settlementOf(await compared({ ...good, closing: 5101 }, good)),
    undefined,
  );
  // Two balances wrong by one amount hide each other in the gap.
  assert.equal(
    settlementOf(
      await compared({ ...good, closing: 5101 }, { ...good, closing: 5101 }),
    ),
    undefined,
  );
  const result = await compared(good, good);
  assert.equal(
    settlementOf({
      ...result,
      supplier: { ...result.supplier, closing: null },
    }),
    undefined,
  );
});

void test('two lists without balances, or one with lines left out, give no figure', async () => {
  const lines: Line[] = [
    ['INV/2026/40071', '2026-10-02', 5000],
    ['INV/2026/40072', '2026-11-02', 7000],
  ];
  const stated = { opening: 5000, from: start, lines: lines.slice(1) };
  assert.equal(settlementOf(await compared({ lines }, { lines })), undefined);
  assert.equal(figures(await compared({ lines }, stated)).final, 0);
  assert.equal(
    settlementOf(await compared({ lines, from: start }, stated)),
    undefined,
  );
});

void test('what the accountant said is kept in the session, and a broken amount is refused', async () => {
  const { input, result } = await reconciled(
    {
      opening: 100000,
      from: '2026-09-01',
      lines: [
        ['INV/2026/40081', '2026-09-10', 500000],
        ['INV/2026/40082', '2026-11-06', 300000],
      ],
    },
    {
      opening: 400000,
      from: start,
      lines: [['INV/2026/40082', '2026-11-08', 300000]],
    },
  );
  const older = idOf(result, 0, 'INV/2026/40081');
  const state = (carried: unknown) =>
    ({
      ...input,
      mappings: [result.supplier.mapping, result.ledger.mapping],
      decisions: [],
      rejected: [],
      events: [event('leave-open', older), event('withdraw-open', older)],
      review: { name: '', notes: '', checked: false, carried },
    }) as unknown as Parameters<typeof saveSession>[0];
  const kept = await restoreSession(await saveSession(state(150000)));
  assert.equal(kept.review.carried, 150000);
  assert.deepEqual(
    kept.events.map((e) => e.action),
    ['leave-open', 'withdraw-open'],
  );
  assert.equal(
    figures(kept.result, { events: kept.events, ...kept.review }).final,
    50000,
  );
  await assert.rejects(saveSession(state(0.5)));
  await assert.rejects(saveSession(state('150000')));
});

const shortPairs = async (supplier: Line[], ledger: Line[]) =>
  (await compared({ lines: supplier }, { lines: ledger })).cases
    .filter((c) => c.matchingRule === SHORT_NUMBER_RULE)
    .map((c) => {
      assert.equal(c.status, 'Needs Review');
      return [c.supplierMembers[0].reference, c.ledgerMembers[0].reference];
    });
const full: Line = ['INV/2026/04178', '2026-11-03', 812500];
void test('a number written short is suggested, never matched, when its whole serial stands alone', async () => {
  for (const short of ['4178', '04178', '2026/04178', 'SN-2026-04178'])
    assert.deepEqual(
      await shortPairs([full], [[short, '2026-11-20', 812400]]),
      [['INV/2026/04178', short]],
      short,
    );
});
void test('a short number is not suggested where anything speaks against it', async () => {
  const against: [string, Line[], Line[]][] = [
    ['another year', [full], [['2025/04178', '2026-11-20', 812400]]],
    ['another amount', [full], [['4178', '2026-11-20', 700000]]],
    ['the other direction', [full], [['4178', '2026-11-20', -812500]]],
    ['part of the serial', [full], [['178', '2026-11-20', 812400]]],
    ['months apart', [full], [['4178', '2026-07-20', 812400]]],
    [
      'two documents end in it',
      [full, ['INV/2025/04178', '2026-11-04', 90000]],
      [['4178', '2026-11-20', 812400]],
    ],
    [
      'two rows carry it in the other book',
      [full],
      [
        ['4178', '2026-11-20', 812400],
        ['SN-2026-04178', '2026-11-21', 90000],
      ],
    ],
  ];
  for (const [why, supplier, ledger] of against)
    assert.deepEqual(await shortPairs(supplier, ledger), [], why);
});
void test('a short number is suggested once the return that names its document is counted', async () => {
  const back: Line = [
    'RINV/2026/07001 (INV/2026/04178)',
    '2026-11-25',
    -133000,
  ];
  const ledger: Line[] = [['4178', '2026-11-20', 679450]];
  assert.deepEqual(await shortPairs([full, back], ledger), [
    ['INV/2026/04178', '4178'],
  ]);
  assert.deepEqual(await shortPairs([full], ledger), []);
});

// The answer comes from how the two books are made, not from the engine: each
// row is laid down with the part it belongs to, and the balances follow.
void test('books made at random give back the difference they were made with', async () => {
  let seed = 20261127;
  const roll = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) % n;
  };
  const day = (month: number) =>
    `2026-${String(month).padStart(2, '0')}-${String(1 + roll(28)).padStart(2, '0')}`;
  for (let round = 0; round < 24; round++) {
    const supplier: Line[] = [],
      ledger: Line[] = [];
    let inside = 0,
      older = 0,
      open = 0,
      serial = 50000 + round * 100;
    for (let i = 0; i < 6 + roll(6); i++) {
      const n = 100000 + roll(900000),
        off = roll(3) ? roll(150) : 0;
      const date = day(11);
      supplier.push([`INV/2026/${++serial}`, date, n]);
      ledger.push([`INV/2026/${serial}`, date, n - off]);
      inside += off;
    }
    for (let i = 0; i < roll(4); i++) {
      const n = 100000 + roll(900000);
      supplier.push([`INV/2026/${++serial}`, day(9), n]);
      older += n;
    }
    for (let i = 0; i < roll(4); i++) {
      const n = 100000 + roll(900000);
      if (roll(2)) {
        supplier.push([`INV/2026/${++serial}`, day(11), n]);
        open += n;
      } else {
        ledger.push([`INV/2026/${++serial}`, day(11), n]);
        open -= n;
      }
    }
    const carried = roll(400000) - 200000,
      opening = 1000000 + roll(1000000);
    const result = await compared(
      { opening, from: '2026-09-01', lines: supplier },
      { opening: opening + older - carried, from: start, lines: ledger },
    );
    const found = figures(result);
    assert.equal(found.before, carried, `round ${round}`);
    assert.equal(found.inDocuments.amount, inside, `round ${round}`);
    assert.equal(found.final, carried + inside, `round ${round}`);
    assert.equal(found.gap, carried + inside + open, `round ${round}`);
    const ids = Object.values(found.rows).flatMap((rows) =>
      rows.map((t) => t.id),
    );
    assert.equal(new Set(ids).size, ids.length);
  }
});
