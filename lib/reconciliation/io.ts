import { decodeTextFile, readRuledTable } from './text-file.ts';
import { validateZipContents } from './zip.ts';
import { assertNativeAccountingSource } from './source-boundary.ts';
import {
  isReviewedVisualSource,
  replayReviewedVisualSource,
  readVisualAccountingSource,
  VISUAL_SOURCE_SUFFIX,
} from './visual-accounting-source.ts';
import { prepareXlsxForExcelJs } from './xlsx-namespaces.ts';
import { xlsxDisplayContext } from './xlsx-display.ts';
import {
  numberFormatSections,
  shownFormatSections,
  textFormatSection,
} from './scope-labels.ts';
import { readPdf } from './pdf.ts';
import { hiddenSheetIssue } from './sheet-visibility.ts';
import { numericPrecisionIssue } from './stored-number.ts';
export { numericPrecisionIssue };
import {
  registerNativeHeaderSource,
  layeredHeaderView,
} from './header-view.ts';
import { inferMapping } from './core.ts';
import type { ProcessingProgress } from './processing-progress.ts';
import type ExcelJS from 'exceljs';
import {
  ENGINE_VERSION,
  MAX_FILE_BYTES,
  MAX_ROWS,
  MAX_SHEETS,
} from './types.ts';
import type {
  SourceFile,
  SheetData,
  Comparison,
  AuditEvent,
  Mapping,
} from './types.ts';
import { reconcileSupplierStatement } from './supplier-verified.ts';
// Kept for existing importers; the proof itself lives with the source boundary.
export { verifyDirectionEvidence } from './source-preparation.ts';
import { addCaseWorksheets, parsedSourceLink } from './case-workbook.ts';
import { settlementOf } from './settlement.ts';
import { sourceReadingIssues } from './reading-issues.ts';
// Admit only formats whose visible numeric meaning is understood. Native values
// stay exact; unsupported display semantics require source review, never guessing.
export function transparentNumericFormat(format: string, value: number): boolean {
  if (!format || /^general$/i.test(format)) return true;
  const sections = shownFormatSections(format, undefined),
    shown = shownFormatSections(format, value);
  // A condition of its own can pick any part.
  if (sections.length > 4 || shown.length > 1) return false;
  const negative = value < 0 && numberFormatSections(format).length > 1;
  // A repeated space pads the cell; any other repeated character is shown.
  let section = shown[0].replace(/_.|\*[ \u00a0]/gu, '');
  const currency = (s: string) =>
    /^(?:[$€£¥₹₩]|SAR|USD|EUR|GBP|AED|KWD|JPY|QAR|BHD|OMR|EGP|\u20c1|\ufdfc|(?:ر\.[سقع]|د\.[إكب]|ج\.م)\.?)$/i.test(
      s.replace(/[\u200e\u200f\u061c]/g, '').trim(),
    );
  let understood = true;
  section = section
    .replace(/"([^"]*)"/g, (_, literal: string) => {
      if (!literal.trim()) return '';
      if (value === 0 && literal.trim() === '-') return '-';
      if (!currency(literal)) understood = false;
      return '';
    })
    .replace(/\[\$([^\]]*)\]/g, (_, tag: string) => {
      const match = /^(.*)-[0-9a-f]+$/i.exec(tag);
      const symbol = match ? match[1] : tag;
      if (symbol && !currency(symbol)) understood = false;
      return '';
    })
    .replace(/\[(?:Black|Blue|Cyan|Green|Magenta|Red|Yellow)\]/gi, '')
    .replace(/\\([$€£¥() +-])/g, '$1')
    .replace(/[$€£¥₹₩\s]/g, '');
  if (!understood || /["\\[\]%]/.test(section)) return false;
  if (value === 0 && /^-\?*$/.test(section)) return true;
  if (negative) {
    if (section.startsWith('-')) section = section.slice(1);
    else if (section.endsWith('-')) section = section.slice(0, -1);
    else if (section.startsWith('(') && section.endsWith(')'))
      section = section.slice(1, -1);
    else return false; // A negative section without a sign hides its sign.
  }
  return /^(?:general|(?:#*0+|#{1,3},##0)(?:\.[0#]+)?)$/i.test(section);
}

// ExcelJS returns a { id, formatCode } object for a parsed differential style,
// although its public types describe numFmt as a string.
function conditionalFormatCode(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'formatCode' in value &&
    typeof value.formatCode === 'string'
  )
    return value.formatCode;
  return '[unsupported]';
}

function numericReference(format: string, value: number): string | null {
  if (!format || /^general$/i.test(format)) return String(value);
  if (/^0+$/.test(format) && Number.isInteger(value)) {
    if (value >= 0) return String(value).padStart(format.length, '0');
    if (format === '0') return String(value);
  }
  return null;
}

export function transparentTextFormat(format: string): boolean {
  if (shownFormatSections(format, undefined).length > 4) return false;
  const section = textFormatSection(format);
  return (
    section === undefined ||
    section
      .replace(/_.|\*[ \u00a0]|\\ |"\s*"|\[\$-[^\]]*\]/gu, '')
      .replace(/\[(?:Black|Blue|Cyan|Green|Magenta|Red|Yellow)\]/gi, '')
      .trim() === '@'
  );
}

// Conditional formats apply to ranges, not the entire worksheet. Unknown
// range syntax is conservatively treated as applicable, never silently ignored.
function rangeContains(ref: string, row: number, column: number): boolean {
  const colIndex = (letters: string) =>
    letters
      .toUpperCase()
      .split('')
      .reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0);
  return ref.split(/\s+/).some((range) => {
    const clean = range.replace(/\$/g, '');
    const cells = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i.exec(clean);
    if (cells)
      return (
        row >= +cells[2] &&
        row <= +(cells[4] ?? cells[2]) &&
        column >= colIndex(cells[1]) &&
        column <= colIndex(cells[3] ?? cells[1])
      );
    const columns = /^([A-Z]+):([A-Z]+)$/i.exec(clean);
    if (columns)
      return column >= colIndex(columns[1]) && column <= colIndex(columns[2]);
    const rows = /^(\d+):(\d+)$/.exec(clean);
    if (rows) return row >= +rows[1] && row <= +rows[2];
    return true;
  });
}
export function validateCellText(text: string): void {
  if (
    // XML 1.0 forbids these code points; retaining the rejection is intentional.
    // oxlint-disable-next-line eslint/no-control-regex
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(text) ||
    !text.isWellFormed()
  )
    throw new Error(
      'النص يحتوي محارف تحكم أو ترميز Unicode غير صالح لملف Excel. صحح المصدر؛ لن تُحذف هذه المحارف تلقائيًا.',
    );
}

// Display only: cached formulas are already marked as issues before this is
// called; export widths never enter accounting. Native ExcelJS structured cell
// values have Object's default display, while dates retain their own rendering.
function displayOnlyCellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (value instanceof Date) return value.toString();
  return '[object Object]';
}
export function parseCSV(
  text: string,
  cellTextLimit: 4096 | 32767 = 4096,
): string[][] {
  if (cellTextLimit !== 4096 && cellTextLimit !== 32767)
    throw new Error('حد الخلية غير مدعوم');
  class CsvLimitError extends Error {}
  const limitErrors: Error[] = [];
  text = text.replace(/^\uFEFF/, '');
  if (text.includes('\u0000'))
    throw new Error('ترميز CSV غير مدعوم. استخدم UTF-8');
  validateCellText(text);
  function tokenize(delimiter: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [],
      cell = '',
      quoted = false,
      afterQuote = false;
    const endCell = () => {
      if (cell.length > cellTextLimit)
        throw new CsvLimitError('نص إحدى الخلايا يتجاوز الحد المسموح');
      row.push(cell);
      cell = '';
      afterQuote = false;
      if (row.length > 100) throw new CsvLimitError('الحد 100 عمود');
    };
    const endRow = () => {
      endCell();
      rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 30)
        throw new CsvLimitError(
          `الحد ${MAX_ROWS} حركة تقريبًا مع صفوف العناوين`,
        );
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            quoted = false;
            afterQuote = true;
          }
        } else cell += c;
      } else if (c === '"') {
        if (cell || afterQuote) throw new Error('علامات اقتباس CSV غير صحيحة');
        quoted = true;
      } else if (c === delimiter) endCell();
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        endRow();
      } else {
        if (afterQuote) throw new Error('نص بعد إغلاق اقتباس CSV');
        cell += c;
      }
    }
    if (quoted) throw new Error('اقتباس CSV غير مغلق');
    if (cell || row.length || afterQuote) endRow();
    return rows;
  }
  // After a successful split a missing delimiter cannot tie or win.
  // Until then keep all attempts to preserve the original limit errors.
  let separated = false;
  const candidates = [',', ';', '\t']
    .map((d) => {
      try {
        if (separated && !text.includes(d)) return { rows: [], score: 0, table: -1 };
        const rows = tokenize(d);
        const widths = rows
          .slice(0, 20)
          .filter((r) => r.some(Boolean))
          .map((r) => r.length);
        // Long covers can contain punctuation of their own. Look for a
        // dated amount table and a physical row of the same width, within
        // the same 100-row window used by the mapping stage.
        const score = widths.filter((w) => w > 1).length;
        const table = rows.slice(0, 100).findIndex((row, i) =>
          row.length >= 3 && rows[i + 1]?.length === row.length &&
          row.some(v => /^(?:(?:posting |transaction )?date|التاريخ|تاريخ الحركة)$/i.test(v.trim())) &&
          row.some(v => /^(?:amount|debit|credit|المبلغ|مدين|دائن)$/i.test(v.trim())),
        );
        if (score > 0) separated = true;
        return { rows, score, table };
      } catch (error) {
        if (error instanceof CsvLimitError) limitErrors.push(error);
        return { rows: [] as string[][], score: -1, table: -1 };
      }
    })
    .sort((a, b) => b.score - a.score);
  const tables = candidates.filter(c => c.table >= 0);
  if (tables.length === 1 && tables[0].table > 0 && !limitErrors.length) {
    const start = tables[0].table;
    const rivals = candidates.filter(c => c !== tables[0] && c.rows[start]?.length > 1);
    if (!rivals.length) return tables[0].rows;
  }
  if (candidates[0].score <= 0 && limitErrors.length) throw limitErrors[0];
  if (candidates[0].score <= 0)
    throw new Error(
      'لم نتمكن من فصل CSV إلى أعمدة. استخدم فاصلة أو فاصلة منقوطة أو Tab بين الأعمدة، مع ترميز UTF-8.',
    );
  if (candidates[1].score === candidates[0].score)
    throw new Error(
      'تعذر تحديد فاصل الأعمدة في CSV. أعد حفظ الملف بفاصل واضح، وضع القيم التي تحتوي فواصل بين علامتي اقتباس.',
    );
  return candidates[0].rows;
}
const MAX_UNPACKED = 32 * 1024 * 1024;
/** The names of the worksheets left packed. With `setAside`, a workbook past
 * the size limit loses its largest sheets, one at a time and no more than it
 * must; their bytes are never unpacked. Everything else keeps the limit. */
export function checkZip(buffer: ArrayBuffer, setAside = false): Set<string> {
  const v = new DataView(buffer);
  if (v.byteLength < 22 || v.getUint32(0, true) !== 0x04034b50)
    throw new Error('ملف XLSX غير صالح أو مشفر');
  let eocd = -1;
  for (let i = v.byteLength - 22; i >= Math.max(0, v.byteLength - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('أرشيف XLSX غير مكتمل');
  const entries = v.getUint16(eocd + 10, true),
    offset = v.getUint32(eocd + 16, true);
  if (entries > 1000 || entries === 65535 || offset >= v.byteLength)
    throw new Error('ملف XLSX أكثر تعقيدًا من الحد المدعوم');
  let pos = offset,
    total = 0;
  const worksheets: { name: string; size: number }[] = [];
  for (let i = 0; i < entries; i++) {
    if (pos + 46 > v.byteLength || v.getUint32(pos, true) !== 0x02014b50)
      throw new Error('فهرس XLSX غير صالح');
    const size = v.getUint32(pos + 24, true),
      nameLen = v.getUint16(pos + 28, true),
      extra = v.getUint16(pos + 30, true),
      comment = v.getUint16(pos + 32, true);
    total += size;
    if ((total > MAX_UNPACKED && !setAside) || size === 0xffffffff)
      throw new Error('محتوى XLSX بعد فك الضغط يتجاوز 32 MB');
    const name = new TextDecoder().decode(
      new Uint8Array(buffer, pos + 46, nameLen),
    );
    if (/^xl\/worksheets\/[\w-]+\.xml$/.test(name))
      worksheets.push({ name, size });
    if (/vbaProject|externalLinks/i.test(name))
      throw new Error('وحدات الماكرو والروابط الخارجية غير مدعومة');
    pos += 46 + nameLen + extra + comment;
  }
  const packed = new Set<string>();
  worksheets.sort((a, b) => b.size - a.size);
  for (const { name, size } of worksheets) {
    if (total <= MAX_UNPACKED) break;
    packed.add(name);
    total -= size;
  }
  if (total > MAX_UNPACKED)
    throw new Error('محتوى XLSX بعد فك الضغط يتجاوز 32 MB');
  return packed;
}
export async function readFile(
  name: string,
  buffer: ArrayBuffer,
  pdfCuts?: number[],
  autoPdfColumns = false,
  onProgress?: (progress: ProcessingProgress) => void,
  cellTextLimit: 4096 | 32767 = 4096,
  // Whether a sheet past the size of one sheet is set aside, named and unread,
  // instead of refusing the file. Every caller that asks has to show it.
  setLargeSheetsAside = false,
): Promise<SourceFile> {
  if (cellTextLimit !== 4096 && cellTextLimit !== 32767)
    throw new Error('حد الخلية غير مدعوم');
  if (buffer.byteLength > MAX_FILE_BYTES)
    throw new Error('حجم الملف يتجاوز 8 MB');
  // Own the bytes and PDF column choices before WebCrypto/decoding awaits.
  // The stored original, its hash and parsed cells must describe one snapshot.
  buffer = buffer.slice(0);
  pdfCuts = pdfCuts?.slice();
  if (name.toLowerCase().endsWith(VISUAL_SOURCE_SUFFIX))
    return readVisualAccountingSource(name, buffer);
  const sha256 = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
  if (/\.(?:csv|txt)$/i.test(name)) {
    const text = decodeTextFile(buffer);
    if (text === undefined) throw new Error('استخدم CSV بترميز UTF-8');
    if (/\.txt$/i.test(name)) validateCellText(text);
    const ruled = /\.txt$/i.test(name)
      ? readRuledTable(text, cellTextLimit)
      : undefined;
    return {
      name,
      original: buffer,
      sha256,
      sheets: [
        {
          name: 'CSV',
          rows: ruled ?? parseCSV(text, cellTextLimit),
          formulaRows: [],
          hiddenRows: [],
        },
      ],
    };
  }
  if (/\.pdf$/i.test(name)) {
    const extracted = await readPdf(
      buffer,
      pdfCuts,
      autoPdfColumns,
      onProgress,
    );
    for (const s of extracted.sheets)
      for (const row of s.rows)
        for (const cell of row) {
          validateCellText(cell);
          if (cell.length > cellTextLimit)
            throw new Error(
              'نص إحدى خلايا PDF يتجاوز الحد المسموح. تحقق من حدود الأعمدة.',
            );
        }
    return { name, original: buffer, sha256, ...extracted };
  }
  if (!/\.xlsx$/i.test(name))
    throw new Error('اختر ملف XLSX أو CSV أو TXT أو PDF نصيًا.');
  const packed = checkZip(buffer, setLargeSheetsAside);
  await validateZipContents(buffer, packed);
  // UX-9(d): ExcelJS loads here, where a workbook is read, not with the page.
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  const numericLexemeIssues = new Map<
    string,
    import('./xlsx-namespaces.ts').NumericLexemeIssue[]
  >();
  const unread = new Map<string, NonNullable<SheetData['unread']>['limit']>();
  const compatible = await prepareXlsxForExcelJs(
    buffer,
    numericLexemeIssues,
    setLargeSheetsAside ? unread : undefined,
    packed,
  );
  // Use the same validated addresses for values and native display evidence.
  // `buffer` remains the source of the retained original and its hash.
  const display = await xlsxDisplayContext(compatible);
  await workbook.xlsx.load(compatible);
  const expectedSheetNames = [...display.sheets.keys()];
  if (
    workbook.worksheets.length !== expectedSheetNames.length ||
    workbook.worksheets.some(
      (sheet, index) => sheet.name !== expectedSheetNames[index],
    )
  )
    throw new Error(
      'لم تُقرأ جميع أوراق Excel بأسمائها وترتيبها الأصلي؛ لا يمكن قبول مصنف جزئي',
    );
  if (workbook.worksheets.length > MAX_SHEETS)
    throw new Error(`الحد ${MAX_SHEETS} ورقة في الملف`);
  if (setLargeSheetsAside)
    for (const sheet of workbook.worksheets)
      if (sheet.rowCount * sheet.columnCount > 1000000)
        unread.set(sheet.name, 'cells');
  if (
    workbook.worksheets.reduce(
      (n, s) => n + (unread.has(s.name) ? 0 : s.rowCount * s.columnCount),
      0,
    ) > 1000000
  )
    throw new Error('إجمالي خلايا المصنف يتجاوز مليون خلية');
  const sheets: SheetData[] = workbook.worksheets.map((sheet, sheetIndex) => {
    const visibility = display.sheets.get(sheet.name);
    const limit = unread.get(sheet.name);
    if (limit)
      return {
        name: sheet.name,
        rows: [],
        formulaRows: [],
        hiddenRows: [],
        unread: { limit, hidden: !!visibility?.hidden },
        xlsxHeaders: {
          sourceHash: sha256,
          sheetName: sheet.name,
          sheetIndex,
          hiddenColumns: [],
          merges: [],
        },
      };
    // ExcelJS computes columnCount by scanning every row. Read immutable sheet
    // dimensions once; calling it for every cell makes large imports quadratic.
    const rowCount = sheet.rowCount;
    // A border or colour that runs past the table adds no column to it, unless
    // that column is hidden, which stays a recorded fact.
    let lastFilled = 0,
      columnCount = sheet.columnCount;
    sheet.eachRow((row) => {
      if (row.cellCount > lastFilled)
        row.eachCell((_, c) => {
          if (c > lastFilled) lastFilled = c;
        });
    });
    for (const merge of sheet.model.merges) {
      const right = sheet.getCell(merge.split(':').at(-1)!).fullAddress.col;
      if (right > lastFilled) lastFilled = right;
    }
    while (columnCount > lastFilled && !sheet.getColumn(columnCount).hidden)
      columnCount--;
    const numericCells: NonNullable<SheetData['numericCells']> = {};
    const cellIssues: Record<string, string[]> = {};
    const numericDisplayFormats: Record<string, string[]> = {};
    const rowIssues: Record<string, string[]> = {};
    const cellNotes: Record<string, string[]> = {};
    const referenceIssues: Record<string, string[]> = {};
    const issue = (row: number, column: number, message: string) => {
      (cellIssues[`${row}:${column}`] ??= []).push(message);
    };
    const note = (row: number, column: number, message: string) => {
      (cellNotes[`${row}:${column}`] ??= []).push(message);
    };
    const fullSpellings = new Set<string>();
    for (const raw of numericLexemeIssues.get(sheet.name) ?? []) {
      const coordinate = /^([A-Z]+)([1-9]\d*)$/.exec(raw.cell);
      if (!coordinate)
        throw new Error('إحداثيات القيمة الرقمية الأصلية غير مدعومة');
      const column = coordinate[1]
        .split('')
        .reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0);
      issue(Number(coordinate[2]), column, numericPrecisionIssue(raw.cell));
      if (raw.fullSpelling) fullSpellings.add(`${coordinate[2]}:${column}`);
    }
    // ExcelJS 4.4 exposes this parsed model field but omits it from Worksheet's declarations.
    const formats = (
      sheet as ExcelJS.Worksheet & {
        conditionalFormattings: ExcelJS.ConditionalFormattingOptions[];
      }
    ).conditionalFormattings;
    const conditionalFormats = formats.filter((format) =>
      format.rules.some((rule) => !!rule.style?.numFmt),
    );
    if (
      rowCount > MAX_ROWS + 30 ||
      columnCount > 100 ||
      rowCount * columnCount > 1000000
    )
      throw new Error('الورقة تتجاوز حدود الصفوف أو الأعمدة');
    const formulaCells: NonNullable<SheetData['formulaCells']> = {};
    const rows: string[][] = [],
      formulaRows: number[] = [],
      hiddenRows: number[] = [];
    for (let r = 1; r <= rowCount; r++) {
      const row = sheet.getRow(r),
        values: string[] = [];
      if (
        row.hidden ||
        visibility?.zeroRows.has(r) ||
        (visibility?.zeroDefaultRows && !visibility.positiveRows.has(r))
      )
        hiddenRows.push(r);
      if (visibility?.hidden)
        rowIssues[String(r)] = [
          hiddenSheetIssue(sheet.name),
        ];
      for (let c = 1; c <= columnCount; c++) {
        const cell = row.getCell(c);
        let text = '';
        const value = cell.value;
        const effective = display.effectiveStyle(
          sheet.name,
          r,
          c,
          cell.address,
          cell.font,
          cell.fill,
        );
        const displayFont = display.formatFont(
          effective.font,
          effective.numberFormat ?? cell.numFmt,
          // A day takes the colour of a number.
          value instanceof Date ? 1 : value,
        );
        if (value !== null && value !== undefined) {
          if (
            visibility?.zeroRows.has(r) ||
            (visibility?.zeroDefaultRows && !visibility.positiveRows.has(r))
          )
            note(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: ارتفاع صف صفري أو صف غير ظاهر افتراضيًا.`,
            );
          if (
            visibility?.zeroColumns.has(c) ||
            visibility?.hiddenColumns.has(c) ||
            (visibility?.zeroDefaultColumns &&
              !visibility.positiveColumns.has(c))
          )
            issue(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: عمود مخفي أو عرض صفري.`,
            );
          if (!effective.valid || !display.visible(displayFont, effective.fill))
            issue(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: خط أو خلفية لا يتيحان قراءة الخلية.`,
            );
          if (
            value &&
            typeof value === 'object' &&
            'richText' in value &&
            value.richText.some(
              (part) =>
                !display.visible(
                  { ...displayFont, ...part.font },
                  effective.fill,
                ),
            )
          )
            issue(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: نص منسق غير ظاهر.`,
            );
          if (visibility?.hideZeros && value === 0)
            issue(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: قيمة صفرية غير ظاهرة.`,
            );
          const conditionalDisplay = formats
            .filter((format) => rangeContains(format.ref, r, c))
            .flatMap((format) => format.rules);
          if (
            conditionalDisplay.some(
              (rule) =>
                rule.style &&
                !display.visible(
                  display.formatFont(
                    { ...displayFont, ...rule.style.font },
                    rule.style.numFmt
                      ? conditionalFormatCode(rule.style.numFmt)
                      : (effective.numberFormat ?? cell.numFmt),
                    value,
                  ),
                  rule.style.fill ?? effective.fill,
                ),
            )
          )
            issue(
              r,
              c,
              `XLSX_NATIVE_DISPLAY: ${sheet.name}!${cell.address}: تنسيق شرطي قد يخفي الخلية.`,
            );
        }
        const textValue =
          typeof value === 'string'
            ? value
            : value && typeof value === 'object' && 'richText' in value
              ? value.richText.map((part) => part.text).join('')
              : value && typeof value === 'object' && 'text' in value
                ? String(value.text)
                : undefined;
        const applicableFormats = conditionalFormats
          .filter((format) => rangeContains(format.ref, r, c))
          .flatMap((format) =>
            format.rules
              .filter((rule) => !!rule.style?.numFmt)
              .map((rule) => conditionalFormatCode(rule.style!.numFmt)),
          );
        if (
          textValue &&
          [
            effective.numberFormat ?? cell.numFmt ?? '',
            ...applicableFormats,
          ].some((format) => !transparentTextFormat(format))
        )
          issue(
            r,
            c,
            `تنسيق النص في ${cell.address} قد يخفي محتوى الخلية أو يغيّر عرضه. استخدم نصًا ظاهرًا بتنسيق عام.`,
          );
        if (cell.isMerged)
          issue(
            r,
            c,
            `خلية مدمجة في ${cell.address}؛ استخدم جدولًا دون دمج في الأعمدة المختارة`,
          );
        if (
          typeof value === 'number' &&
          applicableFormats.some(
            (format) => !transparentNumericFormat(format, value),
          )
        )
          issue(
            r,
            c,
            `تنسيق أرقام شرطي في ${cell.address} قد يغيّر عرض القيمة. استخدم تنسيق أرقام ثابتًا وموثوقًا لهذه الخلية.`,
          );
        if (typeof value === 'number') {
          numericCells[`${r}:${c}`] = {
            value,
            format: cell.numFmt ?? '',
            ...(fullSpellings.has(`${r}:${c}`) ? { fullSpelling: true } : {}),
          };
          numericDisplayFormats[`${r}:${c}`] = [
            effective.numberFormat ?? cell.numFmt ?? '',
            ...applicableFormats,
          ];
        }
        if (typeof value === 'number') {
          const reference = numericReference(
            effective.numberFormat ?? cell.numFmt ?? '',
            value,
          );
          const parsedReference =
            /^0{2,}$/.test(cell.numFmt ?? '') &&
            Number.isInteger(value) &&
            value >= 0
              ? String(value).padStart(cell.numFmt.length, '0')
              : String(value);
          if (
            reference === null ||
            reference !== parsedReference ||
            applicableFormats.some(
              (format) => numericReference(format, value) !== reference,
            )
          )
            referenceIssues[`${r}:${c}`] = [
              `تنسيق المرجع الرقمي في ${cell.address} قد يغيّر كتابة المعرّف. احفظ المرجع كما يظهر في المصدر كنص صريح قبل المطابقة.`,
            ];
        }
        if (
          typeof value === 'number' &&
          !transparentNumericFormat(
            effective.numberFormat ?? cell.numFmt ?? '',
            value,
          )
        )
          issue(
            r,
            c,
            `تنسيق Excel في ${cell.address} قد يغيّر عرض الإشارة أو القيمة أو المرجع. استخدم قيمة صريحة بتنسيق موثوق.`,
          );
        if (
          typeof value === 'number' &&
          (!Number.isFinite(value) || Math.abs(value) >= 1e15)
        )
          issue(
            r,
            c,
            `قيمة رقمية قد تفقد الدقة في ${cell.address}؛ احفظ المراجع الطويلة كنص`,
          );
        if (value instanceof Date) {
          if (Number.isNaN(value.getTime()))
            throw new Error('تاريخ Excel غير صالح');
          if (
            value.getUTCHours() ||
            value.getUTCMinutes() ||
            value.getUTCSeconds() ||
            value.getUTCMilliseconds()
          )
            note(
              r,
              c,
              `تاريخ ${cell.address} يحمل وقتًا؛ قُرئ اليوم ${value.toISOString().slice(0, 10)} دون الوقت`,
            );
          text = value.toISOString().slice(0, 10);
        } else if (typeof value === 'object' && value !== null) {
          if ('formula' in value || 'sharedFormula' in value) {
            formulaRows.push(r);
            // Preserve the expression for the separate, restricted balance-only
            // evaluator. Transaction columns still reject formulas below. The
            // getter translates shared formulas to this cell's own coordinates.
            try {
              const formula = cell.formula;
              if (typeof formula === 'string' && formula.trim())
                formulaCells[`${r}:${c}`] = { formula };
              // Only how the result is shown: a computed amount in another
              // currency is a fact, its cached value is not.
              if (typeof value.result === 'number')
                numericDisplayFormats[`${r}:${c}`] = [
                  effective.numberFormat ?? cell.numFmt ?? '',
                  ...applicableFormats,
                ];
            } catch {
              // An unsupported shared expression is not a usable proof.
            }
            issue(
              r,
              c,
              `صيغة Excel في ${cell.address}؛ استخدم قيمة ثابتة موثوقة في العمود المختار أو استبعد الصف مع سبب`,
            );
            text = displayOnlyCellText(
              'result' in value ? (value.result ?? '') : '',
            );
          } else if ('richText' in value)
            text = value.richText.map((t) => t.text).join('');
          else if ('text' in value) text = String(value.text);
          else if ('error' in value) {
            text = String(value.error);
            issue(r, c, `خطأ Excel في ${cell.address}: ${text}`);
          }
        } else if (
          typeof value === 'number' &&
          /^0{2,}$/.test(cell.numFmt) &&
          Number.isInteger(value) &&
          value >= 0
        )
          text = String(value).padStart(cell.numFmt.length, '0');
        else text = value === null || value === undefined ? '' : String(value);
        validateCellText(text);
        if (text.length > cellTextLimit)
          throw new Error('نص إحدى الخلايا يتجاوز الحد المسموح');
        values.push(text);
      }
      rows.push(values);
    }
    return {
      name: sheet.name,
      numericCells,
      formulaCells,
      cellIssues,
      numericDisplayFormats,
      ...(Object.keys(rowIssues).length ? { rowIssues } : {}),
      cellNotes,
      referenceIssues,
      rows,
      xlsxHeaders: {
        sourceHash: sha256,
        sheetName: sheet.name,
        sheetIndex,
        hiddenColumns: Array.from(
          { length: columnCount },
          (_, i) => i + 1,
        ).filter((c) => sheet.getColumn(c).hidden),
        merges: sheet.model.merges.map((address) => {
          const parts = /^([A-Z]+)([1-9]\d*):([A-Z]+)([1-9]\d*)$/.exec(address);
          if (!parts) throw new Error('نطاق دمج Excel غير صالح');
          const column = (letters: string) =>
            letters
              .split('')
              .reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
          const bounds = {
            top: Number(parts[2]),
            left: column(parts[1]),
            bottom: Number(parts[4]),
            right: column(parts[3]),
          };
          return {
            top: bounds.top,
            left: bounds.left,
            bottom: bounds.bottom,
            right: bounds.right,
            text: rows[bounds.top - 1][bounds.left - 1],
          };
        }),
      },
      formulaRows: [...new Set(formulaRows)],
      hiddenRows,
    };
  });
  if (!sheets.length) throw new Error('الملف لا يحتوي أوراقًا');
  const large = sheets.find((sheet) => sheet.unread);
  if (large && !sheets.some((sheet) => sheet.rows.length))
    throw new Error(
      `ورقة ${large.name} أكبر من الحد: ${MAX_ROWS + 30} صف و100 عمود ومليون خلية في الورقة. انسخ جدول الحركات وحده إلى ملف جديد ثم ارفعه.`,
    );
  const file = { name, sheets, original: buffer, sha256 };
  registerNativeHeaderSource(file);
  return file;
}
/** The same original read the way this file was: a file taken with a sheet set
 * aside is refused again if none of its sheets had been. */
export const readAgain = (
  file: SourceFile,
  original: ArrayBuffer,
  name = file.name,
): Promise<SourceFile> =>
  readFile(
    name,
    original,
    file.pdf?.cuts,
    false,
    undefined,
    4096,
    file.sheets.some((sheet) => sheet.unread !== undefined),
  );
/** Re-derive native XLSX labels from bytes at an untrusted payload boundary.
 * A serialized merge certificate can never register itself as source proof. */
export async function replayNativeHeaderSource(
  file: SourceFile,
): Promise<SourceFile> {
  if (isReviewedVisualSource(file)) return replayReviewedVisualSource(file);
  assertNativeAccountingSource(file);
  if (!/\.xlsx$/i.test(file.name)) return file;
  if (!(file.original instanceof ArrayBuffer)) {
    if (file.sheets.some((sheet) => sheet.xlsxHeaders))
      throw new Error('دليل عناوين Excel يحتاج الملف الأصلي لإعادة التحقق');
    return file;
  }
  const fresh = await readAgain(file, file.original);
  if (fresh.sha256 !== file.sha256) throw new Error('بصمة الملف لا تطابق الأصل');
  return fresh;
}
export async function exportWorkbook(
  result: Comparison,
  files: [SourceFile, SourceFile],
  review: {
    checked: boolean;
    name: string;
    notes: string;
    events?: AuditEvent[];
    carried?: number;
  },
  observeStage?: (stage: string, milliseconds: number) => void,
): Promise<ArrayBuffer> {
  if (
    result.matches.some(
      (m) =>
        m.reviewedAggregate ||
        (m.kind === 'manual' &&
          ((m.supplierIds?.length ?? 1) > 1 || (m.ledgerIds?.length ?? 1) > 1)),
    ) ||
    result.cases.some(
      (c) =>
        c.reviewedAggregate ||
        c.matchingRule === 'REVIEWED_INVOICE_AGGREGATE_V1',
    )
  )
    throw new Error(
      'Reviewed invoice aggregates require their live supplier review coordinator to export.',
    );
  // UX-9(d): ExcelJS loads here, before the first stage is timed.
  const { default: ExcelJS } = await import('exceljs');
  let stageStarted = performance.now();
  const measured = (stage: string) => {
    const now = performance.now();
    observeStage?.(stage, now - stageStarted);
    stageStarted = now;
  };
  files = [
    await replayReviewedVisualSource(files[0]),
    await replayReviewedVisualSource(files[1]),
  ];
  files.forEach(assertNativeAccountingSource);
  // Re-read both complete originals, one at a time. Concurrent PDF/XLSX
  // parsers multiply peak memory while preserving no additional evidence.
  const verifiedFiles: SourceFile[] = [];
  for (const f of files)
    verifiedFiles.push(
      f.original ? await readAgain(f, f.original) : f,
    );
  for (let i = 0; i < files.length; i++)
    if (files[i].sha256 !== verifiedFiles[i].sha256)
      throw new Error('بصمة الملف لا تطابق الأصل');
  measured('exportOriginalReadMs');
  // Recompute from the original sources through the shared source boundary:
  // formats, then direction claims re-proved from the source, then the
  // matching. Manual decisions come from the result itself.
  const recomputed = reconcileSupplierStatement({
    files: [verifiedFiles[0], verifiedFiles[1]],
    mappings: [result.supplier.mapping, result.ledger.mapping],
    scope: result.scope,
    decisions: result.matches
      .filter((m) => m.kind === 'manual')
      .map((m) => ({
        supplierId: m.supplierId,
        ledgerId: m.ledgerId,
        note: m.note ?? '',
        ...(m.accepted ? { accepted: m.accepted } : {}),
      })),
    rejected: result.rejectedPairs,
  });
  // Never export a stale claim or treat caller-provided explanation text as
  // verified accounting evidence: the proven readings replace the caller's.
  result = {
    ...result,
    supplier: { ...result.supplier, mapping: recomputed.mappings[0] },
    ledger: { ...result.ledger, mapping: recomputed.mappings[1] },
  };
  if (JSON.stringify(recomputed.result) !== JSON.stringify(result))
    throw new Error(
      'النتيجة لا تطابق إعادة الحساب من المصدر. أعد المقارنة قبل التصدير.',
    );
  measured('exportRevalidationMs');
  const book = new ExcelJS.Workbook();
  book.creator = 'Tarasuf Local';
  book.created = new Date();
  const dp = result.scope.decimals;
  addCaseWorksheets(book, result, verifiedFiles, review, validateCellText);
  const add = (
    name: string,
    headers: string[],
    rows: ExcelJS.CellValue[][],
  ) => {
    const sheet = book.addWorksheet(name, {
      state: 'hidden',
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
      pageSetup: {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    sheet.addRow(headers);
    for (const row of rows) {
      for (const value of row)
        if (typeof value === 'string') validateCellText(value);
      sheet.addRow(row);
    }
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF155C4C' },
    };
    sheet.getRow(1).height = 28;
    sheet.columns.forEach((c, i) => {
      c.width = Math.min(
        65,
        Math.max(
          16,
          headers[i].length + 4,
          ...rows
            .slice(0, 50)
            .map((row) => Math.min(45, displayOnlyCellText(row[i]).length + 2)),
        ),
      );
    });
    if (headers.length > 1)
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: Math.max(1, rows.length + 1), column: headers.length },
      };
    sheet.eachRow((row, index) => {
      if (index > 1)
        row.alignment = {
          vertical: 'top',
          wrapText: true,
          readingOrder: 'ltr',
        };
      row.eachCell((cell) => {
        if (cell.value instanceof Date) cell.numFmt = 'yyyy-mm-dd';
      });
    });
    return sheet;
  };
  const readingIssues = [
    ...sourceReadingIssues(result.supplier, verifiedFiles[0], 'supplier'),
    ...sourceReadingIssues(result.ledger, verifiedFiles[1], 'ledger'),
  ];
  const visualFiles = verifiedFiles.flatMap((file, side) =>
    file.visual ? [{ file, side }] : [],
  );
  if (visualFiles.length) {
    add(
      'Visual Source Proof',
      [
        'Side',
        'Record SHA-256',
        'PNG SHA-256',
        'Pixel SHA-256',
        'Basis',
        'Context',
        'Interpretation receipt',
        'Table coverage',
      ],
      visualFiles.map(({ file, side }) => [
        side === 0 ? 'supplier' : 'ledger',
        file.sha256!,
        file.visual!.table.image.source.sha256,
        file.visual!.table.image.pixelSha256,
        file.visual!.basis,
        JSON.stringify(file.visual!.context),
        JSON.stringify(file.visual!.review),
        JSON.stringify(file.visual!.table.coverage),
      ]),
    );
    // Carry the complete original record, not a flattened CSV or an OCR-only
    // summary. Bounded chunks are text cells and preserve all omitted rows,
    // raw observations, crop positions, reviewed literals and receipts.
    add(
      'Visual Source Record',
      ['Side', 'Part', 'Original JSON text'],
      visualFiles.flatMap(({ file, side }) => {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(
          file.original!,
        );
        const points = Array.from(text),
          parts: (string | number)[][] = [];
        for (let n = 0; n < points.length; n += 3000)
          parts.push([
            side === 0 ? 'supplier' : 'ledger',
            parts.length + 1,
            points.slice(n, n + 3000).join(''),
          ]);
        return parts;
      }),
    );
    for (const { file, side } of visualFiles) {
      const page = file.visual!.table.image.draft.pages[0];
      const image = book.addImage({
        base64: file.visual!.table.image.source.originalPng,
        extension: 'png',
      });
      const sheet = add(
        `Visual ${side === 0 ? 'supplier' : 'ledger'} PNG`,
        ['Original PNG; human-reviewed transactions only'],
        [[file.visual!.table.image.source.sha256]],
      );
      const scale = Math.min(1, 600 / page.width, 800 / page.height);
      sheet.addImage(image, {
        tl: { col: 0, row: 3 },
        ext: { width: page.width * scale, height: page.height * scale },
      });
    }
  }
  add(
    'Diagnostics',
    ['الرمز', 'التفسير', 'حركات المصدر'],
    [
      ...result.diagnostics.map((d) => [
        d.code,
        d.message,
        d.transactionIds.join(' | '),
      ]),
      ...readingIssues.map((issue) => [
        issue.kind === 'row'
          ? 'SOURCE_ROW_READING_ERROR'
          : issue.kind === 'balance'
            ? 'BALANCE_READING_ERROR'
            : 'SOURCE_READING_ERROR',
        `${issue.side} | ${issue.file} | ${issue.sheet}${issue.row === null ? '' : ` | row ${issue.row}`}${issue.page === null ? '' : ` | PDF page ${issue.page}`} | ${issue.reason}`,
        '',
      ]),
    ],
  );
  if (readingIssues.length) {
    const issues = add(
      'Reading Issues',
      [
        'Side',
        'Source File',
        'Source Sheet',
        'PDF Page',
        'Source Row',
        'Issue Scope',
        'Reason',
        'Original Values',
      ],
      readingIssues.map((issue) => [
        issue.side,
        issue.file,
        issue.sheet,
        issue.page,
        issue.row,
        issue.kind === 'row'
          ? 'Row'
          : issue.kind === 'balance'
            ? 'Balance'
            : 'Source',
        issue.reason,
        issue.values.length ? JSON.stringify(issue.values) : null,
      ]),
    );
    issues.state = 'visible';
  }
  const evidenceSheet = add(
    'Match Evidence',
    [
      'Case ID',
      'Classification',
      'Status',
      'Rule',
      'Evidence',
      'Side',
      'Source Row ID',
      'Source Sheet',
      'Source Row',
      'PDF Page',
      'Date',
      'Primary Reference',
      'Document Reference',
      'Voucher Reference',
      'PO Reference',
      'Bank Reference',
      'Receipt Reference',
      'Currency',
      'Amount',
      'Source Link',
      'Reviewer Decision',
      'Reviewer Reason',
      'Retained Evidence',
      'Document Number Role',
      'Document Number Header',
      'Document Number Column',
      'Document Type',
      'Related Invoice Reference',
      'Related Invoice Header',
      'Related Invoice Column',
      'Chosen Reference Role',
    ],
    result.cases.flatMap((c) =>
      [...c.supplierMembers, ...c.ledgerMembers].map((t) => [
        c.caseId,
        c.classification,
        c.status,
        c.matchingRule,
        c.evidence.join('\n'),
        t.side,
        t.id,
        t.sheet,
        t.row,
        t.sourcePage ?? '',
        new Date(`${t.date}T00:00:00.000Z`),
        t.primaryReference || t.reference,
        t.documentReference ?? '',
        t.voucherReference ?? '',
        t.poReference ?? '',
        t.bankReference ?? '',
        t.receiptReference ?? '',
        t.currency ?? result.scope.currency,
        (t.amountMinor ?? t.amount) / 10 ** dp,
        parsedSourceLink(t),
        c.reviewerDecision ?? '',
        c.reviewerReason ?? '',
        (t.retainedEvidence ?? [])
          .map((e) => `${e.field} (${e.header}): ${e.value}`)
          .join(' | '),
        t.documentNumberEvidence?.role ?? '',
        t.documentNumberEvidence?.header ?? '',
        t.documentNumberEvidence?.column ?? '',
        t.documentType ?? '',
        t.relatedInvoiceReference ?? '',
        t.relatedInvoiceEvidence?.header ?? '',
        t.relatedInvoiceEvidence?.column ?? '',
        t.chosenReferenceEvidence?.role ?? '',
      ]),
    ),
  );
  evidenceSheet.getColumn(19).numFmt = dp ? '#,##0.' + '0'.repeat(dp) : '#,##0';
  add(
    'Review History',
    ['Timestamp', 'Action', 'Source Row IDs', 'User Reason'],
    (review.events ?? []).map((e) => [
      Number.isFinite(Date.parse(e.time)) ? new Date(e.time) : e.time,
      e.action,
      e.ids.join(' | '),
      e.note,
    ]),
  );
  const numericOrigins = verifiedFiles.flatMap((f, i) => {
    const source = i === 0 ? result.supplier : result.ledger;
    const sheet = f.sheets[source.mapping.sheet];
    return [
      ...Object.entries(sheet.numericCells ?? {}).map(([cell, meta]) => [
        i === 0 ? 'supplier' : 'ledger',
        sheet.name,
        cell,
        meta.value,
        meta.format,
        '',
      ]),
      ...Object.entries(sheet.formulaCells ?? {}).map(([cell, meta]) => [
        i === 0 ? 'supplier' : 'ledger',
        sheet.name,
        cell,
        null,
        '',
        meta.formula,
      ]),
    ];
  });
  if (numericOrigins.length)
    add(
      'Numeric Cell Origins',
      [
        'Side',
        'Source Sheet',
        'Row:Column',
        'Original Numeric Value',
        'Original Excel Format',
        'Original Formula (text; not a trusted cached amount)',
      ],
      numericOrigins,
    );
  const txHeaders = [
    'المعرف',
    'الورقة',
    'صف المصدر',
    'التاريخ',
    'المرجع الأصلي',
    'المرجع الموحد',
    'الوصف',
    'المبلغ الموحد',
    'المبلغ الأصلي',
    'صفحة PDF الأصلية',
  ];
  const tx = (t: Comparison['supplierOnly'][number]) => [
    t.id,
    t.sheet,
    t.row,
    new Date(`${t.date}T00:00:00.000Z`),
    t.reference,
    t.normalizedReference,
    t.description,
    t.amount / 10 ** dp,
    t.originalAmount,
    t.sourcePage ?? '',
  ];
  add('Supplier transactions', txHeaders, result.supplier.transactions.map(tx));
  add('Ledger transactions', txHeaders, result.ledger.transactions.map(tx));
  for (const name of ['Supplier transactions', 'Ledger transactions'])
    book.getWorksheet(name)!.getColumn(8).numFmt = dp
      ? '#,##0.' + '0'.repeat(dp)
      : '#,##0';
  add(
    'Excluded Rows',
    ['الطرف', 'صف المصدر', 'سبب الاستبعاد', 'المحتوى'],
    [
      ...result.supplier.excluded.map((r) => [
        'المورد',
        r.row,
        r.reason,
        JSON.stringify(r.values),
      ]),
      ...result.ledger.excluded.map((r) => [
        'الدفتر',
        r.row,
        r.reason,
        JSON.stringify(r.values),
      ]),
    ],
  );
  // What the overall difference rests on beside the rows themselves: it can be
  // worked out again from these, the two transaction sheets and the decisions.
  const settlement = settlementOf(result, review);
  const overall: [string, string][] = settlement
    ? [
        [
          'Overall difference basis',
          JSON.stringify({
            balanceFromLines: settlement.summed,
            openSinceLastPeriod: settlement.carried,
            returnsCounted: settlement.rows.returns.map((t) => t.id),
          }),
        ],
      ]
    : [];
  add(
    'Run Settings',
    ['الحقل', 'القيمة'],
    [
      ['Scope', JSON.stringify(result.scope)],
      ['Supplier mapping', JSON.stringify(result.supplier.mapping)],
      ['Ledger mapping', JSON.stringify(result.ledger.mapping)],
      ['Supplier PDF layout', JSON.stringify(files[0].pdf ?? null)],
      ['Ledger PDF layout', JSON.stringify(files[1].pdf ?? null)],
      ['Supplier metadata', JSON.stringify(result.supplier.metadata ?? null)],
      ['Ledger metadata', JSON.stringify(result.ledger.metadata ?? null)],
      ['Rejected pairs', JSON.stringify(result.rejectedPairs)],
      ['Ambiguous source rows', JSON.stringify(result.ambiguousIds)],
      ['Candidate links (not approvals)', JSON.stringify(result.suggestions)],
      ['Supplier filename', files[0].name],
      ['Ledger filename', files[1].name],
      ...overall,
      ...verifiedFiles.flatMap((file, i) =>
        file.sheets
          .filter((sheet) => sheet.unread)
          .map((sheet): [string, string] => [
            i === 0
              ? 'Supplier sheet not read (too large)'
              : 'Ledger sheet not read (too large)',
            sheet.name,
          ]),
      ),
      ['تحذيرات المورد', result.supplier.warnings.join(' | ')],
      ['تحذيرات الدفتر', result.ledger.warnings.join(' | ')],
      [
        'حفظ البيانات',
        'تُحفظ البيانات في ملف Excel الذي يختار المستخدم تصديره، ولا تُحفظ على خادم.',
      ],
    ],
  );
  verifiedFiles.forEach((file, i) => {
    const sheet =
      file.sheets[(i === 0 ? result.supplier : result.ledger).mapping.sheet];
    const width = Math.max(1, ...sheet.rows.map((r) => r.length));
    const sourceCopy = add(
      i === 0 ? 'Parsed Supplier Source' : 'Parsed Ledger Source',
      [
        'صف المصدر',
        ...Array.from({ length: width }, (_, n) => `عمود ${n + 1}`),
      ],
      sheet.rows.map((row, r) => [r + 1, ...row]),
    );
    // These literal copies are offered for reimport. Keep their evidence
    // visible so the same source-display rule applies to generated workpapers.
    sourceCopy.state = 'visible';
  });
  add(
    'PDF Row Origins',
    ['الطرف', 'صف الاستخراج', 'صفحة PDF', 'المحتوى المستخرج'],
    verifiedFiles.flatMap((file, i) =>
      file.pdf
        ? file.sheets[0].rows.map((row, r) => [
            i === 0 ? 'المورد' : 'الدفتر',
            r + 1,
            file.sheets[0].rowPages?.[String(r + 1)] ?? '',
            JSON.stringify(row),
          ])
        : [],
    ),
  );
  const textTransforms = verifiedFiles.flatMap((file, side) =>
    Object.entries(file.sheets[0]?.pdfTextTransforms ?? {}).flatMap(
      ([row, entries]) =>
        entries.map((entry) => [
          side === 0 ? 'المورد' : 'الدفتر',
          Number(row),
          entry.page,
          entry.column,
          entry.extractedText,
          entry.glyphText,
          entry.usedText,
          entry.rule,
        ]),
    ),
  );
  if (textTransforms.length)
    add(
      'PDF Text Provenance',
      [
        'الطرف',
        'صف الاستخراج',
        'صفحة PDF',
        'عمود المصدر',
        'نص القارئ',
        'ترتيب الحروف في المصدر',
        'القيمة المستخدمة',
        'قاعدة التحقق',
      ],
      textTransforms,
    );
  const headerFragments = verifiedFiles.flatMap((file, side) =>
    file.pdf
      ? Object.entries(file.sheets[0].pdfHeaderFragments ?? {}).flatMap(
          ([row, fragments]) =>
            fragments.flatMap((fragment, line) =>
              fragment.map((text, column) => [
                side === 0 ? 'المورد' : 'الدفتر',
                Number(row),
                file.sheets[0].rowPages?.[row] ?? '',
                line + 1,
                column + 1,
                text,
              ]),
            ),
        )
      : [],
  );
  const xlsxHeaderRows = verifiedFiles.flatMap((file, side) => {
    const mapping =
      side === 0 ? result.supplier.mapping : result.ledger.mapping;
    const sheet = file.sheets[mapping.sheet];
    const view = layeredHeaderView(sheet, mapping.header);
    if (!view) return [];
    const automatic = inferMapping(file, mapping.sheet);
    const readingMode = [
      'header',
      'date',
      'reference',
      'description',
      'amount',
      'debit',
      'credit',
      'currencyColumn',
      'mode',
    ].every(
      (key) =>
        automatic[key as keyof Mapping] === mapping[key as keyof Mapping],
    )
      ? 'Automatic source rule'
      : 'Assisted mapping; native source rule';
    return view.origins.map((origin, c) => [
      side === 0 ? 'Supplier' : 'Ledger',
      file.sha256 ?? '',
      sheet.name,
      view.band[0],
      view.band[1],
      c + 1,
      origin.row,
      origin.column,
      origin.label,
      origin.range ?? '',
      origin.parent?.label ?? '',
      origin.parent?.range ?? '',
      view.labels[c],
      Object.entries(mapping)
        .filter(
          ([key, value]) =>
            [
              'date',
              'reference',
              'description',
              'amount',
              'debit',
              'credit',
              'currencyColumn',
            ].includes(key) && value === c,
        )
        .map(([key]) => key)
        .join(', '),
      view.rule,
      readingMode,
    ]);
  });
  if (xlsxHeaderRows.length)
    add(
      'XLSX Header Provenance',
      [
        'Side',
        'Source SHA-256',
        'Sheet',
        'Header start row',
        'Header end row',
        'Output column',
        'Origin row',
        'Origin column',
        'Original label',
        'Vertical merge range',
        'Parent label',
        'Parent merge range',
        'Derived label',
        'Mapped fields',
        'Rule',
        'Reading basis',
      ],
      xlsxHeaderRows,
    );
  if (headerFragments.length)
    add(
      'PDF Header Fragments',
      [
        'الطرف',
        'صف العنوان المدمج',
        'صفحة PDF',
        'سطر العنوان الأصلي',
        'عمود المصدر',
        'نص العنوان الأصلي',
      ],
      headerFragments,
    );
  add(
    'Export Metadata',
    ['Field', 'Value'],
    [
      ['Engine version', ENGINE_VERSION],
      ['Supplier SHA-256', verifiedFiles[0].sha256 ?? 'No original file'],
      ['Ledger SHA-256', verifiedFiles[1].sha256 ?? 'No original file'],
      ['Export time', book.created],
      [
        'Workbook mode',
        'Verified snapshot; workbook edits do not change engine decisions',
      ],
      [
        'Parsed source meaning',
        'Extracted cells with original source row numbers, not visual reproductions of the original documents',
      ],
    ],
  );
  measured('exportWorkbookConstructionMs');
  const data = await book.xlsx.writeBuffer({
    zip: { compression: 'DEFLATE', compressionOptions: { level: 3 } },
  });
  measured('exportSerializationMs');
  return new Uint8Array(data).slice().buffer;
}
