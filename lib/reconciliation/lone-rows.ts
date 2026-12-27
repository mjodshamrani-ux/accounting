import { differenceLevel } from './difference-level.ts';
import { printedDocumentNumber } from './printed-document.ts';
import type { ReconciliationCase, SourceResult, Transaction } from './types.ts';

/** What can be said of the rows no number joins. Everything here is shown to
 * the accountant for review: nothing in this file matches two rows. */
export const EQUAL_PAYMENT_RULE = 'UNIQUE_LOWERING_AMOUNT_NEAR_DATE_REVIEW_V1';
export const NEAR_NUMBER_RULE = 'ONE_DIGIT_APART_NEAR_AMOUNT_REVIEW_V1';
export const SHORT_NUMBER_RULE = 'SHORT_NUMBER_NEAR_AMOUNT_REVIEW_V1';

/** The days between two bookings of one payment that are still worth a look. */
const REVIEW_DAYS = 7;
/** A buyer books an invoice when the goods arrive, so its number typed wrong
 * may stand weeks after the invoice. */
const ARRIVAL_DAYS = 31;
/** A number written short says less by itself, but here the whole serial and the
 * amount agree: a quarter covers the goods that arrive late. */
const SHORT_DAYS = 92;
const days = (a: Transaction, b: Transaction) =>
  Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 86400000;
type Pair = { supplier: Transaction; ledger: Transaction; days: number };

// Map.groupBy, which browsers of the build's target do not all have.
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
const countBy = <K>(
  rows: readonly Transaction[],
  by: (t: Transaction) => K,
) => {
  const seen = new Map<K, number>();
  for (const row of rows) seen.set(by(row), (seen.get(by(row)) ?? 0) + 1);
  return seen;
};
const kindOf = (printed: string | undefined) => printed?.split('/')[0];

/** Payments, discounts and returns the two books number apart: an amount that
 * lowers the balance, that no other row of either book holds, a few days
 * apart. Two full numbers of one series name two documents and never pair,
 * and rows of one number, or of none, are not this rule's to judge. */
export function equalPayments(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  free: (t: Transaction) => boolean,
): Pair[] {
  const a = countBy(supplier, (t) => t.amount),
    b = countBy(ledger, (t) => t.amount);
  const others = new Map(ledger.map((t) => [t.amount, t]));
  return supplier.flatMap((s) => {
    const l = others.get(s.amount);
    if (
      s.amount >= 0 ||
      !l ||
      !s.reference.trim() ||
      !l.reference.trim() ||
      s.normalizedReference === l.normalizedReference ||
      a.get(s.amount) !== 1 ||
      b.get(s.amount) !== 1 ||
      !free(s) ||
      !free(l) ||
      days(s, l) > REVIEW_DAYS
    )
      return [];
    const [x, y] = [s, l].map((t) => printedDocumentNumber(t.reference));
    return x && y && x !== y && kindOf(x) === kindOf(y)
      ? []
      : [{ supplier: s, ledger: l, days: days(s, l) }];
  });
}

/** The serials a person typing this one may have written for it: one digit
 * wrong, or two neighbours that changed places. They are looked up, because
 * comparing every row with every other takes minutes on a long file. */
export function slipsOf(serial: string): string[] {
  if (serial.length < 4) return [];
  return Array.from(serial).flatMap((digit, i) => {
    const before = serial.slice(0, i),
      next = serial[i + 1];
    return [
      ...Array.from('0123456789')
        .filter((other) => other !== digit)
        .map((other) => before + other + serial.slice(i + 1)),
      ...(next && next !== digit
        ? [before + next + digit + serial.slice(i + 2)]
        : []),
    ];
  });
}

/** Two rows whose full numbers are one slip apart and whose amounts are nearly
 * equal. Neighbours in one series look the same, so a row with two such
 * counterparts has none. */
export function nearNumbers(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  free: (t: Transaction) => boolean,
): Pair[] {
  const read = (rows: readonly Transaction[]) =>
    rows.flatMap((t) => {
      const printed = free(t) ? printedDocumentNumber(t.reference) : undefined;
      if (!printed || t.amount === 0) return [];
      const at = printed.lastIndexOf('/');
      return [
        { t, series: printed.slice(0, at), serial: printed.slice(at + 1) },
      ];
    });
  const others = grouped(read(ledger), (row) => `${row.series}/${row.serial}`);
  const found = read(supplier).flatMap((s) =>
    slipsOf(s.serial)
      .flatMap((serial) => others.get(`${s.series}/${serial}`) ?? [])
      .filter(
        (l) =>
          Math.sign(s.t.amount) === Math.sign(l.t.amount) &&
          days(s.t, l.t) <= ARRIVAL_DAYS &&
          differenceLevel(s.t.amount, l.t.amount) === 'near',
      )
      .map((l) => ({ supplier: s.t, ledger: l.t, days: days(s.t, l.t) })),
  );
  const left = countBy(
      found.map((p) => p.supplier),
      (t) => t.id,
    ),
    right = countBy(
      found.map((p) => p.ledger),
      (t) => t.id,
    );
  return found.filter(
    (p) => left.get(p.supplier.id) === 1 && right.get(p.ledger.id) === 1,
  );
}

const namedNumbers =
  /[A-Z]{2,6}[/_-](?:19|20)\d{2}[/_-](?:\d{2}[/_-])?\d{3,10}(?!\d)/gu;
/** The full numbers a row names beside its own. */
function namesBesideItsOwn(t: Transaction): Set<string> {
  const own = printedDocumentNumber(t.reference);
  const text = [t.reference, t.description, t.relatedInvoiceReference ?? '']
    .join(' ')
    .normalize('NFKC')
    .toUpperCase();
  return new Set(
    [...text.matchAll(namedNumbers)].flatMap(([word]) => {
      const number = printedDocumentNumber(word);
      return number && number !== own ? [number] : [];
    }),
  );
}

const shortened =
  /^(?:([A-Z]{1,6})-)?(?:((?:19|20)\d{2})[/_-])?(\d{3,10})(?=$|\s*\()/u;
/** The letters, year and serial of a number, whole or written short: "4178",
 * "2026/04178" and "SN-2026-04178" all end in the serial of INV/2026/04178. */
function serialOf(t: Transaction) {
  const whole = printedDocumentNumber(t.reference)?.split('/');
  const parts = whole
    ? [whole[0], whole[1], whole.at(-1)!]
    : shortened
        .exec(t.reference.normalize('NFKC').trim().toUpperCase())
        ?.slice(1);
  const serial = parts?.[2].replace(/^0+/, '') ?? '';
  return serial.length < 3
    ? undefined
    : { t, letters: parts![0], year: parts![1], serial, whole: !!whole };
}

type ShortPair = Pair & { returns: boolean };
/** Two rows whose numbers end in one serial where one book wrote it short, or
 * under letters of its own. No other row of either book may end in it, of any
 * year, and the amounts have to be nearly equal, by themselves or once the
 * returns that name the document are counted. */
export function shortNumbers(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
  free: (t: Transaction) => boolean,
): ShortPair[] {
  const index = (rows: readonly Transaction[]) =>
    grouped(
      rows.flatMap((t) => serialOf(t) ?? []),
      (row) => `${Math.sign(row.t.amount)}|${row.serial}`,
    );
  const others = index(ledger);
  // The returns of a side by the number they name, read once and only if asked.
  const returnsIn = (rows: readonly Transaction[]) => {
    let named: Map<string, { t: Transaction; name: string }[]> | undefined;
    return (number: string) => {
      named ??= grouped(
        rows
          .filter((t) => t.amount < 0 && free(t))
          .flatMap((t) =>
            [...namesBesideItsOwn(t)].map((name) => ({ t, name })),
          ),
        ({ name }) => name,
      );
      return named.get(number) ?? [];
    };
  };
  const ours = returnsIn(supplier),
    counter = returnsIn(ledger);
  const near = (a: number, b: number) =>
    a === b || differenceLevel(a, b) === 'near';
  return [...index(supplier)].flatMap(([key, mine]): ShortPair[] => {
    const theirs = others.get(key) ?? [];
    const [s, l] = [mine[0], theirs[0]];
    if (
      mine.length !== 1 ||
      theirs.length !== 1 ||
      !s.t.amount ||
      !(s.whole || l.whole) ||
      (s.whole && l.whole && s.letters === l.letters) ||
      (s.year && l.year && s.year !== l.year) ||
      !free(s.t) ||
      !free(l.t) ||
      days(s.t, l.t) > SHORT_DAYS
    )
      return [];
    const pair = { supplier: s.t, ledger: l.t, days: days(s.t, l.t) };
    if (near(s.t.amount, l.t.amount)) return [{ ...pair, returns: false }];
    const number = [s, l]
      .filter((row) => row.whole)
      .map((row) => printedDocumentNumber(row.t.reference)!)[0];
    const higher = s.t.amount > l.t.amount;
    const less = (higher ? ours : counter)(number).reduce(
      (sum, { t }) => sum + t.amount,
      0,
    );
    const [a, b] = higher
      ? [s.t.amount + less, l.t.amount]
      : [s.t.amount, l.t.amount + less];
    return s.t.amount > 0 && a > 0 && b > 0 && near(a, b)
      ? [{ ...pair, returns: true }]
      : [];
  });
}

export type NamedReturns = {
  /** The lone rows that name the document and lower it. */
  rows: Transaction[];
  /** The difference once they are counted, and the supplier side with them. */
  variance: number;
  supplierTotal: number;
  ledgerTotal: number;
};
/** Differences that a return left alone on the higher side explains, by the
 * number it names or the assignment it shares with it. The two rows and the
 * return stay three rows: the accountant sees what remains, and decides. A pair
 * already taken with its difference is looked at only where that is asked. */
export function namedReturns(
  cases: readonly ReconciliationCase[],
  decided = false,
): Map<ReconciliationCase, NamedReturns> {
  const lone = cases.flatMap((c) => {
    const [t, more] = [...c.supplierMembers, ...c.ledgerMembers];
    return !more && t.amount < 0 && c.status !== 'Rejected' ? [t] : [];
  });
  const at = new Map(lone.map((t, i) => [t.id, i]));
  const naming = grouped(
    lone.flatMap((t) => [...namesBesideItsOwn(t)].map((name) => ({ t, name }))),
    ({ t, name }) => `${t.side}\u0000${name}`,
  );
  // An assignment ties the return to its invoice only where they are all that
  // carries it: a purchase order or a date typed there is on other rows too.
  const under = (t: Transaction) => `${t.side}\u0000${t.assignment}`;
  const assigned = (t: Transaction) => (t.assignment?.length ?? 0) >= 4;
  const sharing = grouped(lone.filter(assigned), under);
  const documents = countBy(
    cases
      .flatMap((c) => [...c.supplierMembers, ...c.ledgerMembers])
      .filter((t) => assigned(t) && !at.has(t.id)),
    under,
  );
  const tied = (document: Transaction) =>
    assigned(document) && documents.get(under(document)) === 1
      ? (sharing.get(under(document)) ?? [])
      : [];
  const open = cases.flatMap((c) => {
    if (
      c.classification !== 'AMOUNT_VARIANCE' ||
      !(c.status === 'Needs Review' || (decided && c.status === 'Matched')) ||
      c.supplierMembers.length !== 1 ||
      c.ledgerMembers.length !== 1 ||
      c.supplierTotal <= 0
    )
      return [];
    const number = [c.supplierMembers[0], c.ledgerMembers[0]]
      .map((t) => printedDocumentNumber(t.reference))
      .find(Boolean);
    const higher = (c.variance > 0 ? c.supplierMembers : c.ledgerMembers)[0];
    const named = number
      ? (naming.get(`${higher.side}\u0000${number}`) ?? [])
      : [];
    const rows = [...new Set([...named.map(({ t }) => t), ...tied(higher)])];
    return [{ c, rows: rows.sort((a, b) => at.get(a.id)! - at.get(b.id)!) }];
  });
  const claims = countBy(
    open.flatMap(({ rows }) => rows),
    (t) => t.id,
  );
  const found = new Map<ReconciliationCase, NamedReturns>();
  for (const { c, rows: naming } of open) {
    const side = c.variance > 0 ? 'supplier' : 'ledger';
    const rows = naming.filter((t) => claims.get(t.id) === 1);
    if (!rows.length) continue;
    const less = rows.reduce((sum, t) => sum + t.amount, 0);
    const supplierTotal = c.supplierTotal + (side === 'supplier' ? less : 0),
      ledgerTotal = c.ledgerTotal + (side === 'ledger' ? less : 0);
    const variance = supplierTotal - ledgerTotal;
    if (
      Number.isSafeInteger(variance) &&
      supplierTotal > 0 &&
      ledgerTotal > 0 &&
      Math.abs(variance) < Math.abs(c.variance)
    )
      found.set(c, { rows, variance, supplierTotal, ledgerTotal });
  }
  return found;
}

/** The first day a statement covers, by its own words. */
export const beginsOn = (source: SourceResult): string =>
  source.mapping.periodStart ||
  source.metadata?.periodStart ||
  source.metadata?.statedFrom ||
  '';

/** Whether a row that stands alone is dated before the other statement begins:
 * it may be part of the balance that statement opens with. */
export function beforeTheOther(
  c: Pick<ReconciliationCase, 'supplierMembers' | 'ledgerMembers'>,
  supplier: SourceResult,
  ledger: SourceResult,
): string | undefined {
  const [t, more] = [...c.supplierMembers, ...c.ledgerMembers];
  if (!t || more) return;
  const begins = beginsOn(t.side === 'supplier' ? ledger : supplier);
  return begins && t.date < begins ? begins : undefined;
}
