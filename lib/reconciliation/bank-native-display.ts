import { SaxesParser } from 'saxes';
import { dayFormat, numberShownRounded } from './amount-display.ts';
import { transparentNumericFormat, transparentTextFormat } from './io.ts';
import { currencyDisplayConflict } from './scope-labels.ts';
import type { SourceFile } from './types.ts';
import { attributes, ownTags, xlsxDisplayContext } from './xlsx-display.ts';
type Node = { name: string; attrs: Record<string, string>; children: Node[] };
function fail(): never {
  throw Error('BANK_NATIVE_DISPLAY');
}
function parse(xml: string): Node {
  if (xml.length > 1024 * 1024) fail();
  const parser = new SaxesParser({ xmlns: true }),
    stack: Node[] = [],
    isOwn = ownTags();
  let root: Node | undefined,
    count = 0;
  parser.on('doctype', fail);
  parser.on('opentag', (tag) => {
    if (++count > 10000) fail();
    const node = {
      name: isOwn(tag) ? tag.local : `{${tag.uri}}${tag.local}`,
      attrs: attributes(tag),
      children: [],
    };
    if (stack.length) stack.at(-1)!.children.push(node);
    else root = node;
    stack.push(node);
  });
  parser.on('closetag', () => {
    stack.pop();
  });
  parser.write(xml).close();
  return root ?? fail();
}
const child = (node: Node, name: string) =>
  node.children.find((n) => n.name === name);
const dimension = (v: string | undefined, min: number, fallback: number) => {
  // Excel parses decimal XML dimensions, whereas Number also accepts hex/binary.
  if (
    v !== undefined &&
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)
  )
    fail();
  const n = v === undefined ? fallback : Number(v);
  if (!Number.isFinite(n) || n < min) fail();
};
const falseFlag = (v: string | undefined) => {
  if (v !== undefined && !['0', 'false'].includes(v)) fail();
};
const trueFlag = (v: string | undefined) => {
  if (v !== undefined && !['1', 'true'].includes(v)) fail();
};

// The least size at which a cell still reads on screen; anything below hides.
const LEAST = { font: 6, row: 8, column: 4, zoom: 60 };
// All that a drawing layer holds before a note or picture is put on it.
const EMPTY_LAYER = new Set([
  'xml',
  'o:shapelayout',
  'o:idmap',
  'v:shapetype',
  'v:stroke',
  'v:path',
]);
// Fonts that draw a letter or digit as another sign.
const SIGN_FONT =
  /wingdings|webdings|symbol|dingbats|marlett|mt extra|ms outlook|reference specialty/i;
const SIGN_CHARSET = 2;

// Call only after readFile has bounded/validated the ZIP and its XML. Ordinary
// Excel looks (any readable font, colour, border, size or number format that
// shows the value as stored) are taken; a cell that Excel hides, strikes out,
// computes, overlays or shows as another value is not. It reads the original
// bytes, never a parsed cache, and never rewrites them.
export async function assertBankNativeDisplay(
  file: SourceFile,
  plainTextError = 'BANK_NATIVE_DISPLAY',
  options: {
    strictMovementDisplay?: boolean;
    decimals?: number;
    /** Refuse any number that Excel shows rounded. */
    exactNumbers?: boolean;
  } = {},
) {
  if (!/\.xlsx$/i.test(file.name)) return;
  if (!(file.original instanceof ArrayBuffer)) fail();
  const { original } = file;
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(original);
  if (
    options.strictMovementDisplay &&
    ![0, 2, 3].includes(options.decimals ?? -1)
  )
    fail();
  async function part(name: string) {
    const f = zip.file(name) ?? fail();
    return parse(await f.async('string'));
  }
  const display = await xlsxDisplayContext(file.original).catch(fail);
  // A file without a style part shows everything in Excel's default look.
  const styles = zip.file('xl/styles.xml');
  // A named table style can colour cells beyond what their own style says.
  if (styles) {
    const custom = new SaxesParser({ xmlns: true });
    custom.on('doctype', fail);
    custom.on('opentag', (tag) => {
      if (tag.local === 'tableStyle') fail();
    });
    custom.write(await styles.async('string')).close();
  }
  const colors = zip.file(display.themePath)
    ? (child(
        child(await part(display.themePath), 'themeElements') ?? fail(),
        'clrScheme',
      ) ?? fail())
    : undefined;
  if (colors)
    for (const [name, system, rgb] of [
      ['dk1', 'windowText', '000000'],
      ['lt1', 'window', 'FFFFFF'],
    ]) {
      const color = (child(colors, name) ?? fail()).children;
      if (color.length !== 1) fail();
      // The system colours are what the screen uses, whatever was last saved.
      if (
        color[0].name === 'sysClr' &&
        (color[0].attrs.val !== system || color[0].attrs.lastClr !== rgb)
      )
        fail();
    }
  // The dark table styles paint behind cells that name their own font colour.
  for (const table of Object.values(zip.files))
    if (
      /^xl\/tables\/[^/]+\.xml$/i.test(table.name) &&
      /TableStyleDark/i.test(await table.async('string'))
    )
      fail();
  const book = await part('xl/workbook.xml');
  falseFlag(child(book, 'workbookPr')?.attrs.date1904);
  const workbookSheets = child(book, 'sheets')?.children ?? [];
  for (const sheet of workbookSheets)
    if (sheet.attrs.state && sheet.attrs.state !== 'visible') fail();
  const worksheetSources = new Map<string, SourceFile['sheets'][number]>();
  {
    // Sheet filenames and sheetId are storage identities, not workbook order.
    // readFile returns the workbook's ordered sheets. Bind each parsed header
    // to its actual XML part through the declared relationship instead.
    const relationships = await part('xl/_rels/workbook.xml.rels'),
      byId = new Map<string, Node>(),
      usedIds = new Set<string>();
    if (
      relationships.name !== 'Relationships' ||
      workbookSheets.length !== file.sheets.length
    )
      fail();
    for (const relation of relationships.children) {
      const id = relation.attrs.Id;
      if (relation.name !== 'Relationship' || !id || byId.has(id)) fail();
      byId.set(id, relation);
    }
    for (const [order, sheet] of workbookSheets.entries()) {
      const id = sheet.attrs['r:id'],
        relation = byId.get(id),
        source = file.sheets[order];
      if (
        sheet.name !== 'sheet' ||
        !id ||
        usedIds.has(id) ||
        !relation ||
        source.name !== sheet.attrs.name ||
        relation.attrs.Type !==
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet' ||
        (relation.attrs.TargetMode !== undefined &&
          relation.attrs.TargetMode !== 'Internal')
      )
        fail();
      usedIds.add(id);
      const target = relation.attrs.Target ?? '';
      // This plain native family admits local worksheet parts only. Ambiguous
      // paths, external targets and aliases cannot change the header binding.
      if (!/^(?:\/xl\/|\.\/)?worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(target))
        fail();
      const path = target.startsWith('/xl/')
        ? target.slice(1)
        : `xl/${target.replace(/^\.\//, '')}`;
      if (worksheetSources.has(path) || !zip.file(path)) fail();
      worksheetSources.set(path, source);
    }
  }
  const overlays = new Set([
    'picture',
    'drawing',
    'legacyDrawing',
    'legacyDrawingHF',
    'conditionalFormatting',
    'oleObjects',
    'controls',
    // The plain bank family has no run-level font/display contract. CellXfs
    // alone cannot prove visibility of shared or inline rich text.
  ]);
  // Some writers attach an empty layer for notes to every sheet. One without a
  // shape covers no cell.
  const layers = await Promise.all(
    Object.values(zip.files)
      .filter((f) => /\.vml$/i.test(f.name))
      .map((f) => f.async('string')),
  );
  const layerTags = layers.map((xml) =>
    [...xml.matchAll(/<([\w:]+)/g)].map(([, name]) => name),
  );
  // Every layer a sheet names has to be one of those read here.
  const layerLinks = await Promise.all(
    Object.values(zip.files)
      .filter((f) => /^xl\/worksheets\/_rels\/[^/]+\.rels$/i.test(f.name))
      .map(async (f) => (await part(f.name)).children),
  );
  if (
    layerTags.every(
      (tags) => tags.length && tags.every((name) => EMPTY_LAYER.has(name)),
    ) &&
    layerLinks
      .flat()
      .every(
        ({ attrs }) =>
          !/\/vmlDrawing$/i.test(attrs.Type) || /\.vml$/i.test(attrs.Target),
      )
  )
    overlays.delete('legacyDrawing');
  const plainText = (name: string) => {
    if (name === 'r' || name === 'rPr') throw Error(plainTextError);
  };
  const shared = zip.file('xl/sharedStrings.xml');
  if (shared) {
    const parser = new SaxesParser({ xmlns: true });
    parser.on('doctype', fail);
    parser.on('opentag', (tag) => {
      plainText(tag.local);
      if (overlays.has(tag.local)) fail();
    });
    parser.write(await shared.async('string')).close();
  }
  const shownText = new WeakSet<object>();
  for (const entry of Object.values(zip.files)) {
    if (!/^xl\/worksheets\/[^/]+\.xml$/i.test(entry.name)) continue;
    const parser = new SaxesParser({ xmlns: true });
    // readFile preserves native numeric metadata and the physical column order.
    // Currency precision is part of the confirmed pair, never inferred from
    // Excel's number format or from the displayed value.
    const sheet = worksheetSources.get(entry.name);
    if (!sheet) return fail();
    const headers = sheet.rows[0]?.map((s) => s.trim()) ?? [],
      width = Math.max(0, ...new Set(sheet.rows.map((r) => r.length)));
    let cell:
        | {
            row: number;
            column: number;
            address: string;
            type: string;
            value: string;
            filled: boolean;
          }
        | undefined,
      inValue = false;
    const isOwn = ownTags(),
      extension: string[] = [];
    parser.on('doctype', fail);
    parser.on('opentag', (tag) => {
      plainText(tag.local);
      if (overlays.has(tag.local)) fail();
      // Of the later additions to a sheet only its input rules draw nothing.
      if (extension.at(-1) === 'ext' && tag.local !== 'dataValidations') fail();
      if (extension.length || tag.local === 'extLst') extension.push(tag.local);
      if (
        !isOwn(tag) &&
        ['sheetFormatPr', 'sheetView', 'row', 'col', 'c'].includes(tag.local)
      )
        fail();
      const a = attributes(tag);
      if (tag.local === 'sheetFormatPr') {
        falseFlag(a.zeroHeight);
        dimension(a.defaultRowHeight, LEAST.row, 15);
        dimension(a.defaultColWidth, LEAST.column, 9);
      }
      if (tag.local === 'sheetView') {
        trueFlag(a.showZeros);
        dimension(a.zoomScale, LEAST.zoom, 100);
      }
      if (tag.local === 'row') {
        falseFlag(a.hidden);
        dimension(a.ht, LEAST.row, 15);
      }
      // Hiding the empty columns after the table hides nothing.
      if (tag.local === 'col' && !(Number(a.min) > width)) {
        falseFlag(a.hidden);
        dimension(a.width, LEAST.column, 9);
      }
      if (tag.local === 'c') {
        const address = a.r ?? '',
          position = /^([A-Z]+)(\d+)$/.exec(address) ?? fail();
        cell = {
          row: Number(position[2]),
          column: position[1]
            .split('')
            .reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0),
          address,
          type: a.t ?? 'n',
          value: '',
          filled: false,
        };
      }
      if (cell && ['v', 'is', 'f'].includes(tag.local)) cell.filled = true;
      if (tag.local === 'v') inValue = true;
      if (options.strictMovementDisplay && tag.local === 'f') fail();
    });
    parser.on('text', (value) => {
      if (inValue && cell) cell.value += value;
    });
    parser.on('closetag', (tag) => {
      extension.pop();
      if (tag.local === 'v') inValue = false;
      if (tag.local !== 'c' || !cell) return;
      const { row, column, address, type, value: lexeme, filled } = cell;
      cell = undefined;
      // A styled cell without a value shows nothing.
      if (!filled) return;
      const numeric = type === 'n' && lexeme !== '',
        // A day written as text, which Excel shows by its number format.
        written = type === 'd',
        n = Number(lexeme),
        text = sheet.rows[row - 1]?.[column - 1],
        styles = display.possibleStyles(sheet.name, row, column, address);
      // One look shows every text alike; a number also depends on its value.
      if (!numeric && !written && shownText.has(styles)) return;
      let day = false,
        rounded = false;
      for (const style of styles) {
        const format = (style ?? fail()).numberFormat,
          font = display.formatFont(
            style.font,
            format,
            numeric ? n : written ? 1 : undefined,
          );
        if (
          !style.valid ||
          !display.visible(font, style.fill) ||
          font?.strike ||
          style.crossed ||
          (font?.size ?? 11) < LEAST.font ||
          font?.charset === SIGN_CHARSET ||
          SIGN_FONT.test(font?.name ?? '')
        )
          fail();
        if (written) {
          if (!dayFormat(format)) fail();
          continue;
        }
        if (!numeric) {
          if (!transparentTextFormat(format)) fail();
          continue;
        }
        // The currency check downstream sees the look other programs take. One
        // that only this cell's own entry shows cannot name a currency.
        const taken = sheet.numericDisplayFormats?.[`${row}:${column}`];
        if (
          taken &&
          !taken.includes(format) &&
          currencyDisplayConflict(
            {
              ...sheet,
              numericDisplayFormats: { [`${row}:${column}`]: [format] },
            },
            row,
            column - 1,
            '',
          )
        )
          fail();
        if (!Number.isFinite(n)) fail();
        day = dayFormat(format);
        if (!day && !transparentNumericFormat(format, n)) fail();
        // The reader and Excel must agree on which numbers are days, and on
        // the day: Excel drops the time of day, and its 1900 has a 29 February.
        const read = /^\d{4}-\d\d-\d\d$/.test(text ?? '');
        if (text !== undefined && read !== day) fail();
        if (
          day &&
          read &&
          (n < 61 || Date.parse(text!) / 864e5 + 25569 !== Math.floor(n))
        )
          fail();
        rounded ||= !day && numberShownRounded(format, n);
      }
      if (!numeric) {
        if (!written) shownText.add(styles);
        return;
      }
      if (options.exactNumbers && rounded) fail();
      if (!options.strictMovementDisplay) return;
      const field = headers[column - 1],
        dateField = [
          'Movement date',
          'Value date',
          'Period start',
          'Period end',
        ].includes(field);
      // A numeric Excel serial has authority as a date only with a native
      // date format; plain serials are not ISO dates.
      if (day !== dateField) fail();
      if (day && (!Number.isSafeInteger(n) || !/^\d+(?:\.0+)?$/.test(lexeme)))
        fail();
      if (['Amount', 'Withdrawal', 'Deposit'].includes(field)) {
        // Check the stored decimal lexeme before Number can round it or erase
        // signed zero. Neither conversion nor a display style supplies money.
        if (!/^\d+(?:\.\d+)?$/.test(lexeme)) fail();
        const places = (lexeme.split('.')[1] ?? '').length;
        if (places > options.decimals! || rounded) fail();
      }
    });
    parser.write(await entry.async('string')).close();
  }
}
