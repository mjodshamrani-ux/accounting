import { SaxesParser } from 'saxes';
import { dayFormat, numberShownRounded } from './amount-display.ts';
import type { SourceFile } from './types.ts';
import { xlsxDisplayContext } from './xlsx-display.ts';

/** The cell types of a declared one-sheet family, read from the original bytes
 * after the display guard: a text header, numbers in the money columns, text or
 * whole native days in the date columns, plain text elsewhere. The guard has
 * settled that every format shows its value; this decides which kind of value a
 * column takes, never what an amount means. */
export async function assertNativeFields(
  file: SourceFile,
  fields: { money: string[]; dates: string[] },
  fail: () => never,
) {
  const original = file.original!;
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(original);
  const worksheets = Object.values(zip.files).filter((f) =>
    /^xl\/worksheets\/[^/]+\.xml$/i.test(f.name),
  );
  if (worksheets.length !== 1 || file.sheets.length !== 1) fail();
  const shared = zip.file('xl/sharedStrings.xml');
  if (shared) {
    const strings = new SaxesParser({ xmlns: true });
    const stack: string[] = [];
    let textCount = 0;
    strings.on('doctype', fail);
    strings.on('opentag', (t) => {
      const parent = stack.at(-1);
      if (!(
        (parent === undefined && t.local === 'sst') ||
        (parent === 'sst' && t.local === 'si') ||
        (parent === 'si' && t.local === 't')
      ))
        fail();
      if (t.local === 'si') textCount = 0;
      if (t.local === 't' && ++textCount !== 1) fail();
      stack.push(t.local);
    });
    strings.on('closetag', (t) => {
      if (t.local === 'si' && textCount !== 1) fail();
      stack.pop();
    });
    strings.write(await shared.async('string')).close();
  }
  const display = await xlsxDisplayContext(file.original!),
    head = file.sheets[0].rows[0] ?? [],
    sheet = new SaxesParser({ xmlns: true });
  sheet.on('doctype', fail);
  let inlineDepth = 0,
    inlineTexts = 0,
    inValue = false,
    cell:
      | {
          row: number;
          column: number;
          address: string;
          type: string;
          value: string;
          filled: boolean;
        }
      | undefined;
  sheet.on('opentag', (t) => {
    if (inlineDepth) {
      if (inlineDepth !== 1 || t.local !== 't' || ++inlineTexts !== 1) fail();
      inlineDepth++;
    } else if (t.local === 'is') {
      inlineDepth = 1;
      inlineTexts = 0;
    }
    const attr = (k: string) => {
      const a = t.attributes[k];
      return typeof a === 'object' ? a.value : undefined;
    };
    if (t.local === 'f') fail();
    if (t.local === 'v') inValue = true;
    if (cell && (t.local === 'v' || t.local === 'is')) cell.filled = true;
    if (t.local !== 'c') return;
    const address = attr('r') ?? '',
      ref = /^([A-Z]+)([1-9]\d*)$/.exec(address) ?? fail();
    let column = 0;
    for (const c of ref[1]) column = column * 26 + c.charCodeAt(0) - 64;
    cell = {
      row: Number(ref[2]),
      column,
      address,
      type: attr('t') ?? 'n',
      value: '',
      filled: false,
    };
  });
  sheet.on('text', (text) => {
    if (inValue && cell) cell.value += text;
  });
  sheet.on('closetag', (t) => {
    if (t.local === 'v') inValue = false;
    if (inlineDepth) {
      inlineDepth--;
      if (t.local === 'is' && inlineTexts !== 1) fail();
    }
    if (t.local !== 'c' || !cell) return;
    const { row, column, address, type, value, filled } = cell;
    cell = undefined;
    // A border or colour on an empty cell is not a value.
    if (!filled) return;
    const field = head[column - 1] ?? fail(),
      numeric = type === 'n',
      // A formula is refused above, so "str" here is text a writer put in place.
      literal = ['s', 'inlineStr', 'str'].includes(type);
    if (row === 1) {
      if (!literal) fail();
      return;
    }
    const formats = display
        .possibleStyles(file.sheets[0].name, row, column, address)
        .map((style) => style.numberFormat),
      day = formats.some(dayFormat),
      rounded = formats.some((f) => numberShownRounded(f, Number(value)));
    if (fields.money.includes(field)) {
      if (!numeric || day || rounded) fail();
    } else if (fields.dates.includes(field)) {
      if (literal) return;
      if (
        !numeric ||
        !day ||
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
        !Number.isSafeInteger(Number(value))
      )
        fail();
    } else if (!literal || day) fail();
  });
  sheet.write(await worksheets[0].async('string')).close();
}
