import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import { exportSupplierWorkpaper } from '../lib/reconciliation/supplier-sheet.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  LEARNED_NUMBER_RULE,
  UNRELATED_NUMBERS_RULE,
  acceptableTogether,
  learnNumbering,
  learnedPairs,
  oneNumber,
  partsOf,
  unrelatedNumbers,
} from '../lib/reconciliation/learned-numbering.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import { verifyNumbering } from '../lib/reconciliation/verification/numbering.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import { localizeEngineText } from '../lib/i18n/engine.ts';
import type {
  Comparison,
  Decision,
  Mapping,
  SourceFile,
  Transaction,
} from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, document or amount is real.
type Line = [reference: string, date: string, amount: number];
const day = (n: number) =>
  new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10);

const rowsOf = (side: 'supplier' | 'ledger', lines: Line[]) =>
  lines.map(
    ([reference, date, amount], i) =>
      ({
        id: `${side}:${i}`,
        side,
        reference,
        normalizedReference: reference,
        date,
        amount,
      }) as Transaction,
  );
/** What is learned from the lines, and the open pairs it names, by place. */
function learn(
  supplier: Line[],
  ledger: Line[],
  linked: [number, number][] = [],
  rejected: [number, number][] = [],
) {
  const ours = rowsOf('supplier', supplier),
    theirs = rowsOf('ledger', ledger);
  const refused = new Set(
    rejected.map(([a, b]) => `${ours[a].id}|${theirs[b].id}`),
  );
  const numbering = learnNumbering(
    ours,
    theirs,
    linked.map(([a, b]) => [ours[a], theirs[b]] as const),
    (s, l) => refused.has(`${s.id}|${l.id}`),
  );
  const at = (id: string) => Number(id.split(':')[1]);
  return {
    relations: numbering.relations,
    compared: numbering.compared,
    pairs: learnedPairs(ours, theirs, numbering, () => true).map((p) => [
      at(p.supplier.id),
      at(p.ledger.id),
      ...(p.otherForm ? ['typed'] : []),
    ]),
    alone: unrelatedNumbers(ours, theirs, numbering, () => true).map((p) => [
      at(p.supplier.id),
      at(p.ledger.id),
    ]),
  };
}
/** Documents 1041, 1052, 1063… each of an amount of its own, written by both. */
const NUMBERS = [1041, 1052, 1063, 1088, 1097, 1130];
const both = (
  ours: (n: number) => string,
  theirs: (n: number) => string,
  numbers = NUMBERS,
): [Line[], Line[]] => [
  numbers.map((n, i) => [ours(n), day(i * 3), 1000 + i * 137]),
  numbers.map((n, i) => [theirs(n), day(i * 3 + 2), 1000 + i * 137]),
];

void test('a reference is read as its numbers and words, whatever joins them', () => {
  assert.deepEqual(partsOf('INV-2026/0412'), {
    shape: 'A 9 9',
    runs: ['2026', '0412'],
    words: 'INV',
  });
  assert.deepEqual(partsOf(' inv٢٠٥٥'), partsOf('INV-2055'));
  assert.equal(partsOf('CASH'), undefined);
  assert.equal(partsOf('1-2-3-4-5-6'), undefined);
  assert.equal(partsOf(`${'A'.repeat(60)} 1234`), undefined);
});

void test('each kind of relation is learned with what it was counted in', () => {
  for (const [ours, theirs, relation] of [
    [(n: number) => `INV-${n}`, (n: number) => `V7/${n}`, { kind: 'same' }],
    [
      (n: number) => `8800${n}`,
      (n: number) => String(n),
      { kind: 'tail', of: 'supplier', digits: 4 },
    ],
    [
      (n: number) => String(n),
      (n: number) => `77${n}`,
      { kind: 'tail', of: 'ledger', digits: 4 },
    ],
    [
      (n: number) => `S${n}`,
      (n: number) => `P${n + 5000}`,
      { kind: 'shift', by: 5000 },
    ],
    [
      (n: number) => `S${n + 5000}`,
      (n: number) => `P${n}`,
      { kind: 'shift', by: -5000 },
    ],
  ] as const) {
    const found = learn(...both(ours, theirs));
    assert.equal(found.relations.length, 1, JSON.stringify(relation));
    assert.deepEqual(found.relations[0].relation, relation);
    assert.equal(found.relations[0].proof.length, 6);
    assert.equal(found.relations[0].judged, 6);
    assert.equal(found.compared, 6);
    assert.deepEqual(
      found.pairs,
      NUMBERS.map((_, i) => [i, i]),
    );
    assert.deepEqual(found.alone, []);
  }
});

void test('books that say nothing of each other teach nothing', () => {
  const [ours] = both(
    (n) => `INV-${n}`,
    () => '',
  );
  const ledger = (references: string[]): Line[] =>
    references.map((r, i) => [r, day(i * 3 + 2), 1000 + i * 137]);
  for (const references of [
    ['VCH-3310', 'VCH-3318', 'VCH-3341', 'VCH-3342', 'VCH-3360', 'VCH-3377'],
    // One purchase order for every invoice, and the same code in all of them.
    Array.from({ length: 6 }, () => 'PO-4500'),
    // The day of the entry, and the amount itself.
    ours.map((_, i) => day(i * 3 + 2).replaceAll('-', '')),
    ours.map(([, , amount]) => `A${amount}`),
  ]) {
    const found = learn(ours, ledger(references));
    assert.deepEqual([found.relations, found.pairs], [[], []]);
    assert.equal(found.compared, 6);
    // The equal amounts are still shown, as amounts and nothing more.
    assert.equal(found.alone.length, 6);
  }
});

void test('a number that only repeats its own date is not a relation', () => {
  const dates = [3, 17, 40, 62, 91, 113].map(day);
  const short = (d: string) => d.slice(2).replaceAll('-', '');
  const found = learn(
    dates.map((d, i) => [`S${short(d)}`, d, 1000 + i * 137]),
    dates.map((d, i) => [`L-${short(d)}-1`, d, 1000 + i * 137]),
  );
  assert.deepEqual(found.relations, []);
});

void test('two books that each count in turn have no fixed distance', () => {
  const turn = learn(
    ...both(
      (n) => `S-${n}`,
      (n) => `AP-${n + 4000}`,
      [1001, 1002, 1003, 1004, 1005, 1006],
    ),
  );
  assert.deepEqual(turn.relations, []);
  // Numbers that skip as another customer's invoices would do show it.
  assert.equal(
    learn(
      ...both(
        (n) => `S-${n}`,
        (n) => `AP-${n + 4000}`,
        [1001, 1004, 1008, 1011, 1015, 1019],
      ),
    ).relations.length,
    1,
  );
});

void test('three documents are too few, and one number cannot count twice', () => {
  const three = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
    NUMBERS.slice(0, 3),
  );
  assert.deepEqual(learn(...three).relations, []);
  const four = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
    NUMBERS.slice(0, 4),
  );
  assert.equal(learn(...four).relations[0].proof.length, 4);
  // The fourth is a zero-padded copy of the third.
  four[0][3][0] = `INV-0${NUMBERS[2]}`;
  four[1][3][0] = `V7/0${NUMBERS[2]}`;
  assert.deepEqual(learn(...four).relations, []);
  // Short numbers have to say as much between them as four longer ones.
  const short = (numbers: number[]) =>
    learn(
      ...both(
        (n) => `A-${n}`,
        (n) => `V7/${n}`,
        numbers,
      ),
    ).relations.length;
  assert.equal(short([11, 24, 37, 52, 68]), 0);
  assert.equal(short([11, 24, 37, 52, 68, 83]), 1);
});

void test('a relation more than a third of the documents deny is not believed', () => {
  const books = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
  );
  books[1][0][0] = 'V7/4404';
  books[1][1][0] = 'V7/4419';
  const kept = learn(...books);
  assert.deepEqual(
    [kept.relations[0].proof.length, kept.relations[0].judged],
    [4, 6],
  );
  // The two that deny it are not joined by it, nor shown by amount alone.
  assert.deepEqual(kept.pairs, [
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 5],
  ]);
  assert.deepEqual(kept.alone, []);
  books[0].push(['INV-1199', day(30), 7777]);
  books[1].push(['V7/4431', day(31), 7777]);
  assert.deepEqual(learn(...books).relations, []);
});

void test('documents far apart in date teach nothing', () => {
  const later = (days: number) => {
    const [ours, theirs] = both(
      (n) => `INV-${n}`,
      (n) => `V7/${n}`,
    );
    return learn(
      ours,
      theirs.map(([r, , a], i) => [r, day(40 + i * 3 + days), a]),
    ).compared;
  };
  assert.equal(later(-9), 6);
  assert.equal(later(-8), 0);
  const early = (days: number) => {
    const [ours, theirs] = both(
      (n) => `INV-${n}`,
      (n) => `V7/${n}`,
    );
    return learn(
      ours.map(([r, , a], i) => [r, day(40 + i * 3), a]),
      theirs.map(([r, , a], i) => [r, day(40 + i * 3 - days), a]),
    ).compared;
  };
  assert.equal(early(7), 6);
  assert.equal(early(8), 0);
  // Equal amounts on any day at all are chance, not documents of both books.
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
  );
  const scattered = theirs.map(
    ([r, d, a], i): Line => [r, i < 3 ? day(200 + i) : d, a],
  );
  assert.equal(learn(ours, scattered).compared, 0);
  scattered[2][1] = theirs[2][1];
  assert.equal(learn(ours, scattered).compared, 4);
});

/** The proof, with one more row or more on each side. */
const proved = (ours: Line[], theirs: Line[]) => {
  const [a, b] = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
  );
  return learn([...a, ...ours], [...b, ...theirs]).pairs.slice(NUMBERS.length);
};
void test('a proven number joins amounts that are close, in one season', () => {
  const at = (amount: number, days = 3) =>
    proved(
      [['INV-1500', day(30), 100_000]],
      [['V7/1500', day(30 + days), amount]],
    );
  assert.deepEqual(at(95_000), [[6, 6]]);
  assert.deepEqual(at(94_999), []);
  assert.deepEqual(at(-100_000), []);
  assert.deepEqual(at(99_000, 92), [[6, 6]]);
  assert.deepEqual(at(99_000, 93), []);
});

void test('a number held twice on either side names nothing', () => {
  const ours: Line = ['INV-1500', day(30), 9000],
    theirs: Line = ['V7/1500', day(32), 9000];
  assert.deepEqual(proved([ours], [theirs]), [[6, 6]]);
  assert.deepEqual(proved([ours, [ours[0], day(33), 9100]], [theirs]), []);
  assert.deepEqual(proved([ours], [theirs, [theirs[0], day(33), 9100]]), []);
  // Whichever of our two the number names, the amounts do not settle it.
  assert.deepEqual(proved([ours, [ours[0], day(33), 90_000]], [theirs]), []);
  // A credit note of that number is another kind of document.
  assert.deepEqual(proved([ours, [ours[0], day(33), -9000]], [theirs]), [
    [6, 6],
  ]);
});

void test('another branch, supplier or word is another matter', () => {
  const ours: Line[] = [['INV-1500', day(30), 9000]];
  assert.deepEqual(proved(ours, [['V9/1500', day(32), 9000]]), []);
  assert.deepEqual(proved(ours, [['X7/1500', day(32), 8900]]), []);
  assert.deepEqual(
    proved([['CN-1500', day(30), 9000]], [['V7/1500', day(32), 8900]]),
    [],
  );
});

void test('a number typed in another form is joined to the same amount only', () => {
  const ours: Line[] = [['INV-1500', day(30), 9000]];
  assert.deepEqual(proved(ours, [['1500', day(32), 9000]]), [[6, 6, 'typed']]);
  assert.deepEqual(proved(ours, [['1500', day(32), 8999]]), []);
  assert.deepEqual(
    proved(ours, [
      ['1500', day(32), 9000],
      ['no 1500', day(33), 70],
    ]),
    [],
  );
  // Two digits by themselves may be the number of anything.
  assert.deepEqual(
    proved([['INV-15', day(30), 9000]], [['15', day(32), 9000]]),
    [],
  );
});

void test('a number used again the next year keeps to its year', () => {
  const [ours, theirs] = both(
    (n) => `INV-2026-${n}`,
    (n) => `SAP-${n}-26`,
  );
  const last = NUMBERS.length;
  ours.push(['INV-2025-1041', day(40), 5000]);
  theirs.push(['SAP-1041-25', day(41), 5000]);
  assert.deepEqual(
    learn(ours, theirs).pairs.sort(([a], [b]) => Number(a) - Number(b)),
    [...NUMBERS.map((_, i) => [i, i]), [last, last]],
  );
  // The other year's document alone is not the one this number names.
  theirs.splice(0, 1);
  assert.ok(!learn(ours, theirs).pairs.some(([a]) => a === 0));
  // Nor is one typed in another form that tells another year.
  theirs.push(['1041/24', day(2), ours[0][2]]);
  assert.ok(!learn(ours, theirs).pairs.some(([a]) => a === 0));
});

void test('credit notes numbered apart do not spoil what invoices show', () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `SI ${n}`,
  );
  for (let i = 0; i < 5; i++) {
    ours.push([`CN-${70 + i * 9}`, day(20 + i), -500 - i * 31]);
    theirs.push([`SC ${8200 + i * 7}`, day(21 + i), -500 - i * 31]);
  }
  const found = learn(ours, theirs);
  assert.equal(found.relations.length, 1);
  assert.deepEqual(found.relations[0].words, [['INV', 'SI']]);
  assert.equal(found.relations[0].judged, NUMBERS.length);
  assert.equal(found.pairs.length, NUMBERS.length);
});

void test('a number typed by itself is read the same way by the verifier', async () => {
  for (const [ours, theirs, typed] of [
    [(n: number) => `8800${n}`, (n: number) => String(n), 'no 001150'],
    [(n: number) => String(n), (n: number) => `77${n}`, 'no 1150'],
    [(n: number) => `S${n}`, (n: number) => `P${n + 5000}`, '06150'],
  ] as const) {
    const [a, b] = both(ours, theirs, [...NUMBERS, 1150]);
    b[6][0] = typed;
    const { result } = await reconcile(a, b);
    const [shown, more] = result.cases.filter((c) => c.learnedOtherForm);
    assert.ok(shown && !more, typed);
    assert.equal(shown.ledgerMembers[0].reference, typed);
    assert.equal(shown.supplierMembers[0].reference, a[6][0]);
  }
});

void test('words that mostly deny a relation are left out of its proof', () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `SI ${n}`,
  );
  // One credit note agrees with the invoices and two do not.
  for (const [i, there] of ['70', '8200', '8207'].entries()) {
    ours.push([`CN-${70 + i * 9}`, day(20 + i), -500 - i * 31]);
    theirs.push([`SC ${there}`, day(21 + i), -500 - i * 31]);
  }
  const [relation] = learn(ours, theirs).relations;
  assert.deepEqual(relation.words, [['INV', 'SI']]);
  assert.deepEqual([relation.proof.length, relation.judged], [6, 9]);
});

void test('what the accountant linked teaches, and what was refused does not', () => {
  // Amounts that repeat say nothing by themselves.
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
  );
  const flat = (lines: Line[]) => lines.map(([r, d]): Line => [r, d, 4000]);
  assert.deepEqual(learn(flat(ours), flat(theirs)).relations, []);
  const taught = learn(flat(ours), flat(theirs), [
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
  ]);
  assert.equal(taught.relations[0].judged, 4);
  assert.equal(taught.compared, 0);
  const refused = learn(
    ours,
    theirs,
    [],
    [
      [0, 0],
      [1, 1],
      [2, 2],
    ],
  );
  assert.equal(refused.compared, 3);
  assert.deepEqual(refused.relations, []);
});

void test('an amount alone is shown only where the numbers were compared', () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `VCH-${(n * 7919) % 100000}`,
    NUMBERS.slice(0, 5),
  );
  assert.equal(learn(ours, theirs).alone.length, 5);
  assert.equal(learn(ours.slice(0, 4), theirs).alone.length, 4);
  assert.equal(learn(ours.slice(0, 3), theirs).alone.length, 0);
  // A payment has rules of its own, and a repeated amount names nobody.
  const extra: [Line, Line] = [
    ['INV-900', day(20), -650],
    ['VCH-31', day(21), -650],
  ];
  assert.equal(
    learn([...ours, extra[0]], [...theirs, extra[1]]).alone.length,
    5,
  );
  assert.equal(
    learn(ours, [...theirs, ['VCH-77', day(9), ours[0][2]]]).alone.length,
    4,
  );
});

// The whole way: from the files to the sentence, the decision and its proof.
const csv = (heads: string[], lines: Line[]) =>
  new TextEncoder().encode(
    '\ufeff' +
      [
        heads.join(','),
        ...lines.map(([reference, date, amount]) =>
          [
            reference,
            date,
            amount > 0 ? (amount / 100).toFixed(2) : '',
            amount < 0 ? (-amount / 100).toFixed(2) : '',
          ].join(','),
        ),
      ].join('\n'),
  ).buffer as ArrayBuffer;
async function reconcile(
  supplier: Line[],
  ledger: Line[],
  decisions: (first: Comparison) => Decision[] = () => [],
) {
  const files: [SourceFile, SourceFile] = [
    await readFile(
      'S.csv',
      csv(['المرجع', 'التاريخ', 'المدين', 'الدائن'], supplier),
    ),
    await readFile(
      'L.csv',
      csv(['Doc. No', 'Doc Date', 'Credit', 'Debit'], ledger),
    ),
  ];
  const input = {
    files,
    mappings: [
      { ...inferMapping(files[0], 0), multiplier: 1 },
      { ...inferMapping(files[1], 0), multiplier: -1 },
    ],
    scope: {
      ...demoScope,
      cutoff: '2026-12-31',
      confirmed: true,
      coverageConfirmed: false,
    },
  } as Parameters<typeof reconcileSupplierStatement>[0];
  let { result } = reconcileSupplierStatement(input);
  const proved = result;
  assert.doesNotThrow(() => verifySupplier(input, proved));
  const taken = decisions(result);
  if (taken.length) {
    input.decisions = taken;
    result = reconcileSupplierStatement(input).result;
    const again = result;
    assert.doesNotThrow(() => verifySupplier(input, again));
  }
  return { input, result };
}
/** Ten documents under one relation: a difference, one typed, one denying it. */
const story = (): [Line[], Line[]] => {
  const numbers = [...NUMBERS, 1150, 1171, 1190, 1204];
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `V7/${n}`,
    numbers,
  );
  theirs[6][2] -= 11;
  theirs[7][0] = '1171';
  theirs[8][0] = 'V7/4404';
  return [ours, theirs];
};

void test('each pair tells what was counted, and nothing is approved by it', async () => {
  const { result } = await reconcile(...story());
  const learned = result.cases.filter((c) => c.learned);
  assert.equal(learned.length, 9);
  assert.ok(
    learned.every(
      (c) =>
        c.matchingRule === LEARNED_NUMBER_RULE && c.status === 'Needs Review',
    ),
  );
  assert.equal(result.matches.length, 0);
  const said = learned.map((c) =>
    c.evidence.map((text) => localizeEngineText(text, 'en')).join(' '),
  );
  for (const text of said) {
    assert.doesNotMatch(text, /[\u0600-\u06FF]/);
    assert.match(text, /seen in 7 of 8 documents/);
    assert.match(text, /approved nothing by it/);
  }
  assert.equal(
    said.filter((text) => /written unlike the others/.test(text)).length,
    1,
  );
  // The document that denies the relation is not explained by it.
  assert.ok(
    !learned.some((c) => c.supplierMembers[0].reference === 'INV-1190'),
  );
  // One press takes neither the difference nor the number typed by hand.
  const together = acceptableTogether(learned);
  assert.equal(together.length, 7);
});

void test('pairs taken together are decisions of their own', async () => {
  const [ours, theirs] = story();
  const { result } = await reconcile(ours, theirs, (first) =>
    acceptableTogether(first.cases.filter((c) => c.learned)).map((p) => ({
      supplierId: p.supplier.id,
      ledgerId: p.ledger.id,
      note: 'taken',
    })),
  );
  assert.equal(result.matches.filter((m) => m.kind === 'manual').length, 7);
  // What was confirmed goes on teaching: the other two are still explained.
  assert.equal(result.cases.filter((c) => c.learned).length, 2);
});

void test('where no relation stands, the sentence says so', async () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `VCH-${(n * 7919) % 100000}`,
  );
  const { result } = await reconcile(ours, theirs);
  const shown = result.cases.filter(
    (c) => c.matchingRule === UNRELATED_NUMBERS_RULE,
  );
  assert.equal(shown.length, 6);
  assert.deepEqual(result.numbering, { relations: [], compared: 6 });
  for (const c of shown) {
    assert.equal(c.status, 'Needs Review');
    const text = localizeEngineText(c.evidence[0], 'en');
    assert.match(text, /No relation was established/);
    assert.doesNotMatch(text, /[\u0600-\u06FF]/);
  }
});

void test('a likeness the other documents deny is called chance', async () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `VCH-${(n * 7919) % 100000}`,
  );
  theirs[1][0] = `VCH-0${NUMBERS[1]}`;
  const { result } = await reconcile(ours, theirs);
  const said = result.cases.map((c) => localizeEngineText(c.evidence[0], 'en'));
  assert.deepEqual(
    said.map((text) => /the likeness may be chance/.test(text)),
    [false, true, false, false, false, false],
  );
  assert.equal(oneNumber('DF-2026-101', 'BCH-2026-44'), false);
  assert.equal(oneNumber('INV-0509', '509'), true);
});

void test('the verifier counts again and refuses a claim that is not so', async () => {
  const { input, result } = await reconcile(...story());
  type Change = (copy: Comparison) => void;
  const learned = (copy: Comparison) => copy.cases.filter((c) => c.learned);
  const relation = (copy: Comparison) => copy.numbering!.relations[0];
  const changes: Record<string, Change> = {
    'more compared': (q) => void q.numbering!.compared++,
    'more judged': (q) => void relation(q).judged++,
    'less judged': (q) => void relation(q).judged--,
    'one pair twice': (q) => void relation(q).proof.push(relation(q).proof[0]),
    'too few': (q) => void (relation(q).proof.length = 3),
    'a pair that denies it': (q) => {
      const at = (rows: Transaction[], reference: string) =>
        rows.find((t) => t.reference === reference)!.id;
      relation(q).proof[0] = {
        supplierId: at(q.supplier.transactions, 'INV-1190'),
        ledgerId: at(q.ledger.transactions, 'V7/4404'),
      };
    },
    'another relation': (q) =>
      void (relation(q).relation = { kind: 'shift', by: 7 }),
    'no relation at all': (q) => void (q.numbering!.relations = []),
    'nothing told': (q) => void delete q.numbering,
    'approved by it': (q) => void (learned(q)[0].status = 'Matched'),
    'without its source': (q) => void delete learned(q)[0].learned,
    'another count in the sentence': (q) => {
      const c = learned(q)[0];
      c.evidence[1] = c.evidence[1].replace(' 7 من ', ' 8 من ');
    },
    'another counterpart': (q) => {
      const [one, two] = learned(q);
      [one.ledgerMembers, two.ledgerMembers] = [
        two.ledgerMembers,
        one.ledgerMembers,
      ];
    },
    'words that never stood in the proof': (q) =>
      void (relation(q).words = [['CN', 'V']]),
  };
  assert.doesNotThrow(() => verifySupplier(input, structuredClone(result)));
  for (const [name, change] of Object.entries(changes)) {
    const copy = structuredClone(result);
    change(copy);
    assert.throws(() => verifySupplier(input, copy), name);
  }
});

void test('the verifier refuses an amount shown as alone when it is not', async () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `VCH-${(n * 7919) % 100000}`,
  );
  const { input, result } = await reconcile(ours, theirs);
  const change = (name: string, act: (q: Comparison) => void) => {
    const copy = structuredClone(result);
    act(copy);
    assert.throws(() => verifySupplier(input, copy), name);
  };
  const [first] = result.cases.keys();
  change('approved', (q) => void (q.cases[first].status = 'Matched'));
  change('exchanged', (q) => {
    const [one, two] = q.cases;
    [one.ledgerMembers, two.ledgerMembers] = [
      two.ledgerMembers,
      one.ledgerMembers,
    ];
  });
  change('not told', (q) => void delete q.numbering);
});

void test('each count of the verifier stands by itself', async () => {
  const { result } = await reconcile(...story());
  const refuses = (name: string, change: (q: Comparison) => void) => {
    const copy = structuredClone(result);
    change(copy);
    // The sentence tells what the relation claims, so that only the claim is wrong.
    for (const c of copy.cases)
      if (c.learned)
        c.evidence[1] = c.evidence[1].replace(
          / \d+ من \d+ /,
          ` ${c.learned.proof.length} من ${c.learned.judged} `,
        );
    assert.throws(() => verifyNumbering(copy, [], new Set()), name);
  };
  assert.doesNotThrow(() =>
    verifyNumbering(structuredClone(result), [], new Set()),
  );
  const learned = (q: Comparison) => q.cases.filter((c) => c.learned);
  refuses('approved', (q) => void (learned(q)[0].status = 'Matched'));
  refuses('judged', (q) => void q.numbering!.relations[0].judged--);
  refuses('twice', (q) => {
    const { proof } = q.numbering!.relations[0];
    proof[1] = proof[0];
  });
  const [refused] = result.cases.filter((c) => c.learned);
  const pair = `${refused.supplierMembers[0].id}|${refused.ledgerMembers[0].id}`;
  assert.throws(() => verifyNumbering(result, [], new Set([pair])));
});

void test('three documents are no proof for the verifier either', () => {
  const claim = (count: number) => {
    const [ours, theirs] = both(
      (n) => `INV-${n}`,
      (n) => `V7/${n}`,
      NUMBERS.slice(0, 4),
    );
    const [relation] = learn(ours, theirs).relations;
    const proof = relation.proof.slice(0, count);
    return {
      supplier: { transactions: rowsOf('supplier', ours.slice(0, count)) },
      ledger: { transactions: rowsOf('ledger', theirs.slice(0, count)) },
      cases: [],
      numbering: {
        compared: count,
        relations: [{ ...relation, proof, judged: count }],
      },
    } as unknown as Comparison;
  };
  assert.doesNotThrow(() => verifyNumbering(claim(4), [], new Set()));
  assert.throws(() => verifyNumbering(claim(3), [], new Set()));
  // Four short numbers do not say as much as four long ones.
  const short = claim(4);
  for (const side of ['supplier', 'ledger'] as const)
    for (const [i, t] of short[side].transactions.entries())
      t.reference = t.reference.replace(/\d+$/, String(11 + i * 13));
  assert.throws(() => verifyNumbering(short, [], new Set()));
});

void test('an amount another row holds is never shown as alone', () => {
  const [ours, theirs] = both(
    (n) => `INV-${n}`,
    (n) => `VCH-${(n * 7919) % 100000}`,
  );
  const shown = (extra: Line[]) => {
    const supplier = rowsOf('supplier', ours),
      ledger = rowsOf('ledger', [...theirs, ...extra]);
    return {
      supplier: { transactions: supplier },
      ledger: { transactions: ledger },
      cases: [
        {
          status: 'Needs Review',
          matchingRule: UNRELATED_NUMBERS_RULE,
          supplierMembers: [supplier[0]],
          ledgerMembers: [ledger[0]],
          evidence: [`${ours[0][0]} / ${theirs[0][0]}`],
        },
      ],
      numbering: { compared: 6 - extra.length, relations: [] },
    } as unknown as Comparison;
  };
  assert.doesNotThrow(() => verifyNumbering(shown([]), [], new Set()));
  assert.throws(() =>
    verifyNumbering(shown([['VCH-5', day(4), ours[0][2]]]), [], new Set()),
  );
});

void test('relations are found in large books without waiting', () => {
  const size = 20_000;
  const lines = (reference: (n: number) => string): Line[] =>
    Array.from({ length: size }, (_, i) => [
      reference(100_000 + i * 3 + (i % 2)),
      day(i % 300),
      1000 + i,
    ]);
  const started = performance.now();
  const found = learn(
    lines((n) => `INV-${n}`),
    lines((n) => `V7/${n}`),
  );
  assert.equal(found.pairs.length, size);
  assert.ok(performance.now() - started < 5000);
});

void test('what the accountant took reaches the saved session and the workbook whole', async () => {
  // More pairs than one line of the record names.
  const numbers = Array.from({ length: 130 }, (_, i) => 2000 + i * 3);
  const amounts = numbers.map((n, i) => 10_000 + i * 731 + (n % 7));
  const lines = (name: (n: number) => string, late: number): Line[] =>
    numbers.map((n, i) => [
      name(n),
      day(1 + ((Math.floor(i / 6) + late) % 28)),
      amounts[i],
    ]);
  const ours = lines((n) => `INV-${n}`, 0);
  const theirs = lines((n) => `V7/${n}`, 1);
  theirs[5][2] -= 11;
  const { input, result } = await reconcile(ours, theirs, (first) =>
    acceptableTogether(first.cases.filter((c) => c.learned)).map((p) => ({
      supplierId: p.supplier.id,
      ledgerId: p.ledger.id,
      note: 'taken',
    })),
  );
  const decisions = input.decisions!;
  assert.equal(decisions.length, 129);
  assert.equal(result.matches.filter((m) => m.kind === 'manual').length, 129);
  const time = '2026-12-27T00:00:00.000Z';
  const events = [0, 100].map((from) => ({
    time,
    action: 'link' as const,
    ids: decisions
      .slice(from, from + 100)
      .flatMap((d) => [d.supplierId, d.ledgerId]),
    note: 'taken',
  }));
  const review = { checked: false, name: '', notes: '', events };
  const { scope } = input;
  const files: [SourceFile, SourceFile] = [...input.files];
  const mappings: [Mapping, Mapping] = [...input.mappings];
  const restored = await restoreSession(
    await saveSession({
      files,
      mappings,
      scope,
      decisions,
      rejected: [],
      events,
      review,
    }),
  );
  assert.deepEqual(restored.decisions, decisions);
  assert.deepEqual(restored.events, events);
  for (const lang of ['ar', 'en'] as const) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      await exportSupplierWorkpaper(result, files, review, lang),
    );
    const matches = workbook.getWorksheet('Matches')!;
    const listed: string[] = [];
    matches.eachRow((row, n) => {
      if (n > 1) listed.push(JSON.stringify(row.values));
    });
    for (const [i, n] of numbers.entries())
      assert.equal(
        listed.filter(
          (row) => row.includes(`INV-${n}`) && row.includes(`V7/${n}`),
        ).length,
        i === 5 ? 0 : 1,
        `${lang} ${n}`,
      );
  }
});
