import {
  amountMarks,
  applyAmountSide,
  splitAmountCurrency,
  splitAmountSide,
} from './amount-marks.ts';
import { balanceSides, runningColumns } from './balance-column.ts';
import { latinDigits, parseMoney, safeSum } from './core.ts';
import { headerLabels } from './header-view.ts';
import { broughtForward, opensLine } from './non-movement.ts';
import { joinBalances } from './stated-balance.ts';
import type { Mapping, SheetData, SourceResult, Transaction } from './types.ts';

const states = (text = '') => /[1-9]/.test(latinDigits(text));

/** Where the running balance stands on a line: its one column, or the one of
 * its two sides that is filled. */
export function balanceBeside(
  sheet: SheetData,
  mapping: Mapping,
): (row: number) => number | undefined {
  const names = headerLabels(sheet, mapping.header);
  const single = runningColumns(sheet, mapping, names);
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
  // One that is written out elsewhere, or by the accountant, is kept.
  if (metadata.balanceRowReference.opening || mapping.opening.trim()) return;
  if (
    stateRunning(sheet, mapping, result, decimals) ||
    join(sheet, mapping, result, decimals)
  )
    return;
  // Left out, and said to be: the closing one may stand in the summary alone.
  const left = metadata.named?.find(
    ({ kind, row }) => kind === 'opening' && isAside(result, row),
  );
  if (left) result.warnings.push(openingLeft(left.row));
}

const openingLeft = (row: number) =>
  `الرصيد الافتتاحي المكتوب في الصف ${row} لم يثبت من الحركات بعده، فتُرك فارغًا في ملخص الأرصدة. راجعه في الملف.`;

/** The balance brought forward, told by the balances printed after it. */
function stateRunning(
  sheet: SheetData,
  mapping: Mapping,
  result: SourceResult,
  decimals: number,
): boolean {
  const metadata = result.metadata!;
  const beside = metadata.openingBeside ?? [];
  const inside = [
    ...beside,
    ...likeLines(sheet, mapping, result, decimals).filter(
      ({ row }) => !beside.some((other) => other.row === row),
    ),
  ];
  const around = (metadata.named ?? []).flatMap(
    ({ kind, row, column, original, value, side }) =>
      kind === 'opening' && isAside(result, row)
        ? [{ row, column, original, value, side }]
        : [],
  );
  // The table's own opening line comes first; one around it is asked only
  // where the table has none.
  const found = inside.length ? inside : around;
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
  if (!start) return false;
  const value =
    edges.length === 1
      ? provenOpening(sheet, mapping, edges[0], lines, decimals)
      : undefined;
  if (value === undefined) {
    if (!inside.length && edges.length) return false;
    if (join(sheet, mapping, result, decimals)) return true;
    result.warnings.push(openingLeft(start.row));
    return true;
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
  return true;
}

const cellOf = (
  sheet: SheetData,
  { row, column, original }: { row: number; column: number; original: string },
) => ({
  sheet: sheet.name,
  row,
  column: column + 1,
  originalValue: original,
  ...(sheet.rowPages?.[String(row)]
    ? { page: sheet.rowPages[String(row)] }
    : {}),
});

/** Whether a row was not read as a movement: it stands above the table, or
 * was proven to be none. */
const isAside = ({ mapping, excluded }: SourceResult, row: number) =>
  row <= mapping.header ||
  excluded.some((one) => one.row === row && one.kind === 'non-movement');

/** A statement without a balance beside its lines can still print the one it
 * starts from and the one it ends with, around them or like two of them. Each
 * is proven by the other: the lines lead from the first to the second. */
function join(
  sheet: SheetData,
  mapping: Mapping,
  result: SourceResult,
  decimals: number,
): boolean {
  const metadata = result.metadata!;
  const written = metadata.balanceRowReference;
  const named = metadata.named ?? [];
  const starts = named.filter(({ kind }) => kind === 'opening');
  const ends = named.filter(({ kind }) => kind === 'closing');
  const known = metadata.closingBalance;
  if (
    starts.length !== 1 ||
    ends.length + (known === null ? 0 : 1) !== 1 ||
    named.some(({ row }) => !isAside(result, row)) ||
    mapping.closing.trim() ||
    result.errors.length ||
    metadata.warnings.some((warning) => warning.startsWith('BALANCE_'))
  )
    return false;
  // The balances printed beside the lines come first: where they go on from
  // another one, these two are not the balances of these lines.
  const at = balanceBeside(sheet, mapping);
  const figure = figureOf(sheet, mapping, decimals);
  const printed = (row: number) => {
    const column = at(row);
    return column === undefined ? undefined : figure(row, column);
  };
  if (result.transactions.some(({ row }) => printed(row) !== undefined))
    return false;
  const both = joinBalances(
    starts[0],
    ends[0] ?? { value: known!, own: false },
    result.total,
  );
  if (!both) return false;
  const references = {
    opening: { ...cellOf(sheet, starts[0]), method: 'joined' as const },
    closing: {
      ...(ends[0] ? cellOf(sheet, ends[0]) : written.closing!),
      method: 'joined' as const,
    },
  };
  metadata.evidence = metadata.evidence.filter(
    ({ field }) => field !== 'closingBalance',
  );
  for (const [kind, value] of [
    ['opening', both[0]],
    ['closing', both[1]],
  ] as const) {
    metadata[`${kind}Balance`] = value;
    written[kind] = references[kind];
    metadata.evidence.push({
      ...references[kind],
      field: `${kind}Balance`,
      value,
    });
  }
  return true;
}

/** Whether a statement says nothing of a balance, in its headings or in any
 * row around its lines: a list of open items has none to test. */
export const statesNoBalance = ({
  excluded,
  mapping,
}: Pick<SourceResult, 'excluded' | 'mapping'>): boolean =>
  excluded.some(({ row }) => row === mapping.header + 1) &&
  !excluded.some(({ values }) =>
    values.some((value) => /balance|outstanding|رصيد/i.test(value)),
  );

/** The figure printed in a cell, without what is printed around it. */
export function figureOf(
  sheet: SheetData,
  mapping: Mapping,
  decimals: number,
): (row: number, column: number) => number | undefined {
  return (row, column) => {
    const native = sheet.numericCells?.[`${row}:${column + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 10 ** decimals);
    const text = (sheet.rows[row - 1][column] ?? '').trim();
    // A sum leaves "956180.0999999999" behind for 956,180.10: a hair away from
    // a whole halala, where a figure of more decimals is not.
    if (/^-?\d+\.\d{6,}$/.test(text)) {
      const minor = Number(text) * 10 ** decimals;
      const whole = Math.round(minor);
      return Math.abs(minor - whole) < 0.001 && Number.isSafeInteger(whole)
        ? whole
        : undefined;
    }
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

/** The closing balance of a statement that prints one only as the balance of
 * its last line. It is taken when every line, from the opening balance on,
 * leads to the balance printed beside it, and no figure under the lines says
 * otherwise: one line without that proof leaves the balance unread. */
export function stateClosing(
  sheet: SheetData,
  mapping: Mapping,
  result: SourceResult,
  decimals: number,
): void {
  proveClosing(sheet, mapping, result, decimals);
  const { closingBalance, named = [] } = result.metadata!;
  const left = named.find(
    ({ kind, row }) => kind === 'closing' && isAside(result, row),
  );
  if (closingBalance === null && !mapping.closing.trim() && left)
    result.warnings.push(
      `الرصيد الختامي المكتوب في الصف ${left.row} لم يثبت من الحركات قبله، فتُرك فارغًا في ملخص الأرصدة. راجعه في الملف.`,
    );
}

function proveClosing(
  sheet: SheetData,
  mapping: Mapping,
  result: SourceResult,
  decimals: number,
): void {
  const metadata = result.metadata!;
  const opening = metadata.openingBalance;
  if (
    mapping.reportType !== 'transactions' ||
    opening === null ||
    metadata.closingBalance !== null ||
    metadata.evidence.some((item) => item.field === 'closingBalance') ||
    metadata.warnings.some((warning) => warning.startsWith('BALANCE_')) ||
    mapping.opening.trim() ||
    mapping.closing.trim() ||
    !result.transactions.length ||
    result.errors.length ||
    result.excluded.some(
      ({ kind, values }) =>
        kind !== 'non-movement' && values.some((value) => value.trim()),
    )
  )
    return;
  const at = balanceBeside(sheet, mapping);
  const figure = figureOf(sheet, mapping, decimals);
  const lines = [...result.transactions].sort((a, b) => a.row - b.row);
  const closing = safeSum([opening, result.total]);
  // Named in the program's own words, it has to be the one the lines lead to.
  const ends = (metadata.named ?? []).filter(({ kind }) => kind === 'closing');
  if (ends.some(({ value }) => Math.abs(value) !== Math.abs(closing))) return;
  const leads = (order: readonly Transaction[], from = opening) => {
    let balance = from;
    let way: number | undefined;
    return order.every(({ row, amount }) => {
      balance = safeSum([balance, amount]);
      const column = at(row);
      const printed = column === undefined ? undefined : figure(row, column);
      if (printed === undefined || Math.abs(printed) !== Math.abs(balance))
        return false;
      const same = Math.sign(printed) * Math.sign(balance);
      way ||= same;
      return same === way || !same;
    });
  };
  const orders = [lines, lines.toReversed()];
  const order = orders.find((each) => leads(each));
  if (!order) {
    // No balance beside every line: the one the statement names is the proof.
    const [end, ...more] = ends;
    if (!end || more.length || !result.total || !isAside(result, end.row)) {
      // Every line leads to the balance beside it, but from another beginning
      // than the one the statement names: that one is not theirs.
      const starts = (order: readonly Transaction[], side: 1 | -1) => {
        const [{ row, amount }] = order;
        const printed = figure(row, at(row) ?? -1);
        if (printed === undefined) return false;
        const from = safeSum([side * printed, -amount]);
        return Math.abs(from) !== Math.abs(opening) && leads(order, from);
      };
      const { opening: stated } = metadata.balanceRowReference;
      if (
        stated &&
        lines.length > 1 &&
        orders.some((each) => starts(each, 1) || starts(each, -1))
      ) {
        metadata.openingBalance = null;
        delete metadata.balanceRowReference.opening;
        metadata.evidence = metadata.evidence.filter(
          ({ field }) => field !== 'openingBalance',
        );
        result.warnings.push(openingLeft(stated.row));
      }
      return;
    }
    const reference = { ...cellOf(sheet, end), method: 'joined' as const };
    metadata.closingBalance = closing;
    metadata.balanceRowReference.closing = reference;
    metadata.evidence.push({
      ...reference,
      field: 'closingBalance',
      value: closing,
    });
    return;
  }
  const allowed = new Set(
    (order === lines ? [closing] : [closing, opening]).map(Math.abs),
  );
  for (let row = lines.at(-1)!.row + 1; row <= sheet.rows.length; row++) {
    const column = at(row);
    if (column === undefined || !states(sheet.rows[row - 1][column])) continue;
    const printed = figure(row, column);
    if (printed === undefined || !allowed.has(Math.abs(printed))) return;
  }
  const { row } = order.at(-1)!;
  const column = at(row)!;
  const reference = {
    sheet: sheet.name,
    row,
    column: column + 1,
    originalValue: sheet.rows[row - 1][column],
    ...(sheet.rowPages?.[String(row)]
      ? { page: sheet.rowPages[String(row)] }
      : {}),
    method: 'running-closing' as const,
  };
  metadata.closingBalance = closing;
  metadata.balanceRowReference.closing = reference;
  metadata.evidence.push({
    ...reference,
    field: 'closingBalance',
    value: closing,
  });
}
