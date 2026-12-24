// Expected amounts and roles are fixed by the pre-engine Decimal cases and
// the physical rows in audit/gl-tb/frozen, never learned from replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFile as readSource } from '../lib/reconciliation/io.ts';
import { replayGlTb } from '../lib/reconciliation/gl-tb-io.ts';
import { GL_TB_VERSION, type GlTbInput } from '../lib/reconciliation/gl-tb.ts';
import { finishedFinancial } from '../audit/tb-financial/fixtures.ts';
import { assetFixture } from '../audit/fixed-assets/fixtures.ts';
import { stockFixture } from '../audit/inventory-register/fixtures.ts';
import { replayStock } from '../lib/reconciliation/inventory-register-io.ts';
import { replayAsset } from '../lib/reconciliation/fixed-assets-io.ts';
import {
  verifyBalances,
  verifyPosition,
} from '../lib/reconciliation/verification/ledger.ts';
import {
  verifyStock,
  verifyAssets,
} from '../lib/reconciliation/verification/registers.ts';

function audit<S, R>(
  state: S,
  result: R,
  inspect: (s: S, r: R) => R,
  ...faults: ((r: R) => void)[]
) {
  const pristine = structuredClone(result);
  assert.equal(inspect(state, result), result);
  for (const plant of faults) {
    const damaged = structuredClone(result);
    plant(damaged);
    assert.throws(() => inspect(state, damaged), /QCI3_FAILED/);
  }
  assert.deepEqual(result, pristine);
}

void test('QCI-3 GL/TB catches offset gross flows, duplicate physical cells and lost rows', async () => {
  const fixture = (name: string) =>
    readFile(new URL('../audit/gl-tb/frozen/' + name, import.meta.url));
  const file = async (side: string) =>
    readSource(
      side + '.csv',
      Uint8Array.from(await fixture('positive-' + side + '.csv')).buffer,
    );
  const input: GlTbInput = {
    files: [await file('gl'), await file('tb')],
    scope: {
      ...JSON.parse((await fixture('expected.json')).toString()).scope,
      confirmed: true,
    },
    readings: [
      { sheet: 0, role: 'gl-detail', family: GL_TB_VERSION, confirmed: true },
      {
        sheet: 0,
        role: 'trial-balance',
        family: GL_TB_VERSION,
        confirmed: true,
      },
    ],
  };
  const { state, result } = await replayGlTb(input);
  assert.deepEqual(
    [result.gl?.periodDebit, result.tb?.periodCredit, result.gl?.closingDebit],
    [30000, 10000, 120000],
  );
  audit(
    state,
    result,
    verifyBalances,
    (r) => {
      r.inventory.splice(1, 1);
    },
    (r) => {
      r.rows[1].date = '2026-10-01';
    },
    (r) => {
      r.scope.currency = 'GBP';
    },
    (r) => {
      r.components[2].cells[0] = r.components[3].cells[0];
    },
    (r) => {
      r.rows[0].trace[0].text = '999';
    },
    ...Array.from({ length: 35 }, (_, i) => (r: typeof result) => {
      // Both bridges and all reported differences remain unchanged.
      for (const side of [r.gl!, r.tb!]) {
        side.periodDebit += 1 + i * i;
        side.periodCredit += 1 + i * i;
      }
    }),
  );
});

void test('QCI-3 statements require each mapping and its own account and policy, even with equal totals', async () => {
  const { state, result } = await finishedFinancial('whole-post-closing');
  assert.equal(result.tb?.debit, 210000);
  assert.equal(result.lines[1].calculated, 50000);
  audit(
    state,
    result,
    verifyPosition,
    (r) => {
      r.lines[1].members[0].mappingRecord = r.lines[1].members[1].mappingRecord;
    },
    (r) => {
      r.lines[0].members[0].accountRecord = r.lines[1].members[0].accountRecord;
    },
    (r) => {
      r.events.pop();
    },
    (r) => {
      r.evidence[0].validTo = '2000-01-01';
    },
    (r) => {
      r.lines[0].members[0].dimensions += '1';
    },
    (r) => {
      r.grandTotals!.reported.equation = 1;
    },
  );
});

void test('QCI-3 stock never sums unlike units or infers approval from a balanced ledger', async () => {
  const { state, result } = await replayStock((await stockFixture()).state);
  assert.equal(result.totals?.registerMinor, 130000);
  assert.deepEqual(
    result.records[0].map((x) => x.values[3]),
    ['EA', 'KG'],
  );
  audit(
    state,
    result,
    verifyStock,
    (r) => {
      r.records[0][0].values[3] = 'KG';
    },
    (r) => {
      r.records[0][1].values[2] = 36;
    },
    (r) => {
      r.records[0][0].values[5] = 99999;
      r.records[0][1].values[5] = 30001;
    },
    (r) => {
      r.links[1].mappings = r.links[0].mappings;
    },
    (r) => {
      r.review = 'accepted';
      r.status = 'consistent-with-evidence';
    },
    (r) => {
      r.comparisons[0].glMinor = 0;
    },
  );
});

void test('QCI-3 fixed assets keep component evidence distinct even with unchanged carrying value', async () => {
  const { state, result } = await replayAsset((await assetFixture()).state);
  assert.deepEqual(result.totals?.register, {
    cost: 140000,
    depreciation: 30000,
    impairment: 5000,
    carrying: 105000,
  });
  audit(
    state,
    result,
    verifyAssets,
    (r) => {
      r.records[0][0].cost++;
      r.records[0][0].depreciation++;
    },
    (r) => {
      r.comparisons[0].registerRows = [2, 2];
    },
    (r) => {
      r.records[1][1].evidence = r.records[1][0].evidence;
    },
    (r) => {
      r.totals!.gl.cost++;
      r.totals!.gl.depreciation++;
    },
    (r) => {
      r.memberIds.pop();
    },
    (r) => {
      r.cells.pop();
    },
  );
});

void test('QCI-3 the original rows bind both scope echoes and every vertical component belongs to one snapshot', async () => {
  const { glTbDemo, glDemoScope, glVerticalDemoReadings } =
    await import('../lib/reconciliation/gl-tb-demo.ts');
  const [gl, tb] = await Promise.all(
    glTbDemo(true).map((item) => readSource(item.name, item.buffer)),
  );
  const { state, result } = await replayGlTb({
    files: [gl, tb],
    scope: glDemoScope,
    readings: glVerticalDemoReadings,
  });
  assert.equal(result.status, 'consistent');
  for (const k of [
    'entity',
    'ledger',
    'postingLayer',
    'currencyBasis',
    'postingStatus',
  ] as const) {
    const copy = structuredClone({ state, result });
    copy.state.scope[k] = copy.result.scope[k] = 'OTHER';
    assert.throws(() => verifyBalances(copy.state, copy.result), /QCI3_FAILED/);
  }
  // Simulate the row reader admitting a second snapshot into the same total.
  const row = result.rows.find((r) => r.side === 1 && r.kind === 'period')!;
  assert.equal(row.row, 3);
  row.record = 'SECOND';
  state.files[1].sheets[0].rows[2][0] = 'SECOND';
  result.inventory.find((r) => r.side === 1 && r.row === 3)!.values[0] =
    'SECOND';
  assert.throws(() => verifyBalances(state, result), /QCI3_FAILED/);
});

void test('QCI-3 financial evidence is bounded by the declared book, chart and mapping versions', async () => {
  const { state, result } = await finishedFinancial('whole-post-closing');
  for (const k of [
    'entity',
    'ledger',
    'postingLayer',
    'chartVersion',
    'mapVersion',
    'closingBasis',
  ] as const) {
    const copy = structuredClone({ state, result });
    copy.state.scope[k] = copy.result.scope[k] = 'OTHER';
    assert.throws(() => verifyPosition(copy.state, copy.result), /QCI3_FAILED/);
  }
  result.evidence[0].reference = 'other policy';
  assert.throws(() => verifyPosition(state, result), /QCI3_FAILED/);
});
