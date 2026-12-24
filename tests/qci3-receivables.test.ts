import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { gatewayFixture } from '../audit/payment-gateway/fixtures.ts';
import { payrollFixture } from '../audit/payroll/fixtures.ts';
import { arDemoReadings, arDemoScope } from '../lib/reconciliation/ar-demo.ts';
import { replayAr } from '../lib/reconciliation/ar-io.ts';
import type { ArInput } from '../lib/reconciliation/ar.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import { replayGateway } from '../lib/reconciliation/payment-gateway-io.ts';
import {
  PG_BATCHES_HEADERS,
  PG_BATCHES_ROLES,
  PG_BATCHES_VERSION,
} from '../lib/reconciliation/payment-gateway-batches.ts';
import { replayVerifiedGatewayBatches } from '../lib/reconciliation/payment-gateway-batches-io.ts';
import { replayPayroll } from '../lib/reconciliation/payroll-io.ts';
import { replayLongRegister } from '../lib/reconciliation/payroll-long-register-io.ts';
import {
  PLR_ROLE,
  PLR_VERSION,
  plrRecords,
} from '../lib/reconciliation/payroll-long-register.ts';
import { verifyAr } from '../lib/reconciliation/verification/receivables.ts';
import {
  verifyGateway,
  verifyBatches,
} from '../lib/reconciliation/verification/gateway.ts';
import {
  verifyPayroll,
  verifyLongRegister,
} from '../lib/reconciliation/verification/payroll.ts';

// Pin the expected members to the source story before checking any computed result.
// Each single edit below preserves at least one tempting but insufficient total.
function faults<T>(
  original: T,
  verify: (copy: T) => T,
  ...edit: ((v: T) => void)[]
) {
  const copy = structuredClone(original);
  assert.equal(verify(copy), copy);
  assert.deepEqual(copy, original);
  for (const change of edit) {
    const altered = structuredClone(original);
    change(altered);
    assert.throws(() => verify(altered), /QCI3_FAILED/, String(change));
  }
}
void test('QCI3 AR equal invoices retain exact owners under statement permutations', async () => {
  const headers =
    'Posting ID,Document type,Own document number,Posting date,Original signed amount,Entity,Ledger,Customer,Account,Currency,Related invoice,Description';
  const source = (side: string, order: string[]) =>
    readFile(
      side + '.csv',
      new TextEncoder().encode(
        [
          headers,
          ...order.map(
            (doc) =>
              side +
              doc +
              ',invoice,' +
              doc +
              ',2026-09-03,17.05,Synthetic Seller,AR Book,C0001,1200,SAR,,Independent',
          ),
        ].join('\n'),
      ).buffer,
    );
  const ledger = ['0011', '011', '11'];
  for (const order of [ledger, [...ledger].reverse(), ['011', '11', '0011']]) {
    const files: ArInput['files'] = [
      await source('L', ledger),
      await source('R', order),
    ];
    const { state, result } = await replayAr({
      files,
      readings: arDemoReadings,
      scope: arDemoScope,
      events: [],
    });
    assert.deepEqual(result.totals, [5115, 5115]);
    assert.deepEqual(
      result.cases.map((c) => [c.document, c.status, ...c.ids]),
      ledger.map((d, i) => [
        d,
        'matched',
        '0:' + files[0].sha256 + ':0:' + (i + 2),
        '1:' + files[1].sha256 + ':0:' + (order.indexOf(d) + 2),
      ]),
    );
    faults(
      result,
      (r) => verifyAr(state, r),
      (r) => {
        [r.cases[0].ids[1], r.cases[1].ids[1]] = [
          r.cases[1].ids[1],
          r.cases[0].ids[1],
        ];
      },
      (r) => {
        r.cases[1].ids[0] = r.cases[0].ids[0];
      },
      (r) => {
        r.inventory.splice(2, 1);
      },
      (r) => {
        r.rows[0].date = '2026-10-01';
      },
      (r) => {
        r.scope.currency = 'USD';
      },
      (r) => {
        r.cases[0].basis = 'human-confirmation';
      },
      (r) => {
        for (const row of r.rows) row.amount++;
        r.totals = [5118, 5118];
      },
    );
  }
});
void test('QCI3 single settlement separates components, payout identity and authorization', async () => {
  const { state, result } = await replayGateway(
    await gatewayFixture('pending'),
  );
  assert.deepEqual(result.totals, [12000, 2000, 300, 9700]);
  assert.deepEqual(result.residuals, [0, 0, 0, 0, 0]);
  assert.equal(result.status, 'needs-review');
  faults(
    result,
    (r) => verifyGateway(state, r),
    (r) => {
      r.totals = [12100, 2100, 300, 9700];
    },
    (r) => {
      r.records[3][0].values[0] = 'P-002';
    },
    (r) => {
      r.memberIds.pop();
    },
    (r) => {
      r.records[1][0].values[2] = 100;
      r.records[1][1].values[2] = 200;
    },
    (r) => {
      r.residuals![3]++;
    },
    (r) => {
      r.review = 'accepted';
      r.status = 'consistent-with-evidence';
    },
  );
});
void test('QCI3 payroll gross 1400 less 140 funds 1260, employer 70 stays separate', async () => {
  const { state, result } = await replayPayroll((await payrollFixture()).state);
  assert.deepEqual(result.totals?.register, {
    gross: 140000,
    deductions: 14000,
    employer: 7000,
    net: 126000,
  });
  assert.equal(result.bankComparison.bank, 126000);
  assert.equal(result.comparisons.length, 7);
  faults(
    result,
    (r) => verifyPayroll(state, r),
    (r) => {
      r.records[0][0].employer += 100;
      r.records[0][1].employer -= 100;
    },
    (r) => {
      r.records[2][0].employee = r.records[0][1].employee;
    },
    (r) => {
      r.comparisons[0].registerRows[0] = r.comparisons[0].registerRows[1];
    },
    (r) => {
      r.records[4][0].payoutReference = 'PAYOUT-ANOTHER';
    },
    (r) => {
      r.bankComparison.bankRows = [];
    },
    (r) => {
      r.cells[1].text = 'changed';
    },
    (r) => {
      r.status = 'consistent-with-evidence';
    },
  );
});
void test('QCI3 PG-1 equal payouts in separate periods preserve their own lines', async () => {
  const book = [
    [
      'T1,A,sale,2026-09-20,7,Order-A,M1,SAR',
      'T2,B,sale,2026-09-20,7,Order-B,M1,SAR',
    ],
    ['F1,A,1,Ref-A,M1,SAR', 'F2,B,1,Ref-B,M1,SAR'],
    ['A,2026-09-30,7,0,1,6,M1,SAR', 'B,2026-09-30,7,0,1,6,M1,SAR'],
    ['P1,A,6,M1,SAR', 'P2,B,6,M1,SAR'],
    ['D1,P1,2026-09-30,6,Bank,SAR', 'D2,P2,2026-10-01,6,Bank,SAR'],
  ];
  const { state, result } = await replayVerifiedGatewayBatches({
    files: book.map((rows, i) => {
      const original = new TextEncoder().encode(
        [PG_BATCHES_HEADERS[i].join(','), ...rows].join('\n') + '\n',
      ).buffer;
      return {
        name: 'side' + i + '.csv',
        original,
        sha256: createHash('sha256')
          .update(new Uint8Array(original))
          .digest('hex'),
      };
    }),
    readings: PG_BATCHES_ROLES.map((role) => ({
      role,
      family: PG_BATCHES_VERSION,
      sheet: 0,
      confirmed: true,
    })),
    scope: {
      entity: 'Synthetic',
      gateway: 'PG',
      merchantAccount: 'M1',
      bankAccount: 'Bank',
      currency: 'SAR',
      start: '2026-09-01',
      end: '2026-09-30',
      asOf: '2026-10-01',
      confirmed: true,
    },
  });
  assert.deepEqual(
    result.batches.map((b) => [b.batch, b.paid, b.status]),
    [
      ['A', 600, 'consistent'],
      ['B', 600, 'in-transit'],
    ],
  );
  faults(
    result,
    (r) => verifyBatches(state, r),
    (r) => {
      r.batches[0].sales = [3];
    },
    (r) => {
      r.payouts[1].status = 'consistent';
    },
    (r) => {
      r.payouts[1].lines = [2];
    },
    (r) => {
      r.batches[1].payouts = ['P1'];
    },
  );
});
void test('QCI3 PAY-1 independent net excludes employer contribution', async () => {
  const fields = {
    Entity: 'Synthetic',
    'Payroll run': 'RP',
    Currency: 'SAR',
    'Period start': '2026-09-01',
    'Period end': '2026-09-30',
    'Payroll posting date': '2026-09-30',
    'Payment date': '2026-10-01',
  };
  const footing = [
    'Total earnings,20',
    'Total deductions,5',
    'Total employer,8',
    'Total net,15',
  ];
  const original = new TextEncoder().encode(
    [
      'Section,East',
      ...Object.entries(fields).map((row) => row.join(',')),
      'Line ID,Employee ID,Employee dimensions,Payee account,Component,Kind,Amount',
      'A,Emp1,East,P1,Basic,earning,20',
      'B,Emp1,East,P1,Pension,deduction,5',
      'C,Emp1,East,P1,Employer,employer,8',
      'D,Emp1,East,P1,Net,net,15',
      ...footing,
      'End section,East',
      '',
      'Run totals,RP',
      ...footing,
      'End run totals,RP',
      '',
    ].join('\n'),
  ).buffer;
  const submit = (original: ArrayBuffer) =>
    replayLongRegister({
      files: [{ name: 'reg.csv', original }],
      readings: [{ role: PLR_ROLE, family: PLR_VERSION, confirmed: true }],
      scope: { confirmed: true, fields },
    });
  const { state, result } = await submit(original);
  assert.deepEqual(
    result.employees.map((x) => [x.employee, x.status, x.net]),
    [['Emp1', 'consistent', '1500']],
  );
  const rows = plrRecords(new Uint8Array(original));
  assert.ok(Array.isArray(rows));
  faults(
    result,
    (r) => verifyLongRegister(state.files[0].sha256, r, rows, fields),
    (r) => {
      r.employees[0].net = '2300';
    },
    (r) => {
      r.employees[0].rows.pop();
    },
    (r) => {
      r.employees[0].lines![1].row = r.employees[0].lines![0].row;
    },
    (r) => {
      r.employees.length = 0;
    },
    (r) => {
      r.employees[0].payee = 'P2';
    },
    (r) => {
      r.employees[0].dims = 'West';
      r.employees[0].key = 'Emp1|West';
    },
    (r) => {
      r.employees[0].lines![0].component = 'Rent';
    },
    (r) => {
      r.sections.length = 0;
    },
    (r) => {
      r.employees[0].lines![2].amount = r.employees[0].employer = '900';
      for (const sums of [
        r.totals,
        r.printedRunTotals,
        r.sections[0].sums,
        r.sections[0].printed,
      ])
        sums!.employer = '900';
    },
    (r) => {
      r.printedRunTotals!.net = '1499';
    },
  );
  // A literal separator in either identity is legal. Two different pairs
  // can render the same key, but cannot jointly establish one net.
  const tagged = new TextDecoder()
    .decode(original)
    .replaceAll('Emp1,East', 'Emp1|A,East');
  const valid = await submit(new TextEncoder().encode(tagged).buffer);
  assert.equal(valid.result.employees[0].status, 'consistent');
  const split = tagged.replace('D,Emp1|A,East', 'D,Emp1,A|East');
  await assert.rejects(
    submit(new TextEncoder().encode(split).buffer),
    /QCI3_FAILED/,
  );
});
