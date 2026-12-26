import { parseDate } from './core.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { headerCellIssues, headerLabels } from './header-view.ts';
import type { Mapping, SheetData } from './types.ts';

const isDay = (value: string): boolean =>
  // A document number or an amount is no day, whatever order is tried.
  /\p{Nd}[^\p{Nd}]+\p{Nd}/u.test(value) &&
  (['ymd', 'dmy', 'mdy'] as const).some((order) => {
    try {
      parseDate(value, order);
      return true;
    } catch {
      return false;
    }
  });

const dueDate =
  /^(?:due(?: date)?|date due|maturity date|(?:ال)?تاريخ (?:ال)?استحقاق|(?:ال)?استحقاق)$/i;
const dateWord = /\bda(?:te|y)\b|\bdue\b|تاريخ|استحقاق|يوم/i;

/** The column of dates that lost its heading, as when the accountant clears the
 * cell or the program prints none. It is taken only when nothing else could be
 * meant: the table has no named date, one unnamed column holds a day on most of
 * the lines that hold an amount, and no other column holds days, but one that
 * says it is the due date. */
export function unnamedDateColumn(sheet: SheetData, mapping: Mapping): number {
  const amounts =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  if (mapping.header < 0 || amounts.some((column) => column < 0)) return -1;
  const names = headerLabels(sheet, mapping.header);
  const rows = sheet.rows
    .slice(mapping.header + 1)
    .filter((row) =>
      amounts.some((column) => /\p{Nd}/u.test(row[column] ?? '')),
    );
  const width = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const dated: number[] = [];
  for (let column = 0; column < width; column++) {
    if (dueDate.test(normalizeHeaderLabel(names[column] ?? ''))) continue;
    const days = rows.filter((row) => isDay(row[column] ?? '')).length;
    if (days > 1 || (days === 1 && rows.length < 3)) dated.push(column);
    if (dated.length > 1) return -1;
  }
  const [column] = dated;
  return column !== undefined &&
    column < names.length &&
    !names[column]?.trim() &&
    !dateWord.test(sheet.rows[mapping.header - 1]?.[column] ?? '') &&
    !headerCellIssues(sheet, mapping.header, column).length &&
    rows.filter((row) => isDay(row[column] ?? '')).length * 3 >= rows.length * 2
    ? column
    : -1;
}
