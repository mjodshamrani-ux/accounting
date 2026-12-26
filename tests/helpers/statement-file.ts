import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile } from '../../lib/reconciliation/io.ts';
import { normalizeSource } from '../../lib/reconciliation/core.ts';
import { selectImportMapping } from '../../lib/reconciliation/import-selection.ts';
import { suggestFormats } from '../../lib/reconciliation/format-inference.ts';
import { inferStatementDirection } from '../../lib/reconciliation/statement-direction.ts';
import { reconcileSupplierStatement } from '../../lib/reconciliation/supplier-verified.ts';
import { demoScope } from '../../lib/reconciliation/demo.ts';
import type { Mapping, SourceFile } from '../../lib/reconciliation/types.ts';

// What the accountant's file becomes, up to the comparison. All data that goes
// through here is invented.
export const scope = {
  ...demoScope,
  confirmed: true,
  coverageConfirmed: true,
  currency: 'SAR',
  decimals: 2,
  cutoff: '2031-12-31',
  periodStart: '',
};
export type Cell = string | number;

export async function sheetOf(rows: Cell[][]): Promise<SourceFile> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Statement');
  for (const row of rows) sheet.addRow(row);
  const out = new Uint8Array(await book.xlsx.writeBuffer());
  return readFile('x.xlsx', out.buffer.slice(out.byteOffset) as ArrayBuffer);
}

/** The columns and formats that are chosen without the accountant. */
export function reading(
  file: SourceFile,
  patch: Partial<Mapping> = {},
): Mapping {
  const { mapping } = selectImportMapping(file, 'supplier');
  const own = {
    ...mapping,
    ...suggestFormats(file, mapping, 2).patch,
    ...patch,
  };
  const proof = inferStatementDirection(file, own, 2);
  return proof
    ? { ...own, multiplier: proof.multiplier, directionEvidence: proof }
    : own;
}

export function read(file: SourceFile, mapping: Mapping = reading(file)) {
  const { transactions, errors, warnings, excluded } = normalizeSource(
    file,
    mapping,
    scope,
    'supplier',
  );
  const below = mapping.header + 1;
  return {
    rows: transactions.map((t) => [t.row, t.amount / 100]),
    amounts: transactions.map((t) => t.amount / 100),
    errors: errors.map(({ row }) => row),
    warnings: warnings.join('\n'),
    aside: excluded.map(({ row }) => row).filter((row) => row > below),
    reasons: excluded.map(({ reason }) => reason).join('\n'),
  };
}

/** The whole comparison, so that the independent check reads the file too. */
export function compared(
  file: SourceFile,
  mapping: Mapping = reading(file),
): number {
  let sources = 0;
  assert.doesNotThrow(() => {
    const { supplier } = reconcileSupplierStatement({
      files: [file, file],
      mappings: [mapping, mapping],
      scope,
    }).result;
    sources = supplier.transactions.length;
  });
  return sources;
}

export const columns = (m: Mapping) => [m.amount, m.debit, m.credit];
