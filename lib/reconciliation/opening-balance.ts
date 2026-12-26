import {
  amountMarks,
  applyAmountSide,
  splitAmountCurrency,
  splitAmountSide,
} from './amount-marks.ts';
import { balanceColumns, balanceSides } from './balance-column.ts';
import { latinDigits, parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import { broughtForward, opensLine } from './non-movement.ts';
import type { Mapping, SheetData, SourceResult, Transaction } from './types.ts';

const states = (text = '') => /[1-9]/.test(latinDigits(text));

/** Where the running balance stands on a line: its one column, or the one of
 * its two sides that is filled. */
export function balanceBeside(
  sheet: SheetData,
  mapping: Mapping,
): (row: number) => number | undefined {
  const names = headerLabels(sheet, mapping.header);
  const single = balanceColumns(names, amountColumns(mapping));
  const columns = single.length === 1 ? single : balanceSides(names);
  return (row) => {
    const cells = sheet.rows[row - 1] ?? [];
    const filled = columns.filter((column) => states(cells[column]));
    return filled.length > 1 ? undefined : (filled[0] ?? columns[0]);
  };
}

const amountColumns = (mapping: Mapping) =>
  mapping.mode === 'signed'
    ? [mapping.amount]
    : [mapping.debit, mapping.credit];

/** The column of a balance brought forward that has no amount of its own. */
export function openingColumn(
  sheet: SheetData,
  mapping: Mapping,
  row: number,
): number | undefined {
  const cells = sheet.rows[row - 1] ?? [];
  if (amountColumns(mapping).some((column) => states(cells[column]))) return;
  const column = balanceBeside(sheet, mapping)(row);
  return column !== undefined && states(cells[column]) ? column : undefined;
}

/** A program prints the balance as it sees it: with a sign, a side, or neither.
 * What it was in the direction of the amounts is told by the lines after it:
 * moved by them, it is the next balance printed. */
export function stateOpening(
  sheet: SheetData,
  mapping: Mapping,
  result: SourceResult,
  decimals: number,
): void {
  const metadata = result.metadata!;
  const beside = metadata.openingBeside ?? [];
  const found = [
    ...beside,
    ...likeLines(sheet, mapping, result, decimals).filter(
      ({ row }) => !beside.some((other) => other.row === row),
    ),
  ];
  // One that is written out elsewhere, or by the accountant, is kept.
  if (metadata.balanceRowReference.opening || mapping.opening.trim()) return;
  const lines = result.transactions;
  const edges = found.filter(
    ({ row }) =>
      lines.every((line) => line.row > row) ||
      lines.every((line) => line.row < row),
  );
  // One that was read as a line of nothing has not been proven either.
  const column = balanceBeside(sheet, mapping);
  const unproven = [lines[0], lines.at(-1)].find((line) => {
    if (!line || line.amount) return false;
    const cells = sheet.rows[line.row - 1];
    return opensLine(cells, mapping) && states(cells[column(line.row) ?? -1]);
  });
  // One between the lines is only carried from page to page.
  const start = edges[0] ?? unproven;
  if (!start) return;
  const value =
    edges.length === 1
      ? provenOpening(sheet, mapping, edges[0], lines, decimals)
      : undefined;
  if (value === undefined) {
    result.warnings.push(
      `الرصيد الافتتاحي المكتوب في الصف ${start.row} لم يثبت من الحركات بعده، فتُرك فارغًا في ملخص الأرصدة. راجعه في الملف.`,
    );
    return;
  }
  const { row, column: at, original } = edges[0];
  const reference = {
    sheet: sheet.name,
    row,
    column: at + 1,
    originalValue: original,
    ...(sheet.rowPages?.[String(row)]
      ? { page: sheet.rowPages[String(row)] }
      : {}),
    method: 'running-opening' as const,
  };
  metadata.openingBalance = value;
  metadata.balanceRowReference.opening = reference;
  metadata.evidence.push({ ...reference, field: 'openingBalance', value });
  // The closing balance is printed the same way.
  const closing = value + result.total;
  if (closing && metadata.closingBalance === -closing)
    metadata.closingBalance = closing;
}

/** The figure printed in a cell, without what is printed around it. */
function figureOf(
  sheet: SheetData,
  mapping: Mapping,
  decimals: number,
): (row: number, column: number) => number | undefined {
  return (row, column) => {
    const native = sheet.numericCells?.[`${row}:${column + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 10 ** decimals);
    const text = (sheet.rows[row - 1][column] ?? '').trim();
    try {
      return parseMoney(
        splitAmountCurrency(splitAmountSide(text).text).text,
        mapping.numberFormat,
        decimals,
      );
    } catch {
      return;
    }
  };
}

/** The balances brought forward that are printed like a line, with a day or an
 * amount, and were proven to be none. */
function likeLines(
  sheet: SheetData,
  mapping: Mapping,
  { excluded }: SourceResult,
  decimals: number,
): OpeningBeside[] {
  const figure = figureOf(sheet, mapping, decimals);
  const at = balanceBeside(sheet, mapping);
  const amounts = amountColumns(mapping);
  return excluded.flatMap(({ row, reason }) => {
    if (reason !== broughtForward) return [];
    const cells = sheet.rows[row - 1];
    const column = at(row)!;
    // Its own amount says which way it goes too.
    let own = 0;
    if (mapping.mode === 'split') {
      const [debit, credit] = amounts.map((side) => figure(row, side) ?? 0);
      if (debit >= 0 && credit >= 0) own = debit - credit;
    } else if (states(cells[mapping.amount]))
      own = applyAmountSide(
        sheet,
        mapping,
        amountMarks(sheet, mapping),
        cells,
        row,
        () => figure(row, mapping.amount) ?? 0,
      );
    return [
      {
        row,
        column,
        original: cells[column],
        value: figure(row, column) ?? 0,
        side: true,
        own: own * mapping.multiplier,
      },
    ];
  });
}

function provenOpening(
  sheet: SheetData,
  mapping: Mapping,
  start: OpeningBeside,
  transactions: readonly Transaction[],
  decimals: number,
): number | undefined {
  const stated = Math.abs(start.value);
  const at = balanceBeside(sheet, mapping);
  const figure = figureOf(sheet, mapping, decimals);
  const lines = [...transactions].sort(
    (a, b) => Math.abs(a.row - start.row) - Math.abs(b.row - start.row),
  );
  const reached = (order: readonly Transaction[], least: number) => {
    let sum = 0;
    let asked = 0;
    let from: number | undefined;
    for (const { row, amount } of order) {
      sum += amount;
      const printed = figure(row, at(row)!);
      if (printed === undefined || (!sum && !asked)) continue;
      const reaches = (start: number) =>
        Math.abs(start + sum) === Math.abs(printed);
      from ??= [stated, -stated].find(reaches);
      if (from === undefined || !reaches(from)) return;
      // One balance may agree by chance: the next one is asked as well.
      if (++asked > 1) break;
    }
    return asked >= least ? from : undefined;
  };
  // Printed above the lines although the newest stands first: the oldest,
  // farthest from it, goes on from it.
  const from = reached(lines, 1) ?? reached([...lines].reverse(), 2);
  if (from !== undefined) return from * (start.own ?? 0) < 0 ? undefined : from;
  // Nothing after it: only a plain figure says which way it goes.
  return lines.length || start.side ? undefined : start.value;
}

export type OpeningBeside = {
  row: number;
  column: number;
  original: string;
  value: number;
  side: boolean;
  own?: number;
};
