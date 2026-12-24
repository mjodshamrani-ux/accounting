import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';
import { openStore } from '../store/index.mjs';
import { syntheticReceipt } from '../ui/seed.mjs';
import { buildHosted } from './build.mjs';
import { founderGate } from './identity.mjs';
import { scenario } from './testing/scenario.mjs';
import { forged, identity, published, startHosted, token } from './testing/start.mjs';

let closed, open;
before(async () => { [closed, open] = await Promise.all([startHosted(), startHosted({ everyone: true })]); });
after(() => Promise.all([closed?.close(), open?.close()]));

const report = buildQciDiagnosticReport({ workspace: 'app', category_code: 'other' });
const urgent = buildQciDiagnosticReport({ workspace: 'bank', category_code: 'wrong_match' });
const consent = ({ key, verifier } = syntheticReceipt()) =>
  ({ 'X-QCI-Consent': 'report-v1', 'Idempotency-Key': key, 'X-QCI-Verifier': verifier });
async function call(origin, path, body, headers = {}, expected = 200) {
  const response = await fetch(origin + '/api/' + path, {
    method: 'POST', redirect: 'manual',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
  });
  assert.equal(response.status, expected, path);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.match(response.headers.get('content-security-policy'), /connect-src 'self'/);
  for (const name of ['set-cookie', 'access-control-allow-origin', 'location']) assert(!response.headers.has(name));
  const data = await response.json();
  if (!response.ok) assert.deepEqual(data, {});
  return data;
}
const signed = (jwt = token()) => ({ 'Cf-Access-Jwt-Assertion': jwt });

void test('the hosted engine tells the same story as the local store', async () => {
  const local = scenario((now, dailyLimit) => openStore({ now, dailyLimit }));
  const hosted = await (await fetch(closed.quality + '/testing/story')).json();
  const refused = reason => local.filter(([, value]) => value === 'refused ' + reason).length;
  assert(local.length > 85);
  assert.deepEqual([refused('conflict') > 6, refused('invalid'), refused('limited')], [true, 3, 2]);
  assert.deepEqual(hosted, JSON.parse(JSON.stringify(local)));
  assert.equal(await (await fetch(closed.quality + '/testing/reopen')).json(), true);
});

void test('both sites are closed to everyone but the founder, files included', async () => {
  const seconds = Math.floor(Date.now() / 1000);
  const refused = [{}, signed('x'), signed(forged()),
    signed(token({ claims: { email: 'other@example.test' } })), signed(token({ claims: { aud: ['cd'.repeat(32)] } })),
    signed(token({ claims: { iss: 'https://other.cloudflareaccess.com' } })), signed(token({ claims: { type: 'org' } })),
    signed(token({ claims: { exp: seconds - 1 } })), signed(token({ claims: { exp: seconds + 200_000 } })),
    signed(token({ claims: { iat: seconds + 600 } })),
    signed(token({ head: { alg: 'none' } })), signed(token({ head: { kid: 'two' } })),
    { 'Cf-Access-Authenticated-User-Email': 'founder@example.test' }, { Cookie: 'CF_Authorization=' + token() }];
  for (const origin of [closed.quality, closed.reports]) {
    for (const headers of refused) {
      for (const path of ['/', '/style.css', '/none']) {
        const response = await fetch(origin + path, { headers });
        assert.equal(response.status, 403);
        assert.equal(await response.text(), '{}');
      }
    }
    assert.equal((await fetch(origin, { headers: signed() })).status, 200);
  }
  await call(closed.reports, 'report', report, consent(), 403);
  await call(closed.quality, 'issues', {}, {}, 403);
  await call(open.quality, 'issues', {}, {}, 403);
  assert.equal((await fetch(open.reports)).status, 200);
});

void test('a page and its files are admitted together before the keys are known', async () => {
  let time = Date.now();
  let requests = 0;
  const gate = founderGate(identity, { now: () => time, keysOf: async () => {
    requests++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return published;
  } });
  const together = await Promise.all([...Array.from({ length: 8 }, () => gate(token())), gate(forged())]);
  assert.deepEqual(together, [...Array(8).fill(true), false]);
  const loaded = requests;
  const unknown = () => gate(token({ head: { kid: 'two' } }));
  for (let i = 0; i < 5; i++) assert.equal(await unknown(), false);
  assert.equal(requests, loaded, 'an unknown key refreshed the list within a minute');
  time += 60_000;
  assert.equal(await unknown(), false);
  assert.equal(await unknown(), false);
  assert.equal(requests, loaded + 1);
});

void test('exact files and routes, one origin, bounded plain bodies', async () => {
  const headers = signed();
  for (const [origin, own, foreign, route] of [
    [closed.reports, '/report.js', '/admin.js', 'report'], [closed.quality, '/admin.js', '/report.js', 'issues']]) {
    assert.equal((await fetch(origin + '/privacy.js', { headers })).status, origin === closed.reports ? 200 : 404);
    for (const path of [own, '/schema.js', '/i18n.js', '/fonts/noto-sans-arabic-variable.woff2']) {
      assert.equal((await fetch(origin + path, { headers })).status, 200, path);
    }
    for (const path of [foreign, '/index.html', '/?x=1', '/?', own + '?x', '/worker.js', '/wrangler.json', '/..%2fwrangler.json']) {
      assert.equal((await fetch(origin + path, { headers })).status, 404, path);
    }
    assert.equal((await fetch(origin + '/api/' + route, { headers })).status, 405);
    await call(origin, route, {}, { ...headers, Origin: 'https://tarasuf.app' }, 403);
    await call(origin, route, {}, { ...headers, 'Sec-Fetch-Site': 'cross-site' }, 403);
    await call(origin, route, {}, { ...headers, 'Content-Type': 'text/plain' }, 415);
    await call(origin, route, 'x'.repeat(2049), headers, 413);
    await call(origin, route, new Uint8Array([0xff, 0xfe]), headers, 400);
    await call(origin, route, '{"a":1,"a":2}', headers, 400);
    for (const missing of ['technical', 'reliability', 'login', 'logout']) await call(origin, missing, {}, headers, 404);
  }
  await call(closed.reports, 'issues', {}, headers, 404);
  await call(closed.reports, 'update', {}, headers, 404);
  await call(closed.quality, 'report', report, { ...headers, ...consent() }, 404);
  await call(closed.reports, 'report', { ...report, amount: 5 }, { ...headers, ...consent() }, 400);
  await call(closed.reports, 'report', report, headers, 400);
});

void test('reports cannot open without a named party and a contact address', async () => {
  const out = join(tmpdir(), 'qci-refused-' + process.pid);
  const contact = 'privacy@example.test';
  const controller = 'مؤسسة الاختبار';
  const controllerEn = 'Test Establishment';
  for (const settings of [{ everyone: true }, { everyone: true, contact }, { everyone: true, controller, controllerEn },
    { everyone: true, contact, controller }, { everyone: true, contact, controllerEn }, { controllerEn: 'مؤسسة' },
    { contact: 'x@y' }, { contact: 'a@b.test"><script>' }, { controller: '<b>x</b>' }, { controller: 'a"b' }]) {
    await assert.rejects(buildHosted(out, settings), /privacy text needs/);
  }
  assert.equal(existsSync(out), false);
  const html = await (await fetch(open.reports)).text();
  assert(html.includes(`<meta name="qci-contact" content="${contact}">`));
  assert(html.includes(`<meta name="qci-controller" content="${controller}">`));
  assert(html.includes(`<meta name="qci-controller-en" content="${controllerEn}">`));
  for (const origin of [closed.reports, closed.quality, open.quality]) {
    assert(!/qci-con/.test(await (await fetch(origin, { headers: signed() })).text()));
  }
});

void test('a report travels to the dashboard, is tracked, and is erased by its sender', async () => {
  const receipt = syntheticReceipt();
  await call(open.reports, 'report', report, consent(receipt), 201);
  await call(open.reports, 'report', report, consent(receipt), 200);
  const own = { id: receipt.id, secret: receipt.secret };
  assert.deepEqual(await call(open.reports, 'track', own), { status: 'new' });
  const view = await call(open.quality, 'issues', {}, signed());
  assert.equal(view.summary.today, 1);
  assert.equal(view.reliabilityEnabled, false);
  assert(!JSON.stringify(view).includes(receipt.id));
  const { id, revision } = view.issues[0];
  await call(open.quality, 'update', { id, revision, action: 'advance', status: 'triage' }, signed());
  await call(open.quality, 'update', { id, revision, action: 'advance', status: 'triage' }, signed(), 409);
  assert.deepEqual(await call(open.reports, 'track', own), { status: 'triage' });
  await call(open.reports, 'delete', { ...own, secret: syntheticReceipt().secret }, {}, 404);
  assert.deepEqual(await call(open.reports, 'delete', own), { deleted: true });
  await call(open.reports, 'track', own, {}, 404);
  assert.equal((await call(open.quality, 'issues', {}, signed())).issues.length, 0);
});

void test('one alert for a dangerous report, with fixed words only', async () => {
  const headers = signed();
  await call(closed.reports, 'report', report, { ...headers, ...consent() }, 201);
  await new Promise(resolve => setTimeout(resolve, 500));
  const messages = () => closed.output().match(/From: alerts@example\.test/g) ?? [];
  assert.equal(messages().length, 0, 'an ordinary report raised an alert');
  for (let i = 0; i < 3; i++) await call(closed.reports, 'report', urgent, { ...headers, ...consent() }, 201);
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.equal(messages().length, 1);
  assert(!/wrong_match|bank/.test(closed.output()));
});

void test('twenty reports a minute are accepted in total, deletion keeps its own limit', async () => {
  const receipt = syntheticReceipt();
  const results = [];
  for (let i = 0; i < 24; i++) {
    const response = await fetch(open.reports + '/api/report', {
      method: 'POST', body: JSON.stringify(report),
      headers: { Origin: open.reports, 'Content-Type': 'application/json', ...consent(i ? syntheticReceipt() : receipt) },
    });
    results.push(response.status);
  }
  assert(results.includes(429));
  assert(results.filter(status => status === 201).length <= 20);
  assert.deepEqual(await call(open.reports, 'delete', { id: receipt.id, secret: receipt.secret }), { deleted: true });
});
