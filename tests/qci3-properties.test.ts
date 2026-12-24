import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';
import { replayClearingGroups } from '../lib/reconciliation/clearing-groups-io.ts';
import { verifyClearing } from '../lib/reconciliation/verification/clearing.ts';
import { verifyGateway } from '../lib/reconciliation/verification/gateway.ts';
import { replayGateway } from '../lib/reconciliation/payment-gateway-io.ts';
import { gatewayFixture } from '../audit/payment-gateway/fixtures.ts';

void test('a coherent scope echo cannot change a physical settlement, even in the same currency', async () => {
  const { state, result } = await replayGateway(
    await gatewayFixture('pending'),
  );
  state.scope.merchantAccount = result.scope.merchantAccount = 'Wrong merchant';
  assert.throws(() => verifyGateway(state, result), /QCI3_FAILED/);
});

// Generate integer partitions independently, before creating any CSV.
// Both directions, varying magnitudes and one-minor-unit residuals. Reversal
// and row permutation preserve the physical posting set, not the row numbers.
void test('seeded clearing conservation and sign reversal under permutation', async () => {
  let seed = 0x5130abcd;
  const draw = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
  const amount = (n: number) =>
    (n < 0 ? '-' : '') +
    Math.floor(Math.abs(n) / 100) +
    '.' +
    String(Math.abs(n) % 100).padStart(2, '0');
  for (let k = 0; k < 64; k++) {
    const a = 1 + (draw() % 300000),
      b = 300001 + (draw() % 500000);
    const delta = (k % 3) - 1;
    const values = [a + b + delta, -a, -b];
    for (const sign of [1, -1]) {
      const order = sign === 1 ? [0, 1, 2] : [2, 0, 1];
      const rows = order.map((i) =>
        [
          'P' + (1000 + i),
          'C123',
          '2026-09-0' + (1 + i),
          amount(values[i] * sign),
          '2150',
          'SAR',
          'Synthetic',
        ].join(','),
      );
      const file = await readFile(
        'group.csv',
        new TextEncoder().encode(
          [
            'Posting ID,Clearing Reference,Date,Amount,Account,Currency,Description',
            ...rows,
            '',
          ].join('\n'),
        ).buffer,
      );
      const input = {
        file,
        scope: clearingDemoScope,
        reading: clearingDemoReading,
      };
      const { result } = await replayClearingGroups(input);
      assert.equal(result.groups.length, 1);
      const g = result.groups[0];
      assert.equal(g.net, delta === 0 ? 0 : delta * sign);
      assert.equal(g.status, delta ? 'review' : 'cleared');
      assert.deepEqual(g.members.map((t) => t.posting).sort(), [
        'P1000',
        'P1001',
        'P1002',
      ]);
      g.members[1] = g.members[0];
      assert.throws(() => verifyClearing(input, result), /QCI3_FAILED/);
    }
  }
});
