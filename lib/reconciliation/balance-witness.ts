import { latinDigits } from './core.ts';
import type { Mapping } from './types.ts';

// A statement with a running balance explains itself: every line that counts
// moves the balance by its own amount. Here no heading is looked at. Every way
// of taking the columns, the number format and the order of the lines is tried,
// and one is told only where it holds on every line and no other does.

export type BalanceWitness = {
  balance: number;
  /** The column whose amounts raise the balance, or that carries their sign. */
  plus: number;
  /** The column whose amounts lower it, or -1. */
  minus: number;
  format: Mapping['numberFormat'];
  newestFirst: boolean;
  /** Indexes of the rows that move the balance. */
  counted: number[];
  /** Rows with an amount beside which the balance stays as it was. */
  still: number[];
  /** Rows between them that print the balance and no amount: a page that is
   * carried forward, or a payment that is only told in words. */
  quiet: number[];
  /** Rows with an amount after the last balance. Nothing printed says whether
   * they count: cheques not yet due, or payments kept out of the total. */
  below: number[];
  /** Those of `still` on a side that the balance never counts: a total of the
   * invoices passes over every payment, and one payment may be on hold. */
  against: number[];
  /** The balance before the oldest counted row and after the last, in
   * thousandths. */
  opening: number;
  closing: number;
  /** A counted row whose amount is the whole balance beside it. It is the first
   * movement, or the opening balance itself: only its words can say. */
  first?: number;
  /** On how many lines the arithmetic was seen to hold. */
  proofs: number;
};

type Format = Mapping['numberFormat'];
/** `null` is a text with digits that is no figure in this format. It is not an
 * empty cell: read as one, the rest of a book looks as if it did not count. */
type Cell = number | null | undefined;

const sign =
  /^(?:ر\.س|SR|Rs\.?|[$€£])\s*|\s*(?:ر\.س\.?|ج\.م\.?|ريال|جنيه|[$€£])$/giu;
const codes = new Set(
  typeof Intl.supportedValuesOf === 'function'
    ? Intl.supportedValuesOf('currency')
    : ['SAR', 'USD', 'EUR', 'AED', 'KWD', 'BHD', 'OMR', 'QAR', 'EGP', 'JOD'],
);
/** Without its currency. INV-1 begins with three letters and is no amount. */
const bare = (text: string) =>
  text
    .replace(/^([A-Z]{3})(?!-)\s*|\s*([A-Z]{3})$/g, (all, before, after) =>
      codes.has(before ?? after) ? '' : all,
    )
    .replace(sign, '')
    .trim();
const grouped = {
  dot: /^(?:\d+|\d{1,3}(?:[, ]\d{2,3})*[, ]\d{3})(?:\.\d{1,3})?$/,
  comma: /^(?:\d+|\d{1,3}(?:[. ]\d{2,3})*[. ]\d{3})(?:,\d{1,3})?$/,
};

/** A printed figure in thousandths. */
export function witnessFigure(text: string, format: Format): Cell {
  let rest = latinDigits(text)
    .replace(/٬/g, format === 'dot' ? ',' : '.')
    .replace(/٫/g, format === 'dot' ? '.' : ',')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\u00a0/g, ' ')
    .trim();
  if (!/\d/.test(rest))
    return /^(?:[-–—]+|n\/?a|nil|لا يوجد)$/i.test(rest) ? 0 : undefined;
  rest = bare(rest);
  let side = 1;
  const [, before, word] = /^(.*?)\s*(dr|cr|مدين|دائن)\.?$/i.exec(rest) ?? [];
  if (word) {
    rest = before;
    if (/cr|دائن/i.test(word)) side = -side;
  }
  if (/^\(.*\)$/.test(rest)) {
    rest = bare(rest.slice(1, -1).trim());
    side = -side;
  }
  const [, first, middle, last] = /^([-−+]?)(.*?)([-−]?)$/.exec(rest)!;
  if (first && last) return null;
  if ((first && first !== '+') || last) side = -side;
  rest = middle.trim();
  if (!grouped[format].test(rest)) return null;
  const [whole, part = ''] = rest
    .replace(format === 'dot' ? /[, ]/g : /[. ]/g, '')
    .split(/[.,]/);
  return side * (Number(whole) * 1000 + Number(part.padEnd(3, '0')));
}

type Reading = BalanceWitness & { doubt: boolean };

/** Rows between two printed balances for which every way of counting is tried. */
const MOST_UNSAID = 10;

function follow(
  rows: readonly (readonly string[])[],
  cells: readonly (readonly Cell[])[],
  [balance, plus, minus]: readonly [number, number, number],
  format: Format,
  newestFirst: boolean,
  foot = -1,
): Reading | undefined {
  const used = minus < 0 ? [balance, plus] : [balance, plus, minus];
  const moved = (row: number) =>
    (cells[row][plus] ?? 0) - (minus < 0 ? 0 : (cells[row][minus] ?? 0));
  const top = cells.findIndex((row) => typeof row[balance] === 'number');
  const heading = (row: number) =>
    used.every(
      (column) =>
        cells[row][column] === undefined ||
        (cells[row][column] === null && /\p{L}/u.test(rows[row][column])),
    );
  const sums = used.slice(1).map(() => 0);
  const count = (row: number) => {
    counted.push(row);
    used.slice(1).forEach((column, i) => (sums[i] += cells[row][column] ?? 0));
  };
  // Totals leave the opening balance out, or carry it on its own side. It can
  // be the amount of the first line.
  const totals = (row: number) =>
    used.slice(1).every((column, i) => {
      const figure = cells[row][column] ?? 0;
      const own = i ? -opening : opening;
      const begun = first === undefined ? 0 : (cells[first][column] ?? 0);
      return (
        figure === sums[i] ||
        figure === sums[i] - begun ||
        (own > 0 && figure === sums[i] + own)
      );
    });
  const counted: number[] = [];
  const still: number[] = [];
  const idle: number[] = [];
  let waiting: number[] = [];
  let last: number | undefined;
  let opening = 0;
  let first: number | undefined;
  let proofs = 0;
  let doubt = false;
  for (let at = 0; at < cells.length; at++) {
    const row = newestFirst ? cells.length - 1 - at : at;
    if (row === foot) continue;
    if (last !== undefined && !used.slice(1).some((c) => cells[row][c]))
      idle.push(row);
    if (used.every((column) => cells[row][column] === undefined)) continue;
    // With the newest line at the top the headings are met last: "Amount 2".
    if (newestFirst && row < top && heading(row)) continue;
    if (
      last !== undefined &&
      used.some((column) => cells[row][column] === null)
    )
      return;
    const amount = moved(row);
    const printed = cells[row][balance];
    // An invoice paid at once: two amounts on one line, and nothing moves.
    if (!amount && used.slice(1).some((column) => cells[row][column])) {
      if (counted.length && totals(row)) still.push(row);
      else count(row);
    }
    if (typeof printed !== 'number') {
      if (amount) waiting.push(row);
      continue;
    }
    if (last === undefined) {
      if (waiting.length) return;
      opening = printed - amount;
      if (amount) count(row);
      if (amount && !opening) first = row;
      last = printed;
      continue;
    }
    const from: number = last;
    const unsaid = amount ? [...waiting, row] : waiting;
    if (unsaid.length > MOST_UNSAID) return;
    // Lines count or do not. Only the balance printed after them can say it.
    const ways: number[][] = [];
    for (let way = 0; way < 1 << unsaid.length; way++) {
      const some = unsaid.filter((_, i) => (way >> i) & 1);
      const by = some.reduce((sum, each) => sum + moved(each), 0);
      if (from + by === printed) ways.push(some);
    }
    if (!ways.length) return;
    if (ways.length > 1) doubt = true;
    ways[0].forEach(count);
    const left = unsaid.filter((each) => !ways[0].includes(each));
    still.push(...left);
    // Lines that make this balance from nothing may begin a second book. A line
    // of totals does so too: it says again what each column came to.
    const begins = left.filter((each) => !totals(each));
    if (
      begins.length &&
      begins.reduce((sum, each) => sum + moved(each), 0) === printed
    )
      doubt = true;
    if (ways.some((way) => way.length)) proofs++;
    waiting = [];
    last = printed;
  }
  still.push(...waiting.filter(totals));
  if (foot >= 0) {
    if (![undefined, last].includes(cells[foot][balance] ?? undefined)) return;
    if (!totals(foot)) return;
    still.push(foot);
  }
  // A number of the line grows by one, and so does a fee of one on every line.
  const amounts = counted.map(moved).filter(Boolean);
  if (new Set(amounts).size === 1) doubt = true;
  // A column that moves the balance on no line has no part in the reading. In
  // one that is in doubt nobody knows, and it stays, against every other.
  const moves = (column: number) => counted.some((row) => cells[row][column]);
  if (
    last === undefined ||
    proofs < 3 ||
    !(doubt || used.slice(1).every(moves))
  )
    return;
  // A total of the invoices alone also grows by its own column. The payments
  // beside it, on lines of their own, say that it may be no balance. A column of
  // names or numbers of documents is no such column.
  const named = (row: number, column: number) =>
    typeof cells[row][column] !== 'number' && !!rows[row][column]?.trim();
  const ignored = cells[0].some(
    (_, column) =>
      !used.includes(column) &&
      idle.some((row) => cells[row][column]) &&
      !counted.some((row) => named(row, column)) &&
      !counted.every((row) => cells[row][column]),
  );
  const sides = new Set(
    counted.filter((row) => row !== first).map((row) => Math.sign(moved(row))),
  );
  const order = (some: number[]) => some.sort((a, b) => a - b);
  return {
    balance,
    plus,
    minus,
    format,
    newestFirst,
    counted: order(counted),
    still: order(still),
    against: order(
      still.filter((row) => !totals(row) && !sides.has(Math.sign(moved(row)))),
    ),
    opening,
    closing: last,
    ...(first === undefined ? {} : { first }),
    quiet: order(
      idle.filter(
        (row) =>
          typeof cells[row][balance] === 'number' &&
          row > Math.min(...counted) &&
          row < Math.max(...counted),
      ),
    ),
    below: order(waiting.filter((row) => !totals(row))),
    proofs,
    doubt: doubt || ignored,
  };
}

const meaning = (one: Reading) =>
  [
    one.balance,
    one.plus,
    one.minus,
    one.counted.join(),
    one.opening,
    one.closing,
  ].join('|');

/** What the running balance alone says of a table, or nothing: where no reading
 * holds on every line, where two hold, or where one line could count or not. */
export function balanceWitness(
  rows: readonly (readonly string[])[],
): BalanceWitness | undefined {
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const found: Reading[] = [];
  for (const format of ['dot', 'comma'] as const) {
    const cells = rows.map((row) =>
      Array.from({ length: width }, (_, column) =>
        witnessFigure(row[column] ?? '', format),
      ),
    );
    // One payment in a month is a column with one figure. A balance has more.
    const holding = (least: number) =>
      Array.from({ length: width }, (_, column) => column).filter(
        (column) =>
          cells.filter((row) => typeof row[column] === 'number').length >=
          least,
      );
    const columns = holding(1);
    const last = (...some: number[]) =>
      cells.findLastIndex((row) =>
        some.some((column) => typeof row[column] === 'number'),
      );
    for (const balance of holding(3))
      for (const plus of columns)
        for (const minus of [-1, ...columns]) {
          if (new Set([balance, plus, minus]).size < 3) continue;
          for (const newestFirst of [false, true]) {
            const read = (foot?: number) =>
              follow(
                rows,
                cells,
                [balance, plus, minus],
                format,
                newestFirst,
                foot,
              );
            // With the newest line at the top the totals still stand at the
            // bottom, alone or beside the balance that the top line prints.
            const one =
              read() ??
              (newestFirst ? read(last(balance, plus, minus)) : undefined);
            if (one) found.push(one);
          }
        }
  }
  const most = Math.max(...found.map(({ proofs }) => proofs));
  const best = found.filter(({ proofs }) => proofs === most);
  if (
    !best.length ||
    best.some(({ doubt }) => doubt) ||
    new Set(best.map(meaning)).size > 1
  )
    return;
  const { doubt: _, ...told } = best[0];
  return told;
}
