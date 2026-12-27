import { latinDigits } from './core.ts';
import type { ReconciliationCase, Transaction } from './types.ts';

/** The review rule for two rows joined by a relation the two books showed. */
export const LEARNED_NUMBER_RULE = 'LEARNED_NUMBER_RELATION_REVIEW_V1';
/** The review rule for one amount in two books whose numbers have no relation. */
export const UNRELATED_NUMBERS_RULE =
  'UNIQUE_AMOUNT_UNRELATED_NUMBERS_REVIEW_V1';

/** Documents that have to show a relation before it is believed. */
const PROOF = 4;
/** Of the documents that could show it, how many must. */
const SHARE = 2 / 3;
/** Of the documents of one amount, how many must also be near in date: in two
 * books that say nothing of each other, equal amounts fall on any day. */
const NEAR_SHARE = 2 / 3;
/** A buyer books an invoice with it or after it, rarely before. */
const BEFORE_DAYS = 7;
const AFTER_DAYS = 31;
/** A number that was proven may belong to goods that arrived late. */
const LATE_DAYS = 92;
/** How far apart two amounts may be under one proven number: one part of this
 * many, five in a hundred. */
const AMOUNT_PART = 20;
/** The digits the documents of a proof have to agree on between them: four
 * numbers of three digits, or more of the short ones a new series begins with. */
const PROOF_DIGITS = 12;
/** A number typed by hand in another form is looked for by itself, so it needs
 * enough digits not to be the number of something else. */
const DIGITS = 3;
const MAX_RUNS = 5;
const MAX_LENGTH = 60;

/** How the ledger's number comes from the supplier's: the same number inside
 * other marks, the last digits of the longer one, or a fixed distance. */
export type NumberRelation =
  | { kind: 'same' }
  | { kind: 'tail'; of: 'supplier' | 'ledger'; digits: number }
  | { kind: 'shift'; by: number };
/** A relation with everything it was believed on, so that it can be counted
 * again by whoever reads it. */
export type LearnedNumbering = {
  relation: NumberRelation;
  /** Which run of digits is the number, on each side. */
  supplierRun: number;
  ledgerRun: number;
  /** How the references of each side are built. */
  supplierShape: string;
  ledgerShape: string;
  /** The words it holds between, side by side: "INV" and "SI", "PAY" and "PV". */
  words: [string, string][];
  /** What the other runs have to be, where the proof has them alike. */
  supplierForm: (string | null)[];
  ledgerForm: (string | null)[];
  /** Runs that say one thing on both sides, by their places: 2026 and 26. A
   * number used again the next year is told apart by them. */
  together: [number, number][];
  /** The pairs that show it, by row, and how many could have shown it. */
  proof: { supplierId: string; ledgerId: string }[];
  judged: number;
};
export type Numbering = {
  relations: LearnedNumbering[];
  /** Documents of one amount that no other row holds, near in date. */
  compared: number;
};

type Parts = { shape: string; runs: string[]; words: string };
/** A reference as runs of digits and words, whatever stands between them. */
export function partsOf(reference: string): Parts | undefined {
  // "INV2055" and "INV-2055" are built alike.
  const text = latinDigits(reference.normalize('NFKC'))
    .toUpperCase()
    .replace(/\d+/g, ' $& ')
    .replace(/[^\p{L}\p{M}\d]+/gu, ' ')
    .trim();
  const runs = text.match(/\d+/g) ?? [];
  if (!runs.length || runs.length > MAX_RUNS || text.length > MAX_LENGTH)
    return;
  return {
    shape: text.replace(/[\p{L}\p{M}]+/gu, 'A').replace(/\d+/g, '9'),
    runs,
    words: (text.match(/[\p{L}\p{M}]+/gu) ?? []).join(' '),
  };
}
const bare = (digits: string) => digits.replace(/^0+/, '');
const daysAfter = (supplier: Transaction, ledger: Transaction) =>
  (Date.parse(ledger.date) - Date.parse(supplier.date)) / 86400000;

/** A run that only repeats the day of its row is a date, not a number. */
const tellsDate = (run: string, { date }: Transaction) => {
  const [y, m, d] = date.split('-');
  const short = y?.slice(2);
  return [
    y,
    y + m,
    m + y,
    short + m,
    m + short,
    y + m + d,
    d + m + y,
    m + d + y,
    short + m + d,
    d + m + short,
    d + m,
    m + d,
  ].includes(run);
};

/** What the other book would write for this number, without leading zeros. */
const wanted = (relation: NumberRelation, run: string): string | undefined => {
  if (relation.kind === 'same') return bare(run);
  if (relation.kind === 'shift') {
    const value = Number(run) + relation.by;
    return Number.isSafeInteger(value) && value > 0 ? String(value) : undefined;
  }
  if (relation.of === 'ledger') return bare(run);
  return run.length > relation.digits
    ? bare(run.slice(-relation.digits))
    : undefined;
};
/** What this book wrote, in the terms of `wanted`. */
const written = (relation: NumberRelation, run: string): string | undefined => {
  if (relation.kind !== 'tail') return bare(run);
  if (relation.of === 'ledger')
    return run.length > relation.digits
      ? bare(run.slice(-relation.digits))
      : undefined;
  return run.length <= relation.digits ? bare(run) : undefined;
};
const holds = (relation: NumberRelation, a: string, b: string) => {
  const value = wanted(relation, a);
  return !!value && value === written(relation, b);
};

type Row = { t: Transaction; parts: Parts };
type Anchor = { s: Row; l: Row };
const grouped = <T, K>(items: readonly T[], by: (item: T) => K) => {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = by(item),
      group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
};

/** The relations these documents could show, before any is counted. */
function proposals(anchors: readonly Anchor[], a: number, b: number) {
  const found: NumberRelation[] = [{ kind: 'same' }];
  const distances = new Map<number, number>();
  let supplierTail = 0,
    ledgerTail = 0;
  for (const { s, l } of anchors) {
    const x = s.parts.runs[a],
      y = l.parts.runs[b];
    if (x.length > y.length && y.length >= DIGITS && x.endsWith(y))
      supplierTail = Math.max(supplierTail, y.length);
    if (y.length > x.length && x.length >= DIGITS && y.endsWith(x))
      ledgerTail = Math.max(ledgerTail, x.length);
    const by = Number(y) - Number(x);
    if (
      by &&
      Number.isSafeInteger(Number(x)) &&
      Number.isSafeInteger(Number(y))
    )
      distances.set(by, (distances.get(by) ?? 0) + 1);
  }
  if (supplierTail)
    found.push({ kind: 'tail', of: 'supplier', digits: supplierTail });
  if (ledgerTail)
    found.push({ kind: 'tail', of: 'ledger', digits: ledgerTail });
  const [by, seen] = [...distances].reduce(
    (best, next) => (next[1] > best[1] ? next : best),
    [0, 0],
  );
  if (seen >= PROOF) found.push({ kind: 'shift', by });
  return found;
}

/** Two books that each number every document in turn keep one distance until
 * one of them skips: that is an accident of counting, not a relation. */
const countedInTurn = (runs: readonly string[]) => {
  const [low, high] = runs
    .map(Number)
    .reduce(
      ([least, most], n) => [Math.min(least, n), Math.max(most, n)],
      [Infinity, -Infinity],
    );
  return high - low < 3 * runs.length;
};

const pairOfWords = ({ s, l }: Anchor) => `${s.parts.words}|${l.parts.words}`;
/** What the runs beside the number have to be. One that nearly every document
 * of the proof has alike is part of the form, a branch or a supplier code, and
 * a row with another one is another matter. */
const formOf = (rows: readonly Row[], number: number) =>
  rows[0].parts.runs.map((_, i) => {
    if (i === number) return null;
    const [run, seen] = [...grouped(rows, ({ parts }) => parts.runs[i])].reduce(
      (best, next) => (next[1].length > best[1].length ? next : best),
      ['', []] as [string, Row[]],
    );
    return seen.length >= rows.length * SHARE ? run : null;
  });
/** Two runs of two digits or more, one of which holds the other. */
const alike = (a: string, b: string) =>
  Math.min(a.length, b.length) > 1 && (a.includes(b) || b.includes(a));
/** The places of the form that go together, and stay together in the proof. */
const togetherIn = (
  shows: readonly Anchor[],
  supplierForm: readonly (string | null)[],
  ledgerForm: readonly (string | null)[],
) =>
  supplierForm.flatMap((run, i) =>
    ledgerForm.flatMap((other, j): [number, number][] =>
      run !== null &&
      other !== null &&
      alike(run, other) &&
      shows.every(({ s, l }) => alike(s.parts.runs[i], l.parts.runs[j]))
        ? [[i, j]]
        : [],
    ),
  );
type Form = Pick<LearnedNumbering, 'supplierForm' | 'ledgerForm' | 'together'>;
/** Whether one row looks as the proof does, apart from what the other book
 * says too: that is compared between the two. */
const fits = (
  { t, parts }: Row,
  form: readonly (string | null)[],
  shared: readonly number[],
) =>
  form.every(
    (run, i) =>
      run === null ||
      shared.includes(i) ||
      parts.runs[i] === run ||
      tellsDate(parts.runs[i], t),
  );
const fitsOurs = (row: Row, { supplierForm, together }: Form) =>
  fits(
    row,
    supplierForm,
    together.map(([i]) => i),
  );
const fitsTheirs = (row: Row, { ledgerForm, together }: Form) =>
  fits(
    row,
    ledgerForm,
    together.map(([, j]) => j),
  );
const agreeBeside = (s: Row, l: Row, { together }: Form) =>
  together.every(([i, j]) => alike(s.parts.runs[i], l.parts.runs[j]));

/** One relation counted in documents that could show it: which of them do, in
 * one form, and between which words. */
function proven(
  group: readonly Anchor[],
  relation: NumberRelation,
  a: number,
  b: number,
): LearnedNumbering | undefined {
  const shows = group.filter(
    ({ s, l }) =>
      holds(relation, s.parts.runs[a], l.parts.runs[b]) &&
      !tellsDate(s.parts.runs[a], s.t),
  );
  if (shows.length < PROOF) return;
  const supplierForm = formOf(
      shows.map(({ s }) => s),
      a,
    ),
    ledgerForm = formOf(
      shows.map(({ l }) => l),
      b,
    );
  const form = {
    supplierForm,
    ledgerForm,
    together: togetherIn(shows, supplierForm, ledgerForm),
  };
  const formed = shows.filter(
    ({ s, l }) => fitsOurs(s, form) && fitsTheirs(l, form),
  );
  // Credit notes may be numbered in a way of their own: words whose documents
  // mostly deny the relation are left out of it.
  const all = grouped(group, pairOfWords);
  const kept = [...grouped(formed, pairOfWords)].filter(
    ([words, rows]) => rows.length >= all.get(words)!.length * SHARE,
  );
  const proof = kept.flatMap(([, rows]) => rows);
  // "0012" and "12" are one number, and only the digits both books write count.
  const digits = new Map(
    proof.map(({ s }) => {
      const run = s.parts.runs[a],
        own = bare(run);
      return [own, Math.min(own.length, wanted(relation, run)!.length)];
    }),
  );
  const runs = [...digits.keys()];
  if (
    runs.length < PROOF ||
    [...digits.values()].reduce((sum, n) => sum + n, 0) < PROOF_DIGITS ||
    proof.length < group.length * SHARE ||
    (relation.kind === 'shift' && countedInTurn(runs))
  )
    return;
  const { s, l } = proof[0];
  return {
    relation,
    supplierRun: a,
    ledgerRun: b,
    supplierShape: s.parts.shape,
    ledgerShape: l.parts.shape,
    words: kept.map(([, [one]]) => [one.s.parts.words, one.l.parts.words]),
    ...form,
    proof: proof.map((one) => ({
      supplierId: one.s.t.id,
      ledgerId: one.l.t.id,
    })),
    judged: group.length,
  };
}
/** The relation most of these documents show; among equals, the simplest. */
function bestOf(group: readonly Anchor[]): LearnedNumbering | undefined {
  if (group.length < PROOF) return;
  let best: LearnedNumbering | undefined;
  const { s, l } = group[0];
  for (let a = 0; a < s.parts.runs.length; a++)
    for (let b = 0; b < l.parts.runs.length; b++)
      for (const relation of proposals(group, a, b)) {
        const found = proven(group, relation, a, b);
        if (found && found.proof.length > (best?.proof.length ?? 0))
          best = found;
      }
  return best;
}

/** The relations between the two books' numbers, read from the books alone:
 * documents of one amount that no other row holds, near in date, and the pairs
 * the accountant linked, are what it is learned from. A relation that more
 * than a third of them deny, or that fewer than four show, is not one. */
export function learnNumbering(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  linked: readonly (readonly [Transaction, Transaction])[],
  rejected: (s: Transaction, l: Transaction) => boolean,
): Numbering {
  const once = (rows: readonly Transaction[]) =>
    new Map(
      [...grouped(rows, (t) => t.amount)].flatMap(([amount, [t, more]]) =>
        amount && !more ? [[amount, t] as const] : [],
      ),
    );
  const others = once(ledger);
  const decided = new Set(linked.flat().map((t) => t.id));
  const equal = [...once(supplier)].flatMap(([amount, s]) => {
    const l = others.get(amount);
    return l && !decided.has(s.id) && !decided.has(l.id) && !rejected(s, l)
      ? [[s, l] as const]
      : [];
  });
  const near = equal.filter(([s, l]) => {
    const days = daysAfter(s, l);
    return days >= -BEFORE_DAYS && days <= AFTER_DAYS;
  });
  const trusted = near.length >= equal.length * NEAR_SHARE ? near : [];
  const anchors = [...linked, ...trusted].flatMap(([s, l]): Anchor[] => {
    const a = partsOf(s.reference),
      b = partsOf(l.reference);
    return a && b ? [{ s: { t: s, parts: a }, l: { t: l, parts: b } }] : [];
  });
  // First all the documents built alike; where they show nothing together,
  // those of one word in each book: invoices apart from credit notes.
  const relations = [
    ...grouped(
      anchors,
      ({ s, l }) => `${s.parts.shape}|${l.parts.shape}`,
    ).values(),
  ].flatMap((group) => {
    const whole = bestOf(group);
    return whole
      ? [whole]
      : [...grouped(group, pairOfWords).values()].flatMap(
          (part) => bestOf(part) ?? [],
        );
  });
  return { relations, compared: trusted.length };
}

export type LearnedPair = {
  supplier: Transaction;
  ledger: Transaction;
  days: number;
  numbering: LearnedNumbering;
  /** The ledger's reference holds the number, but is not built as the rest. */
  otherForm: boolean;
};

/** Whether a reference typed in another form leaves the pair possible: built as
 * the rest are, it would carry their branch or supplier code, and what it says
 * beside the number, a year above all, must be what our reference says. */
const deniesNothing = (
  s: Row,
  l: Row,
  number: string,
  form: LearnedNumbering,
) =>
  (l.parts.shape !== form.ledgerShape ||
    (fitsTheirs(l, form) && agreeBeside(s, l, form))) &&
  form.together.every(([i]) => {
    const beside = l.parts.runs.filter((run) => bare(run) !== number);
    return !beside.length || beside.some((run) => alike(run, s.parts.runs[i]));
  });
const closeEnough = (s: Transaction, l: Transaction, equal: boolean) =>
  Math.abs(daysAfter(s, l)) <= LATE_DAYS &&
  (equal
    ? s.amount === l.amount
    : Math.abs(s.amount - l.amount) * AMOUNT_PART <=
      Math.max(Math.abs(s.amount), Math.abs(l.amount)));

/** The open rows a proven relation joins. The number has to be held once by
 * each book, the rest of both references has to look as it did in the proof,
 * and the amounts have to be close: anything else is left alone. A reference
 * someone typed in another form is joined by its number too, but only to the
 * very same amount. */
export function learnedPairs(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  { relations }: Numbering,
  free: (t: Transaction) => boolean,
): LearnedPair[] {
  if (!relations.length) return [];
  const read = (rows: readonly Transaction[]) =>
    rows.flatMap((t): Row[] => {
      const parts = partsOf(t.reference);
      return parts && t.amount ? [{ t, parts }] : [];
    });
  const ours = read(supplier),
    theirs = read(ledger);
  const ourShapes = grouped(ours, ({ parts }) => parts.shape),
    theirShapes = grouped(theirs, ({ parts }) => parts.shape);
  // Every number each open ledger row holds, for those typed in another form.
  const byRun = grouped(
    theirs
      .filter(({ t }) => free(t))
      .flatMap((row) =>
        [...new Set(row.parts.runs.map(bare))].map((run) => ({ row, run })),
      ),
    ({ row, run }) => `${Math.sign(row.t.amount)}|${run}`,
  );
  const found = relations.flatMap((numbering): LearnedPair[] => {
    const { relation, supplierRun: a, ledgerRun: b } = numbering;
    // Words that never stood in the proof are not joined by it.
    const words = new Set(numbering.words.map((pair) => pair.join('|')));
    const left = grouped(
        (ourShapes.get(numbering.supplierShape) ?? []).filter((row) =>
          fitsOurs(row, numbering),
        ),
        ({ t, parts }) =>
          `${Math.sign(t.amount)}|${wanted(relation, parts.runs[a])}`,
      ),
      right = grouped(
        (theirShapes.get(numbering.ledgerShape) ?? []).filter((row) =>
          fitsTheirs(row, numbering),
        ),
        ({ t, parts }) =>
          `${Math.sign(t.amount)}|${written(relation, parts.runs[b])}`,
      );
    const ourWords = new Set(numbering.words.map(([one]) => one));
    return [...left].flatMap(([key, mine]): LearnedPair[] =>
      mine.flatMap((s): LearnedPair[] => {
        const number = wanted(relation, s.parts.runs[a]);
        if (!number || !free(s.t) || !ourWords.has(s.parts.words)) return [];
        const counter = (right.get(key) ?? []).filter((l) =>
          agreeBeside(s, l, numbering),
        );
        const [l, another] = counter;
        const pair = (row: Row, otherForm: boolean) => ({
          supplier: s.t,
          ledger: row.t,
          days: Math.abs(daysAfter(s.t, row.t)),
          numbering,
          otherForm,
        });
        // No other document of ours may be the one that number names.
        const rival = (row: Row) =>
          mine.some((one) => one !== s && agreeBeside(one, row, numbering));
        if (l)
          return !another &&
            free(l.t) &&
            !rival(l) &&
            words.has(pairOfWords({ s, l })) &&
            closeEnough(s.t, l.t, number.length < 2)
            ? [pair(l, false)]
            : [];
        if (number.length < DIGITS || mine.length > 1) return [];
        const typed = byRun.get(`${Math.sign(s.t.amount)}|${number}`) ?? [];
        return typed.length === 1 &&
          closeEnough(s.t, typed[0].row.t, true) &&
          deniesNothing(s, typed[0].row, number, numbering)
          ? [pair(typed[0].row, true)]
          : [];
      }),
    );
  });
  // Two relations that name different counterparts name none.
  const once = (side: 'supplier' | 'ledger') =>
    grouped(found, (pair) => pair[side].id);
  const bySupplier = once('supplier'),
    byLedger = once('ledger');
  return found.filter(
    (pair) =>
      bySupplier.get(pair.supplier.id)!.length === 1 &&
      byLedger.get(pair.ledger.id)!.length === 1,
  );
}

/** Invoices of one amount, held once by each book and near in date, where the
 * two books' numbers were compared and nothing joins them. The amount and the
 * day are all there is, and that is what is said. Where either row's form of
 * number does take part in a relation, or is used by both books for one
 * document, two numbers that differ are evidence against the pair, and nothing
 * is shown. */
export function unrelatedNumbers(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  { relations, compared }: Numbering,
  free: (t: Transaction) => boolean,
): { supplier: Transaction; ledger: Transaction; days: number }[] {
  if (compared < PROOF) return [];
  const inOurs = new Set(relations.map((one) => one.supplierShape)),
    inTheirs = new Set(relations.map((one) => one.ledgerShape));
  const known = new Set(ledger.map((t) => t.normalizedReference));
  for (const t of supplier) {
    const shape = partsOf(t.reference)?.shape;
    if (shape && known.has(t.normalizedReference)) {
      inOurs.add(shape);
      inTheirs.add(shape);
    }
  }
  const amounts = (rows: readonly Transaction[]) =>
    grouped(rows, (t) => t.amount);
  const others = amounts(ledger);
  return [...amounts(supplier)].flatMap(([amount, [s, more]]) => {
    const [l, another] = others.get(amount) ?? [];
    if (amount <= 0 || more || !l || another || !free(s) || !free(l)) return [];
    const [a, b] = [s, l].map((t) => partsOf(t.reference)?.shape);
    const days = daysAfter(s, l);
    return a &&
      b &&
      !inOurs.has(a) &&
      !inTheirs.has(b) &&
      days >= -BEFORE_DAYS &&
      days <= AFTER_DAYS
      ? [{ supplier: s, ledger: l, days: Math.abs(days) }]
      : [];
  });
}

/** Whether each reference holds one number, and it is the same one. */
export const oneNumber = (a: string, b: string) => {
  const [x, y] = [partsOf(a)?.runs, partsOf(b)?.runs];
  return x?.length === 1 && y?.length === 1 && bare(x[0]) === bare(y[0]);
};

/** The pairs one press may take: the very same amount, and both references
 * built as the proof is. A difference, or a number someone typed in another
 * form, is decided alone. */
export const acceptableTogether = (
  cases: readonly Pick<
    ReconciliationCase,
    'supplierMembers' | 'ledgerMembers' | 'learnedOtherForm'
  >[],
) =>
  cases.flatMap(({ supplierMembers, ledgerMembers, learnedOtherForm }) => {
    const [supplier] = supplierMembers,
      [ledger] = ledgerMembers;
    return !learnedOtherForm && supplier.amount === ledger.amount
      ? [{ supplier, ledger }]
      : [];
  });
