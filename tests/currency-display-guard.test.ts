import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  compare,
  inferMapping,
  normalizeSource,
} from '../lib/reconciliation/core.ts';
import { currencyDisplayConflict } from '../lib/reconciliation/scope-labels.ts';
import { extractStatementMetadata } from '../lib/reconciliation/statement-metadata.ts';
import { reconcileAr } from '../lib/reconciliation/ar.ts';
import { suggestArScopeReading } from '../lib/reconciliation/ar-scope-details.ts';
import {
  arDemo,
  arDemoReadings,
  arDemoScope,
} from '../lib/reconciliation/ar-demo.ts';
import {
  arScopeDemo,
  arScopeDemoScope,
} from '../lib/reconciliation/ar-scope-demo.ts';
import { reconcileAllocation } from '../lib/reconciliation/allocation.ts';
import {
  allocationDemo,
  allocationDemoReadings,
  allocationDemoScope,
} from '../lib/reconciliation/allocation-demo.ts';
import { reconcileGlTb } from '../lib/reconciliation/gl-tb.ts';
import {
  glDemoReadings,
  glDemoScope,
  glTbDemo,
  glVerticalDemoReadings,
} from '../lib/reconciliation/gl-tb-demo.ts';
import { reconcileBank } from '../lib/reconciliation/bank.ts';
import {
  bankDemo,
  bankDemoReadings,
  bankDemoScope,
} from '../lib/reconciliation/bank-demo.ts';
import { reconcileBankBalances } from '../lib/reconciliation/bank-balance.ts';
import { reconcileBankAdjustments } from '../lib/reconciliation/bank-adjustment.ts';
import {
  CashbookReadError,
  readBankCashbookTable,
  readMappedBankCashbook,
} from '../lib/reconciliation/bank-statement-match.ts';
import { chooseCashbookColumns } from '../lib/reconciliation/bank-cashbook-map.ts';
import {
  BankStatementReadError,
  readBankStatementTable,
} from '../lib/reconciliation/bank-statement-native.ts';
import {
  PG_BATCHES_HEADERS,
  PG_BATCHES_ROLES,
  PG_BATCHES_VERSION,
  reviewGatewayBatches,
} from '../lib/reconciliation/payment-gateway-batches.ts';
import { readArFile } from '../lib/reconciliation/ar-source.ts';
import { groupClearing } from '../lib/reconciliation/clearing-groups.ts';
import { reconcileClearing } from '../lib/reconciliation/clearing.ts';
import {
  clearingDemo,
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';
import type { SourceFile } from '../lib/reconciliation/types.ts';
import { adjustmentFixture } from '../audit/bank-adjustment/fixtures.ts';
import { balanceFixture } from '../audit/bank-balance/fixtures.ts';
import { csvBytes, withdrawalDeposit } from './helpers/bank-wd-fixtures.ts';

const MONEY =
  /^(?:.*amount|.*debit|.*credit|withdrawal|deposit|receipts|payments|balance|gross sales|refunds|fees|net)$/i;
const csv = (name: string, text: string) =>
  readFile(name, new TextEncoder().encode(text).buffer);
/** The same table saved by Excel: only the amount cells become numbers, all
 * with one number format. `only` limits the format to one amount cell. */
async function native(
  file: SourceFile,
  format: string,
  only?: number,
  reader: Case['reader'] = readFile,
) {
  const book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet('Data'),
    rows = file.sheets[0].rows,
    header = rows.findIndex((r) => r.some((v) => MONEY.test(v.trim())));
  assert.ok(header >= 0, 'the fixture must have an amount column');
  let cells = 0;
  for (const [i, row] of rows.entries())
    for (const [j, text] of row.entries()) {
      if (text === '') continue;
      const cell = sheet.getCell(i + 1, j + 1);
      if (
        i > header &&
        MONEY.test((rows[header][j] ?? '').trim()) &&
        /^-?\d+(?:\.\d+)?$/.test(text)
      ) {
        cell.value = Number(text);
        cell.numFmt = only === undefined || only === cells ? format : '0.00';
        cells++;
      } else cell.value = text;
    }
  assert.ok(cells, 'the fixture must have amount cells');
  return { file: await reader(
    file.name.replace(/\.csv$/i, '.xlsx'),
    Uint8Array.from(new Uint8Array(await book.xlsx.writeBuffer())).buffer,
  ), cells };
}

type Outcome = { errors: (string | undefined)[]; values: unknown };
type Case = {
  name: string;
  code: string;
  files: () => Promise<SourceFile[]>;
  run: (files: SourceFile[]) => Outcome;
  /** The type's own file reader, where it has one. */
  reader?: (name: string, original: ArrayBuffer) => Promise<SourceFile>;
};
const errorsOf = (inventory: { kind: string; error?: string }[]) =>
  inventory.filter((i) => i.kind === 'error').map((i) => i.error);
const read = (list: { name: string; buffer: ArrayBuffer }[]) =>
  Promise.all(list.map((f) => readFile(f.name, f.buffer)));
const cashbookOutcome = (entries: () => { amount: number }[]): Outcome => {
  try {
    return { errors: [], values: entries().map((e) => e.amount) };
  } catch (error) {
    assert.ok(error instanceof CashbookReadError, String(error));
    return { errors: [error.code], values: [] };
  }
};
const CASHBOOK =
  'Date,Voucher,Description,Reference,Receipts,Payments\n2026-07-01,RV-1,Receipt,FT1,100.50,\n2026-07-02,PV-2,Payment,FT2,,40.00\n';
const STATEMENT =
  'Date,Value Date,Description,Reference,Withdrawal,Deposit,Balance\n,,Opening balance,,,,100.00\n2026-07-01,2026-07-01,Transfer,FT1,,50.50,150.50\n2026-07-02,2026-07-02,Payment,FT2,40.00,,110.50\n,,Closing balance,,,,110.50\n';
const SPLIT =
  'Posting ID,Clearing Reference,Date,Debit,Credit,Account,Currency\nP001,C001,2026-09-01,1000.00,0.00,2150,SAR\nP002,C001,2026-09-02,0.00,1000.00,2150,SAR\n';
const BATCHES = [
  [['S-1', 'B-1', 'sale', '2026-07-03', '10.00', 'Order 1', 'MID-1', 'SAR']],
  [['F-1', 'B-1', '0.20', 'Card fee', 'MID-1', 'SAR']],
  [['B-1', '2026-07-05', '10.00', '0.00', '0.20', '9.80', 'MID-1', 'SAR']],
  [['P-1', 'B-1', '9.80', 'MID-1', 'SAR']],
  [['K-1', 'P-1', '2026-07-06', '9.80', 'BANK-1', 'SAR']],
];
const statementOutcome = (file: SourceFile): Outcome => {
  try {
    const { lines } = readBankStatementTable(file, 'SAR');
    return {
      errors: [],
      values: lines.map((l) =>
        l.kind === 'movement' ? [l.withdrawal, l.deposit, l.balance] : [l.balance],
      ),
    };
  } catch (error) {
    assert.ok(error instanceof BankStatementReadError, String(error));
    return { errors: [error.code], values: [] };
  }
};
const bankInput = {
  readings: bankDemoReadings,
  scope: bankDemoScope,
  events: [],
};
const balances = await balanceFixture();
const adjustments = await adjustmentFixture();
const withdrawals = await withdrawalDeposit({
  files: (await read(bankDemo())) as never,
  ...structuredClone(bankInput),
} as never);
const cases: Case[] = [
  {
    name: 'customers',
    code: 'AR_ROW_SCOPE',
    files: () => read(arDemo()),
    run: (files) => {
      const r = reconcileAr({
        files: files as never,
        readings: arDemoReadings,
        scope: arDemoScope,
        events: [],
      });
      return { errors: errorsOf(r.inventory), values: r.rows.map((x) => x.amount) };
    },
  },
  {
    name: 'customers with printed scope',
    code: 'AR_ROW_SCOPE',
    reader: (name, original) =>
      readArFile(name, original, {
        family: 'ar-scope-details-1',
        sheet: 0,
      } as never),
    // The demo carries one row with a value outside its columns on purpose.
    files: async () =>
      Promise.all(
        (await read(arScopeDemo())).map((f) =>
          readFile(
            f.name,
            csvBytes(f.sheets[0].rows.filter((r) => r.length < 10)),
          ),
        ),
      ),
    run: (files) => {
      const r = reconcileAr({
        files: files as never,
        readings: files.map((f, side) => ({
          ...suggestArScopeReading(f, side as 0 | 1, 0),
          confirmed: true,
        })) as never,
        scope: { ...arScopeDemoScope, confirmed: true },
        events: [],
      });
      return { errors: errorsOf(r.inventory), values: r.rows.map((x) => x.amount) };
    },
  },
  {
    name: 'allocation',
    code: 'ALLOCATION_ROW_SCOPE',
    files: () => read(allocationDemo()),
    run: (files) => {
      const r = reconcileAllocation({
        files: files as never,
        readings: allocationDemoReadings as never,
        scope: allocationDemoScope,
        events: [],
      });
      return {
        errors: errorsOf(r.inventory),
        values: [r.items.map((x) => [x.original, x.available]), r.proofs.map((x) => x.amount)],
      };
    },
  },
  ...([false, true] as const).map((vertical) => ({
    name: vertical ? 'vertical trial balance' : 'ledger and trial balance',
    code: 'GL_TB_ROW_SCOPE',
    files: () => read(glTbDemo(vertical)),
    run: (files: SourceFile[]) => {
      const r = reconcileGlTb({
        files: files as never,
        readings: vertical ? glVerticalDemoReadings : glDemoReadings,
        scope: glDemoScope,
      });
      return { errors: errorsOf(r.inventory), values: r.rows.map((x) => x.amounts) };
    },
  })),
  {
    name: 'bank movements',
    code: 'BANK_ROW_SCOPE',
    files: () => read(bankDemo()),
    run: (files) => {
      const r = reconcileBank({ files, ...bankInput } as never);
      return { errors: errorsOf(r.inventory), values: r.records.map((x) => x.amount) };
    },
  },
  {
    name: 'bank withdrawals and deposits',
    code: 'BANK_ROW_SCOPE',
    files: async () => withdrawals.files,
    run: (files) => {
      const r = reconcileBank({ ...withdrawals, files, events: [] } as never);
      return { errors: errorsOf(r.inventory), values: r.records.map((x) => x.amount) };
    },
  },
  {
    name: 'bank balances',
    code: 'BALANCE_ROW_SCOPE',
    files: async () => balances.files,
    run: (files) => {
      const r = reconcileBankBalances({ ...balances, files } as never);
      return { errors: errorsOf(r.inventory), values: r.records.map((x) => x.amount) };
    },
  },
  {
    name: 'bank adjustments',
    code: 'ADJUSTMENT_SCOPE',
    files: async () => adjustments.files,
    run: (files) => {
      const r = reconcileBankAdjustments({ ...adjustments, files } as never);
      return {
        errors: errorsOf(r.inventory),
        values: [r.items, r.proofs].map((l) => l.map((x) => x.amount)),
      };
    },
  },
  {
    name: 'cashbook',
    code: 'CURRENCY',
    files: async () => [await csv('cashbook.csv', CASHBOOK)],
    run: ([file]) => cashbookOutcome(() => readBankCashbookTable(file, 'SAR')),
  },
  {
    name: 'mapped cashbook',
    code: 'CURRENCY',
    files: async () => [await csv('cashbook.csv', CASHBOOK)],
    run: ([file]) => {
      const chosen = chooseCashbookColumns(file, {
        header: 1,
        columns: {
          date: 1,
          voucher: 2,
          description: 3,
          reference: 4,
          receipts: 5,
          payments: 6,
        },
      });
      assert.ok('columns' in chosen);
      return cashbookOutcome(() =>
        readMappedBankCashbook(file, 'SAR', chosen.columns),
      );
    },
  },
  {
    name: 'bank statement table',
    code: 'CURRENCY',
    files: async () => [await csv('statement.csv', STATEMENT)],
    run: ([file]) => statementOutcome(file),
  },
  {
    name: 'gateway batches',
    code: 'ROW_SCOPE',
    files: () =>
      Promise.all(
        BATCHES.map((rows, side) =>
          readFile(
            `${PG_BATCHES_ROLES[side]}.csv`,
            csvBytes([[...PG_BATCHES_HEADERS[side]], ...rows]),
          ),
        ),
      ),
    run: (files) => {
      const r = reviewGatewayBatches({
        files,
        readings: PG_BATCHES_ROLES.map((role) => ({
          sheet: 0,
          role,
          family: PG_BATCHES_VERSION,
          confirmed: true,
        })),
        scope: {
          entity: 'Synthetic Merchant',
          gateway: 'Synthetic Gateway',
          merchantAccount: 'MID-1',
          bankAccount: 'BANK-1',
          currency: 'SAR',
          start: '2026-07-01',
          end: '2026-07-31',
          asOf: '2026-07-31',
          confirmed: true,
        },
      } as never);
      return {
        errors: r.errors.map((x) => x.code),
        values: Object.values(r.records).flatMap((list) =>
          (list as { amount?: number; net?: number }[]).map(
            (x) => x.amount ?? x.net,
          ),
        ),
      };
    },
  },
  ...(['clearing groups', 'clearing'] as const).map((kind) => ({
    name: `${kind} in debit and credit columns`,
    code: kind === 'clearing' ? 'CLEARING_ROW_SCOPE' : 'ROW_SCOPE',
    files: async () => [await csv('clearing.csv', SPLIT)],
    run: ([file]: SourceFile[]) => {
      const input = {
        file,
        reading: {
          ...clearingDemoReading,
          mode: 'split' as const,
          amount: -1,
          debit: 3,
          credit: 4,
          account: 5,
          currency: 6,
          description: -1,
        },
        scope: { ...clearingDemoScope, confirmed: true },
      };
      if (kind === 'clearing') {
        const r = reconcileClearing({ ...input, events: [] });
        return {
          errors: errorsOf(r.inventory),
          values: r.rows.map((x) => x.amount),
        };
      }
      const r = groupClearing(input);
      return {
        errors: r.faulty.map((x) => x.code),
        values: r.movements.map((x) => x.amount),
      };
    },
  })),
  {
    name: 'clearing groups',
    code: 'ROW_SCOPE',
    files: async () => [await csv('clearing.csv', clearingDemo)],
    run: ([file]) => {
      const r = groupClearing({
        file,
        reading: clearingDemoReading,
        scope: { ...clearingDemoScope, confirmed: true },
      });
      return { errors: r.faulty.map((x) => x.code), values: r.movements.map((x) => x.amount) };
    },
  },
  {
    name: 'clearing',
    code: 'CLEARING_ROW_SCOPE',
    files: async () => [await csv('clearing.csv', clearingDemo)],
    run: ([file]) => {
      const r = reconcileClearing({
        file,
        reading: clearingDemoReading,
        scope: { ...clearingDemoScope, confirmed: true },
        events: [],
      });
      return { errors: errorsOf(r.inventory), values: r.rows.map((x) => x.amount) };
    },
  },
];
const FOREIGN = ['0.00" USD"', '[$USD-409]0.00', '$#,##0.00', '[$€-2] #,##0.00'];
const saved = (c: Case, source: SourceFile[], format: string) =>
  Promise.all(
    source.map(async (f) => (await native(f, format, undefined, c.reader)).file),
  );
for (const c of cases) {
  void test(`${c.name}: Excel amounts in the declared currency read as the CSV does`, async () => {
    const source = await c.files(),
      expected = c.run(source);
    assert.deepEqual(expected.errors, []);
    for (const format of ['0.00', '#,##0.00', '0.00" SAR"', '[$ر.س-401] #,##0.00'])
      assert.deepEqual(c.run(await saved(c, source, format)), expected, format);
  });
  void test(`${c.name}: an amount shown in another currency is refused`, async () => {
    const source = await c.files();
    for (const format of FOREIGN) {
      const r = c.run(await saved(c, source, format));
      assert.ok(r.errors.length, format);
      assert.deepEqual([...new Set(r.errors)], [c.code], format);
      assert.deepEqual((r.values as unknown[]).flat(3), [], format);
    }
    // Each amount cell alone, among correct ones, holds its own row: no money
    // column is left out. Rows that rest on it may be held for their reason.
    const own = await saved(c, source, '0.00');
    for (const [i, file] of source.entries())
      for (let only = 0, cells = 1; only < cells; only++) {
        const one = await native(file, FOREIGN[0], only, c.reader);
        cells = one.cells;
        assert.equal(
          c
            .run(own.map((f, k) => (k === i ? one.file : f)))
            .errors.filter((code) => code === c.code).length,
          1,
          `${file.name} amount cell ${only + 1}`,
        );
      }
  });
}

void test('a currency sign counts as the currency it can stand for, and padding shows nothing', () => {
  const conflict = (
    format: string,
    currency: string,
    effective = format,
    value = 1,
  ) =>
    currencyDisplayConflict(
      {
        name: 'Data',
        rows: [['1']],
        formulaRows: [],
        hiddenRows: [],
        numericCells: { '1:1': { value, format } },
        numericDisplayFormats: { '1:1': [effective] },
      },
      1,
      0,
      currency,
    );
  for (const [format, own, other] of [
    ['$#,##0.00', 'USD', 'SAR'],
    ['\\$0.00', 'USD', 'AED'],
    ['_-[$$-409]* #,##0.00_-', 'CAD', 'SAR'],
    ['#,##0.00 [$€-1]', 'EUR', 'USD'],
    ['£0.00', 'EGP', 'SAR'],
    ['[$¥-411]0', 'JPY', 'SAR'],
    ['[$د.إ.\u200f-3801] 0.00', 'AED', 'SAR'],
    ['0.000" د.ك"', 'KWD', 'SAR'],
    ['[$ر.س.\u200f-401] 0.00', 'SAR', 'USD'],
    ['[$KWD] 0.000', 'KWD', 'BHD'],
    ['0.00" sar"', 'SAR', 'USD'],
    ['*$#,##0.00', 'USD', 'SAR'],
    ['$0.00', 'UYU', 'SAR'],
  ]) {
    assert.equal(conflict(format, own), false, `${format} ${own}`);
    assert.equal(conflict(format, other), true, `${format} ${other}`);
  }
  for (const format of ['General', '0.00', '0.00_$', '[Red]0.00', '[$-409]0.00', '0.00" Net"', '[>=100]0.00', '0.00;0.00;"NIL";@', '0.00;0.00" USD"'])
    assert.equal(conflict(format, 'SAR'), false, format);
  // What Excel applies decides, not a format the cell only stores.
  assert.equal(conflict('0.00', 'SAR', '0.00" USD"'), true);
  assert.equal(conflict('0.00" USD"', 'SAR', '0.00'), false);
  assert.equal(conflict('[>=100]0.00;0.00" USD"', 'SAR'), true);
  assert.equal(conflict('0.00;0.00" USD"', 'SAR', undefined, -1), true);
  assert.equal(conflict('0.00;0.00;0.00" USD"', 'SAR', undefined, 0), true);
});

void test('supplier amounts and printed balances shown in another currency are refused', async () => {
  const scope = {
    supplier: '',
    entity: '',
    account: '',
    currency: 'SAR',
    decimals: 2,
    dateWindow: 2,
    cutoff: '2026-08-31',
    coverageConfirmed: false,
    confirmed: true,
  };
  const book = async (amount: string, balance: string) => {
    const workbook = new ExcelJS.Workbook(),
      sheet = workbook.addWorksheet('AP');
    sheet.addRows([
      ['Date', 'Reference', 'Amount (SAR)', 'Running balance'],
      ['Opening balance', null, null, 100],
      ['2026-08-01', 'INV-1', 20, 120],
      ['Closing balance', null, null, 120],
    ]);
    sheet.getCell('C3').numFmt = amount;
    for (const cell of ['D2', 'D3', 'D4']) sheet.getCell(cell).numFmt = balance;
    return readFile(
      'ap.xlsx',
      Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer())).buffer,
    );
  };
  const own = await book('0.00" SAR"', '0.00" SAR"'),
    map = inferMapping(own),
    balance = (file: SourceFile) => extractStatementMetadata(file, map, scope);
  assert.equal(balance(own).openingBalance, 10000);
  assert.equal(balance(own).closingBalance, 12000);
  for (const format of FOREIGN) {
    const wrongAmount = normalizeSource(await book(format, '0.00'), map, scope, 'supplier');
    assert.equal(wrongAmount.transactions.length, 0, format);
    const ledger = normalizeSource(
      await csv('gl.csv', 'Date,Reference,Amount\n2026-08-01,INV-1,20'),
      map,
      scope,
      'ledger',
    );
    assert.throws(() => compare(wrongAmount, ledger, scope), /عملة/, format);
    const wrongBalance = balance(await book('0.00', format));
    assert.equal(wrongBalance.openingBalance, null, format);
    assert.equal(wrongBalance.closingBalance, null, format);
    assert.ok(
      wrongBalance.warnings.some((w) => w.startsWith('BALANCE_CURRENCY_MISMATCH')),
      format,
    );
  }
});

/** One customer amount cell changed in Excel, in both customer readings. */
async function customerCell(value: ExcelJS.CellValue, format: string, column: number) {
  const outcomes: Outcome[] = [];
  for (const c of cases.slice(0, 2)) {
    const source = await c.files();
    const files = await Promise.all(
      source.map(async (f) => {
        const book = new ExcelJS.Workbook(),
          sheet = book.addWorksheet('Data'),
          rows = f.sheets[0].rows,
          header = rows.findIndex((r) => r.some((v) => MONEY.test(v.trim())));
        for (const [i, row] of rows.entries())
          for (const [j, text] of row.entries())
            if (text !== '') sheet.getCell(i + 1, j + 1).value = text;
        const amount = rows[header].findIndex((v) => /signed amount/i.test(v)),
          cell = sheet.getCell(header + 2, amount + 1 + column);
        cell.value = value;
        cell.numFmt = format;
        return (c.reader ?? readFile)(
          f.name.replace('.csv', '.xlsx'),
          Uint8Array.from(new Uint8Array(await book.xlsx.writeBuffer())).buffer,
        );
      }),
    );
    outcomes.push(c.run(files));
  }
  return outcomes;
}
void test('a customer amount that Excel shows rounded, or as a date or percent, is refused', async () => {
  for (const [value, format] of [
    [100.45, '0.00'],
    [100, '#,##0'],
    [100.45, 'General'],
  ] as const)
    for (const r of await customerCell(value, format, 0)) {
      assert.deepEqual(r.errors, [], `${value} ${format}`);
      assert.equal((r.values as number[])[0], Math.round(value * 100));
    }
  for (const [value, format] of [
    [100.45, '0'],
    [100.45, '#,##0.0'],
    [1, '0%'],
    [new Date('2026-10-02T00:00:00Z'), 'yyyy-mm-dd'],
  ] as const)
    for (const r of await customerCell(value, format, 0))
      assert.equal(r.errors.length, 2, `${String(value)} ${format}`);
  // The document number before the amount is still an identifier.
  for (const r of await customerCell(1234, '0.00', -2))
    assert.equal(r.errors.length, 2);
});

void test('a bank statement table rests on no cell or row that Excel hides, computes or rewrites', async () => {
  const table = async (edit: (sheet: ExcelJS.Worksheet) => void) => {
    const book = new ExcelJS.Workbook(),
      sheet = book.addWorksheet('Statement');
    sheet.addRows([
      ['Date', 'Value Date', 'Description', 'Reference', 'Withdrawal', 'Deposit', 'Balance'],
      [null, null, 'Opening balance', null, null, null, 100],
      ['2026-07-01', '2026-07-01', 'Transfer', 'FT1', null, 50.5, 150.5],
      [null, null, 'Closing balance', null, null, null, 150.5],
    ]);
    edit(sheet);
    return statementOutcome(
      await readFile(
        'statement.xlsx',
        Uint8Array.from(new Uint8Array(await book.xlsx.writeBuffer())).buffer,
      ),
    );
  };
  // A typed number holds its value, not the decimals it is shown with.
  assert.deepEqual(await table(() => {}), {
    errors: [],
    values: [[10000], [0, 5050, 15050], [15050]],
  });
  for (const [name, edit] of [
    ['hidden row', (s) => (s.getRow(3).hidden = true)],
    ['hidden column', (s) => (s.getColumn(6).hidden = true)],
    ['white amount', (s) => (s.getCell('F3').font = { color: { argb: 'FFFFFFFF' } })],
    ['formula', (s) => (s.getCell('F3').value = { formula: '50+0.5', result: 50.5 })],
    ['percent', (s) => (s.getCell('F3').numFmt = '0.00%')],
    ['rewritten reference', (s) => {
      s.getCell('D3').value = 17;
      s.getCell('D3').numFmt = '0.00';
    }],
  ] as [string, (s: ExcelJS.Worksheet) => void][])
    assert.deepEqual((await table(edit)).errors, ['CELL'], name);
});

void test('a hidden cashbook row is refused, not read in silence', async () => {
  for (const c of cases.filter((x) => /cashbook/.test(x.name))) {
    const [file] = await saved(c, await c.files(), '0.00');
    assert.deepEqual(c.run([file]).errors, []);
    file.sheets[0].hiddenRows = [3];
    assert.deepEqual(c.run([file]).errors, ['SHEET'], c.name);
  }
});

void test('supplier debit and credit columns and a computed balance keep the declared currency', async () => {
  const scope = {
    supplier: '',
    entity: '',
    account: '',
    currency: 'SAR',
    decimals: 2,
    dateWindow: 2,
    cutoff: '2026-08-31',
    coverageConfirmed: false,
    confirmed: true,
  };
  const book = async (formats: Record<string, string>) => {
    const workbook = new ExcelJS.Workbook(),
      sheet = workbook.addWorksheet('AP');
    sheet.addRows([
      ['Date', 'Reference', 'Debit', 'Credit', 'Running balance'],
      ['Opening balance', null, null, null, 100],
      ['2026-08-01', 'INV-1', null, 20, 120],
      ['2026-08-02', 'PAY-1', 5, null, 115],
      ['Closing balance', null, null, null, null],
    ]);
    sheet.getCell('E5').value = { formula: 'E2+D3-C4', result: 115 };
    for (const cell of ['E2', 'D3', 'E3', 'C4', 'E4', 'E5'])
      sheet.getCell(cell).numFmt = formats[cell] ?? '0.00';
    return readFile(
      'ap.xlsx',
      Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer())).buffer,
    );
  };
  const own = await book({}),
    map = inferMapping(own);
  assert.equal(map.mode, 'split');
  assert.equal(normalizeSource(own, map, scope, 'supplier').transactions.length, 2);
  assert.equal(extractStatementMetadata(own, map, scope).closingBalance, 11500);
  for (const [cell, row] of [['D3', 3], ['C4', 4]] as const) {
    const r = normalizeSource(await book({ [cell]: '0.00" USD"' }), map, scope, 'supplier');
    // Row 0 is the hold on the whole file that a refused row causes.
    assert.deepEqual(r.errors.map((e) => e.row).filter(Boolean), [row], cell);
    assert.ok(!r.transactions.some((t) => t.row === row), cell);
  }
  const computed = extractStatementMetadata(await book({ E5: '$#,##0.00' }), map, scope);
  assert.equal(computed.closingBalance, null);
  assert.ok(computed.warnings.some((w) => w.startsWith('BALANCE_CURRENCY_MISMATCH')));
});
