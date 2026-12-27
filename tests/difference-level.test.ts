import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFERENCE_LIMITS,
  differenceLevel,
  differencePercent,
} from '../lib/reconciliation/difference-level.ts';

// Everything here is invented: no company, document or amount is real.
void test('a level ends at its limit to the last halala', () => {
  assert.deepEqual(DIFFERENCE_LIMITS, { near: 2, small: 5 });
  for (const [supplier, ledger, level] of [
    [100_000, 100_200, 'near'],
    [100_000, 100_201, 'small'],
    [100_000, 100_500, 'small'],
    [100_000, 100_501, 'large'],
    [100_000, 99_800, 'near'],
    [100_000, 99_799, 'small'],
    [100_000, 99_499, 'large'],
    [1, 2, 'large'],
    [0, 5, 'large'],
  ] as const) {
    assert.equal(
      differenceLevel(supplier, ledger),
      level,
      `${supplier}/${ledger}`,
    );
    // A credit note is measured as an invoice is.
    assert.equal(differenceLevel(-supplier, -ledger), level);
  }
});

void test('the percentage never hides a difference or the limit it passes', () => {
  for (const [supplier, ledger, shown] of [
    [100_000, 100_200, '0.200%'],
    [10_000_000, 10_020_001, '0.201%'],
    [1_000_000_000, 1_000_000_001, '0.001%'],
    [100_000, 99_000, '1.00%'],
    [381_687, 262_455, '31.24%'],
    [100, 300, '200.00%'],
    [-100_000, -100_050, '0.050%'],
    [0, 5, ''],
  ] as const)
    assert.equal(differencePercent(supplier, ledger), shown);
});

void test('amounts beyond the exact range of a product keep their level', () => {
  const base = 9_000_000_000_000_000;
  assert.equal(differenceLevel(base, base - 18_000_000_000_000), 'near');
  assert.equal(differenceLevel(base, base - 18_000_000_000_001), 'small');
  assert.equal(differencePercent(base, base - 18_000_000_000_001), '0.201%');
});
