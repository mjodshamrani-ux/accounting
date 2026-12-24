import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { buildQciDiagnosticReport } from '../lib/qci/schema.ts';
import { syntheticReceipt } from './ui/seed.mjs';
import { startPreview } from './server.mjs';
import { listen, participantRoutes } from './gateway.mjs';

const report = buildQciDiagnosticReport({ workspace: 'app', category_code: 'other' });
const consent = ({ key, verifier } = syntheticReceipt()) => ({
  'X-QCI-Consent': 'report-v1', 'Idempotency-Key': key, 'X-QCI-Verifier': verifier,
});
const session = ({ token, csrf }) => ({ Authorization: 'Bearer ' + token, 'X-QCI-CSRF': csrf });

async function call(origin, path, body, headers = {}, expected = 200) {
  const response = await fetch(origin + '/api/' + path, {
    method: 'POST', redirect: 'error', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body),
  });
  assert.equal(response.status, expected, path + ' returned ' + response.status);
  assert.match(response.headers.get('cache-control'), /no-store/);
  for (const header of ['set-cookie', 'access-control-allow-origin', 'location']) {
    assert.equal(response.headers.has(header), false);
  }
  const data = await response.json();
  if (!response.ok) assert.deepEqual(data, {});
  return data;
}
async function setup(t, options) {
  const server = await startPreview(options);
  t.after(server.close);
  return { ...server, intake: server.intakeOrigin, admin: server.adminOrigin };
}

void test('distinct origins, allowlists, no telemetry endpoint or cross-origin authority', async t => {
  const { intake, admin } = await setup(t);
  assert.notEqual(intake, admin);
  for (const [origin, other] of [[intake, admin], [admin, intake]]) {
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    for (const file of ['/seed.mjs', '/store/index.mjs', '/server.mjs', '/?value=1',
      origin === admin ? '/report.js' : '/admin.js']) {
      assert.equal((await fetch(origin + file)).status, 404);
    }
    const route = origin === admin ? 'login' : 'report';
    await call(origin, route, {}, { Origin: other }, 403);
    await call(origin, route, {}, { Origin: 'null' }, 403);
    await call(origin, 'technical', {}, {}, 404);
    await call(origin, route + '?canary', {}, {}, 404);
    for (const method of ['GET', 'OPTIONS']) {
      assert.equal((await fetch(origin + '/api/' + route, { method })).status, 405);
    }
  }
  await call(intake, 'issues', {}, {}, 404);
  await call(admin, 'report', report, consent(), 404);
});

void test('raw byte, MIME, property, consent, version and event smuggling rejected before writes', async t => {
  const { intake, admin, code } = await setup(t);
  const raw = JSON.stringify(report);
  const prefix = raw.slice(0, -1);
  for (const bad of [
    prefix + ',"\\u0076":1}', prefix + ',"__proto__":{}}', prefix + ',"other":[]}',
    { ...report, purpose: 'technical' }, { ...report, app_version: '0.0.1' },
    { ...report, v: 2 }, { ...report, contract_version: 'qci-v2' },
    { ...report, code: 'NONE' }, { ...report, filename: 'synthetic-canary' },
    { ...report, workspace: 'x'.repeat(80) }, [report], Buffer.from([255, 0]),
  ]) await call(intake, 'report', bad, consent(), 400);
  await call(intake, 'report', report, {}, 400);
  await call(intake, 'report', report, { ...consent(), 'X-QCI-Consent': 'technical' }, 400);
  await call(intake, 'report', 'س'.repeat(1025), consent(), 413);
  await call(intake, 'report', report, { 'Content-Type': 'text/plain' }, 415);
  await call(intake, 'report', report, { 'Content-Encoding': 'gzip' }, 400);
  const auth = session(await call(admin, 'login', { code }));
  assert.deepEqual((await call(admin, 'issues', {}, auth)).issues, []);
});

void test('concurrent replay charges once, rate buckets isolate deletion, no shared tracking identifiers', async t => {
  let clock = Date.now();
  const { intake, admin, code, disable } = await setup(t, { dailyLimit: 1, now: () => clock });
  const claim = syntheticReceipt(clock);
  const nonce = consent(claim);
  const receipt = { id: claim.id, secret: claim.secret };
  const responses = await Promise.all(Array.from({ length: 8 }, () => fetch(intake + '/api/report', {
    method: 'POST', headers: { Origin: intake, 'Content-Type': 'application/json', ...nonce },
    body: JSON.stringify(report),
  })));
  assert.deepEqual(responses.map(r => r.status).sort((a, b) => a - b), [200, 200, 200, 200, 200, 200, 200, 201]);
  for (const response of responses) assert.deepEqual(await response.json(), { accepted: true });
  await call(intake, 'report', { ...report, format: 'xlsx' }, nonce, 409);
  await call(intake, 'report', report, { ...nonce, 'X-QCI-Verifier': '0'.repeat(64) }, 409);
  await call(intake, 'report', report, { ...nonce, 'X-QCI-Verifier': '' }, 400);
  await call(intake, 'delete', { id: receipt.id, secret: Buffer.from(claim.verifier, 'hex').toString('base64url') }, {}, 404);
  assert.deepEqual(await call(intake, 'track', receipt), { status: 'new' });
  await call(intake, 'track', { ...receipt, secret: randomBytes(32).toString('base64url') }, {}, 404);
  const auth = session(await call(admin, 'login', { code }));
  const result = await call(admin, 'issues', {}, auth);
  assert.deepEqual(result.budget, { used: 1, limit: 1, level: 100 });
  for (const value of [...Object.values(receipt), nonce['Idempotency-Key'], claim.verifier]) {
    assert(!JSON.stringify(result).includes(value));
  }
  await call(intake, 'report', report, consent(), 429);
  disable('intake');
  await call(intake, 'report', report, consent(), 503);
  await call(intake, 'track', receipt);
  disable('tracking');
  await call(intake, 'track', receipt, {}, 503);
  assert.deepEqual(await call(intake, 'delete', receipt), { deleted: true });
  await call(intake, 'delete', receipt, {}, 404);
  assert.equal((await call(admin, 'issues', {}, auth)).issues.length, 0);
  clock += 900_000;
  await call(admin, 'issues', {}, auth, 401);
});

void test('single-use founder login, independent writes, CSRF, revision conflict, injection and revocation', async t => {
  const { intake, admin, code, disable } = await setup(t);
  await call(intake, 'report', report, consent(), 201);
  await call(admin, 'login', { code, role: 'founder' }, {}, 400);
  const auth = session(await call(admin, 'login', { code }));
  await call(admin, 'login', { code }, {}, 401);
  await call(admin, 'issues', {}, {}, 401);
  await call(admin, 'issues', { workspace: "' OR 1=1 --" }, auth, 400);
  const [{ id, revision }] = (await call(admin, 'issues', {}, auth)).issues;
  const command = { id, revision, action: 'advance', status: 'triage' };
  await call(admin, 'update', command, { Authorization: auth.Authorization }, 401);
  await call(admin, 'update', command, { ...auth, Origin: intake }, 403);
  await call(admin, 'update', { ...command, comment: 'canary' }, auth, 400);
  await call(admin, 'update', JSON.stringify(command).replace('{', '{"action":"merge",'), auth, 400);
  await call(admin, 'update', command, auth);
  await call(admin, 'update', command, auth, 409);
  disable('manage');
  await call(admin, 'update', { ...command, revision: revision + 1 }, auth, 403);
  assert.equal((await call(admin, 'issues', {}, auth)).canManage, false);
  await call(admin, 'logout', {}, auth);
  await call(admin, 'issues', {}, auth, 401);
  disable('admin');
  await call(admin, 'issues', {}, auth, 503);
  await call(intake, 'report', report, consent(), 201);
});

void test('bounded authentication failures, code expiry, failure redaction and no fallback authority', async t => {
  let clock = Date.now();
  const { admin, code } = await setup(t, { now: () => clock });
  for (let i = 0; i < 5; i++) await call(admin, 'login', { code: 'wrong' }, {}, 401);
  await call(admin, 'login', { code }, {}, 429);
  clock += 300_000;
  await call(admin, 'login', { code }, {}, 401);
  const broken = await listen(new Map(), participantRoutes({
    submit() { throw new Error('synthetic-canary'); },
  }, { intake: true }, Date.now));
  t.after(broken.close);
  await call(broken.origin, 'report', report, consent(), 503);
  await assert.rejects(startPreview({ disabled: ['typo'] }));
  await assert.rejects(startPreview({ identity: {} }));
});

void test('signed MFA assertion must match pinned founder, issuer, key, audience and time on every request', async t => {
  let seconds = 1_800_000_000;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const identity = { key: publicKey, kid: 'local', issuer: 'https://issuer.invalid', audience: 'qci', subject: 'founder' };
  const { admin, code } = await setup(t, { identity, now: () => seconds * 1000 });
  const claims = { iss: identity.issuer, sub: 'founder', aud: ['qci'], amr: ['mfa'],
    iat: seconds, nbf: seconds, exp: seconds + 300 };
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const assertion = (changes = {}, header = {}) => {
    const value = encode({ typ: 'JWT', alg: 'RS256', kid: 'local', ...header }) + '.' + encode({ ...claims, ...changes });
    return { 'X-QCI-Assertion': value + '.' + sign('RSA-SHA256', Buffer.from(value), privateKey).toString('base64url') };
  };
  await call(admin, 'login', { code }, {}, 401);
  const jwt = assertion();
  const auth = session(await call(admin, 'login', { code }, jwt));
  await call(admin, 'issues', {}, { ...auth, ...jwt });
  for (const headers of [
    {}, assertion({ amr: ['pwd'] }), assertion({ sub: 'member' }), assertion({ iss: 'https://other.invalid' }),
    assertion({ aud: ['other'] }), assertion({ exp: seconds }), assertion({ nbf: seconds + 1 }),
    assertion({}, { alg: 'none' }), assertion({}, { kid: 'other' }), assertion({}, { jku: 'https://other.invalid' }),
    { 'X-QCI-Assertion': jwt['X-QCI-Assertion'] + 'x' },
  ]) await call(admin, 'issues', {}, { ...auth, ...headers }, 401);
  seconds += 300;
  await call(admin, 'issues', {}, { ...auth, ...jwt }, 401);
});

void test('v1 historical intake requires a fresh, well-formed claim and never returns credentials on replay', async t => {
  const { intake, admin, code } = await setup(t);
  const historic = { ...report, app_version: '0.4.61', size_bucket: '1-4MiB', duration_bucket: 'over', row_bucket: '<=100' };
  const claim = syntheticReceipt();
  const headers = consent(claim);
  for (const nonce of [claim.key.toUpperCase(), 'a'.repeat(32), 'v3.0.' + 'a'.repeat(32)]) {
    await call(intake, 'report', historic, { ...headers, 'Idempotency-Key': nonce }, 400);
  }
  for (const other of [syntheticReceipt(Date.now() - 2 * 86400000), syntheticReceipt(Date.now() + 86400000)]) {
    await call(intake, 'report', historic, consent(other), 409);
  }
  await call(intake, 'report', historic, { ...headers, 'X-QCI-Verifier': '00' }, 400);
  await call(intake, 'report', { ...historic, engine_version: '0.3.25-experimental' }, headers, 400);
  assert.deepEqual(await call(intake, 'report', historic, headers, 201), { accepted: true });
  assert.deepEqual(await call(intake, 'report', historic, headers), { accepted: true });
  const auth = session(await call(admin, 'login', { code }));
  const result = await call(admin, 'issues', { app_version: '0.4.61' }, auth);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].count, 1);
  for (const field of ['app_version', 'engine_version', 'size_bucket', 'row_bucket', 'duration_bucket']) {
    assert.equal(result.issues[0][field], historic[field]);
  }
  const capability = { id: claim.id, secret: claim.secret };
  assert.deepEqual(await call(intake, 'track', capability), { status: 'new' });
  await call(intake, 'delete', capability);
  await call(intake, 'report', historic, headers, 409);
  await call(intake, 'track', capability, {}, 404);
  assert.deepEqual((await call(admin, 'issues', {}, auth)).issues, []);
});

void test('the pages send their address from Safari too', async () => {
  // Safari sends "Origin: null" for mode 'same-origin' with 'no-referrer', and
  // every write is refused without the exact origin. No test browser here is Safari.
  for (const file of ['./ui/i18n.js', './technical/bridge.js']) {
    const source = await readFile(new URL(file, import.meta.url), 'utf8');
    assert.match(source, /referrerPolicy: 'no-referrer'/);
    assert.match(source, /mode: 'cors'/);
    assert.doesNotMatch(source, /mode: 'same-origin'/);
  }
});
