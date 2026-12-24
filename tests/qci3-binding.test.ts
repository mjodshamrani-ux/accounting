import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  clearingDemo,
  clearingDemoScope,
  clearingDemoReading,
} from '../lib/reconciliation/clearing-demo.ts';
import {
  replayClearing,
  saveClearing,
  restoreClearing,
} from '../lib/reconciliation/clearing-io.ts';
import {
  createWorkerClient,
  type WorkerPort,
} from '../lib/reconciliation/worker-client.ts';

import { reconcileClearing } from '../lib/reconciliation/clearing.ts';
import {
  demoFiles,
  demoMappings,
  demoScope,
} from '../lib/reconciliation/demo.ts';
import { saveSession, restoreSession } from '../lib/reconciliation/session.ts';
import { readFile as bytes, readdir } from 'node:fs/promises';
import { readIntercompanyFile } from '../lib/reconciliation/intercompany-source.ts';
import {
  IC_BATCH_VERSION,
  type IntercompanyBatchInput,
} from '../lib/reconciliation/intercompany-batch.ts';
import { replayIntercompanyBatches } from '../lib/reconciliation/intercompany-batch-io.ts';

function submit(action: string, payload: unknown, reply: unknown) {
  const port: WorkerPort = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate() {},
    postMessage(m) {
      queueMicrotask(() =>
        this.onmessage?.call(
          this as unknown as Worker,
          {
            data: {
              ...(m as object),
              ok: true,
              value: structuredClone(reply),
            },
          } as MessageEvent,
        ),
      );
    },
  };

  return createWorkerClient(() => port).request(action, payload);
}

void test('bind native clearing and restoration even when a plausible worker returns a different original', async () => {
  const file = await readFile(
    'c.csv',
    new TextEncoder().encode(clearingDemo).buffer,
  );
  const input = {
    file,
    reading: clearingDemoReading,
    scope: clearingDemoScope,
    events: [],
  };
  const saved = await saveClearing(input);
  for (const restore of [false, true]) {
    const good = restore
      ? await restoreClearing(saved)
      : await replayClearing(input);
    assert.equal(good.result.cases.find((c) => c.reference === 'C001')?.net, 0);
    for (const plant of ['none', 'case', 'original', 'scope']) {
      const reply = structuredClone(good);
      if (plant === 'case') reply.result.cases[0].net = 1;
      if (plant === 'original')
        new Uint8Array(reply.state.file.original!)[0] ^= 1;
      if (plant === 'scope')
        reply.state.scope.account = reply.result.scope.account = 'alternative';
      const request = submit(
        restore ? 'clearing-restore' : 'clearing-reconcile',
        restore ? { buffer: saved } : input,
        reply,
      );
      if (plant === 'none') assert.deepEqual(await request, good);
      else await assert.rejects(request, /تعارضت النتيجة|تعذّر التحقق/);
    }
  }
});

void test('a stale parsed sheet cannot settle an open item even with the correct original and hash', async () => {
  const file = await readFile(
    'open.csv',
    new TextEncoder().encode(clearingDemo).buffer,
  );
  const input = {
    file,
    scope: clearingDemoScope,
    reading: clearingDemoReading,
    events: [],
  };
  const { state, result } = await replayClearing(input);
  const saved = await saveClearing(input);
  assert.equal(result.cases.find((c) => c.reference === 'C003')?.net, 1000);
  state.file.sheets[0].rows[9][3] = '-100.00';
  const altered = reconcileClearing(state);
  assert.equal(
    altered.cases.find((c) => c.reference === 'C003')?.status,
    'cleared',
  );
  for (const restore of [false, true]) {
    await assert.rejects(
      submit(
        restore ? 'clearing-restore' : 'clearing-reconcile',
        restore ? { buffer: saved } : input,
        { state, result: altered },
      ),
      /تعارضت النتيجة/,
    );
  }
  // A stale caller cache is disposable too. Preserve work tied to the real bytes.
  const native = await submit(
    'clearing-reconcile',
    state,
    await replayClearing(input),
  );
  assert.deepEqual(native, { state: input, result });
});

void test('restoring a supplier session binds its reading, review and explicit reset of approval', async () => {
  const input = {
    files: demoFiles,
    scope: { ...demoScope, confirmed: true, coverageConfirmed: true },
    mappings: demoMappings,
    review: { name: 'Demo', notes: '', checked: true },
    events: [],
    rejected: [],
    decisions: [],
  };
  const buffer = await saveSession(input);
  const good = await restoreSession(buffer);
  assert.equal(good.review.checked, false);
  assert.deepEqual(await submit('restore-session', { buffer }, good), good);
  const other = structuredClone(input);
  other.mappings[0].description = -1;
  const different = await restoreSession(await saveSession(other));
  assert.deepEqual(different.files, good.files);
  for (const reply of [
    different,
    { ...good, review: { ...good.review, checked: true } },
    { ...good, review: { ...good.review, notes: 'Changed' } },
  ])
    await assert.rejects(
      submit('restore-session', { buffer }, reply),
      /تعارضت النتيجة/,
    );
});

async function batch(id: string): Promise<IntercompanyBatchInput> {
  const dir = new URL(
    '../audit/intercompany-batch-foundation/frozen/',
    import.meta.url,
  );
  const names = (await readdir(dir))
    .filter((n) => n.startsWith(id + '-') && n.endsWith('.csv'))
    .sort();
  const files = [];
  for (const n of names)
    files.push(
      await readIntercompanyFile(
        n,
        Uint8Array.from(await bytes(new URL(n, dir))).buffer,
      ),
    );
  return {
    files,
    readings: names.map((n) => ({
      sheet: 0,
      role: n.endsWith('-batches.csv')
        ? 'batch-declaration'
        : n.endsWith('-relations.csv')
          ? 'relation-members'
          : 'entity-ledger',
      family: IC_BATCH_VERSION,
      confirmed: true,
    })),
  };
}
void test('a complete but unrelated intercompany batch cannot lift AG from blocked to ready', async () => {
  const request = await batch('I07');
  const expected = await replayIntercompanyBatches(request);
  const other = await replayIntercompanyBatches(await batch('I10'));
  assert.equal(
    expected.result.batches.find((b) => b.id === 'AG')?.status,
    'blocked',
  );
  assert.equal(
    other.result.batches.find((b) => b.id === 'AG')?.status,
    'ready',
  );
  const action = 'intercompany-batch-reconcile';
  await assert.rejects(submit(action, request, other), /تعارضت النتيجة/);
  const accepted = submit(action, request, expected);
  request.files.reverse();
  assert.deepEqual(await accepted, expected);
});

void test('protocol reconstruction is pinned to physical position, payroll and company sources', async () => {
  const { finishedFinancial } =
    await import('../audit/tb-financial/fixtures.ts');
  const { payrollFixture } = await import('../audit/payroll/fixtures.ts');
  const { intercompanyFixture } =
    await import('../audit/intercompany/fixtures.ts');
  const { replayFinancialPosition } =
    await import('../lib/reconciliation/tb-financial-io.ts');
  const { replayPayroll } = await import('../lib/reconciliation/payroll-io.ts');
  const { replayIntercompany } =
    await import('../lib/reconciliation/intercompany-io.ts');
  const samples = [
    [
      'tb-financial-reconcile',
      await replayFinancialPosition(
        (await finishedFinancial('whole-post-closing')).state,
      ),
    ],
    ['payroll-reconcile', await replayPayroll((await payrollFixture()).state)],
    [
      'intercompany-reconcile',
      await replayIntercompany(await intercompanyFixture('pending')),
    ],
  ] as const;
  for (const [action, sample] of samples) {
    const request = structuredClone(sample.state);
    assert.deepEqual(await submit(action, request, sample), sample);
    const altered = structuredClone(sample);
    altered.state.files[0].sheets[0].rows[1][0] = 'replaced';
    await assert.rejects(submit(action, request, altered), /تعارضت النتيجة/);
    const shift = structuredClone(sample);
    new Uint8Array(shift.state.files[1].original!)[0] ^= 1;
    await assert.rejects(submit(action, request, shift), /تعارضت النتيجة/);
  }
});
