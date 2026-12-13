import test from 'node:test';
import assert from 'node:assert/strict';
import { bankFixture } from '../audit/bank/fixtures.ts';
import { balanceFixture } from '../audit/bank-balance/fixtures.ts';
import { adjustmentFixture } from '../audit/bank-adjustment/fixtures.ts';
import { replayBank } from '../lib/reconciliation/bank-io.ts';
import { replayBankBalances } from '../lib/reconciliation/bank-balance-io.ts';
import { replayBankAdjustments } from '../lib/reconciliation/bank-adjustment-io.ts';

void test('native bank replay owns scope and the later cashbook before the first digest', async () => {
  const input = await bankFixture();
  const pending = replayBank(input);
  input.scope.account = 'OTHER';
  input.files[1].name = 'later.csv';
  const { result } = await pending;
  assert.equal(result.scope.account, 'BANK-001');
  assert.equal(result.status, 'movements-consistent');
  assert.equal(result.cases[0].cashMinor, -101725);
  assert.notEqual(result.sources[1].name, 'later.csv');
});

void test('native balance and adjustment replays own upper layers across nested awaits', async () => {
  const balance = await balanceFixture();
  const pending = replayBankBalances(balance);
  balance.files[1].name = 'later.csv';
  assert.notEqual((await pending).result.sources[1].name, 'later.csv');
  const adjustment = await adjustmentFixture();
  const replay = replayBankAdjustments(adjustment);
  adjustment.files[0].name = 'later.csv';
  assert.notEqual((await replay).result.sources[0].name, 'later.csv');
});
