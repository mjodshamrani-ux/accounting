import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sectionAgreement,
  verifySections,
  verifyHierarchy,
  verifyMovements,
  verifyAssetSections,
  verifyBatches,
} from '../lib/reconciliation/verification/sections.ts';

// Independent one-fault records at the verifier interface. Decoding, including
// refusals, is exercised by the existing per-family native replay suites.
function witness<T>(test: (r: T) => T, input: unknown, change: (r: T) => void) {
  const valid = input as T;
  assert.equal(test(valid), valid);
  const wrong = structuredClone(valid);
  change(wrong);
  assert.throws(() => test(wrong), /QCI3_FAILED/);
}
void test('same net cannot certify gross turnover, or replace a held account', () => {
  const six = [19, 0, 9, 7, 21, 0];
  witness(
    verifySections,
    {
      accounts: [
        {
          key: 'one',
          status: 'consistent',
          gl: six,
          tb: [...six],
          sections: [{ row: 1 }],
          rows: [{ row: 5 }],
        },
        { key: 'two', status: 'held', gl: null, tb: null },
      ],
    },
    (r) => {
      r.accounts[0].tb![2]++;
      r.accounts[0].tb![3]++;
    },
  );
});
void test('a leaf cannot also present its parent as an allocated row', () => {
  witness(
    verifyHierarchy,
    {
      status: 'eligible',
      issues: [],
      tb: { debit: 37, credit: 37 },
      equation: { reported: 0, calculated: 0 },
      nodes: [
        { id: 'P', kind: 'parent', parentId: '', amount: 37 },
        { id: 'L', kind: 'leaf', parentId: 'P', amount: 37 },
      ],
      ownership: { P: '', L: 'P' },
      controls: [
        {
          id: 'P',
          supplied: 37,
          childTotal: 37,
          difference: 0,
          children: ['L'],
        },
      ],
      lines: [
        {
          id: 'L',
          reported: 37,
          calculated: 37,
          difference: 0,
          members: [{ tbRow: 2, contribution: 37 }],
        },
      ],
    },
    (r) => {
      r.lines[0].id = 'P';
    },
  );
});
void test('quantity cannot change just because value still balances', () => {
  witness(
    verifyMovements,
    {
      positions: [
        {
          key: 'p',
          unit: 'EA',
          status: 'consistent',
          opening: { quantity: '5', value: '10' },
          closing: { quantity: '4', value: '8' },
          computed: { quantity: '4', value: '8' },
          lines: [
            { row: 1, kind: 'opening', quantity: '5', value: '10' },
            { row: 2, kind: 'issue', quantity: '1', value: '2' },
            { row: 3, kind: 'closing', quantity: '4', value: '8' },
          ],
        },
      ],
      accounts: [],
    },
    (r) => {
      r.positions[0].lines![1].quantity = '2';
    },
  );
});
void test('cost, depreciation and impairment must tie out on the same asset', () => {
  witness(
    verifyAssetSections,
    {
      assets: [
        {
          status: 'read',
          amounts: {
            cost: 900,
            depreciation: 200,
            impairment: 100,
            carrying: 600,
          },
          rows: {
            cost: [1],
            depreciation: [2],
            impairment: [3],
            carrying: [4],
          },
        },
      ],
      accounts: [],
    },
    (r) => {
      r.assets[0].rows.carrying = [1];
    },
  );
});
void test('equal reciprocal balances cannot mask an unsupported cross-batch link', () => {
  witness(
    verifyBatches,
    {
      batches: [
        {
          status: 'ready',
          entries: {
            A: [
              {
                transactionId: 'a',
                row: 1,
                source: 0,
                debit: 37,
                credit: 0,
                net: 37,
              },
            ],
            B: [
              {
                transactionId: 'b',
                row: 1,
                source: 1,
                debit: 0,
                credit: 37,
                net: -37,
              },
            ],
          },
          relations: [
            {
              status: 'ready',
              residual: 0,
              net: { A: 37, B: -37 },
              members: { A: ['a'], B: ['b'] },
              rows: { A: [{ source: 0, row: 1 }], B: [{ source: 1, row: 1 }] },
            },
          ],
        },
      ],
    },
    (r) => {
      r.batches[0].relations[0].members.B = ['b2'];
    },
  );
});

void test('account agreement is scoped, never a default success for missing evidence', () => {
  const six = [19, 0, 9, 7, 21, 0];
  const state = (v: unknown) =>
    sectionAgreement(v as Parameters<typeof sectionAgreement>[0]);
  const line = {
    status: 'consistent',
    sections: [1],
    rows: [5],
    gl: six,
    tb: six,
  };
  assert.equal(state(line), 'verified');
  assert.equal(state({ ...line, status: 'held' }), 'not_applicable');
  assert.equal(state({ ...line, status: 'unrecognized' }), 'unknown');
  assert.equal(state({ ...line, tb: [19, 0, 10, 8, 21, 0] }), 'failed');
});
