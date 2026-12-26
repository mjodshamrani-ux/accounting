import { splitAmountCell, splitAmountCurrency } from './amount-marks.ts';
import { balanceColumns } from './balance-column.ts';
import { parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import type { Mapping, SheetData } from './types.ts';

// Some programs print a credit note as a negative charge, or a returned payment
// as a negative payment; others print every credit negative in its own column.
// The same figure means opposite things in the two, so only the balance printed
// on the line says which way it went.

/** What each negative line adds to debit less credit, in thousandths, when the
 * printed balance proves every line of the table one way. Otherwise empty. */
export function negativeSides(
  sheet: SheetData,
  mapping: Mapping,
): ReadonlyMap<number, number> {
  const none = new Map<number, number>();
  const columns = [mapping.debit, mapping.credit];
  const balances = balanceColumns(headerLabels(sheet, mapping.header), columns);
  if (mapping.mode !== 'split' || balances.length !== 1) return none;
  let unread = false;
  const figure = (row: readonly string[], rn: number, column: number) => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 1000);
    const text = splitAmountCell((row[column] ?? '').trim());
    if (!text) return;
    try {
      return parseMoney(
        splitAmountCurrency(text).text,
        mapping.numberFormat,
        3,
      );
    } catch {
      unread = true;
      return;
    }
  };
  const lines = sheet.rows.flatMap((row, i) => {
    const rn = i + 1;
    if (i <= mapping.header) return [];
    // A total repeats what the lines above it moved: it is no line of its own.
    const dated = !!(row[mapping.date] ?? '').trim();
    const [debit, credit] = dated
      ? columns.map((column) => figure(row, rn, column))
      : [];
    const balance = figure(row, rn, balances[0]);
    return debit === undefined && credit === undefined && balance === undefined
      ? []
      : [{ rn, debit: debit ?? 0, credit: credit ?? 0, balance }];
  });
  // Cheap for the usual statement: nothing to settle where nothing is negative.
  if (unread || !lines.some(({ debit, credit }) => debit < 0 || credit < 0))
    return none;
  // Going against its own sign is the habit of a whole column, or a slip.
  const habit = (['debit', 'credit'] as const).filter((side) =>
    lines.every((line) => line[side] <= 0),
  );
  const settle = (order: typeof lines) => {
    const moves = new Map<number, number>();
    let way: number | undefined;
    let from: number | undefined;
    // The lines of plain sides say which way the balance counts.
    for (const { debit, credit, balance } of order) {
      const step =
        from === undefined || balance === undefined
          ? undefined
          : balance - from;
      from = balance ?? from;
      if (step === undefined || debit < 0 || credit < 0) continue;
      const net = debit - credit;
      if (!net) {
        if (step) return none;
        continue;
      }
      if (Math.abs(step) !== Math.abs(net)) return none;
      const own = Math.sign(step) * Math.sign(net);
      if (way !== undefined && way !== own) return none;
      way = own;
    }
    if (way === undefined) return none;
    from = undefined;
    for (const { rn, debit, credit, balance } of order) {
      const start = from;
      from = balance ?? from;
      if (debit >= 0 && credit >= 0) continue;
      if (start === undefined || balance === undefined) return none;
      const step = balance - start;
      if ((debit && credit) || Math.abs(step) !== Math.abs(debit + credit))
        return none;
      if (
        step * way !== debit - credit &&
        !habit.includes(debit ? 'debit' : 'credit')
      )
        return none;
      moves.set(rn, step * way);
    }
    return moves;
  };
  // The newest line may be printed first.
  const down = settle(lines);
  return down.size ? down : settle([...lines].reverse());
}
