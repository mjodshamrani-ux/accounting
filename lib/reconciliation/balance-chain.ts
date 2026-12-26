import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { balanceColumns } from './balance-column.ts';
import { parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { opensLine, totalWords } from './non-movement.ts';
import { printedFigures } from './side-columns.ts';
import type { Mapping, SheetData, Transaction } from './types.ts';

type Step = { row: number; amount: number; balance?: number };
export type ChainDoubts = {
  /** The balance beside them does not move by their amount. */
  broken: number[];
  /** They have an amount and no balance, after the last balance printed. */
  after: number[];
  /** They follow the only total of the sheet. */
  below: number[];
  /** The balance is a running one. */
  runs: boolean;
  /** It follows every amount read, but the oldest where it begins with it. */
  whole: boolean;
  /** A column that was not read, by which the balance moves too, and where. */
  also?: { column: number; rows: number[] };
  /** The one balance does not move by the amounts read at all. */
  loose: boolean;
  /** The lines since each time that the balance began from nothing. Printed
   * without a sign, it does not say to which side it went. */
  begun: number[][];
  /** Every line after the oldest lowers it, and nothing says what that one
   * does: the rows, the oldest first. */
  falls: number[];
};

/** Walk the lines and see beside which the printed balance does not move by the
 * amount read. The balance may be printed without its sign, so the side it is
 * on is carried along; after a break it is not known until the next step. */
function walk(
  steps: readonly Step[],
  gap: (from: number, to: number) => boolean,
  way: 1 | -1,
  opening?: Step,
) {
  const held: number[] = [];
  const broken: number[] = [];
  // The opening balance, when it stands before the first of them.
  let from = opening?.balance;
  let last = opening?.row ?? 0;
  let sure = false;
  let waiting: Step[] = [];
  // Without it nothing vouches for the oldest amount, and that is no doubt.
  let settled = opening ? 0 : 1;
  const begun: number[][] = [];
  let since: number[] | undefined;
  let shown = 0;
  let second: [oldest: number, next: number] | undefined;
  for (const { row, amount, balance } of steps) {
    if (last && gap(last, row)) {
      from = since = undefined;
      waiting = [];
    }
    last = row;
    if (balance === undefined) {
      waiting.push({ row, amount, balance });
      continue;
    }
    // A balance may be printed once for several lines. Those that it goes on
    // without are told apart elsewhere.
    const together = waiting.reduce((sum, each) => sum + each.amount, amount);
    const lines = waiting.length + 1;
    if (from === undefined ? Math.abs(together) === balance : !from)
      begun.push((since = []));
    since?.push(...waiting.map((each) => each.row), row);
    waiting = [];
    const starts: number[] =
      from === undefined ? [] : sure ? [from] : [from, -from];
    const next = starts
      .flatMap((start) => [start + way * amount, start + way * together])
      .find((value) => Math.abs(value) === balance);
    if (next !== undefined) {
      held.push(row);
      if (held.length === 1) second = [shown, row];
      shown = row;
      settled += starts.some((start) => start + way * together === next)
        ? lines
        : 1;
      sure = next !== 0;
      from = next;
      continue;
    }
    if (from !== undefined) broken.push(row);
    // Where it is the amount itself, it began from nothing.
    sure = from === undefined && Math.abs(together) === balance && balance > 0;
    from = sure ? way * together : balance;
    shown = row;
  }
  return { held, broken, settled, begun, second };
}

/** What the statement's own balance says against the lines that were read.
 * `unread` are rows left out or not read: the balance rightly moves there. */
export function chainDoubts(
  sheet: SheetData,
  mapping: Mapping,
  transactions: readonly Transaction[],
  unread: readonly number[],
  decimals: number,
): ChainDoubts {
  const amounts =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  const names = headerLabels(sheet, mapping.header);
  const at = balanceColumns(names, amounts);
  const printed = (row: number, column = at[0]): number | undefined => {
    if (at.length !== 1) return;
    const native = sheet.numericCells?.[`${row}:${column + 1}`]?.value;
    if (typeof native === 'number')
      return Math.round(Math.abs(native) * 10 ** decimals);
    const text = (sheet.rows[row - 1]?.[column] ?? '').trim();
    if (!text) return;
    try {
      return Math.abs(
        parseMoney(
          splitAmountCurrency(splitAmountSide(text).text).text,
          mapping.numberFormat,
          decimals,
        ),
      );
    } catch {
      return;
    }
  };
  const steps = transactions.map(({ row, amount }) => ({
    row,
    amount,
    balance: printed(row),
  }));
  const missing = new Set(unread);
  const gap = (from: number, to: number) => {
    for (let row = Math.min(from, to) + 1; row < Math.max(from, to); row++)
      if (missing.has(row)) return true;
    return false;
  };
  // Oldest or newest line first, and a balance that rises with a debit or with
  // a credit: the reading in which most of it adds up is the statement's own.
  const orders = [steps, [...steps].reverse()];
  const taken = new Set([...unread, ...steps.map(({ row }) => row)]);
  const openings = sheet.rows.flatMap((cells, i): Step[] => {
    if (i <= mapping.header || taken.has(i + 1) || !opensLine(cells, mapping))
      return [];
    const balance = printed(i + 1);
    return balance === undefined ? [] : [{ row: i + 1, amount: 0, balance }];
  });
  /** The one that stands outside the lines, above or below them all. */
  const opens = (order: readonly Step[]) => {
    const [first, last] = [order[0]?.row, order.at(-1)?.row ?? 0];
    return openings.length === 1 &&
      (openings[0].row - first) * (openings[0].row - last) > 0
      ? openings[0]
      : undefined;
  };
  const followed = (orders: readonly (readonly Step[])[]) =>
    orders
      .flatMap((order) =>
        ([1, -1] as const).map((way) => walk(order, gap, way, opens(order))),
      )
      .reduce((so, each) => (each.held.length > so.held.length ? each : so));
  const best = followed(orders);
  const held = new Set(best.held);
  // Where the balance follows few of the lines, it is not a running balance.
  // The oldest line counts as well where it begins the balance from nothing.
  const begins = [steps[0], steps.at(-1)].some(
    (line) => !!line && line.row === best.begun[0]?.[0],
  );
  const vouched = held.size + (begins ? 1 : 0);
  const runs = vouched >= 3 && vouched >= 3 * best.broken.length;
  // What remains of each invoice is never more than the invoice.
  const loose =
    !runs &&
    best.broken.length > 1 &&
    steps.some(
      ({ amount, balance }) =>
        balance !== undefined && balance > Math.abs(amount),
    );
  // "Debit | Credit | Discount": a third column may move the balance as well.
  // Only one that explains every step that was left open is named.
  const also = best.broken.length
    ? names.flatMap((_, column) => {
        if (
          [...amounts, ...at, mapping.date, mapping.reference].includes(column)
        )
          return [];
        const beside = steps.map(({ row }) => printed(row, column) ?? 0);
        const rows = steps.flatMap(({ row }, i) => (beside[i] ? [row] : []));
        if (!rows.length || rows.length === steps.length) return [];
        const explains = ([1, -1] as const).some((sign) => {
          const moved = steps.map((step, i) => ({
            ...step,
            amount: step.amount + sign * beside[i],
          }));
          const { held, broken } = followed([moved, [...moved].reverse()]);
          return !broken.length && held.length > best.held.length;
        });
        return explains ? [{ column, rows }] : [];
      })
    : [];
  const settled = best.settled >= steps.length;
  // All the amounts but the oldest go one way: down, as the balance is printed.
  const signed = (row: number) => printedFigures(sheet)(row - 1, at[0]) ?? 0;
  const [oldest, next] = best.second ?? [];
  const falls =
    settled && oldest && next && signed(next) < signed(oldest)
      ? [oldest, ...steps.flatMap(({ row }) => (row === oldest ? [] : [row]))]
      : [];
  const tail = steps.slice(
    steps.findLastIndex(({ balance }) => balance !== undefined) + 1,
  );
  const read = new Set(transactions.map(({ row }) => row));
  const totals = sheet.rows.flatMap((row, i) =>
    i > mapping.header &&
    !read.has(i + 1) &&
    row.some((value) => totalWords.test(normalizeHeaderLabel(value))) &&
    amounts.some((column) => /\p{Nd}/u.test(row[column] ?? ''))
      ? [i + 1]
      : [],
  );
  const before = steps.filter(({ row }) => row < totals[0]).length;
  const after =
    runs && tail.length < held.size ? tail.filter(({ amount }) => amount) : [];
  const told = new Set(after.map(({ row }) => row));
  return {
    broken: runs ? best.broken.sort((a, b) => a - b) : [],
    after: [...told],
    runs,
    ...(also.length === 1 ? { also: also[0] } : {}),
    whole: held.size > 1 && settled,
    loose,
    begun: best.begun,
    falls,
    below:
      totals.length === 1 && before > 2
        ? steps.flatMap(({ row, amount }) =>
            amount && row > totals[0] && !held.has(row) && !told.has(row)
              ? [row]
              : [],
          )
        : [],
  };
}
