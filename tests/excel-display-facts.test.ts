import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { assertBankNativeDisplay } from '../lib/reconciliation/bank-native-display.ts';
import { assertNativeFields } from '../lib/reconciliation/native-fields.ts';
import { readFile, transparentTextFormat } from '../lib/reconciliation/io.ts';
import { currencyDisplayConflict } from '../lib/reconciliation/scope-labels.ts';

// One small table (an identifier, a day, an amount) with one thing changed in
// it, read by the display guard itself. Each case is a way for the file to show
// a reader something other than what the engine reads, or an ordinary look that
// must not be taken for one.
const SHEET = 'xl/worksheets/sheet1.xml',
  STYLES = 'xl/styles.xml',
  BOOK = 'xl/workbook.xml',
  RELS = 'xl/_rels/workbook.xml.rels',
  THEME = 'xl/theme/theme1.xml',
  WHITE = 'FFFFFFFF',
  BLACK = 'FF000000';
type Change = {
  id?: (cell: ExcelJS.Cell) => void;
  day?: (cell: ExcelJS.Cell) => void;
  amount?: (cell: ExcelJS.Cell) => void;
  sheet?: (sheet: ExcelJS.Worksheet) => void;
  xml?: Record<string, (xml: string) => string>;
  add?: Record<string, string>;
};
async function workbook(change: Change) {
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet('Sheet1');
  sheet.addRow(['Record ID', 'Date', 'Amount']);
  sheet.addRow(['REC1', new Date('2026-01-15T00:00:00Z'), 100.25]);
  sheet.getCell('B2').numFmt = 'yyyy-mm-dd';
  sheet.getCell('C2').numFmt = '0.00';
  change.id?.(sheet.getCell('A2'));
  change.day?.(sheet.getCell('B2'));
  change.amount?.(sheet.getCell('C2'));
  change.sheet?.(sheet);
  const zip = await JSZip.loadAsync(await book.xlsx.writeBuffer());
  for (const [path, edit] of Object.entries(change.xml ?? {})) {
    const before = await zip.file(path)!.async('string'),
      after = edit(before);
    assert.notEqual(after, before, path);
    zip.file(path, after);
  }
  for (const [path, xml] of Object.entries(change.add ?? {}))
    zip.file(path, xml);
  return readFile(
    'look.xlsx',
    Uint8Array.from(await zip.generateAsync({ type: 'uint8array' })).buffer,
  );
}
const guard = async (change: Change) =>
  assertBankNativeDisplay(await workbook(change), 'BANK_NATIVE_DISPLAY', {
    exactNumbers: true,
  }).then(
    () => 'accepted',
    (error: Error) => error.message,
  );
const format = (numFmt: string) => (cell: ExcelJS.Cell) => {
  cell.numFmt = numFmt;
};
const negative = (numFmt: string) => (cell: ExcelJS.Cell) => {
  cell.value = -100.25;
  cell.numFmt = numFmt;
};
/** The day as an ISO text of the date type, which some writers use. */
const writtenDay = (xml: string) =>
  xml.replace(
    /<c r="B2" s="(\d+)"><v>46037<\/v>/,
    '<c r="B2" t="d" s="$1"><v>2026-01-15</v>',
  );
const white = (cell: ExcelJS.Cell) => {
  cell.font = { color: { argb: WHITE } };
};
const font = (value: Partial<ExcelJS.Font>) => (cell: ExcelJS.Cell) => {
  cell.font = value;
};
const fill =
  (pattern: ExcelJS.FillPatterns, color: object) => (cell: ExcelJS.Cell) => {
    cell.fill = {
      type: 'pattern',
      pattern,
      fgColor: color as Partial<ExcelJS.Color>,
    };
  };
const foreign = (root: string) => (xml: string) =>
  xml.replace(`<${root} `, `<${root} xmlns:x="urn:x" `);
const themeColor = (xml: string) => (theme: string) =>
  theme.replace(/<a:dk1>.*?<\/a:dk1>/s, `<a:dk1>${xml}</a:dk1>`);
/** Gives every custom number format of the file this built-in number. */
const builtIn = (id: number) => (xml: string) =>
  xml
    .replace(/<numFmts.*?<\/numFmts>/s, '')
    .replace(/numFmtId="16\d"/g, `numFmtId="${id}"`);
const extension = (body: string) => (xml: string) =>
  xml.replace(
    '</worksheet>',
    `<extLst><ext uri="{0}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main">${body}</ext></extLst></worksheet>`,
  );
const columns = (xml: string) => (sheet: string) =>
  sheet.replace('<sheetData>', `<cols>${xml}</cols><sheetData>`);

/** The same cells as an Excel table in a built-in style. */
const table = (theme: string) => (sheet: ExcelJS.Worksheet) => {
  const rows = [2].map((r) => [1, 2, 3].map((c) => sheet.getCell(r, c).value));
  sheet.addTable({
    name: 'T',
    ref: 'A1',
    headerRow: true,
    style: { theme: theme as ExcelJS.TableStyleProperties['theme'] },
    columns: ['Record ID', 'Date', 'Amount'].map((name) => ({ name })),
    rows,
  });
};

const REFUSED: Record<string, Change> = {
  'a style named again in a foreign namespace': {
    amount: white,
    xml: {
      [SHEET]: (s) =>
        foreign('worksheet')(s).replace(/(<c r="C2" s="\d+")/, '$1 x:s="0"'),
    },
  },
  'a colour named again in a foreign namespace': {
    amount: white,
    xml: {
      [STYLES]: (s) =>
        foreign('styleSheet')(s).replace(
          '<color rgb="FFFFFFFF"/>',
          '<color rgb="FFFFFFFF"/><x:color rgb="FF000000"/>',
        ),
    },
  },
  "a colour named again in another part's namespace": {
    amount: white,
    xml: {
      [STYLES]: (s) =>
        s.replace(
          '<color rgb="FFFFFFFF"/>',
          '<color rgb="FFFFFFFF"/><a:color xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" rgb="FF000000"/>',
        ),
    },
  },
  'the 1904 calendar behind a foreign tag': {
    xml: {
      [BOOK]: (s) =>
        s.replace(
          '<workbookPr ',
          '<x:workbookPr xmlns:x="urn:x" date1904="0"/><workbookPr date1904="true" ',
        ),
    },
  },
  'white text in a font marked unapplied': {
    amount: white,
    xml: { [STYLES]: (s) => s.replace(/applyFont="1"/g, 'applyFont="0"') },
  },
  'the look of the column under a row style that does not apply': {
    amount: white,
    xml: {
      [SHEET]: (s) => {
        const style = /<c r="C2" s="(\d+)"/.exec(s)![1];
        return columns(`<col min="3" max="3" width="12" style="${style}"/>`)(s)
          .replace(/<c r="C1"(.*?)<\/c>/, '')
          .replace(/<c r="C2" s="\d+"/, '<c r="C2"')
          .replace('<row r="2"', '<row r="2" s="0"');
      },
    },
  },
  'a currency before a text': { id: format('"USD "@') },
  'a sign before a text': { id: format('"-"@') },
  'a text shown twice': { id: format('@@') },
  'a white text with a quoted semicolon': { id: format('[White]@";"') },
  'a yellow text on white': { id: format('[Yellow]@') },
  'a repeated letter before a text': { id: format('0;0;0;*X@') },
  'a repeated digit before a number': { amount: format('*9#,##0.00') },
  'a repeated minus before a number': { amount: format('*-#,##0.00') },
  'a fixed text for a number': { amount: format('"0.00"') },
  'a fixed text behind quoted semicolons': {
    amount: negative('";""-0.00"";";"999.00"'),
  },
  'a negative shown without its sign': { amount: negative('0.00;0.00') },
  'a general negative part without a sign': {
    amount: negative('0.00;General'),
  },
  'two colours in one number format': {
    amount: format('[Black][Yellow]0.00'),
  },
  'a currency in a number format marked unapplied': {
    day: (cell) => {
      cell.value = '2026-01-15';
      cell.numFmt = 'General';
    },
    amount: format('"USD "0.00'),
    xml: {
      [STYLES]: (s) =>
        s.replace(/applyNumberFormat="1"/g, 'applyNumberFormat="0"'),
    },
  },
  'a percent': { amount: format('0.00%') },
  'a white number format': { amount: format('[White]0.00') },
  'a pattern over the text': { amount: fill('gray125', { argb: BLACK }) },
  'black on black': { amount: fill('solid', { argb: BLACK }) },
  'very light grey text': { amount: font({ color: { argb: 'FFD9D9D9' } }) },
  'a theme colour made light': {
    amount: font({ color: { theme: 1 } }),
    xml: {
      [THEME]: themeColor(
        '<a:srgbClr val="000000"><a:lumOff val="100000"/></a:srgbClr>',
      ),
    },
  },
  'a theme kept in another part': {
    amount: font({ color: { theme: 1 } }),
    xml: { [RELS]: (s) => s.replace('theme1.xml', 'theme2.xml') },
    add: {
      'xl/theme/theme2.xml':
        '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="x"><a:dk1><a:srgbClr val="FFFFFF"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1></a:clrScheme></a:themeElements></a:theme>',
    },
  },
  'a dark table style': { sheet: table('TableStyleDark1') },
  'the time of day in place of the day': {
    day: format('[$-F400]dd/mm/yyyy'),
  },
  'a moment before midnight read as the next day': {
    xml: {
      [SHEET]: (s) => s.replace('<v>46037</v>', '<v>46037.9999999999</v>'),
    },
  },
  'a day of 1900 that Excel counts otherwise': {
    xml: { [SHEET]: (s) => s.replace('<v>46037</v>', '<v>1</v>') },
  },
  'a white day': { day: format('[White]yyyy-mm-dd') },
  'a written day under a fixed text': {
    xml: {
      [SHEET]: writtenDay,
      [STYLES]: (s) =>
        s.replace(
          'formatCode="yyyy-mm-dd"',
          'formatCode="&quot;2099-12-31&quot;"',
        ),
    },
  },
  'a number under a column of days': {
    xml: {
      [SHEET]: (s) => {
        const style = /<c r="B2" s="(\d+)"/.exec(s)![1];
        return columns(`<col min="2" max="2" width="12" style="${style}"/>`)(
          s,
        ).replace(/<c r="B2" s="\d+"/, '<c r="B2"');
      },
    },
  },
  'a deep indent': {
    amount: (cell) => {
      cell.alignment = { horizontal: 'left', indent: 50 };
    },
  },
  'content repeated across the cell': {
    amount: (cell) => {
      cell.alignment = { horizontal: 'fill' };
    },
  },
  'a crossed-out cell': {
    amount: (cell) => {
      cell.border = { diagonal: { up: true, down: true, style: 'thick' } };
    },
  },
  'struck out': { amount: font({ strike: true }) },
  'a font of signs by its name': { amount: font({ name: 'MT Extra' }) },
  'a font of signs by its character set': {
    amount: font({ name: 'Company Marks', charset: 2 }),
  },
  'later conditional formatting': {
    xml: { [SHEET]: extension('<x14:conditionalFormattings/>') },
  },
  'a drawing after later input rules': {
    xml: {
      [SHEET]: extension(
        '<x14:dataValidations count="0"/><x14:sparklineGroups/>',
      ),
    },
  },
  'a layer for notes kept under another name': {
    xml: {
      [SHEET]: (s) =>
        s.replace(
          '</worksheet>',
          '<legacyDrawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdNotes"/></worksheet>',
        ),
    },
    add: {
      'xl/worksheets/_rels/sheet1.xml.rels':
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdNotes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/notes_1.xml"/></Relationships>',
      'xl/drawings/notes_1.xml':
        '<xml xmlns:v="urn:schemas-microsoft-com:vml"><v:shape/></xml>',
    },
  },
  'conditional formatting, even a harmless one': {
    sheet: (sheet) =>
      sheet.addConditionalFormatting({
        ref: 'C2',
        rules: [
          {
            type: 'expression',
            formulae: ['TRUE'],
            priority: 1,
            style: { font: { bold: true } },
          },
        ],
      }),
  },
  'a small zoom': {
    sheet: (sheet) => {
      sheet.views = [{ zoomScale: 50 } as ExcelJS.WorksheetView];
    },
  },
  'a hidden column of the table': {
    xml: {
      [SHEET]: columns('<col min="3" max="16384" width="9" hidden="1"/>'),
    },
  },
};
const ACCEPTED: Record<string, Change> = {
  'no change': {},
  "Excel's comma style by number": {
    day: (cell) => {
      cell.value = '2026-01-15';
    },
    amount: format('#,##0.000'),
    xml: { [STYLES]: builtIn(43) },
  },
  "Excel's short month day by number": { xml: { [STYLES]: builtIn(15) } },
  'a day with a language name': { day: format('[$-en-US]d\\-mmm\\-yy;@') },
  'a day with a language number': { day: format('[$-409]d\\-mmm\\-yy;@') },
  'an accounting dash with spaces': {
    amount: (cell) => {
      cell.value = 0;
      cell.numFmt = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* " - "??_);_(@_)';
    },
  },
  'a minus after the number': {
    amount: (cell) => {
      cell.value = -100.25;
      cell.numFmt = '#,##0.00;#,##0.00-';
    },
  },
  'the riyal sign': { amount: format('"\u20c1" #,##0.00') },
  'a negative under a format for numbers and text': {
    amount: negative('0.00;@'),
  },
  'a general negative part with its sign': {
    amount: negative('General;[Red]-General'),
  },
  'a number padded with a fixed space': {
    amount: format('_(*\u00a0#,##0.00_)'),
  },
  'a text with a language tag': { id: format('[$-409]@') },
  'a text after an escaped space': { id: format('\\ @') },
  'a written day': { xml: { [SHEET]: writtenDay } },
  'text padded in its cell': { id: format('_(@_)') },
  'a palette colour': { amount: fill('solid', { indexed: 22 }) },
  "white on Excel's blue accent": {
    amount: (cell) => {
      white(cell);
      fill('solid', { argb: 'FF5B9BD5' })(cell);
    },
  },
  'a light table style': { sheet: table('TableStyleMedium2') },
  'a plain border': {
    amount: (cell) => {
      cell.border = { diagonal: { style: 'thin' }, top: { style: 'thin' } };
    },
  },
  'hidden columns after the table': {
    xml: {
      [SHEET]: columns('<col min="8" max="16384" width="9" hidden="1"/>'),
    },
  },
  'later input rules': {
    xml: { [SHEET]: extension('<x14:dataValidations count="0"/>') },
  },
};
void test('the display guard refuses each look that differs from what is read', async () => {
  for (const [name, change] of Object.entries(REFUSED))
    assert.equal(await guard(change), 'BANK_NATIVE_DISPLAY', name);
});
void test('the display guard takes ordinary looks', async () => {
  for (const [name, change] of Object.entries(ACCEPTED))
    assert.equal(await guard(change), 'accepted', name);
});
void test('the general reader reports hidden or changed content in the same facts', async () => {
  for (const name of [
    'a style named again in a foreign namespace',
    'a currency before a text',
    'a white text with a quoted semicolon',
    'a repeated digit before a number',
    'a pattern over the text',
    'a white day',
    'a fixed text behind quoted semicolons',
    'a theme kept in another part',
    'a deep indent',
  ]) {
    const issues = (await workbook(REFUSED[name])).sheets[0].cellIssues ?? {};
    assert.ok(Object.keys(issues).length, name);
  }
  for (const [name, change] of Object.entries(ACCEPTED))
    assert.deepEqual(
      (await workbook(change)).sheets[0].cellIssues ?? {},
      {},
      name,
    );
});
void test('a declared table takes each kind of value in its own column only', async () => {
  const fields = async (change: Change) =>
    assertNativeFields(
      await workbook(change),
      { money: ['Amount'], dates: ['Date'] },
      () => {
        throw Error('FIELD');
      },
    ).then(
      () => 'accepted',
      (error: Error) => error.message,
    );
  assert.equal(await fields({}), 'accepted');
  assert.equal(
    await fields({ day: (c) => (c.value = '2026-01-15') }),
    'accepted',
  );
  for (const [name, change] of Object.entries({
    'text for an amount': { amount: (c) => (c.value = '100.25') },
    'a rounded amount': { amount: format('0') },
    'a day for an amount': { amount: format('yyyy-mm-dd') },
    'a time of day': {
      xml: { [SHEET]: (s) => s.replace('<v>46037</v>', '<v>46037.5</v>') },
    },
    'a plain number for a day': { day: format('0') },
    'a number for a text': { id: (c) => (c.value = 7) },
    'a text in a day format': { id: format('yyyy-mm-dd') },
    'a formula': {
      id: (c) => (c.value = { formula: '"REC1"', result: 'REC1' }),
    },
  } satisfies Record<string, Change>))
    assert.equal(await fields(change), 'FIELD', name);
});
void test('a workbook with its styles in another place is not read without them', async () => {
  await assert.rejects(
    workbook({
      amount: white,
      xml: { [RELS]: (s) => s.replace('styles.xml', 'styles2.xml') },
    }),
    /XLSX_NATIVE_DISPLAY: styles part/,
  );
});
void test('columns after the table are dropped only when they hold nothing', async () => {
  const width = async (change: Change) =>
    (await workbook(change)).sheets[0].rows[0].length;
  const border = { bottom: { style: 'thin' as const } };
  assert.equal(
    await width({ sheet: (s) => (s.getCell('F1').border = border) }),
    3,
  );
  assert.equal(await width({ sheet: (s) => (s.getCell('F2').value = 'x') }), 6);
  assert.equal(
    await width({
      sheet: (s) => (s.getCell('E1').border = border),
      xml: {
        [SHEET]: (s) =>
          s.replace(
            '</sheetData>',
            '</sheetData><mergeCells count="1"><mergeCell ref="E1:E1"/></mergeCells>',
          ),
      },
    }),
    5,
  );
});
void test('a text format shows the text and nothing else', () => {
  for (const f of ['General', '@', '0.00', '_(@_)', '0;0;0;@', '0.00;* @'])
    assert.equal(transparentTextFormat(f), true, f);
  for (const f of ['0;0;0;', ';;;', '"x"@', '0;0;"no"@', '0;0;0;0;@'])
    assert.equal(transparentTextFormat(f), false, f);
});
void test('a riyal or dinar sign is held to the declared currency', async () => {
  for (const [sign, currency, conflict] of [
    ['\u20c1', 'SAR', false],
    ['\u20c1', 'USD', true],
    ['\ufdfc', 'QAR', false],
    ['\ufdfc', 'KWD', true],
    ['د.ب', 'BHD', false],
    ['د.ب', 'KWD', true],
    ['ر.ق', 'SAR', true],
  ] as const) {
    const sheet = (await workbook({ amount: format(`"${sign}" 0.00`) }))
      .sheets[0];
    assert.equal(
      currencyDisplayConflict(sheet, 2, 2, currency),
      conflict,
      `${sign} ${currency}`,
    );
  }
});
