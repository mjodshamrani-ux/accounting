import type { SheetData } from './types.ts';

/** A 1-based column in A1 form. */
export const columnLetters = (column: number) => {
  let s = '';
  for (let c = column; c > 0; c = Math.floor((c - 1) / 26))
    s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
  return s;
};

/** The note recorded when a stored numeric lexeme does not survive reading
 * as a JavaScript number. Its wording is also the translation catalog key. */
export const numericPrecisionIssue = (cell: string) =>
  `دقة القيمة الأصلية في ${cell} تتغير عند قراءتها رقميًا. راجع المصدر وثبّت المبلغ وفق المنازل العشرية للعملة قبل اعتماده.`;

/** The issues of an amount cell (one-based row, zero-based column). Excel keeps
 * a typed 734,125.30 as 734125.30000000005: the same number, spelled with the
 * 17 digits that name it and no other. The reader marks that spelling, and the
 * note then says nothing about the amount, which is still refused when it has
 * more decimals than its currency. Any other digits it cannot keep stay an
 * issue, and so does every such note in a column that names a document. */
export function amountIssues(
  sheet: Pick<SheetData, 'cellIssues' | 'numericCells'>,
  row: number,
  column: number,
): string[] {
  const key = `${row}:${column + 1}`;
  const issues = sheet.cellIssues?.[key] ?? [];
  if (!issues.length || !sheet.numericCells?.[key]?.fullSpelling) return issues;
  const note = numericPrecisionIssue(`${columnLetters(column + 1)}${row}`);
  return issues.filter((issue) => issue !== note);
}
