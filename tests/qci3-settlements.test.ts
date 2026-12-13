import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile as bytes } from 'node:fs/promises';
import { allocationFixture } from '../audit/allocation/fixtures.ts';
import { bankFixture } from '../audit/bank/fixtures.ts';
import { balanceFixture } from '../audit/bank-balance/fixtures.ts';
import { finishedAdjustment } from '../audit/bank-adjustment/fixtures.ts';
import { intercompanyFixture } from '../audit/intercompany/fixtures.ts';
import { readFile } from '../lib/reconciliation/io.ts';
import { replayAllocation } from '../lib/reconciliation/allocation-io.ts';
import { replayAllocationAdvice } from '../lib/reconciliation/allocation-advice-io.ts';
import { replayBank } from '../lib/reconciliation/bank-io.ts';
import { replayBankBalances } from '../lib/reconciliation/bank-balance-io.ts';
import { replayBankAdjustments } from '../lib/reconciliation/bank-adjustment-io.ts';
import { replayBankStatement } from '../lib/reconciliation/bank-statement-lifecycle.ts';
import {
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';
import { replayClearing } from '../lib/reconciliation/clearing-io.ts';
import { replayClearingGroups } from '../lib/reconciliation/clearing-groups-io.ts';
import { replayIntercompany } from '../lib/reconciliation/intercompany-io.ts';
import {
  verifyAllocation,
  verifyAdvice,
} from '../lib/reconciliation/verification/capacity.ts';
import {
  verifyBank,
  verifyBalances,
  verifyAdjustments,
} from '../lib/reconciliation/verification/bank.ts';
import { verifyStatement } from '../lib/reconciliation/verification/statement.ts';
import { verifyClearing } from '../lib/reconciliation/verification/clearing.ts';
import { verifyIntercompany } from '../lib/reconciliation/verification/reciprocal.ts';

// Expected signs, amounts and members below come from the source rows, never
// from another reconciliation. Only opaque IDs/contexts come from the replay.
function planted<T>(
  result: T,
  verify: (value: T) => T,
  ...faults: ((value: T) => void)[]
) {
  const original = structuredClone(result);
  assert.equal(verify(result), result);
  assert.deepEqual(result, original);
  for (const change of faults) {
    const wrong = structuredClone(original);
    change(wrong);
    assert.throws(() => verify(wrong), /^Error: QCI3_(FAILED|UNKNOWN)$/);
  }
}

void test('capacity is bilateral and an open remittance neither decides nor spends', async () => {
  const state = await allocationFixture();
  const open = await replayAllocationAdvice(state);
  assert.deepEqual(
    open.review.items.map((i) => i.allocated),
    [0, 0, 0, 0],
  );
  planted(
    open.review,
    (review) => verifyAdvice(open.result, review),
    (x) => {
      x.lines[0].status = 'allocated';
    },
    (x) => {
      x.items[0].remaining = 60000;
    },
  );
  const [payment, first] = open.result.items;
  state.events.push({
    id: 'D1',
    type: 'allocate',
    context: open.result.context,
    at: '2026-10-01T12:00:00.000Z',
    note: 'Only the first line was accepted',
    links: [
      {
        paymentId: payment.id,
        invoiceId: first.id,
        amount: 40000,
        basis: {
          kind: 'remittance',
          reference: 'R1',
          proofId: open.result.proofs[0].id,
          reason: 'Exact named payment and invoice',
        },
      },
    ],
  });
  const { result } = await replayAllocation(state);
  assert.deepEqual(
    result.balances.map((b) => b.remaining),
    [60000, 0, 35000, 25000],
  );
  planted(
    result,
    (r) => verifyAllocation(state, r),
    (r) => {
      r.balances[1].remaining++;
    },
    (r) => {
      r.links[0].invoiceId = r.items[2].id;
    },
    (r) => {
      r.proofs[0].payment = 'P99';
    },
    (r) => {
      r.links.push({ ...r.links[0] });
    },
    (r) => {
      r.events[0].at = '2029-01-01T00:00:00.000Z';
    },
    (r) => {
      r.inventory.pop();
    },
  );
  // Counterfactual: coherent but over-capacity event and final ledger, then
  // an undo. The later release of capacity cannot legitimize the earlier use.
  const invalid = structuredClone(state);
  const event = invalid.events[0];
  assert(event.type === 'allocate');
  event.links[0].basis = {
    kind: 'accountant-review',
    reference: 'A',
    proofId: '',
    reason: 'Manual allocation',
  };
  event.links[0].amount = 40001;
  invalid.events.push({
    id: 'U1',
    context: event.context,
    type: 'undo',
    target: 'D1',
    at: event.at,
    note: 'Reverse decision',
  });
  const undone = { ...open.result, events: invalid.events };
  assert.throws(() => verifyAllocation(invalid, undone), /QCI3_FAILED/);
});

void test('equal-value swaps cannot clear distinct groups, with or without isolated faults', async () => {
  const head =
    'Posting ID,Clearing Reference,Date,Amount,Account,Currency,Description';
  const movement = (id: string, ref: string, n: string) =>
    [id, ref, '2026-09-06', n, '2150', 'SAR', 'Synthetic'].join(',');
  for (const amount of ['0.01', '7.50', '۱۲.۵۰', '1500']) {
    const lines = [
      movement('P1', '01', amount),
      movement('P2', '01', '-' + amount),
      movement('P3', '02', amount),
      movement('P4', '02', '-' + amount),
    ];
    for (const order of [lines, [lines[2], lines[0], lines[3], lines[1]]]) {
      const file = await readFile(
        'groups.csv',
        new TextEncoder().encode([head, ...order].join('\n') + '\n').buffer,
      );
      const state = {
        file,
        reading: clearingDemoReading,
        scope: clearingDemoScope,
        events: [],
      };
      const { result } = await replayClearing(state);
      assert.deepEqual(
        result.cases.map((c) => c.status),
        ['cleared', 'cleared'],
      );
      planted(
        result,
        (r) => verifyClearing(state, r),
        (r) => {
          const [a, b] = r.cases;
          [a.ids[1], b.ids[1]] = [b.ids[1], a.ids[1]];
        },
        (r) => {
          r.inventory.pop();
        },
        (r) => {
          r.scope.currency = 'USD';
        },
        (r) => {
          r.rows[0].date = '2026-10-01';
        },
        (r) => {
          r.rows[0].amount *= 2;
          r.rows[2].amount *= 2;
        },
      );
    }
    const file = await readFile(
      'groups.csv',
      new TextEncoder().encode(
        [head, ...lines, movement('P5', '01', '?')].join('\n') + '\n',
      ).buffer,
    );
    const state = {
      file,
      reading: clearingDemoReading,
      scope: clearingDemoScope,
    };
    const { result } = await replayClearingGroups(state);
    assert.deepEqual(
      result.groups.map((g) => g.status),
      ['review', 'cleared'],
    );
    planted(
      result,
      (r) => verifyClearing(state, r),
      (r) => {
        r.groups[0].status = 'cleared';
        r.groups[0].reasons = [];
        r.groups[0].connected = [];
      },
      (r) => {
        r.faulty = [];
      },
    );
  }
});

void test('bank movement, two balance bridges and accepted adjustments have separate claims', async () => {
  const bank = await replayBank(await bankFixture());
  assert.deepEqual(
    bank.result.records.map((m) => m.signed),
    [-101725, -100000, -1500, -225],
  );
  planted(
    bank.result,
    (r) => verifyBank(bank.state, r),
    (r) => {
      r.cases[0].cashIds[1] = r.cases[0].cashIds[0];
    },
    (r) => {
      r.records[2].parent = 'L2';
    },
    (r) => {
      r.cases[0].status = 'matched-manual';
    },
    (r) => {
      r.records[0].valueDate = '2026-11-01';
    },
    (r) => {
      r.inventory.pop();
    },
  );
  const balance = await replayBankBalances(await balanceFixture());
  assert.deepEqual(
    balance.result.components.map((c) => c.closing),
    [98275, 98275],
  );
  planted(
    balance.result,
    (r) => verifyBalances(balance.state, r),
    (r) => {
      for (const c of r.components) {
        assert(c.opening !== null && c.closing !== null);
        c.opening++;
        c.closing++;
      }
    },
    (r) => {
      r.components[1].movementIds.pop();
    },
  );
  const adjusted = await replayBankAdjustments(
    (await finishedAdjustment()).state,
  );
  assert.equal(adjusted.result.endpoints[1].adjustedBank, 190000);
  planted(
    adjusted.result,
    (r) => verifyAdjustments(adjusted.state, r),
    (r) => {
      r.endpoints[1].bankItemIds = [];
    },
    (r) => {
      r.endpoints[1].adjustedCash = 200000;
    },
    (r) => {
      r.lifecycles[0].status = 'rejected';
    },
  );
});

void test('native statement automatic members require a unique common reference, value and direction', async () => {
  const file = async (name: string) => {
    const b = await bytes(
      new URL(
        '../audit/bank-statement-foundation/frozen/' + name,
        import.meta.url,
      ),
    );
    return {
      name,
      sha256: createHash('sha256').update(b).digest('hex'),
      original: Uint8Array.from(b).buffer,
    };
  };
  const { result } = await replayBankStatement({
    version: 'bank-statement-lifecycle-1',
    files: [await file('BS04-statement.pdf'), await file('BS04-cashbook.csv')],
    scope: { currency: null, period: null, confirmedClosing: null },
    decisions: [],
  });
  assert.equal(result.match.cashbook[0].amount, 998781);
  assert(result.match.auto.length > 0);
  planted(
    result.match,
    (m) => verifyStatement(result.reading, result.scope, m),
    (m) => {
      m.auto[0].reference = 'OTHER';
    },
    (m) => {
      m.auto.push({ ...m.auto[0] });
    },
    (m) => {
      m.movements.pop();
    },
  );
});

void test('reciprocal gross claims cannot transfer parties, dates, dimensions, approvals or members', async () => {
  const { state, result } = await replayIntercompany(
    await intercompanyFixture('pending'),
  );
  assert.deepEqual(
    result.left.map((e) => e.net),
    [10000, -3000, 0],
  );
  assert.deepEqual(
    result.right.map((e) => e.net),
    [-10000, 3000, 0],
  );
  planted(
    result,
    (r) => verifyIntercompany(state, r),
    (r) => {
      r.pairs[0].right = r.pairs[1].right;
    },
    (r) => {
      r.pairs[0].members[0].dimensions = 'department=09';
    },
    (r) => {
      r.pairs[0].review = 'accepted';
    },
    (r) => {
      r.scope.end = '2026-10-31';
    },
    (r) => {
      r.left[0].debit++;
      r.left[0].credit++;
    },
    (r) => {
      r.totals![0].net = 0;
    },
    // The third reciprocal pair has zero debit and credit on both sides.
    // Dropping it preserves every total and all surviving links.
    (r) => {
      r.left.pop();
      r.right.pop();
      r.relations.pop();
      r.pairs.pop();
    },
    (r) => {
      r.left = [];
      r.right = [];
      r.relations = [];
      r.pairs = [];
      r.totals = r.totals!.map(() => ({ debit: 0, credit: 0, net: 0 }));
      r.status = 'consistent-with-evidence';
    },
    (r) => {
      r.relations[0].reference = 'Other relationship';
    },
    (r) => {
      r.pairs[0].right = null;
    },
    (r) => {
      r.pairs[0].members[0].debit = 0;
    },
  );
});

void test('a bank flag cannot cancel cutoff, policy limits, reversal ownership or an undo', async () => {
  for (const name of [
    'timing-after-cutoff',
    'within-period-booking-difference',
    'balanced-policy-conflict',
    'balanced-extra-members',
    'reversal-wrong-origin',
    'balanced-partial-reversal',
    'over-member-limit',
  ]) {
    const { state, result } = await replayBank(await bankFixture(name));
    assert.equal(result.status, 'needs-review', name);
    planted(
      result,
      (r) => verifyBank(state, r),
      (r) => {
        for (const c of r.cases)
          if (c.status === 'needs-review') {
            assert.equal(c.deltaMinor, 0);
            Object.assign(c, {
              status: 'matched-evidence',
              reason: 'explicit-identity',
              timingReview: false,
              eligible: true,
            });
          }
        r.status = 'movements-consistent';
      },
    );
  }
  const { state, result } = await replayBank(
    await bankFixture('outgoing-fees'),
  );
  const { bankIds, cashIds } = result.cases[0];
  state.events.push({
    id: 'U1',
    type: 'undo',
    context: result.context,
    at: '2026-10-01T12:00:00.000Z',
    reference: 'Synthetic',
    note: 'Request further evidence',
    bankIds,
    cashIds,
  });
  const reopened = await replayBank(state);
  assert.equal(reopened.result.cases[0].status, 'needs-review');
  assert.throws(
    () => verifyBank(state, { ...result, events: state.events }),
    /QCI3_FAILED/,
  );
});

void test('the entire clearing reference, header role and connected bad rows constrain a zero pair', async () => {
  const heading =
    'Posting ID,Clearing Reference,Date,Amount,Account,Currency,Description';
  const row = (id: string, value: string, ref = 'KEY1') =>
    [id, ref, '2026-09-02', value, '2150', 'SAR', 'Test'].join(',');
  const pair = [row('P01', '25'), row('P02', '-25')];
  const fixture = async (rows: string[], head = heading) => ({
    file: await readFile(
      'bucket.csv',
      new TextEncoder().encode([head, ...rows, ''].join('\n')).buffer,
    ),
    reading: clearingDemoReading,
    scope: clearingDemoScope,
  });
  const noRole = await replayClearing({
    ...(await fixture(
      pair,
      heading.replace('Clearing Reference', 'Free text'),
    )),
    events: [],
  });
  assert.equal(noRole.result.cases[0].reason, 'unverified-reference-role');
  planted(
    noRole.result,
    (r) => verifyClearing(noRole.state, r),
    (r) => {
      Object.assign(r.cases[0], {
        status: 'cleared',
        reason: 'reference-zero',
        basis: 'explicit-reference',
      });
    },
  );
  const split = await replayClearingGroups(
    await fixture([...pair, row('P03', '1')]),
  );
  assert.equal(split.result.groups[0].net, 100);
  planted(
    split.result,
    (r) => verifyClearing(split.state, r),
    (r) => {
      const g = r.groups[0],
        last = g.members.pop()!;
      r.groups.push({ ...g, id: 'group:' + last.id, members: [last] });
      Object.assign(g, { net: 0, reasons: [], status: 'cleared' });
    },
  );
  const dup = await replayClearingGroups(
    await fixture([pair[0], pair[0], row('P02', '-50')]),
  );
  assert.deepEqual(dup.result.groups[0].duplicates, [[2, 3]]);
  planted(
    dup.result,
    (r) => verifyClearing(dup.state, r),
    (r) => {
      Object.assign(r.groups[0], {
        duplicates: [],
        reasons: [],
        status: 'cleared',
      });
    },
  );
  for (const reference of ['KEY1', 'P01', '']) {
    const bad = await replayClearingGroups(
      await fixture([...pair, row('P03', '?', reference)]),
    );
    assert.equal(bad.result.groups[0].status, 'review');
    planted(
      bad.result,
      (r) => verifyClearing(bad.state, r),
      (r) => {
        Object.assign(r.faulty[0], { isolated: true, keys: [] });
        Object.assign(r.groups[0], {
          connected: [],
          reasons: [],
          status: 'cleared',
        });
      },
    );
  }
});
