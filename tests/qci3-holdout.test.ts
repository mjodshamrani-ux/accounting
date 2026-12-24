// Sealed before execution. Independent row-address oracle, not output snapshots.
// Two amounts have equal magnitude. Explicit references alone separate them.
// A bad movement in an unrelated clearing bucket is not another valid offset.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../lib/reconciliation/io.ts';
import { replayClearingGroups } from '../lib/reconciliation/clearing-groups-io.ts';
import {
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';
import { verifyClearing } from '../lib/reconciliation/verification/clearing.ts';
import { demoScope, demoMappings } from '../lib/reconciliation/demo.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import { saveSession, restoreSession } from '../lib/reconciliation/session.ts';
import { exportSupplierWorkpaper } from '../lib/reconciliation/supplier-sheet.ts';

const csv = (name: string, rows: string[]) =>
  readFile(
    name + '.csv',
    new TextEncoder().encode(rows.join('\r\n') + '\r\n').buffer,
  );

void test('sealed H1 supplier. Equal signed amounts, remapped columns, cutoff and a residual', async () => {
  const files = await Promise.all([
    csv('East', [
      'Amount,Date,Currency,Reference,Description',
      '11.09,2026-08-10,SAR,INV-0611,North',
      '11.09,2026-08-11,SAR,INV-0612,West',
      '70.13,2026-09-02,SAR,INV-0613,Next',
      '2.71,2026-08-12,SAR,INV-0614,South',
    ]),
    csv('West', [
      'Currency,Reference,Description,Amount,Date',
      'SAR,INV-0612,West,11.09,2026-08-11',
      'SAR,INV-0611,North,11.09,2026-08-10',
    ]),
  ]);
  const mappings: typeof demoMappings = [
    {
      ...demoMappings[0],
      amount: 0,
      date: 1,
      currencyColumn: 2,
      reference: 3,
      description: 4,
      opening: '5.00',
      closing: '29.89',
    },
    {
      ...demoMappings[1],
      amount: 3,
      date: 4,
      currencyColumn: 0,
      reference: 1,
      description: 2,
      opening: '5.00',
      closing: '27.18',
    },
  ];
  const input = {
    files,
    mappings,
    scope: { ...demoScope, confirmed: true, coverageConfirmed: true },
    events: [],
    decisions: [],
    rejected: [],
    review: { checked: false, name: '', notes: '' },
  };
  const { result } = reconcileSupplierStatement(input);
  assert.deepEqual(
    result.matches.map((m) => [m.supplierId, m.ledgerId]),
    [
      ['supplier:0:2', 'ledger:0:3'],
      ['supplier:0:3', 'ledger:0:2'],
    ],
  );
  assert.deepEqual(
    result.supplierOnly.map((t) => t.row),
    [5],
  );
  assert.equal(
    result.supplier.excluded.some(
      (e) => e.row === 4 && e.kind === 'outside-period',
    ),
    true,
  );
  assert.deepEqual(result.bridge, {
    delta: 271,
    openingAdjustment: 0,
    itemAdjustment: -271,
    adjusted: 2718,
    residual: 0,
  });
  const restored = await restoreSession(await saveSession(input));
  assert.deepEqual(restored.result, result);
  const altered = structuredClone(result);
  altered.bridge!.residual = 271;
  assert.throws(() => verifySupplier(input, altered), /QCI3_FAILED/);
  await assert.rejects(
    exportSupplierWorkpaper(altered, files, input.review, 'ar'),
    /إعادة الحساب/,
  );
});

void test('sealed H1 clearing. Three-way zero, independent invalid row and a one-halalah residual', async () => {
  const file = await csv('Clearing', [
    'Posting ID,Clearing Reference,Date,Amount,Account,Currency,Description',
    'E1,PAIR01,2026-09-01,9.17,2150,SAR,First',
    'E2,PAIR02,2026-09-03,9.17,2150,SAR,Second',
    'E3,PAIR01,2026-09-02,-5.00,2150,SAR,Third',
    'E4,PAIR03,2026-09-02,?,2150,SAR,Fourth',
    'E5,PAIR02,2026-09-04,-9.16,2150,SAR,Fifth',
    'E6,PAIR01,2026-09-04,-4.17,2150,SAR,Sixth',
  ]);
  const s = { file, scope: clearingDemoScope, reading: clearingDemoReading };
  const { result } = await replayClearingGroups(s);
  assert.deepEqual(
    result.faulty.map((t) => [t.row, t.isolated]),
    [[5, true]],
  );
  assert.deepEqual(
    result.groups.map((g) => [
      g.reference,
      g.status,
      g.net,
      g.members.map((m) => m.row),
    ]),
    [
      ['PAIR01', 'cleared', 0, [2, 4, 7]],
      ['PAIR02', 'review', 1, [3, 6]],
    ],
  );
  result.groups[1].status = 'cleared';
  assert.throws(() => verifyClearing(s, result), /QCI3_FAILED/);
});
