import type { SheetData } from './types.ts';

/** What the reader records on every row of a sheet the workbook hides. */
export const hiddenSheetIssue = (name: string) =>
  `XLSX_NATIVE_DISPLAY: ${name}: ورقة مخفية؛ لا يمكن اعتماد عرض المصدر الأصلي.`;

/** No row of such a sheet can be relied on, so it never stands as an
 * alternative to a sheet the accountant sees in Excel. */
export const isHiddenSheet = (sheet: SheetData): boolean =>
  !!sheet.rowIssues?.['1']?.includes(hiddenSheetIssue(sheet.name));

/** The sheets as a person picks them: those Excel shows first, then the hidden
 * ones, named as hidden. A sheet that was not read cannot be picked; the file's
 * card names it. Each keeps its own position in the file as its value. */
export function sheetChoices(
  sheets: readonly SheetData[],
  hidden: string,
): [string, string][] {
  const shown: [string, string][] = [],
    rest: [string, string][] = [];
  sheets.forEach((sheet, index) => {
    if (sheet.unread) return;
    if (isHiddenSheet(sheet))
      rest.push([String(index), `${sheet.name} (${hidden})`]);
    else (sheet.rows.length ? shown : rest).push([String(index), sheet.name]);
  });
  return [...shown, ...rest];
}
