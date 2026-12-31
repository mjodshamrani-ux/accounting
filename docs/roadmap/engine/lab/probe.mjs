// Read-only diagnostic. Run from the root of a trusted checkout with its dependencies installed.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const mod = name => import(pathToFileURL(resolve('lib/reconciliation', name + '.ts')).href);
const { readFile } = await mod('io');
const { inferMapping } = await mod('core');
const { reconcileSupplierStatement } = await mod('supplier-verified');
const { chooseCashbookColumns } = await mod('bank-cashbook-map');

function csv(label, rows) {
  const bytes = new TextEncoder().encode('\uFEFF' + rows.join('\r\n') + '\r\n');
  return readFile(label + '.csv', bytes.buffer);
}
const scope = {
  supplier: 'Lab Vendor', entity: 'Lab Entity', account: 'L93', currency: 'SAR',
  decimals: 2, cutoff: '2032-09-30', dateWindow: 2, confirmed: true, coverageConfirmed: false,
};
const left = [
  'التاريخ,المرجع,البيان,مدين,دائن,الرصيد',
  ',رصيد افتتاحي,,,,0.00',
  '2032-09-04,A-0007,توريد بضاعة,940.00,,940.00',
  '2032-09-05,R-0003,مرتجع عن الفاتورة A-0007,,140.00,800.00',
];
const variants = [
  ['2032-09-05,A-0007,V-18,Net of R-0003,,800.00,800.00'],
  ['2032-09-05,A-0007,V-18,Invoice,,940.00,940.00', '2032-09-05,R-0003,V-19,Credit note for A-0007,140.00,,800.00'],
  ['2032-09-05,A-0007,V-18,Net of R-0003,,803.25,803.25'],
];
for (const [index, entries] of variants.entries()) {
  for (const configured of [false, true]) {
    const files = [await csv('a', left), await csv('b', [
      'Doc Date,Doc. No,Voucher No.,Description,Debit,Credit,Balance',
      ',Opening balance,,,,,0.00', ...entries,
    ])];
    // Perspective and scope are given in BOTH runs. Neither is an autonomous import benchmark.
    const mappings = files.map((file, i) => ({ ...inferMapping(file), multiplier: i ? -1 : 1 }));
    if (configured) {
      Object.assign(mappings[0], { header: 0, date: 0, reference: 1, description: 2, mode: 'split', debit: 3, credit: 4, amount: -1 });
      Object.assign(mappings[1], { header: 0, date: 0, reference: 1, description: 3, mode: 'split', debit: 4, credit: 5, amount: -1 });
    }
    const { result: r } = reconcileSupplierStatement({ files, mappings, scope });
    console.log(JSON.stringify({
      scenario: 'S0' + (index + 1), configured,
      rows: [r.supplier, r.ledger].map(s => [s.transactions.length, s.errors.length, s.total]),
      cases: r.cases.map(c => [c.status, c.classification, c.supplierMembers.map(m => m.row),
        c.ledgerMembers.map(m => m.row), c.supplierTotal, c.ledgerTotal]),
    }));
  }
}

const single = await csv('c', ['Memo,Amount,EntryDate,Slip,Link,Flag', 'Lab,(612.40),11/23/2032,BK-8,XR-2,Y']);
const split = await csv('d', ['Memo,Out,EntryDate,Slip,Link,Flag,In', 'Lab,612.40,11/23/2032,BK-8,XR-2,Y,']);
const columns = { date: 3, voucher: 4, description: 1, reference: 5, payments: 2, receipts: 7 };
const result = chooseCashbookColumns(split, { header: 1, columns });
assert.equal(result.columns.columns.payments.column, 2);
assert.equal(result.columns.columns.receipts.column, 7);
assert.throws(() => chooseCashbookColumns(single, { header: 1, columns: { ...columns, receipts: 2 } }), { code: 'MAP_COLUMN' });
console.log('B01/B02 map controls: distinct accepted, reused column blocked');
