import assert from 'node:assert/strict';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  reconcileClearing,
  type ClearingInput,
} from '../lib/reconciliation/clearing.ts';
import {
  exportClearing,
  restoreClearing,
  saveClearing,
} from '../lib/reconciliation/clearing-io.ts';
import { clearingDemoScope } from '../lib/reconciliation/clearing-demo.ts';

// #53. One synthetic economic story. These are contract probes for selected
// columns, never native exports, presets, or proof of a vendor's availability.
async function input(
  rows: string[][],
  csv = false,
  split = false,
  secondSheet = false,
): Promise<ClearingInput> {
  let bytes: ArrayBuffer;
  if (csv) {
    bytes = new TextEncoder().encode(
      rows.map((r) => r.join(',')).join('\r\n'),
    ).buffer;
  } else {
    const wb = new ExcelJS.Workbook();
    if (secondSheet)
      wb.addWorksheet('2151').addRows(
        rows.map((row) => row.map((v) => (v === '2150' ? '2151' : v))),
      );
    wb.addWorksheet('2150').addRows(rows);
    bytes = new Uint8Array(
      (await wb.xlsx.writeBuffer()) as unknown as Uint8Array,
    ).buffer;
  }
  const file = await readFile(csv ? 'scope.csv' : 'scope.xlsx', bytes);
  const sheet = secondSheet ? 1 : 0;
  assert.deepEqual(file.sheets[sheet].rows, rows);
  return {
    file,
    scope: { ...clearingDemoScope },
    events: [],
    reading: {
      sheet,
      header: 0,
      posting: 0,
      reference: 1,
      date: 2,
      account: 3,
      currency: 4,
      description: -1,
      mode: split ? 'split' : 'signed',
      amount: split ? -1 : 5,
      debit: split ? 5 : -1,
      credit: split ? 6 : -1,
    },
  };
}

const signed = [
  [
    'Line ID',
    'Clearing Document',
    'Posting Date',
    'G/L Account',
    'Currency',
    'Amount',
  ],
  ['P1', 'R1', '2026-09-01', '2150', 'SAR', '125.05'],
  ['P2', 'R2', '2026-09-02', '2150', 'SAR', '-75.05'],
  ['P3', 'R1', '2026-09-03', '2150', 'SAR', '-50.00'],
  ['P4', 'R1', '2026-09-04', '2150', 'SAR', '-75.05'],
];

async function verify(data: ClearingInput, automatic: boolean) {
  const result = reconcileClearing(data);
  assert.deepEqual(
    result.rows.map((r) => r.amount),
    [12505, -7505, -5000, -7505],
  );
  assert.equal(result.total, -7505);
  assert.deepEqual(
    result.cases.map((c) => [
      c.reference,
      c.status,
      c.net,
      c.ids.map((id) => result.rows.find((r) => r.id === id)?.row),
    ]),
    [
      ['R1', automatic ? 'cleared' : 'review', 0, [2, 4, 5]],
      ['R2', 'review', -7505, [3]],
    ],
  );
  const restored = await restoreClearing(await saveClearing(data));
  assert.deepEqual(restored.result, result);
  const out = new ExcelJS.Workbook();
  await out.xlsx.load(await exportClearing(data, result));
  assert.deepEqual(
    out.getWorksheet('Membership')!.getColumn(3).values.slice(2),
    [2, 4, 5, 3],
  );
  assert.deepEqual(
    out.getWorksheet('Movements')!.getColumn(6).values.slice(2),
    [12505, -7505, -5000, -7505],
  );
  assert.deepEqual(out.getWorksheet('Cases')!.getColumn(2).values.slice(2), [
    automatic ? 'cleared' : 'review',
    'review',
  ]);
}

void test('SAP candidate XLSX with an explicit clearing document keeps the equal competitor separate', async () => {
  await verify(await input(signed), true);
  for (const [column, value] of [
    [3, '2151'],
    [4, 'USD'],
  ] as const) {
    const changed = structuredClone(signed);
    changed[2][column] = value;
    const result = reconcileClearing(await input(changed));
    assert.equal(result.inventory[2].error, 'CLEARING_ROW_SCOPE');
    assert.ok(result.cases.every((c) => c.status === 'review'));
  }
});

void test('Oracle candidate CSV sequence and QuickBooks candidate XLSX document number cannot authorize clearing', async () => {
  for (const csv of [true, false]) {
    const rows = structuredClone(signed);
    rows[0] = csv
      ? [
          'Line ID',
          'REFERENCE1',
          'Date',
          'ACCT_VALUE',
          'Currency',
          'Amount',
          'LEDGER_ID',
        ]
      : [
          'Line ID',
          'Num',
          'Date',
          'Distribution Account',
          'Currency',
          'Amount',
        ];
    if (csv) for (const row of rows.slice(1)) row.push(clearingDemoScope.ledger);
    await verify(await input(rows, csv), false);
    if (!csv) continue;
    // A ledger column that names another book is outside the stated scope.
    rows[2][6] = 'L1';
    const other = reconcileClearing(await input(rows, csv));
    assert.deepEqual(other.inventory.map((i) => i.error === 'CLEARING_ROW_SCOPE'),
      [false, false, true, false, false]);
  }
});

void test('Qoyod candidate second sheet and Daftra candidate CSV keep the running balance outside movements and flag totals', async () => {
  const rows = [
    [
      'معرّف السطر',
      'المرجع',
      'التاريخ',
      'الحساب',
      'العملة',
      'مدين',
      'دائن',
      'الرصيد',
    ],
    ['P1', 'R1', '2026-09-01', '2150', 'SAR', '125.05', '0', '125.05'],
    ['P2', 'R2', '2026-09-02', '2150', 'SAR', '0', '75.05', '50.00'],
    ['P3', 'R1', '2026-09-03', '2150', 'SAR', '0', '50.00', '0'],
    ['P4', 'R1', '2026-09-04', '2150', 'SAR', '0', '75.05', '-75.05'],
  ];
  for (const csv of [true, false]) {
    await verify(await input(rows, csv, true, !csv), false);
    const total = ['', 'الإجمالي', '', '', '', '125.05', '200.10', '-75.05'];
    const result = reconcileClearing(
      await input([...rows, total], csv, true, !csv),
    );
    assert.equal(result.inventory[5].error, 'CLEARING_POSTING');
    assert.equal(result.rows.length, 4);
    assert.equal(result.total, -7505);
    assert.ok(result.cases.every((c) => c.status === 'review'));
  }
});

void test('Zoho candidate XLSX export of current view needs currency and a distinct movement amount', async () => {
  const rows = signed.map((row, i) => [
    ...row,
    i === 0 ? 'Running Balance' : ['125.05', '50.00', '0', '-75.05'][i - 1],
  ]);
  rows[0][1] = 'Reference';
  await verify(await input(rows), false);
  const cropped = await input(rows.map((r) => r.filter((_, i) => i !== 4)));
  cropped.reading.currency = -1;
  cropped.reading.amount = 4;
  assert.throws(() => reconcileClearing(cropped), /CLEARING_COLUMNS/);
});

// BC-GL-01: selected Table 17 fields, distinct from the custom bank export.
// A source-currency amount must be paired with that currency. Document No.
// is not evidence of clearing. The extra local amount is deliberately different.
void test('Business Central G/L hypothesis keeps source amounts separate from local amounts and flags mixed scope', async () => {
  const rows = [
    [
      'Entry No.',
      'Document No.',
      'Posting Date',
      'G/L Account No.',
      'Source Currency Code',
      'Source Currency Amount',
      'Amount',
    ],
    ['401', 'R1', '2026-09-01', '2150', 'SAR', '125.05', '33.35'],
    ['402', 'R2', '2026-09-02', '2150', 'SAR', '-75.05', '-20.01'],
    ['403', 'R1', '2026-09-03', '2150', 'SAR', '-50.00', '-13.34'],
    ['404', 'R1', '2026-09-04', '2150', 'SAR', '-75.05', '-20.01'],
  ];
  await verify(await input(rows), false);
  for (const [column, value] of [
    [3, '2151'],
    [4, 'USD'],
  ] as const) {
    const changed = structuredClone(rows);
    changed[1][column] = value;
    const data = await input(changed);
    const result = reconcileClearing(data);
    assert.equal(result.inventory[1].error, 'CLEARING_ROW_SCOPE');
    assert.deepEqual(
      result.rows.map((r) => r.posting),
      ['402', '403', '404'],
    );
    assert.equal(result.total, -20010);
    assert.ok(result.cases.every((c) => c.status === 'review'));
    assert.deepEqual(
      (await restoreClearing(await saveClearing(data))).result,
      result,
    );
  }
});
