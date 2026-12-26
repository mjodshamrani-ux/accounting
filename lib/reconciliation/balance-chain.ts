import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { balanceColumns } from './balance-column.ts';
import { parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { totalWords } from './non-movement.ts';
import type { Mapping, SheetData, Transaction } from './types.ts';

type Step = { row: number; amount: number; balance?: number };
export type ChainDoubts = {
  /** The balance beside them does not move by their amount. */
  broken: number[];
  /** They have an amount and no balance, after the last balance printed. */
  after: number[];
  /** They follow the only total of the sheet. */
  below: number[];
};

/** Walk the lines and see beside which the printed balance does not move by the
 * amount read. The balance may be printed without its sign, so the side it is
 * on is carried along; after a break it is not known until the next step. */
function walk(
  steps: readonly Step[],
  gap: (from: number, to: number) => boolean,
  way: 1 | -1,
) {
  const held: number[] = [];
  const broken: number[] = [];
  let from: number | undefined;
  let last = 0;
  let sure = false;
  let waiting: number[] = [];
  for (const { row, amount, balance } of steps) {
    if (last && gap(last, row)) {
      from = undefined;
      waiting = [];
    }
    last = row;
    if (balance === undefined) {
      waiting.push(amount);
      continue;
    }
    // A balance may be printed once for several lines. Those that it goes on
    // without are told apart elsewhere.
    const together = waiting.reduce((sum, each) => sum + each, amount);
    waiting = [];
    const starts: number[] =
      from === undefined ? [] : sure ? [from] : [from, -from];
    const next = starts
      .flatMap((start) => [start + way * amount, start + way * together])
      .find((value) => Math.abs(value) === balance);
    if (next !== undefined) {
      held.push(row);
      sure = next !== 0;
      from = next;
      continue;
    }
    if (from !== undefined) broken.push(row);
    from = balance;
    sure = false;
  }
  return { held, broken };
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
  const at = balanceColumns(headerLabels(sheet, mapping.header), amounts);
  const printed = (row: number): number | undefined => {
    if (at.length !== 1) return;
    const native = sheet.numericCells?.[`${row}:${at[0] + 1}`]?.value;
    if (typeof native === 'number')
      return Math.round(Math.abs(native) * 10 ** decimals);
    const text = (sheet.rows[row - 1]?.[at[0]] ?? '').trim();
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
  const walks = orders.flatMap((order) =>
    ([1, -1] as const).map((way) => walk(order, gap, way)),
  );
  const best = walks.reduce((so, each) =>
    each.held.length > so.held.length ? each : so,
  );
  const held = new Set(best.held);
  // Where the balance follows few of the lines, it is not a running balance.
  const runs = held.size >= 3 && held.size >= 3 * best.broken.length;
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
