import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { adjustmentFixture } from '../audit/bank-adjustment/fixtures.ts';
import { balanceFixture } from '../audit/bank-balance/fixtures.ts';
import {
  intercompanyFixture,
  intercompanyTruth,
} from '../audit/intercompany/fixtures.ts';
import {
  gatewayFixture,
  gatewayTruth,
} from '../audit/payment-gateway/fixtures.ts';
import {
  financialFixture,
  financialTruth,
} from '../audit/tb-financial/fixtures.ts';
import {
  dayFormat,
  numberShownRounded,
} from '../lib/reconciliation/amount-display.ts';
import { replayBankAdjustments } from '../lib/reconciliation/bank-adjustment-io.ts';
import { replayBankBalances } from '../lib/reconciliation/bank-balance-io.ts';
import {
  bankDemo,
  bankDemoReadings,
  bankDemoScope,
} from '../lib/reconciliation/bank-demo.ts';
import { replayBank } from '../lib/reconciliation/bank-io.ts';
import { replayIntercompany } from '../lib/reconciliation/intercompany-io.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import { replayGateway } from '../lib/reconciliation/payment-gateway-io.ts';
import { replayFinancialPosition } from '../lib/reconciliation/tb-financial-io.ts';
import type { SourceFile } from '../lib/reconciliation/types.ts';
import { wdFixture } from './bank-wd-fixtures.ts';

// The bank family, intercompany, the payment gateway and the financial position
// read Excel originals through one display guard. It once took a single look
// (Calibri 11 on white, 0.00) and refused how accountants save files. An
// ordinary look must give what the CSV gives; a cell that Excel hides or shows
// as another value must still be refused.
type Case = {
  name: string;
  files: SourceFile[];
  /** Everything the type concludes, without the files' names and hashes. */
  run: (files: SourceFile[]) => Promise<unknown>;
};
const errors = (inventory: { error?: string | null; errors?: string[] }[]) =>
  inventory.flatMap((i) => i.errors ?? (i.error ? [i.error] : []));
async function cases(): Promise<Case[]> {
  const bank = await Promise.all(bankDemo().map((f) => readFile(f.name, f.buffer))),
    { input: movements } = await wdFixture('01-bank-wd-cash-canonical'),
    balance = await balanceFixture(),
    adjustment = await adjustmentFixture(),
    intercompany = await intercompanyFixture(intercompanyTruth.cases[0].name),
    gateway = await gatewayFixture(gatewayTruth.cases[0].name),
    financial = await financialFixture(financialTruth.cases[0].name);
  const bankResult = async (input: Parameters<typeof replayBank>[0]) => {
    const { result } = await replayBank(input);
    return [
      result.status,
      errors(result.inventory),
      result.records.map((r) => [r.row, r.signed, r.movementDate, r.reference]),
    ];
  };
  return [
    {
      name: 'bank movements',
      files: bank,
      run: (files) =>
        bankResult({
          files: files as [SourceFile, SourceFile],
          readings: bankDemoReadings,
          scope: bankDemoScope,
          events: [],
        }),
    },
    {
      name: 'bank withdrawals and deposits',
      files: movements.files,
      run: (files) =>
        bankResult({ ...movements, files: files as [SourceFile, SourceFile] }),
    },
    {
      name: 'bank balances',
      files: balance.files,
      run: async (files) => {
        const { result } = await replayBankBalances({
          ...balance,
          files: files as [SourceFile, SourceFile],
        });
        return [
          result.status,
          errors(result.inventory),
          result.records.map((r) => [r.row, r.kind, r.asOf, r.amount]),
        ];
      },
    },
    {
      name: 'bank adjustments',
      files: adjustment.files,
      run: async (files) => {
        const { result } = await replayBankAdjustments({
          ...adjustment,
          files: files as [SourceFile, SourceFile],
        });
        return [
          result.status,
          errors(result.inventory),
          result.items.map((r) => [r.row, r.amount]),
        ];
      },
    },
    {
      name: 'intercompany',
      files: intercompany.files,
      run: async (files) => {
        const { result } = await replayIntercompany({
          ...intercompany,
          files: files as typeof intercompany.files,
        });
        return [result.status, errors(result.inventory), result.totals];
      },
    },
    {
      name: 'payment gateway',
      files: gateway.files,
      run: async (files) => {
        const { result } = await replayGateway({
          ...gateway,
          files: files as typeof gateway.files,
        });
        return [
          result.status,
          errors(result.inventory),
          result.totals,
          result.residuals,
        ];
      },
    },
    {
      name: 'financial position',
      files: financial.files,
      run: async (files) => {
        const { result } = await replayFinancialPosition({
          ...financial,
          files: files as typeof financial.files,
        });
        return [
          result.status,
          errors(result.inventory),
          result.lines.map((l) => [l.lineId, l.calculated]),
        ];
      },
    },
  ];
}
const MONEY =
  /amount|^debit$|^credit$|withdrawal|deposit|^gross sales$|^refunds$|^fees$|^net$/i;
const DATE = /date$|^period (start|end)$|^as of$|^valid (from|to)$/i;
type Look = {
  money?: string;
  /** Keep dates as native Excel days in this format. */
  date?: string;
  each?: (cell: ExcelJS.Cell, header: boolean) => void;
  sheet?: (sheet: ExcelJS.Worksheet, book: ExcelJS.Workbook) => void;
  xml?: (zip: JSZip) => Promise<void>;
};
/** The same table in Excel. Money goes in as numbers, the rest as text. */
async function excel(file: SourceFile, look: Look) {
  const rows = file.sheets[0].rows,
    head = rows[0],
    book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet('Sheet1');
  for (const [i, row] of rows.entries())
    for (const [j, text] of row.entries()) {
      const cell = sheet.getCell(i + 1, j + 1);
      look.each?.(cell, !i);
      if (text === '') continue;
      if (i && MONEY.test(head[j].trim()) && /^[+-]?\d+(\.\d+)?$/.test(text)) {
        cell.value = Number(text);
        cell.numFmt = look.money ?? '0.00';
      } else if (i && look.date && DATE.test(head[j].trim())) {
        cell.value = new Date(`${text}T00:00:00Z`);
        cell.numFmt = look.date;
      } else cell.value = text;
    }
  look.sheet?.(sheet, book);
  let bytes: Uint8Array = new Uint8Array(await book.xlsx.writeBuffer());
  if (look.xml) {
    const zip = await JSZip.loadAsync(bytes);
    await look.xml(zip);
    bytes = await zip.generateAsync({ type: 'uint8array' });
  }
  return readFile(
    file.name.replace(/\.csv$/i, '.xlsx'),
    Uint8Array.from(bytes).buffer,
  );
}
const part =
  (path: string, change: (xml: string) => string) => async (zip: JSZip) => {
    const xml = await zip.file(path)!.async('string'),
      changed = change(xml);
    assert.notEqual(changed, xml, path);
    zip.file(path, changed);
  };
const SHEET = 'xl/worksheets/sheet1.xml';
const thin = { style: 'thin' as const };
const ORDINARY: Record<string, Look> = {
  'two decimals': {},
  'no number format': { money: 'General' },
  thousands: { money: '#,##0.00' },
  accounting: {
    money: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',
  },
  'declared currency': { money: '#,##0.00" SAR"' },
  'Arabic riyal tag': { money: '[$ر.س.\u200f-401] #,##0.00' },
  'native days': { date: 'yyyy-mm-dd' },
  'native days, day first': { date: 'dd/mm/yyyy;@' },
  'the font new Excel uses': {
    each: (cell) => {
      cell.font = {
        name: 'Aptos Narrow',
        size: 12,
        color: { theme: 1 },
        family: 2,
        scheme: 'minor',
      };
    },
  },
  'a styled table with a dark header, borders and text cells': {
    each: (cell, header) => {
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
      cell.alignment = { horizontal: 'center', wrapText: true };
      if (!header) {
        cell.numFmt = '@';
        return;
      }
      cell.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1F4E78' },
      };
    },
    sheet: (sheet) => {
      sheet.views = [{ state: 'frozen', ySplit: 1, zoomScale: 80 }];
      sheet.autoFilter = 'A1:B1';
      sheet.getColumn(1).width = 7;
      sheet.getRow(2).height = 12.75;
    },
  },
  'no style part': {
    money: 'General',
    xml: async (zip) => {
      zip.remove('xl/styles.xml');
      await part('xl/_rels/workbook.xml.rels', (s) =>
        s.replace(/<Relationship [^>]*styles\.xml"[^>]*\/>/, ''),
      )(zip);
      await part('[Content_Types].xml', (s) =>
        s.replace(/<Override [^>]*styles\.xml"[^>]*\/>/, ''),
      )(zip);
      const sheet = await zip.file(SHEET)!.async('string');
      zip.file(SHEET, sheet.replace(/ (?:s|style)="\d+"/g, ''));
    },
  },
  'a header colour that runs past the table': {
    sheet: (sheet) => {
      for (let c = sheet.columnCount + 3; c > sheet.columnCount; c--)
        sheet.getCell(1, c).border = { bottom: thin };
    },
  },
  'text written in place': {
    xml: async (zip) => {
      const strings = await zip.file('xl/sharedStrings.xml')!.async('string'),
        texts = [...strings.matchAll(/<si><t[^>]*>(.*?)<\/t><\/si>/gs)];
      await part(SHEET, (s) =>
        s.replace(
          / t="s"><v>(\d+)<\/v>/g,
          (_, i: string) => ` t="str"><v>${texts[Number(i)][1]}</v>`,
        ),
      )(zip);
    },
  },
  'an empty layer for notes': {
    xml: async (zip) => {
      zip.file(
        'xl/drawings/vmlDrawing1.vml',
        '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout></xml>',
      );
      await part(SHEET, (s) =>
        s.replace(
          '</worksheet>',
          '<legacyDrawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdNotes"/></worksheet>',
        ),
      )(zip);
      zip.file(
        'xl/worksheets/_rels/sheet1.xml.rels',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdNotes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/></Relationships>',
      );
    },
  },
  "the marks Excel's own writer adds": {
    xml: async (zip) => {
      await part(SHEET, (s) =>
        s.replace(
          '<worksheet ',
          '<worksheet xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xr:uid="{00000000-0001-0000-0000-000000000000}" ',
        ),
      )(zip);
      await part('xl/workbook.xml', (s) =>
        s.replace(
          '<sheets>',
          '<xr:revisionPtr xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xmlns:xr6="http://schemas.microsoft.com/office/spreadsheetml/2016/revision6" revIDLastSave="0" documentId="8_{00000000-0000-0000-0000-000000000000}" xr6:coauthVersionLast="47" xr6:coauthVersionMax="47"/><sheets>',
        ),
      )(zip);
      await part('xl/styles.xml', (s) =>
        s.replace(
          '</styleSheet>',
          '<extLst><ext uri="{EB79DEF2-80B8-43e5-95BD-54CBDDF9020C}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:slicerStyles defaultSlicerStyle="SlicerStyleLight1"/></ext></extLst></styleSheet>',
        ),
      )(zip);
    },
  },
};
/** The first amount of the file, which every refusal changes alone. */
function amountCell(sheet: ExcelJS.Worksheet) {
  for (let r = 2; r <= sheet.rowCount; r++)
    for (let c = 1; c <= sheet.columnCount; c++)
      if (typeof sheet.getCell(r, c).value === 'number')
        return sheet.getCell(r, c);
  return assert.fail('no amount in this file');
}
const amount = (edit: (cell: ExcelJS.Cell) => void): Look => ({
  sheet: (sheet) => edit(amountCell(sheet)),
});
const MISLEADING: Record<string, Look> = {
  'another currency': amount((c) => (c.numFmt = '#,##0.00" USD"')),
  'a dollar sign': amount((c) => (c.numFmt = '$#,##0.00')),
  percent: amount((c) => (c.numFmt = '0.00%')),
  'scaled to thousands': amount((c) => (c.numFmt = '#,##0.00,')),
  'fixed text over the number': amount((c) => (c.numFmt = '"0.00"')),
  'a day format on an amount': amount((c) => (c.numFmt = 'yyyy-mm-dd')),
  rounded: amount((c) => {
    c.value = Number(c.value) + 0.25;
    c.numFmt = '#,##0';
  }),
  'white text': amount((c) => (c.font = { color: { argb: 'FFFFFFFF' } })),
  'a white number format': amount((c) => (c.numFmt = '[White]0.00')),
  'black on black': amount(
    (c) =>
      (c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF000000' },
      }),
  ),
  'struck out': amount((c) => (c.font = { strike: true })),
  'a one-point font': amount((c) => (c.font = { size: 1 })),
  'a font of signs': amount((c) => (c.font = { name: 'Wingdings' })),
  'content repeated across the cell': amount(
    (c) => (c.alignment = { horizontal: 'fill' }),
  ),
  'a formula': amount(
    (c) => (c.value = { formula: '1+1', result: Number(c.value) }),
  ),
  'a comment over the cell': amount((c) => (c.note = 'Reversed')),
  'conditional formatting': {
    sheet: (sheet) =>
      sheet.addConditionalFormatting({
        ref: 'A1:Z99',
        rules: [
          {
            type: 'expression',
            formulae: ['TRUE'],
            priority: 1,
            style: { font: { color: { argb: 'FFFFFFFF' } } },
          },
        ],
      }),
  },
  'a hidden row': { sheet: (sheet) => (sheet.getRow(2).hidden = true) },
  'a hidden column': { sheet: (sheet) => (sheet.getColumn(1).hidden = true) },
  'a sliver of a column': { sheet: (sheet) => (sheet.getColumn(1).width = 1) },
  'a hidden sheet': {
    sheet: (_, book) => (book.addWorksheet('Other').state = 'hidden'),
  },
  'a custom table style': {
    xml: part('xl/styles.xml', (s) =>
      s.replace(
        /<tableStyles[^>]*\/>|(?=<\/styleSheet>)/,
        '<tableStyles count="1"><tableStyle name="Plain" pivot="0" count="0"/></tableStyles>',
      ),
    ),
  },
};
const all = await cases();
const files = (c: Case, look: Look) =>
  Promise.all(c.files.map((f) => excel(f, look)));
for (const c of all) {
  void test(`${c.name}: an ordinary Excel look gives what the CSV gives`, async () => {
    const expected = await c.run(c.files);
    assert.deepEqual((expected as unknown[])[1], []);
    for (const [name, look] of Object.entries(ORDINARY))
      // A refusal is thrown; it must count as a difference, not end the test.
      assert.deepEqual(
        await files(c, look)
          .then(c.run)
          .catch((error) => String(error)),
        expected,
        name,
      );
  });
  void test(`${c.name}: an amount that Excel hides or shows otherwise is refused`, async () => {
    const plain = await files(c, {}),
      side = plain.findIndex((f) =>
        Object.keys(f.sheets[0].numericCells ?? {}).length,
      );
    assert.ok(side >= 0);
    for (const [name, look] of Object.entries(MISLEADING)) {
      let refused = false;
      try {
        const changed = [...plain];
        changed[side] = await excel(c.files[side], look);
        refused = ((await c.run(changed)) as unknown[][])[1].length > 0;
      } catch (error) {
        assert.match(
          String(error),
          /NATIVE_DISPLAY|_SOURCE|_COLUMNS|_READING/,
          name,
        );
        refused = true;
      }
      assert.ok(refused, name);
    }
  });
}
void test('a day format shows one Gregorian day and nothing else', () => {
  for (const format of [
    'mm-dd-yy',
    'yyyy-mm-dd',
    'dd/mm/yyyy;@',
    'yyyy\\-mm\\-dd;@',
    '[$-409]d\\-mmm\\-yyyy;@',
    'dd"/"mm"/"yyyy',
  ])
    assert.equal(dayFormat(format), true, format);
  for (const format of [
    'General',
    '0.00',
    'dd/mm',
    'mm/yyyy',
    'yyyy-mm-dd hh:mm',
    'yyyy-mm-dd hh',
    'dd/mm/yyyy;"x"',
    '"01/01/2026"',
    '[$-1170000]dd/mm/yyyy',
    'B2dd/mm/yyyy',
    'd/m/yyyy d',
    'dd/mmmmm/yyyy',
  ])
    assert.equal(dayFormat(format), false, format);
});
void test('a number is shown rounded when its format prints fewer decimals than it has', () => {
  for (const [format, value, rounded] of [
    ['0.00', 100.45, false],
    ['0', 100, false],
    ['0', 100.45, true],
    ['0.0', 100.45, true],
    ['General', 100.456, false],
    ['0.00;(0)', -100.45, true],
    ['0.00;(0)', 100.45, false],
    ['0.00', 8620.08, false],
    ['0.00" 0.000"', 1.234, true],
  ] as const)
    assert.equal(numberShownRounded(format, value), rounded, format);
});
