import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { readFile, exportWorkbook } from '../lib/reconciliation/io.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { restoreSession, saveSession } from '../lib/reconciliation/session.ts';
import type { SessionState } from '../lib/reconciliation/session.ts';
import { defaultMapping } from '../lib/reconciliation/types.ts';

// ODOO-AP-01. Synthetic ungrouped journal items with explicitly selected
// English columns. No native instance, invoice totals or closing balance.
function fixture(name: string) {
  return readFileSync(
    new URL('../examples/' + name + '.csv', import.meta.url),
    'utf8',
  );
}
const ledger = fixture('odoo19-journal-items');
const statement = fixture('supplier-statement');
async function input(data: string): Promise<SessionState> {
  const common = {
    ...defaultMapping(),
    date: 0,
    reference: 1,
    description: 2,
    periodStart: '2026-08-01',
  };
  const bytes = (s: string) => new TextEncoder().encode(s).buffer;
  return {
    files: [
      await readFile('statement.csv', bytes(statement)),
      await readFile('account.move.line.csv', bytes(data)),
    ],
    scope: {
      supplier: 'Synthetic Partner',
      entity: 'Synthetic Co',
      account: 'AP-01',
      currency: 'SAR',
      decimals: 2,
      cutoff: '2026-08-31',
      dateWindow: 0,
      confirmed: true,
      coverageConfirmed: false,
    },
    // The accountant chose credit-positive for these posted AP lines only.
    mappings: [
      { ...common, amount: 3, currencyColumn: 4 },
      {
        ...common,
        mode: 'split',
        debit: 3,
        credit: 4,
        multiplier: -1,
        currencyColumn: 5,
      },
    ],
    decisions: [],
    rejected: [],
    events: [],
    review: { name: '', notes: '', checked: false },
  };
}

void test('ODOO-AP-01 preserves source rows and credit direction through restore and Excel', async () => {
  const original = await input(ledger.replace(/\r?\n/g, '\r\n'));
  const { result } = reconcileSupplierStatement(original);
  assert.deepEqual(result.ledger.errors, []);
  assert.equal(result.ledger.total, 5050);
  assert.equal(result.supplier.total, 5050);
  assert.deepEqual(
    result.matches
      .map((m) => [m.supplierId, m.ledgerId, m.kind])
      .sort((a, b) => a[0].localeCompare(b[0])),
    [
      ['supplier:0:2', 'ledger:0:4', 'auto'],
      ['supplier:0:3', 'ledger:0:2', 'auto'],
      ['supplier:0:4', 'ledger:0:3', 'auto'],
    ],
  );
  assert.deepEqual(
    result.ledger.transactions.map((t) => [t.row, t.reference, t.amount]),
    [
      [2, 'BILL-5021', 7525],
      [3, 'PAY-8180', -10000],
      [4, 'BILL-5020', 7525],
    ],
  );
  const restored = await restoreSession(await saveSession(original));
  assert.deepEqual(restored.result, result);
  assert.deepEqual(restored.files[1].original, original.files[1].original);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await exportWorkbook(restored.result, restored.files, restored.review),
  );
  const rows = book.getWorksheet('Matches')!;
  assert.equal(rows.actualRowCount, 4);
  for (const [i, ref, value] of [
    [2, 'BILL-5020', 75.25],
    [3, 'BILL-5021', 75.25],
    [4, 'PAY-8180', -100],
  ] as const) {
    const row = rows.getRow(i);
    assert.deepEqual(
      [4, 5, 7, 8].map((c) => row.getCell(c).value),
      [ref, value, ref, value],
    );
  }
  const parsed = book.getWorksheet('Parsed Ledger Source')!;
  assert.equal(parsed.getRow(3).getCell(4).value, 'اختبار، سلعة');
  assert.equal(parsed.getRow(5).getCell(4).value, 'Goods, "A"');
});

void test('ODOO-AP-01 equal totals cannot certify another reference, currency or an invalid split', async () => {
  for (const [needle, replacement, count] of [
    ['BILL-5021', 'BILL-9999', 2],
    ['BILL-5021', '', 2],
    ['"0","75.25"', '"75.25","75.25"', 2],
    ['"SAR"', '"USD"', 0],
  ] as const) {
    const changed = ledger.replace(needle, replacement);
    assert.notEqual(changed, ledger);
    const { result } = reconcileSupplierStatement(await input(changed));
    assert.equal(result.matches.length, count);
    assert.ok(
      result.matches.every(
        (m) => m.ledgerId !== 'ledger:0:2' && m.supplierId !== 'supplier:0:3',
      ),
    );
  }
});
