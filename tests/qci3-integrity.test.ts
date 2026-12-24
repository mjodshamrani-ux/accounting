import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  createWorkerClient,
  type WorkerPort,
} from '../lib/reconciliation/worker-client.ts';
import {
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';
import type { ClearingInput } from '../lib/reconciliation/clearing.ts';
import { verifyClearing } from '../lib/reconciliation/verification/clearing.ts';
import {
  replayClearing,
  restoreClearing,
  saveClearing,
} from '../lib/reconciliation/clearing-io.ts';
import { exportClearingWorkpaper } from '../lib/reconciliation/clearing-sheet.ts';

// Two pairs offset exactly. One late posting leaves Alpha open by one minor
// unit. Beta was reopened by the reviewer and must stay open on restoration.
const rows = [
  'Posting ID,Clearing Reference,Date,Amount,Account,Currency,Description',
  'A1,Alpha,2026-09-02,42.02,2150,SAR,invoice',
  'B1,Beta,2026-09-04,42.02,2150,SAR,invoice',
  'A2,Alpha,2026-09-05,-42.02,2150,SAR,offset',
  'B2,Beta,2026-09-06,-42.02,2150,SAR,offset',
  'A3,Alpha,2026-09-28,0.01,2150,SAR,fee',
];
const csv = (lines = rows) =>
  new TextEncoder().encode(lines.join('\r\n') + '\r\n').buffer;
const name = 'period.csv';
const note = 'Separate confirmation required';
async function story() {
  const input: ClearingInput = {
    file: await readFile(name, csv()),
    scope: clearingDemoScope,
    reading: clearingDemoReading,
    events: [],
  };
  const { result } = await replayClearing(input);
  assert.deepEqual(
    result.cases.map((c) => [c.reference, c.status, c.net]),
    [
      ['Alpha', 'review', 1],
      ['Beta', 'cleared', 0],
    ],
  );
  input.events.push({
    action: 'reopen',
    ids: result.cases[1].ids,
    context: result.context,
    note,
  });
  return input;
}

void test('a second header cannot hide the last posting to clear a residual', async () => {
  const input = await story();
  const { result } = await replayClearing(input);
  const group = result.cases[0];
  group.ids.pop();
  Object.assign(group, {
    status: 'cleared',
    reason: 'reference-zero',
    basis: 'explicit-reference',
    net: 0,
  });
  result.rows.pop();
  result.total = 0;
  result.inventory[5].kind = 'header';
  assert.throws(() => verifyClearing(input, result), /QCI3_FAILED/);
});

void test('a Worker read must return the submitted period even across caller edits', async () => {
  const original = await readFile(name, csv());
  let reply = original;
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
            data: { ...(m as object), ok: true, value: structuredClone(reply) },
          } as MessageEvent,
        ),
      );
    },
  };
  const send = (buffer = csv()) =>
    createWorkerClient(() => port).request('read', { name, buffer });
  const submitted = csv();
  const pending = send(submitted);
  new Uint8Array(submitted).fill(0);
  assert.deepEqual(await pending, original);
  const changed = csv();
  new Uint8Array(changed)[0] ^= 1;
  for (const delimiter of [',', ';', '\t']) {
    const buffer = csv([
      '\uFEFFtitle',
      'id' + delimiter + 'amount',
      '"one""\ntwo"' + delimiter + '5',
      '',
    ]);
    reply = await readFile(name, buffer);
    assert.deepEqual(await send(buffer), reply);
    reply.sheets[0].rows[2][1] = '6';
    await assert.rejects(send(buffer), /تعارضت النتيجة/);
  }
  const shortened = structuredClone(original);
  shortened.sheets[0].rows.pop();
  for (reply of [
    shortened,
    await readFile(name, csv(rows.slice(0, -1))),
    { ...original, original: changed },
    { ...original, sha256: '0'.repeat(64) },
  ])
    await assert.rejects(send(), /تعارضت النتيجة/);
});

void test('restore and both workbook layers keep the original members, residual and reopening', async () => {
  const input = await story();
  const saved = await saveClearing(input);
  const { state, result } = await restoreClearing(saved);
  const hash = createHash('sha256').update(new Uint8Array(csv())).digest('hex');
  assert.equal(state.file.sha256, hash);
  assert.deepEqual(state.file.original, csv());
  assert.deepEqual(
    result.cases.map((c) => [c.reason, c.net, c.note]),
    [
      ['residual', 1, ''],
      ['reopened', 0, note],
    ],
  );
  const wrong = structuredClone(result);
  [wrong.cases[0].ids[0], wrong.cases[1].ids[0]] = [
    wrong.cases[1].ids[0],
    wrong.cases[0].ids[0],
  ];
  await assert.rejects(
    exportClearingWorkpaper(state, wrong, 'en'),
    /CLEARING_STALE_RESULT/,
  );
  const pending = exportClearingWorkpaper(state, result, 'en');
  state.events[0].note = 'Different later decision';
  state.file.name = 'next.csv';
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await pending);
  const table = (title: string) =>
    book
      .getWorksheet(title)!
      .getSheetValues()
      .slice(2)
      .map((r) => (r as unknown[]).slice(1));
  assert.deepEqual(
    table('Movements').map((r) => [r[1], r[2], r[5], r[8]]),
    [
      [2, 'A1', 4202, 'review'],
      [3, 'B1', 4202, 'review'],
      [4, 'A2', -4202, 'review'],
      [5, 'B2', -4202, 'review'],
      [6, 'A3', 1, 'review'],
    ],
  );
  assert.deepEqual(
    table('Membership').map((r) => [r[0], r[2]]),
    [2, 4, 6, 3, 5].map((row) => [
      'group:' + hash + ':0:' + (row % 2 ? 3 : 2),
      row,
    ]),
  );
  assert.deepEqual(
    table('Cases').map((r) => [r[4], r[5], r[6]]),
    [
      ['Alpha', 1, 3],
      ['Beta', 0, 2],
    ],
  );
  assert.equal(table('Decisions')[0][4], note);
  assert.deepEqual(
    table('Source inventory').map((r) => r.slice(3).join(',')),
    rows,
  );
  const front = book.worksheets[0].getSheetValues().flat();
  assert.ok(front.includes(name) && front.includes(note));
  assert.ok(
    !front.includes('next.csv') && !front.includes('Different later decision'),
  );
});

void test('a Worker may reuse only its own identical workbook, never the submitted cache', async (t) => {
  const { Worker } = await import('node:worker_threads');
  const { WORKER_CHANNEL } = await import('../lib/reconciliation/protocol.ts');
  const worker = new Worker(
    new URL('./helpers/gl-tb-binding-worker.mjs', import.meta.url),
  );
  t.after(async () => {
    await worker.terminate();
  });
  let id = 0;
  async function send(action: string, payload: unknown) {
    const response = once(worker, 'message');
    worker.postMessage({ channel: WORKER_CHANNEL, id: ++id, action, payload });
    const [reply] = await response;
    assert.equal(reply.id, id);
    return reply;
  }
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Lines').addRows(rows.map((r) => r.split(',')));
  const buffer = new Uint8Array(await book.xlsx.writeBuffer()).buffer;
  const load = async () => {
    const read = await send('read', { name: 'period.xlsx', buffer });
    assert.equal(read.ok, true);
    return read.value;
  };
  const run = (file: ClearingInput['file']) =>
    send('clearing-reconcile', {
      file,
      reading: clearingDemoReading,
      scope: clearingDemoScope,
      events: [],
    });
  const file = await load();
  file.sheets[0].rows.pop();
  const first = await run(file);
  assert.equal(first.ok, true);
  assert.equal(first.value.result.cases[0].net, 1);
  assert.equal(first.value.result.cases[0].status, 'review');
  assert.deepEqual((await run(file)).value, first.value);
  const swapped = await load();
  new Uint8Array(swapped.original)[0] ^= 1;
  assert.equal((await run(swapped)).ok, false);
  const falseHash = await load();
  falseHash.sha256 = '0'.repeat(64);
  assert.equal((await run(falseHash)).ok, false);
});

void test('clearing reuses a workbook once and replays after an intervening request', async (t) => {
  const { Worker } = await import('node:worker_threads');
  const { WORKER_CHANNEL } = await import('../lib/reconciliation/protocol.ts');
  const worker = new Worker(
    new URL('./helpers/qci3-clearing-worker.mjs', import.meta.url),
  );
  t.after(async () => {
    await worker.terminate();
  });

  let id = 0;
  const request = (action: string, payload: unknown) => ({
    channel: WORKER_CHANNEL,
    id: ++id,
    action,
    payload,
  });
  async function send(
    message: ReturnType<typeof request>,
    expectedDigests: number,
    intervening?: ReturnType<typeof request>,
  ) {
    const response = once(worker, 'message');
    worker.postMessage({ request: message, intervening });
    const [{ replies, digests }] = await response;
    assert.equal(digests, expectedDigests, message.action);
    assert.deepEqual(
      replies.map((reply: { id: number }) => reply.id),
      intervening ? [intervening.id, message.id] : [message.id],
    );
    for (const reply of replies) assert.equal(reply.ok, true, reply.error);
    return replies.at(-1).value;
  }

  const book = new ExcelJS.Workbook();
  book.addWorksheet('Lines').addRows(rows.map((row) => row.split(',')));
  const buffer = new Uint8Array(await book.xlsx.writeBuffer()).buffer;
  const filename = 'period.xlsx';
  const read = () => request('read', { name: filename, buffer });
  const ready = () => request('ready', {});
  const file = await readFile(filename, buffer);
  const input: ClearingInput = {
    file,
    reading: clearingDemoReading,
    scope: clearingDemoScope,
    events: [],
  };
  const expected = await replayClearing(input);
  const reconcile = (source: ClearingInput['file']) =>
    request('clearing-reconcile', { ...input, file: source });

  const first = await send(read(), 1);
  assert.deepEqual(first, file);
  assert.deepEqual(await send(reconcile(first), 0), expected);
  assert.deepEqual(await send(reconcile(first), 1), expected);

  const beforeReady = await send(read(), 1);
  assert.deepEqual(beforeReady, file);
  await send(ready(), 0);
  assert.deepEqual(await send(reconcile(beforeReady), 1), expected);

  const pending = await send(read(), 1, ready());
  assert.deepEqual(pending, file);
  assert.deepEqual(await send(reconcile(pending), 1), expected);
});
