import test from 'node:test';
import assert from 'node:assert/strict';
import { sameDocumentNumber } from '../lib/reconciliation/same-number.ts';
import type { Transaction } from '../lib/reconciliation/types.ts';

// Every number and amount here is invented.
const row = (reference: string, amount: number, date: string) =>
  ({
    reference,
    normalizedReference: reference.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase(),
    amount,
    date,
  }) as unknown as Transaction;
const alike = (number: string, days: number, gap: number) =>
  sameDocumentNumber(
    row(number, 50000, '2031-03-01'),
    row(
      number,
      50000 + gap,
      new Date(Date.UTC(2031, 2, 1 + days)).toISOString().slice(0, 10),
    ),
  );

void test('a short number is shown for review where the amount or the day agrees', () => {
  assert.ok(alike('N-11', 5, 0));
  assert.ok(alike('N-11', 0, 700));
  assert.ok(!alike('N-11', 5, 700), 'only the number is alike');
  assert.ok(!alike('N-1', 0, 0), 'one digit says nothing');
  assert.ok(alike('INV-701', 60, 700), 'a full number needs neither');
});

void test('two or three digits alone need the amount within a month', () => {
  assert.ok(alike('117', 5, 0));
  assert.ok(!alike('117', 0, 700));
  assert.ok(!alike('117', 40, 0));
  assert.ok(!alike('7', 0, 0));
  assert.ok(alike('1170', 0, 700));
});
