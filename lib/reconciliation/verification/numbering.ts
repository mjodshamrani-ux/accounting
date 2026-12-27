// What the engine says it learned from the two books, counted again from the
// rows themselves. It reads the references character by character and compares
// whole numbers, so a mistake in the learner's patterns is not repeated here.
import type { Comparison, Decision, Transaction } from '../types.ts';
import { check } from './gate.ts';

const LEARNED = 'LEARNED_NUMBER_RELATION_REVIEW_V1';
const UNRELATED = 'UNIQUE_AMOUNT_UNRELATED_NUMBERS_REVIEW_V1';
const DAY = 86400000;

type Read = { form: string; words: string; runs: string[] };
function read(reference: string): Read {
  const out: Read = { form: '', words: '', runs: [] };
  let last = '';
  for (const raw of reference.normalize('NFKC').toUpperCase()) {
    const digit = /[٠-٩۰-۹]/.test(raw) ? String(raw.charCodeAt(0) & 15) : raw;
    const kind = /[0-9]/.test(digit)
      ? '9'
      : /[\p{L}\p{M}]/u.test(raw)
        ? 'A'
        : ' ';
    if (kind !== last) {
      if (kind !== ' ') out.form += (out.form ? ' ' : '') + kind;
      if (kind === '9') out.runs.push('');
      if (kind === 'A' && out.words) out.words += ' ';
    }
    if (kind === '9') out.runs[out.runs.length - 1] += digit;
    if (kind === 'A') out.words += raw;
    last = kind;
  }
  return out;
}

/** The number a relation is about, in the terms both books share. */
function agrees(
  relation: NonNullable<
    Comparison['numbering']
  >['relations'][number]['relation'],
  a: string,
  b: string,
) {
  const [x, y] = [BigInt(a), BigInt(b)];
  if (relation.kind === 'same') return x === y && x > 0n;
  if (relation.kind === 'shift')
    return relation.by !== 0 && y - x === BigInt(relation.by);
  const [long, short] = relation.of === 'supplier' ? [a, b] : [b, a];
  const end = BigInt(long.slice(-relation.digits));
  return (
    long.length > relation.digits &&
    short.length <= relation.digits &&
    end === BigInt(short) &&
    end > 0n
  );
}

/** The number itself, however many zeros someone typed before it. */
function named(relation: Parameters<typeof agrees>[0], a: string, run: string) {
  const number =
    relation.kind === 'shift'
      ? BigInt(a) + BigInt(relation.by)
      : relation.kind === 'tail' && relation.of === 'supplier'
        ? BigInt(a.slice(-relation.digits))
        : BigInt(a);
  return number >= 100n && BigInt(run) === number;
}

export function verifyNumbering(
  result: Comparison,
  decisions: readonly Decision[],
  rejected: ReadonlySet<string>,
) {
  const shown = result.cases.filter(
    (c) =>
      c.learned || c.matchingRule === LEARNED || c.matchingRule === UNRELATED,
  );
  const numbering = result.numbering;
  if (!numbering) return check(!shown.length);
  if (!numbering.relations.length && !shown.length) return;
  const ours = new Map(result.supplier.transactions.map((t) => [t.id, t])),
    theirs = new Map(result.ledger.transactions.map((t) => [t.id, t]));
  const times = (rows: Iterable<Transaction>) => {
    const seen = new Map<number, number>();
    for (const { amount } of rows)
      seen.set(amount, (seen.get(amount) ?? 0) + 1);
    return seen;
  };
  const inOurs = times(ours.values()),
    inTheirs = times(theirs.values());
  const later = (s: Transaction, l: Transaction) =>
    (Date.parse(l.date) - Date.parse(s.date)) / DAY;
  const alone = (s: Transaction, l: Transaction) =>
    s.amount === l.amount &&
    s.amount !== 0 &&
    inOurs.get(s.amount) === 1 &&
    inTheirs.get(l.amount) === 1;
  const near = (s: Transaction, l: Transaction) =>
    later(s, l) >= -7 && later(s, l) <= 31;
  // Every pair that could teach something, found again by its amount.
  const linked = new Map(decisions.map((d) => [d.supplierId, d.ledgerId]));
  const taken = new Set(linked.values());
  const byAmount = new Map([...theirs.values()].map((l) => [l.amount, l]));
  const lessons: [Transaction, Transaction][] = [];
  let equal = 0;
  for (const s of ours.values()) {
    const l = byAmount.get(s.amount);
    if (
      !l ||
      !alone(s, l) ||
      linked.has(s.id) ||
      taken.has(l.id) ||
      rejected.has(s.id + '|' + l.id)
    )
      continue;
    equal++;
    if (near(s, l)) lessons.push([s, l]);
  }
  if (lessons.length * 3 < equal * 2) lessons.length = 0;
  check(numbering.compared === lessons.length);
  for (const [supplierId, ledgerId] of linked)
    lessons.push([ours.get(supplierId)!, theirs.get(ledgerId)!]);
  const taught = new Set(lessons.map(([s, l]) => s.id + '|' + l.id));
  for (const one of numbering.relations) {
    const words = new Set(one.words.map((pair) => pair.join('|')));
    let whole = 0,
      part = 0;
    for (const [s, l] of lessons) {
      const [x, y] = [read(s.reference), read(l.reference)];
      if (x.form !== one.supplierShape || y.form !== one.ledgerShape) continue;
      whole++;
      if (words.has(x.words + '|' + y.words)) part++;
    }
    check(
      one.judged === whole || (one.words.length === 1 && one.judged === part),
    );
    const values = new Set<bigint>();
    const pairs = new Set<string>();
    for (const { supplierId, ledgerId } of one.proof) {
      const pair = supplierId + '|' + ledgerId;
      check(taught.has(pair) && !pairs.has(pair));
      pairs.add(pair);
      const x = read(ours.get(supplierId)!.reference),
        y = read(theirs.get(ledgerId)!.reference);
      const a = x.runs[one.supplierRun],
        b = y.runs[one.ledgerRun];
      check(
        x.form === one.supplierShape &&
          y.form === one.ledgerShape &&
          words.has(x.words + '|' + y.words) &&
          agrees(one.relation, a, b),
      );
      values.add(BigInt(a));
    }
    const all = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    check(
      all.length >= 4 &&
        all.reduce((n, value) => n + String(value).length, 0) >= 12 &&
        one.proof.length * 3 >= one.judged * 2 &&
        (one.relation.kind !== 'shift' ||
          all[all.length - 1] - all[0] >= BigInt(3 * all.length)),
    );
  }
  for (const c of shown) {
    const [s, l] = [c.supplierMembers[0], c.ledgerMembers[0]];
    check(
      c.supplierMembers.length === 1 &&
        c.ledgerMembers.length === 1 &&
        c.status === 'Needs Review' &&
        !rejected.has(s.id + '|' + l.id),
    );
    if (c.matchingRule === UNRELATED) {
      check(
        !c.learned &&
          s.amount > 0 &&
          alone(s, l) &&
          near(s, l) &&
          numbering.compared >= 4 &&
          c.evidence[0].includes(`${s.reference} / ${l.reference}`),
      );
      continue;
    }
    const one = numbering.relations.find((r) => r === c.learned);
    check(!!one && c.matchingRule === LEARNED);
    const x = read(s.reference),
      y = read(l.reference);
    const wide = Math.max(Math.abs(s.amount), Math.abs(l.amount));
    const a = x.runs[one!.supplierRun];
    check(
      x.form === one!.supplierShape &&
        (c.learnedOtherForm
          ? s.amount === l.amount &&
            y.runs.some((run) => named(one!.relation, a, run))
          : y.form === one!.ledgerShape &&
            one!.words.some(([p, q]) => p === x.words && q === y.words) &&
            one!.together.every(([i, j]) => {
              const [p, q] = [x.runs[i], y.runs[j]];
              return p.length < q.length ? q.includes(p) : p.includes(q);
            }) &&
            agrees(one!.relation, a, y.runs[one!.ledgerRun])) &&
        Math.sign(s.amount) === Math.sign(l.amount) &&
        Math.abs(s.amount - l.amount) * 20 <= wide &&
        Math.abs(later(s, l)) <= 92 &&
        // The words beside the pair give the numbers counted here.
        c.evidence[0].includes(s.reference) &&
        c.evidence[0].includes(l.reference) &&
        c.evidence[1].includes(` ${one!.proof.length} من ${one!.judged} `),
    );
  }
}
