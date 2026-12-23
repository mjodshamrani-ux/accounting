import { normalizeHeaderLabel } from './header-labels.ts';
import { MAX_ROWS } from './types.ts';

// Text exports come in a few encodings. Each is accepted only when the file
// itself proves it; a wrong guess would turn names and references into others.
const arabicDate = /^(?:التاريخ|تاريخ (?:الحركة|المستند|القيد|الفاتورة))$/;
const arabicMoney =
  /^(?:المبلغ|القيمة|مدين|دائن|المدين|الدائن)(?: ?\([A-Z]{3}\))?$/;

/** Decode a text export, or return undefined when its encoding is not proven. */
export function decodeTextFile(buffer: ArrayBuffer): string | undefined {
  const bytes = new Uint8Array(buffer);
  const decode = (encoding: string) => {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(buffer);
    } catch {
      return;
    }
  };
  // Excel "Unicode text" starts with a byte order mark.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be');
  const utf8 = decode('utf-8');
  if (utf8 !== undefined) return utf8;
  // Older Arabic programs write windows-1256. One table header that reads as
  // Arabic accounting words proves it; no other encoding spells them.
  const arabic = decode('windows-1256');
  const header = arabic
    ?.split(/\r\n|\n|\r/, 100)
    .map((line) =>
      line
        .split(/[,;\t|]/)
        .map((cell) => normalizeHeaderLabel(cell.trim().replace(/^"|"$/g, ''))),
    )
    .some(
      (cells) =>
        cells.some((cell) => arabicDate.test(cell)) &&
        cells.some((cell) => arabicMoney.test(cell)),
    );
  return header ? arabic : undefined;
}

/** Rows of a list saved with drawn borders (SAP "unconverted" text), or
 * undefined when the text is not one. Every line keeps its own row number. */
export function readRuledTable(
  text: string,
  cellTextLimit: number,
): string[][] | undefined {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  if (lines.at(-1) === '') lines.pop();
  const ruled = lines.filter((line) => /^\s*\|.*\|\s*$/.test(line));
  if (
    ruled.length < 2 ||
    !lines.some((line) => /^\s*[-|+]{10,}\s*$/.test(line))
  )
    return;
  if (lines.length > MAX_ROWS + 30)
    throw new Error(`الحد ${MAX_ROWS} حركة تقريبًا مع صفوف العناوين`);
  return lines.map((line) => {
    if (/^\s*[-|+]*\s*$/.test(line)) return [''];
    const cells = /^\s*\|.*\|\s*$/.test(line)
      ? line
          .trim()
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim())
      : [line.trim()];
    if (cells.length > 100) throw new Error('الحد 100 عمود');
    if (cells.some((cell) => cell.length > cellTextLimit))
      throw new Error('نص إحدى الخلايا يتجاوز الحد المسموح');
    return cells;
  });
}
