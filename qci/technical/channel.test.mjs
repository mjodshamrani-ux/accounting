import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { APP_VERSION } from '../../lib/brand.ts';
import { ENGINE_VERSION } from '../../lib/reconciliation/types.ts';
import { observeLiveAttempts } from './live.ts';
import { delivery } from './channel.mjs';
import { handshake, match, project, trusted } from './protocol.mjs';
import { listen, technicalRoutes } from '../gateway.mjs';
import { createTechnicalStore } from './store.mjs';

// Use the exact preview binding for the real store, without modifying the
// static entry point or installing a mock financial engine.
const lifecycle = new URL('../../lib/qci/lifecycle.ts', import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './live.ts' && context.parentURL === lifecycle) {
      return { url: new URL('./live.ts', import.meta.url).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { createQciLifecycleStore } = await import(lifecycle);
hook.deregister();

const start = {
  v: 1, purpose: 'technical', app_version: APP_VERSION, engine_version: ENGINE_VERSION,
  contract_version: 'qci-v1', workspace: 'bank', operation: 'read', phase: 'read',
  attempt_nonce: 'f'.repeat(32), subfamily: 'bank-sheet', kind: 'started', status: 'unknown',
  code: 'NONE', duration_bucket: 'unknown', row_bucket: 'unknown', size_bucket: 'unknown',
  format: 'xlsx', example_state: 'example',
};
const end = { ...start, kind: 'terminal', status: 'completed', duration_bucket: 'over' };
const tick = () => new Promise(resolve => setImmediate(resolve));

await test('handshake pins source, origin, versions, capability, port count and exact shape on both sides', () => {
  const origin = 'http://127.0.0.1:1234';
  const source = {};
  const capability = 'a'.repeat(32);
  for (const [type, count] of [['bind', 1], ['ready', 0]]) {
    const data = handshake(type, capability);
    const good = { origin, source, isTrusted: true, data, ports: Array(count) };
    const check = input => trusted(input, origin, source, type, capability, count);
    assert(check(good));
    for (const mutation of [{ origin: origin + '0' }, { source: {} }, { source: null },
      { isTrusted: false }, { ports: Array(1 - count) }]) assert(!check({ ...good, ...mutation }));
    for (const patch of [{ type: 'rpc' }, { broker: 2 }, { schema: '1' }, { consent: 'report-v1' },
      { capability: 'b'.repeat(32) }, { extra: true }, { [Symbol()]: 0 }]) {
      assert(!check({ ...good, data: { ...data, ...patch } }));
    }
    const inherited = Object.create(data);
    assert(!match(inherited, data));
    let read = false;
    assert(!match({ ...data, get broker() { read = true; return 1; } }, data));
    assert(!read);
  }
});

await test('generated field corruption is rejected at the projection boundary', () => {
  for (const event of [start, end]) {
    assert.deepEqual(project(event), event);
    for (const field of Object.keys(event)) {
      const copy = { ...event };
      delete copy[field];
      assert.equal(project(copy), null);
      for (const value of [null, false, { cell: 42 }, ['x'], 'PRIVATE_CELL_7438']) {
        assert.equal(project({ ...event, [field]: value }), null);
      }
    }
    for (const injected of ['stack', 'raw', 'reference', 'id', 'consent', '__proto__', 'customer']) {
      assert.equal(project({ ...event, [injected]: 'PRIVATE' }), null);
    }
  }
  assert.equal(project({ ...start, operation: 'startup' }), null);
  assert.equal(project({ ...end, status: 'timeout', code: 'NONE' }), null);
});

await test('live-only lease excludes old starts and reverse settlements even under reentrant notification', async () => {
  const store = createQciLifecycleStore();
  const input = { workspace: 'bank', operation: 'compare', phase: 'compare' };
  const old = store.beginAttempt(input);
  const observed = [];
  let revoke = observeLiveAttempts(event => observed.push(event));
  try {
    assert.throws(() => observeLiveAttempts(() => {}));
    old.complete();
    assert.deepEqual(observed, []);
    const a = store.beginAttempt(input);
    const b = store.beginAttempt(input);
    b.complete();
    revoke();
    revoke = observeLiveAttempts(event => observed.push(event));
    a.complete();
    const nested = store.subscribe(() => {
      nested();
      revoke();
      revoke = observeLiveAttempts(event => observed.push(event));
    });
    const c = store.beginAttempt(input);
    c.complete();
    store.clearWorkspace('bank');
    assert.deepEqual(observed.map(e => [e.attempt_nonce, e.kind]), [
      [a.nonce, 'started'], [b.nonce, 'started'], [b.nonce, 'terminal'], [c.nonce, 'started'],
    ]);
    revoke();
    revoke = observeLiveAttempts(() => { throw new Error('observer unavailable'); });
    const value = Object.freeze({ preserved: true });
    assert.equal(await store.runLogicalOperation(input, async () => value), value);
    const failure = new Error('private');
    await assert.rejects(store.runLogicalOperation(input, async () => { throw failure; }), e => e === failure);
  } finally { revoke(); }
});

await test('bounded FIFO, no delivery before ready, no orphan replay or post-revoke microtask', async t => {
  const sent = [];
  const q = delivery(x => sent.push(x), () => assert.fail());
  t.after(q.close);
  q.enqueue(end);
  for (let i = 0; i < 1000; i++) {
    const attempt_nonce = i.toString(16).padStart(32, '0');
    q.enqueue({ ...start, attempt_nonce });
    q.enqueue({ ...end, attempt_nonce });
  }
  await tick();
  assert.equal(sent.length, 0);
  q.ready();
  for (let i = 0; i < 20; i++) {
    assert.equal(sent.length, i + 1);
    assert.equal(sent[i].event.kind, i % 2 ? 'terminal' : 'started');
    q.receive({ id: i + 1, result: 'ok' });
  }
  q.enqueue(start);
  q.close();
  await tick();
  assert.equal(sent.length, 20);
});

await test('retries reuse the exact event, expire, and never reschedule across revocation', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  let stops = 0;
  let now = 0;
  function make() {
    const q = delivery(m => sent.push(m), () => stops++, () => now);
    q.enqueue(start);
    q.ready();
    return q;
  }
  const retry = make();
  retry.receive({ id: 1, result: 'retry' });
  t.mock.timers.tick(251);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].event, sent[1].event);
  retry.receive({ id: 2, result: 'retry' });
  assert.equal(stops, 1);
  const revoked = make();
  revoked.receive({ id: 1, result: 'retry' });
  revoked.close();
  t.mock.timers.tick(1000);
  assert.equal(sent.length, 3);
  const delayed = make();
  delayed.receive({ id: 1, result: 'ok' });
  now += 301000;
  delayed.enqueue(end);
  await tick();
  assert.equal(sent.at(-1).event.kind, 'terminal');
  delayed.close();
  const pending = delivery(() => assert.fail(), () => stops++, () => now);
  pending.enqueue(start);
  now += 300000;
  pending.ready();
  assert.equal(stops, 2);
  const broken = delivery(() => assert.fail(), () => stops++, () => { throw new Error(); });
  broken.enqueue(start);
  assert.equal(stops, 3);
  const fake = make();
  fake.receive({ id: 2, result: 'ok' });
  assert.equal(stops, 4);
});

await test('real listener rejects wrong purpose, payload, header, origin, replay conflict and overload', async t => {
  const controls = { technical: true, bridge: true };
  const store = createTechnicalStore();
  const service = await listen(new Map(), technicalRoutes(store.ingest, controls, Date.now));
  t.after(service.close);
  t.after(store.close);
  async function call(body, headers = {}, expected = 400) {
    const response = await fetch(service.origin + '/api/technical', {
      method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Origin: service.origin,
        'X-QCI-Consent': 'technical-v1', ...headers },
    });
    assert.equal(response.status, expected);
    assert.deepEqual(await response.json(), response.ok ? { accepted: true } : {});
    assert(!response.headers.has('set-cookie') && !response.headers.has('access-control-allow-origin'));
  }
  for (const fields of [{ Origin: 'null' }, { 'X-QCI-Consent': 'report-v1' },
    { Cookie: 'canary=x' }, { Authorization: 'Bearer fake' }, { 'Idempotency-Key': 'unrelated' },
    { Referer: 'http://invalid.invalid/' }]) await call(start, fields, 403);
  await call('x'.repeat(2049), {}, 413);
  await call(JSON.stringify(start).replace('{', '{"\\u0076":1,'));
  for (const patch of [{ purpose: 'report' }, { status: 'completed' }, { payload: { amount: 'raw' } },
    { raw: 'CANARY' }, { operation: 'startup' }, { app_version: '0.4.61' }]) await call({ ...start, ...patch });
  await call(end, {}, 409);
  await call(start, {}, 201);
  await call(start, {}, 200);
  await call({ ...start, workspace: 'app' }, {}, 409);
  await call(end, {}, 201);
  await call(end, {}, 200);
  controls.technical = false;
  await call(start, {}, 503);
  const route = technicalRoutes(store.ingest, controls, () => 0).get('/api/technical');
  for (let n = 0; n < 180; n++) assert(route.allowed());
  assert(!route.allowed());
});
