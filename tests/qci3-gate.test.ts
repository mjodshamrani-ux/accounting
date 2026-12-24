import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assess,
  check,
  guard,
} from '../lib/reconciliation/verification/gate.ts';

void test('only a completed applicable proof can release an assertion', () => {
  const result = Object.freeze({ disposition: 'still-under-review' });
  assert.equal(
    guard(result, () => check(true)),
    result,
  );
  assert.equal(
    assess(true, () => check(true)),
    'verified',
  );
  assert.equal(
    assess(false, () => assert.fail()),
    'not_applicable',
  );
  assert.equal(
    assess(true, () => check(false)),
    'failed',
  );
  assert.equal(
    assess(true, () => {
      throw new Error('private');
    }),
    'unknown',
  );
  assert.equal(
    assess(true, () => false),
    'unknown',
  );
  for (const invalid of [false, undefined, null, 0, 1, 'true', {}]) {
    assert.throws(
      () => guard(result, () => check(invalid)),
      /^Error: QCI3_FAILED$/,
    );
  }
  assert.throws(
    () =>
      guard(result, () => {
        throw new Error('private');
      }),
    /^Error: QCI3_UNKNOWN$/,
  );
});
