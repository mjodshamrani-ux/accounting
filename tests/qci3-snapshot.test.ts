import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishedFinancial } from '../audit/tb-financial/fixtures.ts';
import { replayFinancialPosition } from '../lib/reconciliation/tb-financial-io.ts';

void test('the last position source and line decisions belong to the same submission', async () => {
  const { state } = await finishedFinancial('whole-post-closing');
  const before = structuredClone(state);
  const replay = replayFinancialPosition(state);
  state.files[3].name = 'different.csv';
  new Uint8Array(state.files[3].original!)[0] ^= 1;
  state.scope.entity = 'different';
  state.events.length = 0;
  const saved = (await replay).state;
  assert.equal(saved.scope.entity, before.scope.entity);
  assert.deepEqual(saved.events, before.events);
  assert.equal(saved.files[3].name, before.files[3].name);
  assert.deepEqual(saved.files[3].original, before.files[3].original);
});
