import { splitAmountCell, splitAmountCurrency } from './amount-marks.ts';
import { balanceColumns } from './balance-column.ts';
import { parseDate, parseMoney } from './core.ts';
import { filledCopy, headerLabels } from './header-view.ts';
import { provenNonMovements, totalWords } from './non-movement.ts';
import { unsignedAmounts } from './unsigned-amounts.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import type { ConfirmedReadings, Mapping, SourceFile } from './types.ts';

// Two things a statement can leave unsaid while its layout suggests them: a day
// printed once for all its lines, and payments printed without a minus. The
// engine never assumes either. It names the rows, and the accountant's answer
// holds for exactly those rows of that file.

/** A day over several rows of its own column: the file says it covers them. */
const mergedDay = /^(?:خلية مدمجة في |استخدم جدولًا دون دمج في )/;

/** The answer still names the rows it was given for. */
const stands = (
  rows: readonly number[] | undefined,
  found: readonly number[],
  mapping: Mapping,
): boolean =>
  Array.isArray(rows) &&
  rows.length > 0 &&
  rows.filter((row) => !mapping.excluded[String(row)]?.trim()).join() ===
    found.join();

/** Movements without a day, each under a printed one. Where a balance is
 * printed it must move by the line; otherwise the line has a number of its
 * own. A total has neither. */
export function datelessRows(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): number[] {
  const sheet = file.sheets[mapping.sheet];
  const columns =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  if (
    !sheet ||
    file.pdf ||
    file.visual ||
    sheet.rowPages ||
    mapping.date < 0 ||
    columns.some((column) => column < 0)
  )
    return [];
  const cell = (row: readonly string[], column: number) =>
    column < 0 ? '' : (row[column] ?? '').trim();
  const bare = (row: readonly string[], rn: number) => {
    const issues = sheet.cellIssues?.[`${rn}:${mapping.date + 1}`] ?? [];
    return issues.length
      ? issues.every((issue) => mergedDay.test(issue)) &&
          cell(row, mapping.date) ===
            cell(sheet.rows[rn - 2] ?? [], mapping.date)
      : !cell(row, mapping.date);
  };
  if (
    !sheet.rows.some(
      (row, i) =>
        i > mapping.header &&
        bare(row, i + 1) &&
        columns.some((column) => cell(row, column)),
    )
  )
    return [];
  const balances = balanceColumns(headerLabels(sheet, mapping.header), columns);
  const aside = provenNonMovements(file, mapping, decimals);
  const figure = (row: readonly string[], rn: number, column: number) => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 1000);
    const text = splitAmountCell(cell(row, column));
    if (!text) return;
    try {
      return parseMoney(
        splitAmountCurrency(text).text,
        mapping.numberFormat,
        3,
      );
    } catch {
      return;
    }
  };
  const found: number[] = [];
  let day = false;
  let from: number | undefined;
  sheet.rows.forEach((row, i) => {
    const rn = i + 1;
    if (i <= mapping.header || row.every((value) => !value.trim())) return;
    const to = balances.length === 1 ? figure(row, rn, balances[0]) : undefined;
    const moved = columns.flatMap((column) => figure(row, rn, column) || []);
    if (!bare(row, rn))
      try {
        parseDate(cell(row, mapping.date), mapping.dateFormat);
        day = true;
      } catch {
        day = false;
      }
    else if (
      day &&
      moved.length === 1 &&
      !aside.has(rn) &&
      !mapping.excluded[String(rn)]?.trim() &&
      !sheet.hiddenRows.includes(rn) &&
      !sheet.rowIssues?.[rn]?.length &&
      !row.some((value) => totalWords.test(normalizeHeaderLabel(value))) &&
      (balances.length === 1
        ? from !== undefined &&
          to !== undefined &&
          [from + moved[0], from - moved[0]].some(
            (next) => Math.abs(next) === Math.abs(to),
          )
        : /\p{Nd}/u.test(cell(row, mapping.reference)))
    )
      found.push(rn);
    from = to ?? from;
  });
  return found;
}

/** The file with each confirmed line under its day. The source stays as it is;
 * an answer about other rows changes nothing. */
export function withConfirmedDays(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): SourceFile {
  const rows = mapping.confirmed?.datesAbove;
  if (!rows || !stands(rows, datelessRows(file, mapping, decimals), mapping))
    return file;
  const sheet = file.sheets[mapping.sheet];
  const under = new Set(rows);
  const cellIssues = { ...sheet.cellIssues };
  let day = '';
  const filled = sheet.rows.map((row, i) => {
    const at = `${i + 1}:${mapping.date + 1}`;
    if (!under.has(i + 1)) {
      day = (row[mapping.date] ?? '').trim() || day;
      // The first line of a merged day holds it.
      if (under.has(i + 2) && cellIssues[at]?.every((x) => mergedDay.test(x)))
        delete cellIssues[at];
      return row;
    }
    delete cellIssues[at];
    return row.map((value, column) => (column === mapping.date ? day : value));
  });
  return {
    ...file,
    sheets: file.sheets.map((other) =>
      other === sheet
        ? filledCopy(sheet, filled, sheet.cellIssues && cellIssues)
        : other,
    ),
  };
}

/** What the accountant can settle about this reading with one answer. Lines
 * without a day come first: until they are read, the payments among them are
 * not all known. */
export function openReadings(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): { datesAbove: number[]; lowers: number[] } {
  const datesAbove = datelessRows(file, mapping, decimals);
  if (
    datesAbove.length &&
    !stands(mapping.confirmed?.datesAbove, datesAbove, mapping)
  )
    return { datesAbove, lowers: [] };
  const sheet = withConfirmedDays(file, mapping, decimals).sheets[
    mapping.sheet
  ];
  const unsigned =
    sheet && mapping.mode === 'signed' && mapping.amount >= 0 && !file.visual
      ? unsignedAmounts(sheet, mapping)
      : undefined;
  return {
    datesAbove,
    lowers: unsigned?.problem === 'type' && unsigned.known ? unsigned.rows : [],
  };
}

/** The confirmed rows that lower what is owed, while they are still the ones
 * whose kind says so. */
export const confirmedLowers = (
  mapping: Mapping,
  rows: readonly number[],
): boolean => stands(mapping.confirmed?.lowers, rows, mapping);

/** Why an answer no longer holds, in the engine's words. */
export function staleAnswer(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): string | undefined {
  const given = mapping.confirmed;
  if (!given) return;
  const list = (rows: ConfirmedReadings[keyof ConfirmedReadings]) =>
    rows === undefined ||
    (Array.isArray(rows) &&
      rows.length > 0 &&
      rows.every(
        (row, i) => Number.isSafeInteger(row) && row > (rows[i - 1] ?? 0),
      ));
  const open =
    typeof given === 'object' && list(given.datesAbove) && list(given.lowers)
      ? openReadings(file, mapping, decimals)
      : undefined;
  if (
    !open ||
    (given.datesAbove && !stands(given.datesAbove, open.datesAbove, mapping)) ||
    (given.lowers && !stands(given.lowers, open.lowers, mapping))
  )
    return 'تأكيدك السابق عن صفوف هذا الملف لا يوافق قراءته الآن. راجع السؤال في بطاقة الملف وأجب من جديد.';
}
