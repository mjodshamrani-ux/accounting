import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION } from '../../lib/brand.ts';
import { ENGINE_VERSION } from '../../lib/reconciliation/types.ts';
import { QCI_DURATION_BUCKETS, QCI_REPORT_RELEASES_V1 } from '../../lib/qci/schema.ts';
import { createTechnicalStore } from './store.mjs';
import { summarizeDay } from './metrics.mjs';
import { syntheticAttempts } from './seed.mjs';

const DAY = 86_400_000;
const midnight = Date.UTC(2026, 11, 12);
const start = {
  v: 1, purpose: 'technical', contract_version: 'qci-v1',
  app_version: APP_VERSION, engine_version: ENGINE_VERSION,
  operation: 'read', workspace: 'bank', subfamily: 'bank-sheet', phase: 'read',
  kind: 'started', status: 'unknown', code: 'NONE', duration_bucket: 'unknown',
  size_bucket: '1-4MiB', row_bucket: '1001-5000', format: 'xlsx', example_state: 'real',
};
const done = { kind: 'terminal', status: 'completed', duration_bucket: '<1s' };
const fault = { ...done, status: 'timeout', code: 'WORKER_TIMEOUT' };
const event = (i, changes) => ({
  ...start, attempt_nonce: i.toString(16).padStart(32, '0'), ...changes,
});

function setup(t, options = {}) {
  let time = midnight;
  let n = 0;
  const db = createTechnicalStore({ now: () => time, ...options });
  t.after(db.close);
  return {
    ...db,
    clock: offset => { time = midnight + offset; },
    add: (count, changes, terminal = done) => {
      for (let index = 0; index < count; index++) {
        const initial = event(++n, changes);
        db.ingest(initial);
        if (terminal) db.ingest({ ...initial, ...terminal });
      }
    },
  };
}

await test('only current exact technical events reach the isolated quota or founder boundary', t => {
  const { ingest, snapshot, clock } = setup(t, { dailyLimit: 10 });
  const valid = event(1);
  for (const key of Object.keys(valid)) {
    const partial = { ...valid };
    delete partial[key];
    assert.throws(() => ingest(partial), { code: 'invalid' });
    assert.throws(() => ingest({ ...valid, [key]: { cell: 'SYNTHETIC_PRIVATE' } }), { code: 'invalid' });
  }
  for (const changed of [
    { purpose: 'report' }, { app_version: '0.4.61' }, { code: 'UNKNOWN' },
    { consent_version: 'v0' }, { error: new Error('SYNTHETIC_PRIVATE') }, { v: 2 },
    { filename: 'SYNTHETIC_PRIVATE' }, { attempt_nonce: 'X'.repeat(32) },
    { ...done, code: 'SAVE_FAILED' }, { ...done, status: 'unknown' },
  ]) assert.throws(() => ingest({ ...valid, ...changed }), { code: 'invalid' });
  let getterCalls = 0;
  assert.throws(() => ingest({ ...valid, get format() { getterCalls++; return 'xlsx'; } }), { code: 'invalid' });
  assert.equal(getterCalls, 0);
  assert.deepEqual(snapshot().budget, { limit: 10 });
  const id = valid.attempt_nonce;
  ingest(valid);
  valid.workspace = 'SYNTHETIC_PRIVATE';
  for (let i = 2; i <= 10; i++) ingest(event(i));
  clock(2 * DAY);
  const view = snapshot();
  assert.equal(view.cohorts[0].releases[0].statuses.incomplete, 10);
  assert(!JSON.stringify(view).includes(id));
  assert.doesNotMatch(JSON.stringify(view), /SYNTHETIC_PRIVATE|attempt_nonce|until|signals|secret|digest/);
});

await test('FIFO, exact replay, immovable attribution and terminal refinements at capacity', t => {
  const { ingest, snapshot, clock } = setup(t, { dailyLimit: 10 });
  assert.throws(() => ingest(event(1, done)), { code: 'conflict' });
  for (let i = 1; i <= 10; i++) {
    assert.deepEqual(ingest(event(i)), { created: true });
    assert.deepEqual(ingest(event(i)), { created: false });
    assert.deepEqual(snapshot().budget, { limit: 10 });
  }
  assert.throws(() => ingest(event(11)), { code: 'limited' });
  assert.throws(() => ingest(event(1, { phase: 'compare' })), { code: 'conflict' });
  for (const change of [
    { workspace: 'ar' }, { operation: 'save' }, { engine_version: 'unknown' },
    { subfamily: 'default' }, { example_state: 'example' }, { example_state: 'unknown' },
  ]) assert.throws(() => ingest(event(1, { ...done, ...change })), { code: 'conflict' });
  const refined = { ...done, phase: 'compare', format: 'pdf', row_bucket: '<=100', size_bucket: 'over' };
  for (let i = 10; i >= 1; i--) {
    assert(ingest(event(i, refined)).created);
    assert(!ingest(event(i, refined)).created);
    assert.throws(() => ingest(event(i, fault)), { code: 'conflict' });
  }
  clock(2 * DAY);
  const view = snapshot();
  assert.equal(view.cohorts.length, 1);
  const [row] = view.cohorts;
  assert.deepEqual([row.row_bucket, row.size_bucket, row.format], ['1001-5000', '1-4MiB', 'xlsx']);
  assert.deepEqual(row.releases[0].phases, { compare: 10 });
  assert.deepEqual(row.releases[0].statuses, { completed: 10 });
  assert(!ingest(event(1, refined)).created);
  assert(!ingest(event(1)).created);
  assert.deepEqual(snapshot().budget, { limit: 10 });
  row.releases[0].statuses.completed = 999;
  assert.equal(snapshot().cohorts[0].releases[0].statuses.completed, 10);
});

await test('terminal-only refinements cannot segregate missing outcomes from the admitted denominator', t => {
  const { add, clock, snapshot } = setup(t);
  const incompleteMetadata = { format: 'unknown', size_bucket: 'unknown', row_bucket: 'unknown' };
  add(10, incompleteMetadata, { ...done, format: 'csv', row_bucket: '<=100', size_bucket: '<=100KiB' });
  add(10, incompleteMetadata, null);
  clock(2 * DAY);
  const { cohorts } = snapshot();
  assert.equal(cohorts.length, 1);
  const [row] = cohorts;
  assert(Object.keys(incompleteMetadata).every(key => row[key] === 'unknown'));
  assert.equal(row.releases[0].attempts, 20);
  assert.deepEqual(row.releases[0].statuses, { completed: 10, incomplete: 10 });
});

await test('last admissible millisecond, orphan expiry, sealed UTC bins, rollback and purge', t => {
  const { add, clock, snapshot, ingest, purge, close } = setup(t);
  clock(DAY - 1);
  add(20, {}, null);
  clock(2 * DAY - 2);
  for (let i = 1; i <= 10; i++) assert(ingest(event(i, done)).created);
  assert.deepEqual(snapshot().cohorts, []);
  clock(2 * DAY - 1);
  assert.throws(() => ingest(event(11, done)), { code: 'conflict' });
  assert.deepEqual(snapshot().cohorts, []);
  clock(2 * DAY);
  const sealed = snapshot();
  const [row] = sealed.cohorts;
  assert.equal(row.day, '2026-12-12');
  const [release] = row.releases;
  assert.deepEqual(release.statuses, { completed: 10, incomplete: 10 });
  assert.deepEqual([release.attempts, release.durationN, release.p50], [20, 10, '<1s']);
  clock(DAY);
  assert.throws(() => ingest(event(11, done)), { code: 'invalid' });
  clock(14 * DAY - 1);
  assert.deepEqual(snapshot(), sealed);
  clock(14 * DAY);
  purge();
  assert.deepEqual(snapshot().cohorts, []);
  assert.throws(() => ingest(event(1, done)), { code: 'conflict' });
  assert(ingest(event(1)).created); // no persistent tombstone after erasure
  close();
  assert.throws(snapshot, { code: 'invalid' });
  assert.throws(() => ingest(event(1)), { code: 'invalid' });
});

await test('small cells and their complements, joint margins, provenance partitions and no duration', t => {
  const { add, clock, snapshot } = setup(t);
  add(9, { example_state: 'example' });
  add(9, { example_state: 'unknown' });
  add(9, { size_bucket: 'over' });
  add(9, { row_bucket: 'over' });
  add(9, { format: 'pdf' });
  // Each visible margin would be 10/10 but the status × duration cells are 9/1.
  add(9, {});
  add(1, {}, { ...done, duration_bucket: '1-5s' });
  add(1, {}, fault);
  add(9, {}, { ...fault, duration_bucket: '1-5s' });
  add(10, { format: 'csv' }, null);
  clock(2 * DAY);
  const view = snapshot();
  assert.equal(view.cohorts.length, 2);
  const hidden = view.cohorts.find(c => c.format === 'xlsx').releases[0];
  assert.equal(hidden.attempts, 20);
  for (const name of ['statuses', 'durations', 'durationN', 'phases', 'p50', 'p95', 'failures']) {
    assert.equal(hidden[name], null);
  }
  assert.deepEqual(hidden.repeated, []);
  const incomplete = view.cohorts.find(c => c.format === 'csv').releases[0];
  assert.deepEqual([incomplete.durationN, incomplete.p50, incomplete.p95], [0, null, null]);
  assert.deepEqual(incomplete.failures, {});
});

await test('repeated technical signals need disjoint eligible adjacent days and the same phase', t => {
  const { add, clock, snapshot } = setup(t);
  for (const day of [0, 1, 3]) {
    clock(DAY * day);
    add(10, {}, fault);
    add(10, { format: 'pdf' }, { ...fault, phase: day === 0 ? 'prepare' : 'read' });
    add(10, { example_state: 'unknown' }, fault);
    add(10, { example_state: 'example' }, fault);
    add(10, { size_bucket: 'over' }, { ...fault, status: 'internal_fault', code: 'UNKNOWN' });
    add(day === 0 ? 9 : 10, { format: 'csv' }, fault);
  }
  clock(5 * DAY);
  const visible = snapshot().cohorts.filter(c => c.releases[0].repeated.length);
  assert.deepEqual(visible.map(c => [c.day, c.source, c.format, c.releases[0].repeated]),
    ['example', 'real'].map(source => ['2026-12-13', source, 'xlsx', ['WORKER_TIMEOUT']]));
  clock(14 * DAY);
  assert.deepEqual(snapshot().cohorts.filter(c => c.releases[0].repeated.length), visible);
});

await test('historical seeds isolated from current intake, fault comparisons require matched known strata', t => {
  const { snapshot, add, clock } = setup(t, { seed: true });
  const [bank, supplier, earlier] = snapshot().cohorts;
  assert.equal(bank.source, 'synthetic');
  assert.deepEqual(bank.recurring, ['WORKER_TIMEOUT']);
  assert.deepEqual(bank.releases.map(r => [r.attempts, r.durationN, r.p95, r.repeated]),
    [[100, 90, '5-15s', ['WORKER_TIMEOUT']], [100, 90, '15-45s', []]]);
  assert.equal(supplier.releases[0].statuses, null);
  assert.equal(earlier.releases.length, 1);
  for (const change of [{ phase: 'prepare' }, { format: 'pdf' }, { app_version: APP_VERSION },
    { engine_version: 'unknown' }, { row_bucket: 'over' }, { size_bucket: 'unknown' }]) {
    const { current } = syntheticAttempts();
    const altered = current.map(r => r.started.app_version === QCI_REPORT_RELEASES_V1[1].app
      ? { started: { ...r.started, ...change }, terminal: r.terminal && { ...r.terminal, ...change } } : r);
    assert(summarizeDay(0, altered, null, true).cohorts.every(c => !c.recurring.length));
  }
  add(10, {}, fault);
  clock(2 * DAY);
  const [ingested] = snapshot().cohorts;
  assert.equal(ingested.source, 'real');
  assert.deepEqual(ingested.releases[0].repeated, []);
  clock(14 * DAY);
  assert.deepEqual(snapshot().cohorts, []);
});

await test('a small hidden complement cannot be inferred from live usage or quota exhaustion', t => {
  const full = setup(t);
  const partial = setup(t);
  for (const sample of [full, partial]) sample.add(499, {});
  full.add(1, { example_state: 'example' });
  assert.throws(() => full.add(1, {}), { code: 'limited' });
  for (const offset of [0, DAY, 2 * DAY]) {
    full.clock(offset);
    partial.clock(offset);
    assert.deepEqual(full.snapshot(), partial.snapshot());
  }
  assert.equal(full.snapshot().cohorts[0].releases[0].attempts, 499);
  const one = setup(t, { dailyLimit: 1 });
  const before = one.snapshot();
  one.add(1, {});
  assert.deepEqual(one.snapshot(), before);
});

await test('published ordering cannot disclose the order of starts or outcomes', () => {
  const { current } = syntheticAttempts();
  const alternate = current.map(({ started, terminal }) => ({
    started, terminal: terminal?.status === 'blocked_by_contract'
      ? { ...terminal, phase: 'load', status: 'worker_fault', code: 'WORKER_CRASH' } : terminal,
  }));
  const serialize = rows => {
    const prior = summarizeDay(1, rows, null, true);
    return JSON.stringify(summarizeDay(2, rows, prior.signals, true).cohorts);
  };
  const ordered = serialize(alternate);
  assert.equal(serialize(alternate.reverse()), ordered);
  assert.equal(JSON.parse(ordered)[0].releases[0].app_version, APP_VERSION);
});

await test('generated overlapping attempts preserve denominators, status counts and nearest-rank buckets', t => {
  let seed = 131;
  const random = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(limit * seed / 2 ** 32);
  };
  for (let trial = 0; trial < 24; trial++) {
    const { ingest, snapshot, clock } = setup(t);
    const expected = [];
    const ordinals = [];
    const outcomes = [
      done, fault, { ...done, status: 'blocked_by_contract', code: 'READ_FAILED' },
      { ...done, status: 'invalid_input', code: 'EMPTY_FILE' },
      { ...done, status: 'cancelled', code: 'REQUEST_CANCELLED' },
      { ...done, status: 'worker_fault', code: 'WORKER_CRASH' },
      { ...done, status: 'validation_failed', code: 'RESPONSE_VALIDATION_FAILED' },
      { ...done, status: 'internal_fault', code: 'ENGINE_LOAD_FAILED' },
      { ...done, status: 'unknown', code: 'UNKNOWN' },
    ];
    for (const result of outcomes) {
      const ordinal = random(QCI_DURATION_BUCKETS.length);
      const n = 10 + random(30);
      for (let i = 0; i < n; i++) {
        const initial = event(expected.length + 1);
        assert(ingest(initial).created);
        const duration_bucket = QCI_DURATION_BUCKETS[ordinal];
        if (duration_bucket !== 'unknown') ordinals.push(ordinal);
        expected.push({ ...initial, ...result, duration_bucket });
      }
    }
    const pending = [...expected];
    while (pending.length) {
      const [terminal] = pending.splice(random(pending.length), 1);
      assert(ingest(terminal).created);
      for (let retry = random(4); retry > 0; retry--) assert(!ingest(terminal).created);
    }
    clock(2 * DAY);
    const [release] = snapshot().cohorts[0].releases;
    assert.equal(release.attempts, expected.length);
    for (const { status } of outcomes) {
      assert.equal(release.statuses[status], expected.filter(row => row.status === status).length);
    }
    assert.equal(release.durationN, ordinals.length);
    ordinals.sort((a, b) => a - b);
    for (const p of [50, 95]) {
      const index = ordinals.findIndex((_, i) => (i + 1) * 100 >= ordinals.length * p);
      assert.equal(release['p' + p], QCI_DURATION_BUCKETS[ordinals[index]] ?? null);
    }
  }
});
