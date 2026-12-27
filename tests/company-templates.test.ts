import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  readFile,
  readAgain,
  exportWorkbook,
} from '../lib/reconciliation/io.ts';
import { inferMapping, normalizeSource } from '../lib/reconciliation/core.ts';
import { selectImportMapping } from '../lib/reconciliation/import-selection.ts';
import {
  abbreviatedColumn,
  headingAbove,
  mayNameDay,
  namesField,
} from '../lib/reconciliation/header-abbreviations.ts';
import type { AbbreviatedField } from '../lib/reconciliation/header-abbreviations.ts';
import {
  headingMark,
  readMappingTemplate,
  recognisedTemplate,
  sameColumns,
  templateOf,
} from '../lib/reconciliation/mapping-template.ts';
import { headingCurrency } from '../lib/reconciliation/header-labels.ts';
import { inferScopeSuggestions } from '../lib/reconciliation/scope-inference.ts';
import { sheetChoices } from '../lib/reconciliation/sheet-visibility.ts';
import { assertSourceFile } from '../lib/reconciliation/protocol.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { saveSession, restoreSession } from '../lib/reconciliation/session.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type { Mapping, SourceFile } from '../lib/reconciliation/types.ts';

// Everything here is invented: no company, supplier or amount is real.
const lines = Array.from({ length: 6 }, (_, i) => [
  `2026-08-0${i + 1}`,
  `SYN-${4001 + i}`,
  'Invoice',
  0,
  100 + i,
]);
const usual = ['Date', 'Reference', 'Description', 'Debit', 'Credit'];
type Book = InstanceType<typeof ExcelJS.Workbook>;
async function bytes(build: (book: Book) => void): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  build(book);
  const out = new Uint8Array(await book.xlsx.writeBuffer());
  return out.buffer.slice(
    out.byteOffset,
    out.byteOffset + out.byteLength,
  ) as ArrayBuffer;
}
const table = (book: Book, name: string, heading = usual, state?: 'hidden') => {
  const sheet = book.addWorksheet(name, state ? { state } : {});
  sheet.addRow(heading);
  for (const line of lines) sheet.addRow(line);
  return sheet;
};
const wide = (book: Book, name: string, columns: number, state?: 'hidden') =>
  book
    .addWorksheet(name, state ? { state } : {})
    .addRow(Array.from({ length: columns }, (_, i) => `n${i}`));
const tall = (book: Book, name: string, rows: number, state?: 'hidden') => {
  const sheet = book.addWorksheet(name, state ? { state } : {});
  sheet.getCell(1, 1).value = 'n';
  sheet.getCell(rows, 1).value = 'n';
};
const aside = (data: ArrayBuffer): Promise<SourceFile> =>
  readFile('company.xlsx', data, undefined, false, undefined, 4096, true);
/** The same, where the file must open. */
const opens = async (data: ArrayBuffer): Promise<SourceFile> => {
  let file: SourceFile | undefined;
  await assert.doesNotReject(async () => {
    file = await aside(data);
  });
  return file!;
};

void test('a side sheet past the size of one sheet leaves the rest of the file readable', async () => {
  for (const [limit, add] of [
    ['columns', (b: Book) => wide(b, 'Side', 101, 'hidden')],
    ['rows', (b: Book) => tall(b, 'Side', 20031, 'hidden')],
    [
      'cells',
      (b: Book) => {
        tall(b, 'Side', 20000, 'hidden');
        b.getWorksheet('Side')!.getCell(1, 90).value = 'n';
      },
    ],
  ] as const) {
    const data = await bytes((b) => {
      add(b);
      table(b, 'Ledger');
    });
    const file = await aside(data);
    assertSourceFile(file);
    assert.deepEqual(file.sheets[0].unread, { limit, hidden: true });
    assert.deepEqual(file.sheets[0].rows, []);
    assert.equal(file.sheets[1].rows.length, 7);
    const { mapping, kind } = selectImportMapping(file, 'ledger');
    assert.equal(kind, 'unique-table', limit);
    assert.equal(mapping.sheet, 1);
    assert.deepEqual(sheetChoices(file.sheets, 'hidden'), [['1', 'Ledger']]);
    // Every other reader keeps refusing the file.
    await assert.rejects(readFile('company.xlsx', data), /حد|مليون/, limit);
  }
});

// Spaces only: a reader that opened this part would find no worksheet in it.
const packed = 33 * 1024 * 1024;
const swell = async (data: ArrayBuffer, ...paths: string[]) => {
  const zip = await JSZip.loadAsync(data);
  for (const path of paths) zip.file(path, ' '.repeat(packed));
  return (await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 1 },
  })) as ArrayBuffer;
};

void test('a side sheet past the size of the whole file is never unpacked, and the rest is read', async () => {
  const data = await bytes((b) => {
    b.addWorksheet('Hold').addRow(['n']);
    table(b, 'Ledger');
    b.addWorksheet('Archive').addRow(['n']);
  });
  const one = await swell(data, 'xl/worksheets/sheet1.xml');
  const file = await opens(one);
  assertSourceFile(file);
  assert.deepEqual(file.sheets[0].unread, { limit: 'size', hidden: false });
  assert.equal(file.sheets[1].rows.length, 7);
  // No more than it must: the small sheet after it is read.
  assert.equal(file.sheets[2].unread, undefined);
  const { kind, notice } = selectImportMapping(file, 'ledger');
  assert.equal(kind, 'choose-sheet');
  assert.match(notice, /Hold/);
  const two = await opens(
    await swell(data, 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet3.xml'),
  );
  assert.deepEqual(
    two.sheets.map((sheet) => sheet.unread?.limit),
    ['size', undefined, 'size'],
  );
  // Every other reader keeps refusing the file.
  await assert.rejects(readFile('company.xlsx', one), /32 MB/);
  // What the sheets share cannot be left out.
  await assert.rejects(aside(await swell(data, 'xl/styles.xml')), /32 MB/);
  // The size a file states for a sheet is not trusted where it is unpacked.
  const lying = one.slice(0);
  const view = new DataView(lying);
  for (let i = 0; i < lying.byteLength - 4; i++)
    if (
      view.getUint32(i, true) === 0x02014b50 &&
      view.getUint32(i + 24, true) === packed
    )
      view.setUint32(i + 24, 1000, true);
  await assert.rejects(aside(lying));
});

void test('rows that hold nothing do not make a short table large', async () => {
  const drawn = async (tail: string, after = '') => {
    const zip = await JSZip.loadAsync(await bytes((b) => table(b, 'Ledger')));
    const path = 'xl/worksheets/sheet1.xml';
    const xml = await zip.file(path)!.async('string');
    zip.file(path, xml.replace('</sheetData>', `${tail}</sheetData>${after}`));
    return (await zip.generateAsync({ type: 'arraybuffer' })) as ArrayBuffer;
  };
  for (const tail of [
    '<row r="1048576"/>',
    '<row r="1048576"><c r="C1048576" s="0"/></row>',
    Array.from(
      { length: 300 },
      (_, i) =>
        `<row r="${30000 + i}" ht="15"><c r="A${30000 + i}" s="0"/></row>`,
    ).join(''),
  ]) {
    const file = await opens(await drawn(tail));
    assert.equal(file.sheets[0].unread, undefined);
    assert.equal(file.sheets[0].rows.length, 7);
  }
  // One value, one formula, one text or one merge down there, and it is large.
  for (const cell of [
    '<c r="C40000"><v>5</v></c>',
    '<c r="C40000"><f>1+1</f></c>',
    '<c r="C40000" t="inlineStr"><is><t>n</t></is></c>',
  ])
    await assert.rejects(
      drawn(`<row r="40000">${cell}</row><row r="1048576"/>`).then(aside),
      /أكبر من الحد/,
    );
  // A filter drawn over whole columns holds nothing either.
  const filtered = await opens(
    await drawn('<row r="1048576"/>', '<autoFilter ref="A1:E1048576"/>'),
  );
  assert.equal(filtered.sheets[0].rows.length, 7);
  await assert.rejects(
    drawn(
      '<row r="1048576"/>',
      '<mergeCells count="1"><mergeCell ref="A1048575:C1048576"/></mergeCells>',
    ).then(aside),
    /أكبر من الحد/,
  );
});

void test('at the limit itself a sheet is read, and beyond it is not', async () => {
  const at = await aside(
    await bytes((b) => {
      wide(b, 'Wide', 100);
      tall(b, 'Tall', 20030);
      table(b, 'Ledger');
    }),
  );
  assert.equal(
    at.sheets.some((sheet) => sheet.unread),
    false,
  );
  assert.equal(selectImportMapping(at, 'ledger').mapping.sheet, 2);
});

void test('a sheet in view that was not read may be the statement, so the person chooses', async () => {
  const file = await aside(
    await bytes((b) => {
      tall(b, 'All movements', 20031);
      table(b, 'Sample');
    }),
  );
  const { mapping, kind, notice } = selectImportMapping(file, 'ledger');
  assert.equal(kind, 'choose-sheet');
  assert.equal(mapping.sheet, -1);
  assert.match(notice, /All movements/);
});

void test('a file with nothing left to read is refused and names the sheet', async () => {
  await assert.rejects(
    aside(await bytes((b) => tall(b, 'Only', 20031))),
    /ورقة Only أكبر من الحد/,
  );
  await assert.rejects(
    aside(
      await bytes((b) => {
        wide(b, 'Broad', 120);
        b.addWorksheet('Empty');
      }),
    ),
    /ورقة Broad أكبر من الحد/,
  );
});

void test('only size sets a sheet aside: damage in one still refuses the file', async () => {
  const data = await bytes((b) => {
    table(b, 'Ledger');
    wide(b, 'Side', 3, 'hidden');
  });
  for (const [from, to] of [
    ['r="B1"', 'r="A1"'],
    ['<row r="1"', '<row r="0"'],
    ['<row r="1"', '<row r="x"'],
  ]) {
    const zip = await JSZip.loadAsync(data);
    const xml = await zip.file('xl/worksheets/sheet2.xml')!.async('string');
    assert.ok(xml.includes(from));
    zip.file('xl/worksheets/sheet2.xml', xml.replace(from, to));
    await assert.rejects(
      aside(await zip.generateAsync({ type: 'arraybuffer' })),
      to,
    );
  }
});

void test('an unread sheet that claims rows, or no known limit, is not a source', async () => {
  const file = await aside(
    await bytes((b) => {
      wide(b, 'Side', 101, 'hidden');
      table(b, 'Ledger');
    }),
  );
  for (const change of [
    { rows: [['x']] },
    { unread: { limit: 'none', hidden: true } },
    { unread: { limit: 'rows' } },
    { unread: true },
  ])
    assert.throws(() =>
      assertSourceFile({
        ...file,
        sheets: [{ ...file.sheets[0], ...change }, file.sheets[1]],
      }),
    );
});

const scope = {
  ...demoScope,
  currency: 'SAR',
  cutoff: '2026-08-31',
  confirmed: true,
  coverageConfirmed: true,
};
async function pair(ledger: ArrayBuffer): Promise<[SourceFile, SourceFile]> {
  const csv = [
    'Date,Reference,Description,Amount',
    ...lines.map((l) => [l[0], l[1], l[2], l[4]].join(',')),
  ].join('\n');
  return [
    await readFile(
      'supplier.csv',
      new TextEncoder().encode(csv).buffer as ArrayBuffer,
    ),
    await aside(ledger),
  ];
}
void test('the comparison, the session and the workpaper keep the unread sheet on record', async () => {
  const files = await pair(
    await bytes((b) => {
      wide(b, 'Lookup', 130, 'hidden');
      table(b, 'Ledger');
    }),
  );
  const mappings: [Mapping, Mapping] = [
    selectImportMapping(files[0], 'supplier').mapping,
    { ...selectImportMapping(files[1], 'ledger').mapping, multiplier: -1 },
  ];
  const state = { files, mappings, scope, decisions: [], rejected: [] };
  const { result } = reconcileSupplierStatement(state);
  assert.equal(result.matches.length, 6);
  const review = { checked: false, name: '', notes: '' };
  let saved!: Awaited<ReturnType<typeof saveSession>>;
  // Saving reads the session back, so the unread sheet has to be accepted there.
  await assert.doesNotReject(async () => {
    saved = await saveSession({ ...state, events: [], review });
  });
  const restored = await restoreSession(saved);
  assert.equal(restored.result.matches.length, 6);
  assert.deepEqual(restored.files[1].sheets[0].unread, {
    limit: 'columns',
    hidden: true,
  });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await exportWorkbook(result, files, review));
  const cells: string[] = [];
  book.eachSheet((sheet) =>
    sheet.eachRow((row) => row.eachCell((cell) => cells.push(cell.text))),
  );
  assert.ok(cells.includes('Ledger sheet not read (too large)'));
  assert.ok(cells.includes('Lookup'));
  assert.equal(
    (await readAgain(files[1], files[1].original!)).sheets[0].unread?.limit,
    'columns',
  );
});

const fields: AbbreviatedField[] = [
  'date',
  'reference',
  'description',
  'amount',
  'debit',
  'credit',
  'currencyColumn',
];
void test('an abbreviation never names a column an independent reader would leave open', () => {
  // 75 heading rows and their answers, written by another model that had not
  // seen the code (the first 45) or was asked to break its rules (the last 30).
  const rows = JSON.parse(
    readFileSync(
      new URL('./fixtures/company-headings.json', import.meta.url),
      'utf8',
    ),
  ) as [string[], string[]][];
  assert.equal(rows.length, 75);
  // Where the project decided otherwise than that reader, and why.
  const decided = (field: string, row: string[], picked: string) =>
    // A due date beside it does not put the document's own date in doubt.
    (field === 'date' &&
      row.some((name) => /due|maturity|استحقاق/i.test(name))) ||
    // "له" and "عليه" together are the two sides; which one raises the balance
    // is still asked of the accountant.
    (['debit', 'credit'].includes(field) &&
      row.includes('له') &&
      row.includes('عليه')) ||
    // The side beside the amount is read with it: see the next test.
    (field === 'amount' && (row.includes('Dr/Cr') || row.includes('الاتجاه'))) ||
    // No day in the row: it is never taken for a table.
    (picked === 'القيمة' && row.includes('الوقت'));
  let found = 0;
  for (const [row, roles] of rows)
    for (const field of fields) {
      const at = abbreviatedColumn(row, field);
      if (at < 0) continue;
      const role = field === 'currencyColumn' ? 'currency' : field;
      if (roles[at] === role) found++;
      else
        assert.ok(
          decided(field, row, row[at]),
          `${field} -> ${row[at]}: ${row.join(' | ')}`,
        );
    }
  assert.equal(found, 265);
});

void test('a side written after what was paid or billed names the column', () => {
  const row = [
    'Posting Dt',
    'Ref Code',
    'Narrative',
    'Paid/Dr',
    'Billed (Cr)',
    'Ccy',
    'Bal',
  ];
  assert.deepEqual(
    fields.map((field) => abbreviatedColumn(row, field)),
    fields.map(
      (field) =>
        ({
          date: 0,
          reference: 1,
          description: 2,
          debit: 3,
          credit: 4,
          currencyColumn: 5,
        })[field as string] ?? -1,
    ),
  );
  // Without a side it only says that it was paid.
  for (const field of ['debit', 'credit'] as const)
    assert.equal(abbreviatedColumn(['Date', 'Paid', 'Billed'], field), -1);
  assert.equal(
    abbreviatedColumn(['Txn Date', 'Memo', 'Signed Amt'], 'amount'),
    2,
  );
  assert.equal(
    abbreviatedColumn(['Date', 'Supplier Doc #', 'Amt'], 'reference'),
    1,
  );
  // One word of the two may be short, not both.
  assert.ok(namesField('reference', 'رقم الفاتورة / Doc'));
  assert.ok(!namesField('reference', 'المستند / Doc'));
  assert.ok(!namesField('reference', 'رقم الفاتورة / Order'));
});

void test('columns that could hold the same thing under another word are left open', () => {
  // Written by another model with this code in front of it, to make it pick wrongly.
  const traps = JSON.parse(
    readFileSync(
      new URL('./fixtures/company-heading-traps.json', import.meta.url),
      'utf8',
    ),
  ) as {
    headings: [string[], AbbreviatedField, string][];
    headingRows: [string[][], number, number][];
  };
  assert.equal(traps.headings.length, 25);
  for (const [row, field, wrong] of traps.headings)
    assert.equal(
      abbreviatedColumn(row, field),
      -1,
      `${field} -> ${wrong}: ${row.join(' | ')}`,
    );
  // Names over two lines: the lower one is the row that names each column.
  const found = traps.headingRows.map(([rows]) => headingAbove(rows));
  assert.deepEqual(found, [2, 2, 2, 0, 0, -1, -1, 1]);
  // A side, a party's number and a row counter are no rivals.
  for (const side of [
    'Dr/Cr',
    'DR / CR',
    'Dr./Cr.',
    'D/C',
    'Debit/Credit',
    'مدين/دائن',
  ])
    assert.equal(abbreviatedColumn(['Trx Dt', 'Amt', side], 'amount'), 1, side);
  assert.equal(
    abbreviatedColumn(['#', 'Vendor No', 'Inv No', 'Amt'], 'reference'),
    2,
  );
  assert.equal(
    abbreviatedColumn(['رقم المورد', 'مرجع', 'مبلغ'], 'reference'),
    1,
  );
});

void test('the quick look at a row never passes over one that names a day', () => {
  const rows = JSON.parse(
    readFileSync(
      new URL('./fixtures/company-headings.json', import.meta.url),
      'utf8',
    ),
  ) as [string[], string[]][];
  const days = [
    'DT',
    'Dt.',
    'D.T.',
    'TxnDt',
    'Trx_Dt',
    'GL Dt',
    'ت. الحركة',
    'يوم الحركة',
    '\u200fتاريخ\u200f',
    'تـاريخ',
    'التـــــاريـخ',
    'يـــوم الحركة',
    'ﺗﺎﺭﻳﺦ',
    'ＤＡＴＥ',
  ];
  let named = 0;
  for (const row of [
    ...rows.map(([labels]) => labels),
    ...days.map((day) => [day, 'Amount', 'x']),
  ])
    if (abbreviatedColumn(row, 'date') >= 0) {
      named++;
      assert.ok(mayNameDay(row), row.join(' | '));
    }
  assert.ok(named >= 45, `${named} rows name a day`);
  assert.equal(mayNameDay(['2026-08-01', 'SYN-1', 'Invoice', '100.50']), false);
});

void test('an abbreviated amount takes the side stated beside it', async () => {
  const file = await aside(
    await bytes((b) => {
      const sheet = b.addWorksheet('Vendor');
      sheet.addRow(['Trx Dt', 'Ref No', 'Narr', 'Amt', 'Dr/Cr']);
      sheet.addRow(['2026-08-01', 'SYN-1', 'Invoice', 500, 'CR']);
      sheet.addRow(['2026-08-02', 'SYN-2', 'Payment', 300, 'DR']);
    }),
  );
  const { mapping } = selectImportMapping(file, 'ledger');
  assert.equal(mapping.amount, 3);
  const read = normalizeSource(file, mapping, scope, 'ledger');
  assert.deepEqual(read.errors, []);
  const [invoice, payment] = read.transactions.map((t) => t.amount);
  assert.deepEqual([Math.abs(invoice), Math.abs(payment)], [50000, 30000]);
  assert.ok(invoice * payment < 0, 'the two sides have opposite signs');
});

async function own(heading: string[], change?: (rows: unknown[][]) => void) {
  const rows: unknown[][] = [['Synthetic Co'], [], heading, ...lines];
  change?.(rows);
  return aside(
    await bytes((b) => {
      const sheet = b.addWorksheet('Vendor');
      for (const row of rows) sheet.addRow(row);
      b.addWorksheet('Notes').addRow(['Prepared by finance']);
    }),
  );
}
void test("a company's own headings are read, and a line called Invoice is not the heading", async () => {
  for (const heading of [
    ['Trx Dt', 'Inv Ref No', 'Narrative', 'DR Amt', 'CR Amt'],
    ['TxnDt', 'DocNo', 'Descr', 'DrAmt', 'CrAmt'],
    ['تاريخ الترحيل', 'مرجع', 'السرد', 'المبلغ المدين', 'المبلغ الدائن'],
  ]) {
    const { mapping, kind } = selectImportMapping(await own(heading), 'ledger');
    assert.equal(kind, 'unique-table', heading[0]);
    assert.deepEqual(
      [
        mapping.header,
        mapping.date,
        mapping.reference,
        mapping.description,
        mapping.mode,
        mapping.debit,
        mapping.credit,
      ],
      [2, 0, 1, 2, 'split', 3, 4],
      heading[0],
    );
  }
  const unknown = await own([
    'Tag',
    'Belegnr',
    'Buchungstext',
    'Soll',
    'Haben',
  ]);
  const { mapping, kind } = selectImportMapping(unknown, 'ledger');
  assert.equal(kind, 'choose-sheet');
  assert.equal(mapping.sheet, -1);
  // The row offered for the headings is still theirs, not a line of the table.
  assert.equal(inferMapping(unknown, 0).header, 2);
});

void test('two tables under two sets of own headings are left to the person', async () => {
  const file = await own(
    ['Trx Dt', 'Inv No', 'Narr', 'DR Amt', 'CR Amt'],
    (rows) => {
      rows.push(
        ['Pst Dt', 'Narr', 'DR Amt', 'CR Amt'],
        ['2026-08-09', 'Other', 5, 0],
      );
    },
  );
  assert.equal(selectImportMapping(file, 'ledger').kind, 'choose-sheet');
});

void test('a weak name does not win over the clearer column beside it', async () => {
  const pick = async (heading: string[], line: unknown[]) =>
    selectImportMapping(
      await own(heading, (rows) => {
        rows.splice(3, rows.length, line, line);
      }),
      'ledger',
    ).mapping;
  // "Net" beside a debit and a credit is not the movement.
  const net = await pick(
    ['Trx Dt', 'Ref', 'Debit', 'CR Amt', 'Net'],
    ['2026-08-01', 'SYN-1', 0, 5, 9],
  );
  assert.deepEqual(
    [net.mode, net.amount, net.debit, net.credit],
    ['split', -1, 2, 3],
  );
  const half = await pick(
    ['Date', 'Ref', 'Debit', 'Haben', 'Net'],
    ['2026-08-01', 'SYN-1', 0, 5, 9],
  );
  assert.equal(half.amount, -1);
  const two = await pick(
    ['Date', 'Ref', 'Trx Amt', 'Value'],
    ['2026-08-01', 'SYN-1', 5, 9],
  );
  assert.equal(two.amount, -1);
  const spelled = await pick(
    ['Date', 'Ref', 'Trx Amt', 'Value'],
    ['2026-08-01', 'SYN-1', 'SAR 5.00', 9],
  );
  assert.equal(spelled.amount, -1);
  const day = await pick(
    ['Trx Dt', 'Value Date', 'Ref', 'Amount'],
    ['2026-08-01', '2026-08-03', 'SYN-1', 5],
  );
  assert.equal(day.date, 0, "the day of the entry, not the bank's");
  const text = await pick(
    ['Date', 'Ref', 'Descr', 'Remarks', 'Amount'],
    ['2026-08-01', 'SYN-1', 'Invoice', 'x', 5],
  );
  assert.equal(text.description, 2);
  // The same beside a name nobody here knows: its values are enough to ask.
  const foreign = await pick(
    ['Date', 'Ref', 'Betrag', 'Net'],
    ['2026-08-01', 'SYN-1', 5, 9],
  );
  assert.equal(foreign.amount, -1);
  const tag = await pick(
    ['Tag', 'Value Date', 'Ref', 'Amount'],
    ['2026-08-01', '2026-08-03', 'SYN-1', 5],
  );
  assert.equal(tag.date, -1);
  // A balance, a quantity, a due date or words beside them raise no doubt.
  const calm = await pick(
    ['Value Date', 'Due Date', 'Ref', 'As of', 'Qty', 'Net', 'Balance'],
    ['2026-08-01', '2026-08-30', 'SYN-1', '2026-08-01', 3, 5, 5],
  );
  assert.deepEqual([calm.date, calm.amount], [0, 5]);
  const local = await pick(
    ['التاريخ', 'المرجع', 'القيمة', 'المعادل المحلي'],
    ['2026-08-01', 'SYN-1', 5, 19],
  );
  assert.equal(local.amount, 2);
  // Document numbers made of digits are not a rival figure.
  const digits = await pick(
    ['Date', 'Invoice', 'Cheque', 'Net'],
    ['2026-08-01', 40111, 7001, 5],
  );
  assert.equal(digits.amount, 3);
  // Without a total beside it, the amount and its tax are read as before.
  const taxed = await pick(
    ['Date', 'Ref', 'Amount', 'Tax'],
    ['2026-08-01', 'SYN-1', 5, 1],
  );
  assert.equal(taxed.amount, 2);
  // Alone, each of them is still read.
  const alone = await pick(
    ['Value Date', 'Ref', 'Remarks', 'Net'],
    ['2026-08-01', 'SYN-1', 'Invoice', 5],
  );
  assert.deepEqual([alone.date, alone.description, alone.amount], [0, 2, 3]);
});

void test('in a ledger the supplier document number is preferred, in any spelling', async () => {
  for (const name of [
    'Supplier Inv No.',
    'Vendor Inv',
    'Vendor Bill #',
    'Bill No',
    'رقم فاتورة المورد',
  ]) {
    const file = await own(
      ['Date', 'Vch No.', name, 'Debit', 'Credit'],
      (rows) => {
        rows.splice(
          3,
          rows.length,
          ...lines.map((l) => [l[0], 'V-1', l[1], 0, l[4]]),
        );
      },
    );
    assert.equal(
      selectImportMapping(file, 'ledger').mapping.reference,
      2,
      name,
    );
  }
});

void test('a currency written after a name is understood, and stated', async () => {
  for (const [label, name, code] of [
    ['Amount KWD', 'Amount', 'KWD'],
    ['Amount_AED', 'Amount', 'AED'],
    ['debit_sar', 'debit', 'SAR'],
    ['Balance(AED)', 'Balance', 'AED'],
    ['المبلغ (ر.س)', 'المبلغ', 'SAR'],
    ['مدين د.ك', 'مدين', 'KWD'],
    ['دائن (ج.م)', 'دائن', 'EGP'],
    ['المبلغ (د.إ.)', 'المبلغ', 'AED'],
    ['مبلغ د.أ', 'مبلغ', 'JOD'],
  ])
    assert.deepEqual(headingCurrency(label), { name, code }, label);
  // "ريال" and "دينار" name several currencies; the others name none.
  for (const label of [
    'المبلغ (ريال)',
    'مبلغ دينار',
    'Amount Due',
    'Total Net',
    'KWD',
    'Amount (Net)',
    'SAR/USD',
    'Amount (constructor)',
  ])
    assert.equal(headingCurrency(label), undefined, label);

  const read = async (heading: string[]) => {
    const file = await own(heading, (rows) => {
      rows.splice(3, rows.length, ...lines);
    });
    const { mapping } = selectImportMapping(file, 'ledger');
    const stated =
      mapping.mode === 'split' || mapping.amount >= 0
        ? inferScopeSuggestions(
            [null, file],
            [mapping, mapping],
          ).fields.currency.evidence.map((e) => e.value)
        : [];
    return [
      mapping.mode,
      mapping.amount,
      mapping.debit,
      mapping.credit,
      ...new Set(stated),
    ];
  };
  assert.deepEqual(
    await read([
      'التاريخ',
      'رقم الفاتورة',
      'البيان',
      'مدين (د.ك)',
      'دائن (د.ك)',
    ]),
    ['split', -1, 3, 4, 'KWD'],
  );
  assert.deepEqual(
    await read(['Doc_Date', 'Inv_Ref', 'Narration', 'Branch', 'Amount_KWD']),
    ['signed', 4, -1, -1, 'KWD'],
  );
  assert.deepEqual(
    await read([
      'posting_date',
      'bill_no',
      'outstanding',
      'debit_sar',
      'credit_sar',
    ]),
    ['split', -1, 3, 4, 'SAR'],
  );
  assert.deepEqual(
    await read(['Date', 'Ref', 'Site', 'Amount (SAR) / المبلغ (USD)', 'Fee']),
    ['signed', -1, -1, -1],
  );
  // Two currencies: the accountant says which one is reconciled.
  assert.deepEqual(
    await read(['Date', 'Ref', 'Site', 'Amount EUR', 'Amount USD']),
    ['signed', -1, -1, -1],
  );
  assert.deepEqual(
    await read(['Date', 'Ref', 'Site', 'Debit SAR', 'Credit USD']),
    ['signed', -1, -1, -1],
  );
});

void test('"له" and "منه" name a side only as a pair', () => {
  assert.equal(
    abbreviatedColumn(['التاريخ', 'منه', 'له', 'الرصيد'], 'debit'),
    1,
  );
  assert.equal(
    abbreviatedColumn(['التاريخ', 'منه', 'له', 'الرصيد'], 'credit'),
    2,
  );
  assert.equal(abbreviatedColumn(['التاريخ', 'له', 'الرصيد'], 'credit'), -1);
  assert.equal(abbreviatedColumn(['التاريخ', 'منه', 'الرصيد'], 'debit'), -1);
});

void test('what remains, and a net beside a discount, are not taken as the movement', async () => {
  for (const heading of [
    ['التاريخ', 'رقم المستند', 'المطالبات', 'المدفوعات', 'المتبقي'],
    ['Date', 'Reference', 'Charges', 'Payments', 'Outstanding'],
    ['التاريخ', 'رقم المستند', 'قيمة الفاتورة', 'قيمة الخصم', 'الصافي'],
    ['التاريخ', 'رقم المستند', 'البيان', 'قيمة الخصم', 'الصافي'],
    ['Date', 'Order No', 'Amount', 'Tax', 'Total'],
    ['التاريخ', 'رقم السند', 'المبلغ', 'الضريبة 15%', 'الإجمالي'],
  ])
    assert.equal(
      selectImportMapping(
        await own(heading, (rows) => {
          rows.splice(
            3,
            rows.length,
            ...lines.map((l) => [l[0], l[1], 100, 40, 60]),
          );
        }),
        'ledger',
      ).mapping.amount,
      -1,
      heading.join(' | '),
    );
  // An open-items report has no payments column of its own: what is open counts.
  const open = await own(
    ['Date', 'Reference', 'Invoice Amount', 'Paid', 'Outstanding'],
    (rows) => {
      rows.splice(
        3,
        rows.length,
        ...lines.map((l) => [l[0], l[1], 100, 40, 60]),
      );
    },
  );
  assert.equal(selectImportMapping(open, 'ledger').mapping.amount, 4);
});

const german = ['Tag', 'Belegnr', 'Buchungstext', 'Soll', 'Haben'];
const chosen = (sheet: number, header: number): Mapping => ({
  ...selectImportMapping(
    {
      name: 'x.csv',
      sheets: [{ name: 'CSV', rows: [['a']], formulaRows: [], hiddenRows: [] }],
    } as unknown as SourceFile,
    'ledger',
  ).mapping,
  sheet,
  header,
  mode: 'split',
  date: 0,
  reference: 1,
  description: 2,
  amount: -1,
  debit: 3,
  credit: 4,
});
void test('saved columns are offered only for exactly the same heading row', async () => {
  const first = await own(german);
  const kept = templateOf(first, chosen(0, 2))!;
  const stored = JSON.stringify(kept);
  assert.doesNotMatch(
    stored,
    /Tag|Belegnr|Soll|Haben|SYN|Synthetic|company/,
    'no words are kept',
  );
  const template = readMappingTemplate(stored);
  assert.deepEqual(template, kept);
  assert.ok(sameColumns(recognisedTemplate(first, template)!, chosen(0, 2)));
  // The same report with two more lines above it and a repeated heading.
  const moved = await own(german, (rows) => {
    rows.unshift(['Period', '2026-09'], []);
    rows.push(german, lines[0]);
  });
  const found = recognisedTemplate(moved, template)!;
  assert.deepEqual(
    [found.sheet, found.header, found.debit, found.credit],
    [0, 4, 3, 4],
  );
  assert.equal(
    found.multiplier,
    undefined,
    'a direction is never carried over',
  );
  for (const other of [
    ['Tag', 'Belegnr', 'Buchungstext', 'Haben', 'Soll'],
    ['Tag', 'Belegnr', 'Kostenstelle', 'Buchungstext', 'Soll', 'Haben'],
    ['Tag', 'Belegnr', 'Buchungstext', 'Soll', 'Saldo'],
    ['Tag', 'Buchungstext', 'Soll', 'Haben'],
  ])
    assert.equal(
      recognisedTemplate(await own(other), template),
      null,
      other.join(' | '),
    );
});

void test('saved columns are not offered where two sheets, or only a hidden one, have the heading', async () => {
  const template = templateOf(await own(german), chosen(0, 2));
  const twice = await aside(
    await bytes((b) => {
      table(b, 'January', german);
      table(b, 'February', german);
    }),
  );
  assert.equal(recognisedTemplate(twice, template), null);
  const hidden = await aside(
    await bytes((b) => {
      b.addWorksheet('Cover').addRow(['x']);
      table(b, 'Old', german, 'hidden');
    }),
  );
  assert.equal(recognisedTemplate(hidden, template), null);
});

void test('a template saved before the mark is kept, and a false mark is dropped', () => {
  const columns = {
    sheet: 0,
    header: 0,
    date: 0,
    reference: 1,
    description: 2,
    amount: 3,
    debit: -1,
    credit: -1,
    currencyColumn: -1,
    mode: 'signed',
  };
  const old = { format: 'tarasuf-column-template', version: 2, columns };
  assert.deepEqual(readMappingTemplate(JSON.stringify(old)), old);
  assert.deepEqual(
    readMappingTemplate(JSON.stringify({ ...old, heading: 'Date | Amount' })),
    old,
  );
  assert.equal(headingMark(['Date', 'Amount', '']), undefined);
  assert.notEqual(
    headingMark(['', 'Date', 'Ref', 'Amount']),
    headingMark(['Date', 'Ref', 'Amount']),
  );
  assert.equal(
    headingMark(['Date', 'Ref', ' Amount ', '']),
    headingMark(['Date', 'Ref', 'Amount']),
  );
  assert.notEqual(
    headingMark(['Date', 'Ref', 'Amount']),
    headingMark(['Ref', 'Date', 'Amount']),
  );
});
