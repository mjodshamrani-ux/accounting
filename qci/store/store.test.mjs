import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';
import { openStore, StoreError } from './index.mjs';
import { atLeast } from './policy.mjs';

const DAY = 86400000;
const START = Date.UTC(2026, 11, 12, 15);
const nonce = () => randomBytes(16).toString('hex');
const diagnostic = buildQciDiagnosticReport({
  workspace: 'bank', phase: 'read', operation: 'read', subfamily: 'bank-sheet',
  category_code: 'file_read_issue', status: 'internal_fault', code: 'READ_FAILED',
  format: 'xlsx', example_state: 'example',
});
const classify = {
  action: 'classify', classification: 'reader', severity: 'P1', owner: 'founder',
};
const advance = (status, proof = {}) => ({ action: 'advance', status, ...proof });
const repair = [
  advance('triage'), classify, advance('reproduction'), advance('root_cause'),
  advance('reference_test', { testRef: 'T-14' }), advance('fix', { fixCommit: 'a'.repeat(40) }),
  advance('verification', { verificationRef: 'CI-21' }), advance('ready'),
  advance('monitoring', { fixedVersion: diagnostic.app_version }),
];
const error = code => value => value instanceof StoreError && value.code === code;
function setup(t, options = {}) {
  let time = START;
  const store = openStore({ now: () => time, ...options });
  t.after(store.close);
  const add = (fields = {}, key = nonce()) => store.submit({ ...diagnostic, ...fields }, key);
  const all = () => store.list({ days: 90 });
  function change(mutation, { id, revision } = all()[0]) {
    return store.update({ id, revision, ...mutation });
  }
  return { store, add, all, change, advanceTime: delta => { time += delta; } };
}

function file(t, name = 'data.db') {
  const directory = mkdtempSync(join(tmpdir(), 'qci-store-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, name);
}
function inspect(filename, check) {
  const db = new DatabaseSync(filename);
  try { return check(db); } finally { db.close(); }
}

await test('strict report-only storage rejects planted fields, conflicting evidence and getter traps before charging', t => {
  const { store, add, all } = setup(t);
  let read = false;
  const trap = { ...diagnostic, get status() { read = true; return 'internal_fault'; } };
  assert.throws(() => store.submit(trap, nonce()), error('invalid'));
  assert.equal(read, false);
  for (const attack of [
    { purpose: 'technical' }, { note: 'PRIVATE-CANARY' }, { code: 'WORKER_TIMEOUT' },
    { category_code: ['other'] }, { owner: 'founder' }, { day: START }, { v: 2 },
    { workspace: 'bank\0private' }, { workspace: "'; DROP TABLE reports;--" },
  ]) assert.throws(() => add(attack), error('invalid'));
  assert.throws(() => add({}, 'PRIVATE-CANARY'), error('invalid'));
  assert.deepEqual(store.budget(), { used: 0, limit: 500, level: 0 });
  assert.deepEqual(all(), []);
  add();
  for (const fields of [
    { workspace: 'constructor' }, { days: '30' }, { offset: -1 }, { offset: 0.5 },
    { app_version: 'unknown' }, { format: "xlsx' OR 1" }, { '1=1 --': 'xlsx' },
    JSON.parse('{"__proto__":"source"}'), { phase: null },
  ]) assert.throws(() => store.list(fields), error('invalid'));
  for (const fields of [
    { ...classify, body: 'PRIVATE-CANARY' }, { ...classify, severity: 'high' },
    { ...classify, owner: 'PRIVATE-CANARY' }, advance('constructor'), advance('triage', { testRef: 'T-1' }),
  ]) assert.throws(() => changeBad(store, all()[0], fields), error('invalid'));
  function changeBad(api, item, mutation) {
    api.update({ id: item.id, revision: item.revision, ...mutation });
  }
  assert.equal(all()[0].revision, 1);
});

await test('one-time capabilities never appear in storage or admin projection, secret substitution fails', t => {
  const filename = file(t);
  const { store, add, all } = setup(t, { filename });
  const key = nonce();
  const a = add({}, key);
  const b = add();
  assert.match(a.id, /^[\w-]{22}$/);
  assert.match(a.secret, /^[\w-]{43}$/);
  assert.notEqual(a.id, b.id);
  assert.deepEqual(store.track(a.id, a.secret), { status: 'new' });
  for (const [id, secret] of [[a.id, b.secret], [b.id, a.secret], [all()[0].reportIds[0], a.secret], [a.id, '']]) {
    assert.equal(store.track(id, secret), null);
    assert.equal(store.remove(id, secret), false);
  }
  for (const value of [key, a.id, a.secret, b.id, b.secret]) {
    assert.equal(JSON.stringify(all()).includes(value), false);
    assert.equal(readFileSync(filename).includes(value), false);
    assert.equal(readFileSync(filename + '.erasures').includes(value), false);
  }
  assert.equal(store.remove(a.id, a.secret), true);
  assert.equal(store.remove(a.id, a.secret), false);
  assert.equal(store.track(a.id, a.secret), null);
  assert.deepEqual(store.track(b.id, b.secret), { status: 'new' });
  assert.equal(all()[0].count, 1);
  assert.throws(() => add({}, key), error('conflict'));
  assert.equal(store.budget().used, 2);
});

await test('quota, replay and rollover across writers, rejected admissions never consume a slot', t => {
  const filename = file(t);
  const opts = { filename, dailyLimit: 10 };
  const { add, store, advanceTime } = setup(t, opts);
  const other = setup(t, opts);
  const key = nonce();
  add({}, key);
  assert.throws(() => other.add({}, key), error('conflict'));
  for (let n = 2; n <= 10; n++) {
    other.add();
    assert.equal(store.budget().level, n >= 10 ? 100 : n >= 8 ? 80 : n >= 5 ? 50 : 0);
  }
  const rejected = nonce();
  assert.throws(() => add({}, rejected), error('limited'));
  advanceTime(DAY - 1);
  assert.equal(store.budget().used, 0);
  add({}, rejected);
  assert.throws(() => add({}, key), error('conflict'));
  advanceTime(1);
  add({}, key);
  assert.equal(store.budget().used, 2);
  assert.throws(() => other.store.budget(), error('invalid'));
});

await test('uncertain reports stay distinct, example and real never auto-join, single P0 outranks volume', t => {
  const { add, all, store } = setup(t);
  for (let n = 0; n < 100; n++) add();
  add({ example_state: 'real' });
  add({ format: 'pdf' });
  add({ category_code: 'wrong_match', status: 'completed', code: 'NONE' });
  for (let n = 0; n < 2; n++) {
    add({ status: 'unknown', code: 'UNKNOWN' });
    add({ subfamily: 'unknown' });
    add({ phase: 'unknown' });
  }
  assert.equal(all().length, 9);
  assert.equal(all()[0].severity, 'P0');
  assert.equal(all()[0].confidence, 'reported');
  assert.equal(all()[1].count, 101);
  assert.equal(all()[1].severity, 'P1');
  assert.equal(all()[1].reportIds.length, 50);
  assert.equal(all()[1].members.length, 50);
  const [subset] = store.list({ format: 'pdf', phase: 'read' });
  assert.equal(subset.count, 1);
  assert.deepEqual(subset.members, [{
    ref: subset.reportIds[0], day: '2026-12-12', workspace: 'bank', category_code: 'file_read_issue',
    app_version: diagnostic.app_version, format: 'pdf', subfamily: 'bank-sheet',
  }]);
  assert.equal(subset.reportIds[0], all()[1].reportIds[0]);
  assert.equal(store.list({ format: 'xlsx', example_state: 'example' })[1].count, 100);
  assert.equal(store.list({ example_state: 'real' })[0].count, 1);
  assert.deepEqual(store.list({ engine_version: 'unknown' }), []);
});

await test('active P0 warning survives date and workspace filters and clears on closure or deletion', t => {
  const { store, add, change, advanceTime } = setup(t);
  assert.equal(store.urgent(), false);
  const handle = add({ category_code: 'wrong_match' });
  assert.equal(store.urgent(), true);
  advanceTime(35 * DAY);
  assert.deepEqual(store.list(), []);
  assert.deepEqual(store.list({ days: 90, workspace: 'app' }), []);
  assert.equal(store.urgent(), true);
  for (const step of repair) change(step === classify ? { ...step, severity: 'P0' } : step);
  change(advance('closed'));
  assert.equal(store.urgent(), false);
  change(advance('reopened'));
  assert.equal(store.urgent(), true);
  assert.equal(store.remove(handle.id, handle.secret), true);
  assert.equal(store.urgent(), false);
});

await test('bounded issue pages have deterministic ties and never hide the final page', t => {
  const { add, store } = setup(t);
  for (let n = 0; n < 55; n++) add({ code: 'UNKNOWN', status: 'unknown' });
  const page1 = store.list();
  const page2 = store.list({ offset: 50 });
  assert.equal(page1.length, 50);
  assert.equal(page2.length, 5);
  assert.equal(new Set([...page1, ...page2].map(x => x.id)).size, 55);
  assert.deepEqual(store.list({ offset: 100 }), []);
});

await test('optimistic concurrency rejects stale edits after admin changes, grouping and deletion', t => {
  const filename = file(t);
  const { add, all, change } = setup(t, { filename });
  const other = setup(t, { filename });
  const a = add();
  const initial = all()[0];
  other.change(advance('triage'));
  assert.throws(() => change(classify, initial), error('conflict'));
  const afterAdmin = all()[0];
  other.add();
  assert.throws(() => change(classify, afterAdmin), error('conflict'));
  const afterAdd = all()[0];
  other.store.remove(a.id, a.secret);
  assert.throws(() => change(classify, afterAdd), error('conflict'));
  assert.equal(all()[0].status, 'triage');
});

await test('repair workflow enforces staged evidence, recurrence, first closure expiry and fresh proof on retriage', t => {
  const { store, add, all, change, advanceTime } = setup(t);
  const first = add();
  assert.throws(() => change(advance('ready')), error('conflict'));
  change(advance('triage'));
  assert.throws(() => change(advance('reproduction')), error('conflict'));
  change(advance('clarification'));
  for (const transition of repair) {
    if (['reference_test', 'fix', 'verification', 'monitoring'].includes(transition.status)) {
      assert.throws(() => change(advance(transition.status)), error('invalid'));
      const key = Object.keys(transition).at(-1);
      assert.throws(() => change({ ...transition, [key]: 'PRIVATE-CANARY' }), error('invalid'));
    }
    change(transition);
  }
  assert.equal(all()[0].confidence, 'verified');
  change(advance('closed'));
  assert.deepEqual(store.track(first.id, first.secret), { status: 'closed' });
  advanceTime(29 * DAY);
  const later = add();
  assert.equal(all()[0].status, 'reopened');
  assert.equal(all()[0].recurrences, 1);
  assert.equal(all()[0].confidence, 'reported');
  assert.equal(all()[0].history[0].action, 'recurrence');
  assert.equal(all()[0].history[0].fixedVersion, diagnostic.app_version);
  change(advance('triage'));
  assert.equal(all()[0].fixCommit, null);
  for (const transition of repair.slice(1, 7)) change(transition);
  change(advance('triage'));
  assert.equal(all()[0].testRef, null);
  const beforeExpiry = all()[0];
  assert.equal(beforeExpiry.count, 2);
  advanceTime(DAY);
  assert.equal(store.track(first.id, first.secret), null);
  assert.deepEqual(store.track(later.id, later.secret), { status: 'triage' });
  assert.equal(all()[0].count, 1);
  assert.throws(() => change(classify, beforeExpiry), error('conflict'));
  advanceTime(60 * DAY);
  assert.equal(all()[0].count, 1);
  advanceTime(29 * DAY);
  assert.deepEqual(all(), []);
  assert.equal(store.track(later.id, later.secret), null);
});

await test('first closure erases each original report even after reopening and reclosing, without extending the creation limit', t => {
  const filename = file(t);
  const { add, all, change, advanceTime, store } = setup(t, { filename });
  const first = add();
  const close = () => [...repair, advance('closed')].forEach(step => change(step));
  close();
  advanceTime(5 * DAY);
  const second = add();
  close();
  advanceTime(25 * DAY);
  assert.equal(store.track(first.id, first.secret), null);
  assert.equal(all()[0].count, 1);
  assert.deepEqual(store.track(second.id, second.secret), { status: 'closed' });
  advanceTime(5 * DAY);
  store.purge();
  assert.deepEqual(all(), []);
  inspect(filename, db => {
    for (const table of ['reports', 'issues', 'admin_audit', 'followup_secrets']) {
      assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get().n, 0);
    }
  });
  const late = add();
  advanceTime(89 * DAY);
  close();
  advanceTime(DAY);
  assert.equal(store.track(late.id, late.secret), null);
  assert.deepEqual(all(), []);
});

await test('older-version reports cannot reopen a newer release, comparisons are numeric', t => {
  const { add, all, change } = setup(t);
  assert.equal(atLeast('1.9.0', '1.10.0'), false);
  assert.equal(atLeast('1.0.0', '0.999.99'), true);
  add();
  for (const transition of repair.slice(0, -1)) change(transition);
  assert.throws(() => change(advance('monitoring', { fixedVersion: '0.0.0' })), error('conflict'));
  change(advance('monitoring', { fixedVersion: '999.1.0' }));
  add();
  assert.equal(all().length, 2);
  assert.ok(all().every(x => x.recurrences === 0));
});

await test('manual merges cannot mix examples, unknown provenance and real reports or invalidate either group on failure', t => {
  const { add, all, change } = setup(t);
  for (const example_state of ['example', 'unknown', 'real']) add({ example_state });
  const before = all();
  assert.equal(before.length, 3);
  for (const source of before) {
    for (const target of before) {
      if (target.id === source.id) continue;
      assert.throws(() => change({
        action: 'merge', targetId: target.id, targetRevision: target.revision,
      }, source), error('conflict'));
    }
  }
  assert.deepEqual(all(), before);
});

await test('manual merge and split preserve linkage, invalidate stale proofs, and cannot move unrelated reports', t => {
  const filename = file(t);
  const { store, all, change, add } = setup(t, { filename });
  const a = add();
  const first = all()[0];
  for (const transition of repair) change(transition);
  const source = all()[0];
  const b = add({ workspace: 'supplier', category_code: 'wrong_match' });
  const target = all()[0];
  const merge = { action: 'merge', targetId: target.id, targetRevision: target.revision };
  assert.throws(() => change({ ...merge, targetRevision: 99 }, source), error('conflict'));
  change(merge, source);
  assert.equal(all().length, 1);
  assert.equal(all()[0].id, target.id);
  assert.equal(all()[0].severity, 'P0');
  assert.equal(all()[0].status, 'triage');
  assert.equal(all()[0].fixCommit, null);
  assert.ok(all()[0].history.some(row => row.source === source.id && row.testRef === 'T-14'));
  assert.deepEqual(store.track(a.id, a.secret), { status: 'triage' });
  assert.throws(() => change({ action: 'split', reportId: a.id }), error('conflict'));
  change({ action: 'split', reportId: first.reportIds[0] });
  assert.equal(all().length, 2);
  assert.deepEqual(store.track(a.id, a.secret), { status: 'new' });
  assert.deepEqual(store.track(b.id, b.secret), { status: 'triage' });
  inspect(filename, db => assert.equal(db.prepare('SELECT count(*) n FROM moves').get().n, 2));
  add();
  assert.equal(all().length, 3);
  store.remove(a.id, a.secret);
  inspect(filename, db => assert.equal(db.prepare('SELECT count(*) n FROM moves').get().n, 0));
});

await test('restoring a pre-closure, pre-erasure snapshot cannot revive a capability or reclaim budget', t => {
  let time = START;
  const filename = file(t);
  const config = { filename, now: () => time };
  const snapshot = filename + '.before';
  const first = openStore(config);
  const a = first.submit(diagnostic, nonce());
  const b = first.submit(diagnostic, nonce());
  first.close();
  copyFileSync(filename, snapshot);
  const second = openStore(config);
  for (const transition of [...repair, advance('closed')]) {
    const { id, revision } = second.list()[0];
    second.update({ id, revision, ...transition });
  }
  second.remove(a.id, a.secret);
  const c = second.submit(diagnostic, nonce());
  second.close();
  copyFileSync(snapshot, filename);
  const recovered = openStore(config);
  assert.equal(recovered.track(a.id, a.secret), null);
  assert.equal(recovered.track(c.id, c.secret), null);
  assert.deepEqual(recovered.track(b.id, b.secret), { status: 'new' });
  assert.equal(recovered.list()[0].count, 1);
  assert.equal(recovered.budget().used, 3);
  recovered.close();
  time += 30 * DAY;
  copyFileSync(snapshot, filename);
  const deadline = openStore(config);
  assert.equal(deadline.track(b.id, b.secret), null);
  assert.deepEqual(deadline.list({ days: 90 }), []);
  deadline.close();
  time += 60 * DAY;
  copyFileSync(snapshot, filename);
  const expired = openStore(config);
  assert.deepEqual(expired.list({ days: 90 }), []);
  expired.close();
  inspect(filename + '.erasures', db => {
    for (const table of ['nonces', 'erasures', 'budget']) {
      assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get().n, 0);
    }
  });
});

await test('migration is private and idempotent, missing, mismatched or future ledger cannot be silently initialized', t => {
  const filename = file(t);
  const ledger = filename + '.erasures';
  const unrelated = file(t);
  for (const name of [filename, filename, unrelated]) openStore({ filename: name }).close();
  for (const name of [filename, ledger]) {
    assert.equal(statSync(name).mode & 0o777, 0o600);
    inspect(name, db => {
      assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1);
      assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'delete');
    });
  }
  chmodSync(ledger, 0o644);
  assert.throws(() => openStore({ filename }), error('invalid'));
  chmodSync(ledger, 0o600);
  inspect(ledger, db => db.exec('PRAGMA user_version=9'));
  assert.throws(() => openStore({ filename }), error('invalid'));
  copyFileSync(unrelated + '.erasures', ledger);
  assert.throws(() => openStore({ filename }), error('invalid'));
  rmSync(ledger);
  assert.throws(() => openStore({ filename }), error('invalid'));
});

await test('SQLite constraints reject injected taxonomy, broken foreign keys and direct closure without evidence', t => {
  const filename = file(t);
  const { add, store, change } = setup(t, { filename });
  const handle = add();
  change(advance('triage'));
  inspect(filename, db => {
    for (const mutation of [
      "UPDATE reports SET category_code='free text'",
      "UPDATE reports SET purpose='technical'",
      "UPDATE reports SET issue='orphan'",
      "UPDATE issues SET owner='private'",
      "UPDATE issues SET status='closed'",
      "UPDATE issues SET fixCommit='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaag'",
      "UPDATE followup_secrets SET digest='text'",
    ]) assert.throws(() => db.exec(mutation));
  });
  assert.equal(store.remove(handle.id, handle.secret), true);
  inspect(filename, db => {
    for (const table of ['issues', 'reports', 'followup_secrets', 'admin_audit', 'moves']) {
      assert.equal(db.prepare('SELECT count(*) n FROM ' + table).get().n, 0);
    }
  });
});

await test('planted transaction failures cannot charge without writing a report or record a false erasure', t => {
  const filename = file(t);
  const { store, add, all } = setup(t, { filename });
  const key = nonce();
  inspect(filename, db => db.exec(`CREATE TRIGGER fail_write BEFORE INSERT ON followup_secrets
    BEGIN SELECT RAISE(ABORT,'synthetic failure'); END`));
  assert.throws(() => add({}, key));
  assert.equal(store.budget().used, 0);
  assert.deepEqual(all(), []);
  inspect(filename, db => db.exec('DROP TRIGGER fail_write'));
  const handle = add({}, key);
  inspect(filename, db => db.exec(`CREATE TRIGGER fail_delete BEFORE DELETE ON reports
    BEGIN SELECT RAISE(ABORT,'synthetic failure'); END`));
  assert.throws(() => store.remove(handle.id, handle.secret));
  inspect(filename, db => db.exec('DROP TRIGGER fail_delete'));
  store.purge();
  assert.deepEqual(store.track(handle.id, handle.secret), { status: 'new' });
  assert.equal(store.remove(handle.id, handle.secret), true);
});
