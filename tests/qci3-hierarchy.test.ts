import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import type {
  FinHInput,
  FinHResult,
} from '../lib/reconciliation/tb-financial-hierarchy.ts';
import type { FinHReplayInput } from '../lib/reconciliation/tb-financial-hierarchy-io.ts';

// Plant one fault at a time in the engine used by replay and the page.
// Only this test process sees the mutant. No source or frozen file is edited.
const moduleURL = new URL(
  '../lib/reconciliation/tb-financial-hierarchy.ts',
  import.meta.url,
);
const hook = registerHooks({
  load(url, context, next) {
    if (url !== moduleURL.href) return next(url, context);
    const original = readFileSync(moduleURL, 'utf8');
    const issue = 'issues.push({ code, source, row, field });';
    assert.equal(original.split(issue).length, 2);
    const source = original.replace(
      issue,
      "if (!input.files[0].name.startsWith('ignore-')) " + issue,
    );
    const anchor = 'const parsed = readCSV(text);';
    assert.equal(source.split(anchor).length, 2);
    return {
      format: 'module-typescript',
      shortCircuit: true,
      source: source.replace(
        anchor,
        anchor +
          `
        if (file.name.startsWith('drop-'))
          parsed.records = parsed.records.filter(({raw}) =>
            !raw.includes('0099') && !raw.includes('ZERO'));
      `,
      ),
    };
  },
});
const { reconcileFinancialHierarchy } =
  await import('../lib/reconciliation/tb-financial-hierarchy.ts');
hook.deregister();
const { replayFinancialHierarchy } =
  await import('../lib/reconciliation/tb-financial-hierarchy-io.ts');
const { verifyHierarchy } =
  await import('../lib/reconciliation/verification/sections.ts');
const { validateWorkerValue } =
  await import('../lib/reconciliation/protocol.ts');

const root = 'audit/tb-financial-hierarchy/';
const { scope, sourceRoles, expectedStory } = JSON.parse(
  readFileSync(root + 'contract.json', 'utf8'),
);
function request(id = 'positive-nested', prefix = ''): FinHReplayInput {
  const files = sourceRoles.map((role: string) => {
    const bytes = readFileSync(root + 'frozen/' + id + '/' + role + '.csv');
    return {
      name: prefix + role + '.csv',
      original: Uint8Array.from(bytes).buffer,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  });
  return {
    files,
    readings: sourceRoles.map((role: string) => ({
      role,
      family: 'tb-financial-hierarchy-1',
      confirmed: true,
    })),
    scope: { confirmed: true, fields: scope },
  };
}

function unchecked(input: FinHReplayInput) {
  const files = input.files.map(({ name, original, sha256 }) => ({
    name,
    bytes: new Uint8Array(original),
    sha256,
  })) as FinHInput['files'];
  const result = reconcileFinancialHierarchy({ ...input, files });
  assert.equal(result.status, 'eligible');
  assert.equal(result.facts?.debitMinor, 130000);
  validateWorkerValue(
    'tb-financial-hierarchy-reconcile',
    { state: input, result },
    input,
  );
  return result;
}

void test('FIN-1 cannot omit the explicit zero from all four originals, even when page and Worker agree', async () => {
  const input = request('positive-nested', 'drop-');
  const result = unchecked(input);
  assert.deepEqual(expectedStory.members.ZERO, ['0099|branch=10']);
  assert.equal(result.facts?.members.ZERO, undefined);
  await assert.rejects(replayFinancialHierarchy(input), /QCI3_FAILED/);
});

for (const id of [
  'equal-amount-wrong-owner',
  'wrong-classification-balanced',
  'expired-proof',
  'foreign-scope',
  'missing-parent',
  'missing-zero-leaf',
  'late-unknown-row',
])
  void test(
    'FIN-1 cannot promote a blocked source by dropping issues: ' + id,
    async () => {
      assert.equal(
        (await replayFinancialHierarchy(request(id))).result.status,
        'blocked',
      );
      const input = request(id, 'ignore-');
      unchecked(input);
      await assert.rejects(replayFinancialHierarchy(input), /QCI3_FAILED/);
    },
  );

void test('FIN-1 preserved source order, including reordered records and quoted text', async () => {
  for (const id of ['positive-nested', 'positive-reordered']) {
    const { result } = await replayFinancialHierarchy(request(id));
    assert.equal(result.status, 'eligible');
    assert.deepEqual(result.facts, expectedStory);
  }
  const quoted = request();
  const statement = quoted.files[3];
  const text = new TextDecoder()
    .decode(statement.original)
    .replace(
      'Synthetic financial position',
      '"Position, ""group""\r\ncontinued"',
    );
  statement.original = new TextEncoder().encode(text).buffer;
  statement.sha256 = createHash('sha256').update(text).digest('hex');
  const { result } = await replayFinancialHierarchy(quoted);
  assert.equal(result.nodes[0].label, 'Position, "group"\r\ncontinued');
  assert.deepEqual(result.facts, expectedStory);
});

const faults: Record<string, (r: FinHResult) => void> = {
  'a leaf cannot also present its parent as an allocated row': (r) => {
    r.lines[0].id = 'CASH';
  },
  'equal cash contributions with swapped dimensions': (r) => {
    [r.lines[0].members, r.lines[1].members] = [
      r.lines[1].members,
      r.lines[0].members,
    ];
    const { members } = r.facts!;
    [members['CASH-A'], members['CASH-B']] = [
      members['CASH-B'],
      members['CASH-A'],
    ];
  },
  'zero leaf omitted from control': (r) => {
    r.controls[0].children = r.controls[0].children.filter(
      (id) => id !== 'ZERO',
    );
  },
  'equal and opposite sides counted twice': (r) => {
    r.tb!.debit =
      r.tb!.credit =
      r.facts!.debitMinor =
      r.facts!.creditMinor =
        260000;
  },
  'cash and capital overstated while equation holds': (r) => {
    for (const cats of [
      r.categories!.reported,
      r.categories!.calculated,
      r.facts!.categoryMinor,
    ]) {
      cats['current-asset'] = 220000;
      cats.equity = 170000;
    }
  },
  'incorrect evidence row': (r) => {
    r.lines[0].members[0].evidenceRow = 3;
  },
  'missing facts': (r) => {
    r.facts = null;
  },
};
for (const [name, plant] of Object.entries(faults))
  void test('FIN-1 ' + name, async () => {
    const { result, state } = await replayFinancialHierarchy(request());
    assert.equal(verifyHierarchy(result, state), result);
    plant(result);
    assert.throws(() => verifyHierarchy(result, state), /QCI3_FAILED/);
  });
