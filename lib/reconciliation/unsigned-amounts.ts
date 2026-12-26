import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { parseMoney } from './core.ts';
import {
  DOCUMENT_TYPE_HEADER,
  labelledDocumentType,
  statedDocumentType,
} from './document-codes.ts';
import { headerMatches } from './header-labels.ts';
import { headerLabels } from './header-view.ts';
import { balanceColumns } from './balance-column.ts';
import type { Mapping, SheetData } from './types.ts';

// Many programs print an invoice and its payment alike, both without a sign,
// and leave it to the kind of the document or to the running balance to say
// which of them is paid off the other. Read as printed, a payment would become
// a second invoice.
export type Way = 1 | -1;
export type UnsignedAmounts = {
  /** How each amount moves the balance, when every one of them is proven. */
  ways?: Map<number, Way>;
  /** Rows whose amount the balance or the kind of document counts the other way. */
  rows: number[];
  /** What contradicts the amounts as printed when their ways are not proven. */
  problem?: 'balance' | 'type';
  /** Every amount has a kind that says which way it goes. */
  known?: boolean;
};
// How the kind of a document opens a longer text: "سداد بشيك", "Invoice 114".
// "دفعة" may be a batch of goods and "receipt" their arrival: only a column of
// kinds makes them payments.
const opens = [
  [
    'Invoice',
    /^(?:فاتور[ةه]|(?:tax |sales |purchase )?invoice|bill)(?!\p{L})/iu,
  ],
  [
    'Payment',
    /^(?:سداد|سند (?:قبض|صرف|دفع)|(?:supplier |vendor |customer |bill )?payment(?! terms?))(?!\p{L})/iu,
  ],
  [
    'Credit Note',
    /^(?:[إا]شعار دائن|مرتجع(?:ات)?|مردودات|credit (?:note|memo)|(?:sales |purchase )?returns?)(?!\p{L})/iu,
  ],
] as const;
// Words that name a payment in a column of kinds, and goods elsewhere.
const paidBy =
  /^(?:دفع[ةه]|تحويل|حوال[ةه]|شيك|receipt|bank transfer|cheque|check)(?!\p{L})/iu;
type Line = {
  row: readonly string[];
  rn: number;
  amount?: number;
  balance?: number;
};

/** Walk from the oldest line and see which way each amount moves the balance. */
function walk(lines: readonly Line[]) {
  const ways = new Map<number, Way>();
  let from: number | undefined;
  let before: Way | undefined;
  let turns = false;
  for (const { rn, amount, balance } of lines) {
    const way: Way | undefined =
      !amount || from === undefined || balance === undefined
        ? undefined
        : from + amount === balance
          ? 1
          : from - amount === balance
            ? -1
            : undefined;
    if (way) ways.set(rn, way);
    // Two steps that share a balance share its side: amounts that move it both
    // ways do not carry their own sign. From zero, either side may follow.
    if (way && before && way !== before && from) turns = true;
    before = way;
    from = balance;
  }
  return { ways, turns };
}

/** The way of the oldest amount, which has no balance before it: as its kind
 * moves the balance elsewhere, or as the balance it starts. */
function firstWay(
  line: Line,
  lines: readonly Line[],
  ways: ReadonlyMap<number, Way>,
  taken: readonly number[],
): Way | undefined {
  for (const [column, value] of line.row.entries()) {
    if (taken.includes(column) || !value.trim()) continue;
    const kinds = new Map<string, Set<Way>>();
    for (const { row, rn } of lines) {
      const way = ways.get(rn);
      const kind = (row[column] ?? '').trim();
      if (way) kinds.set(kind, (kinds.get(kind) ?? new Set()).add(way));
    }
    const own = kinds.get(value.trim());
    if (own && [...kinds.values()].every((found) => found.size === 1))
      return [...own][0];
  }
  return line.balance === line.amount
    ? 1
    : line.balance === -line.amount!
      ? -1
      : undefined;
}

export function unsignedAmounts(
  sheet: SheetData,
  mapping: Mapping,
): UnsignedAmounts | undefined {
  const names = headerLabels(sheet, mapping.header);
  const balances = balanceColumns(names, [mapping.amount]);
  const figure = (row: readonly string[], rn: number, column: number) => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 1000);
    const { text, side } = splitAmountSide((row[column] ?? '').trim());
    if (!text) return;
    try {
      const value = parseMoney(
        splitAmountCurrency(text).text,
        mapping.numberFormat,
        3,
      );
      return side === 'credit' ? -value : value;
    } catch {
      return;
    }
  };
  const lines = sheet.rows.flatMap((row, i): Line[] => {
    const rn = i + 1;
    if (i <= mapping.header) return [];
    const amount =
      (row[mapping.date] ?? '').trim() && !mapping.excluded[String(rn)]?.trim()
        ? figure(row, rn, mapping.amount)
        : undefined;
    const balance =
      balances.length === 1 ? figure(row, rn, balances[0]) : undefined;
    return amount === undefined && balance === undefined
      ? []
      : [{ row, rn, amount, balance }];
  });
  const moving = lines.filter(({ amount }) => amount);
  const signed = moving.some(({ amount }) => amount! < 0);
  // The newest line may be printed first.
  const [down, up] = [lines, [...lines].reverse()].map((order) => ({
    order,
    ...walk(order),
  }));
  const { order, ways, turns } = up.ways.size > down.ways.size ? up : down;
  const open = moving.filter(({ rn }) => !ways.has(rn));
  // The oldest amount starts the balance from nothing, and the next one goes
  // against it: that is a turn as well.
  const [oldest, second] = order.filter(({ amount }) => amount);
  const against =
    !signed &&
    open.length === 1 &&
    open[0] === oldest &&
    oldest.balance === oldest.amount &&
    ways.get(second?.rn) === -1;
  if (!turns && !against) {
    if (signed || !open.length) return;
    for (const [column, name] of names.entries()) {
      const typed = headerMatches(DOCUMENT_TYPE_HEADER, name);
      const roles = moving.map(({ row, rn }) => {
        const value = (row[column] ?? '').trim();
        return {
          rn,
          role:
            opens.find(([, words]) => words.test(value))?.[0] ??
            (typed
              ? (labelledDocumentType(value) ??
                statedDocumentType(mapping, name, value) ??
                (paidBy.test(value) ? 'Payment' : undefined))
              : undefined),
        };
      });
      // A payment that the balance itself proves to raise it is no question.
      const rows = roles
        .filter(
          ({ rn, role }) =>
            (role === 'Payment' || role === 'Credit Note') && !ways.has(rn),
        )
        .map(({ rn }) => rn);
      if (rows.length && roles.some(({ role }) => role === 'Invoice'))
        return {
          rows,
          problem: 'type',
          known: roles.every(
            ({ role }) =>
              role === 'Invoice' ||
              role === 'Payment' ||
              role === 'Credit Note',
          ),
        };
    }
    return;
  }
  if (open.length === 1 && open[0] === oldest) {
    const way = firstWay(open[0], moving, ways, [
      mapping.date,
      mapping.reference,
      mapping.amount,
      balances[0],
    ]);
    if (way) {
      ways.set(open[0].rn, way);
      open.length = 0;
    }
  }
  const rows = moving
    .filter(({ rn, amount }) => amount! * (ways.get(rn) ?? 0) < 0)
    .map(({ rn }) => rn);
  return open.length ? { rows, problem: 'balance' } : { ways, rows };
}
