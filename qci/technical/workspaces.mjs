// Separate from the zero-POST financial distribution gates. This test uses
// only the isolated loopback build and built-in synthetic examples.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { openDomainWorkspace } from '../../scripts/domain-navigation-support.mjs';
import {
  hasDuplicateOrNestedJsonObjectKeys, QCI_WORKSPACES, validateQciAttemptEvent,
} from '../../lib/qci/schema.ts';
import { startPreview } from '../server.mjs';

const domains = QCI_WORKSPACES.filter(name => name !== 'app');
assert.equal(domains.length, 12);
const markers = ['CANARY_QCI5_FILENAME_139', 'CANARY_QCI5_VENDOR_873', '764831.59'];
const leaked = text => markers.some(marker => text.includes(marker));
const violations = new Set();
const activity = [];
const posts = [];
const acknowledgements = [];
let optedIn = false;

const site = await startPreview({ technical: true });
const { financialOrigin, bridgeOrigin } = site;
const endpoint = bridgeOrigin + '/api/technical';
const browser = await chromium.launch({ executablePath: process.env.MIZAN_CHROMIUM });
try {
  assert.notEqual(financialOrigin, bridgeOrigin);
  const context = await browser.newContext({
    reducedMotion: 'reduce', serviceWorkers: 'block', viewport: { width: 1440, height: 960 },
  });
  context.on('weberror', () => violations.add('page error'));
  context.on('response', response => {
    if (response.url() === endpoint) acknowledgements.push(response.status());
  });
  context.on('console', message => {
    if (leaked(message.text())) violations.add('console');
  });
  await context.route('**/*', async route => {
    const deny = reason => {
      violations.add(reason);
      return route.abort();
    };
    const request = route.request();
    const allowed = optedIn;
    const url = new URL(request.url());
    const headers = await request.allHeaders();
    const body = request.postData() ?? '';
    if (leaked(url.href + JSON.stringify(headers) + body)) return deny('outbound canary');
    if (url.origin === financialOrigin && request.method() === 'GET') return route.continue();
    if (!allowed || url.origin !== bridgeOrigin || url.search || headers.cookie ||
        headers.referer || headers.authorization) return deny('origin, consent or credentials');
    if (request.method() === 'GET' && ['/bridge', '/bridge.js'].includes(url.pathname)) {
      activity.push(url.pathname);
      return route.continue();
    }
    if (request.method() !== 'POST' || url.href !== endpoint ||
        request.frame().url() !== bridgeOrigin + '/bridge' || headers.origin !== bridgeOrigin ||
        headers['x-qci-consent'] !== 'technical-v1') return deny('bridge only');
    let event;
    try {
      if (hasDuplicateOrNestedJsonObjectKeys(body)) return deny('duplicate or nested fields');
      event = validateQciAttemptEvent(JSON.parse(body));
    } catch {
      return deny('invalid request');
    }
    if (!event.ok || JSON.stringify(event.value) !== body) return deny('unexpected payload');
    posts.push(event.value);
    return route.continue();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  async function fresh() {
    optedIn = false;
    await page.goto(financialOrigin);
    await page.locator('#qci-privacy > summary').waitFor();
    assert.equal(await page.locator('iframe,link[rel=preconnect],link[rel=dns-prefetch]').count(), 0);
    assert.equal(await page.locator('#qci-privacy[data-state=ready]').count(), 0);
  }
  async function consent(decision) {
    const panel = page.locator('#qci-privacy');
    if (!await panel.evaluate(el => el.open)) await panel.locator('summary').click();
    if (decision) optedIn = true;
    await page.click(decision ? '#qci-opt-in' : '#qci-opt-out');
    if (decision) await page.locator('#qci-privacy[data-state=ready]').waitFor({ state: 'attached' });
    else {
      optedIn = false;
      assert.equal(await page.locator('iframe').count(), 0);
    }
  }
  const idle = panel => panel.locator('[aria-busy=true]').first().waitFor({ state: 'detached' });
  const results = new Map();
  const compare = async panel => JSON.stringify(await panel.locator('[data-alignment-strip],tbody').allTextContents());
  async function examples() {
    for (const workspace of domains) {
      const panel = await openDomainWorkspace(page, workspace, { requiredSources: false });
      await panel.getByRole('button', { name: /مثال/u }).first().click();
      await idle(panel);
      if (workspace === 'supplier') {
        await panel.getByRole('button', { name: /قارن السجلين/u }).click();
      } else if (workspace === 'clearing') {
        await panel.getByLabel(/راجعت معنى الأعمدة/u).check();
        await panel.getByRole('button', { name: /افحص المقاصة/u }).click();
      }
      await panel.locator('[data-alignment-strip]').waitFor();
      await idle(panel);
      const value = await compare(panel);
      if (!results.has(workspace)) results.set(workspace, value);
      // Never echo the tables, filenames, raw request payloads or headers on failure.
      assert(results.get(workspace) === value, workspace + ' visible financial result diverged');
    }
  }
  const bank = () => openDomainWorkspace(page, 'bank', { requiredSources: false });
  async function rejectedFile() {
    const panel = await bank();
    await panel.locator('input[type=file][accept=".csv,.xlsx"]').first().setInputFiles({
      name: markers[0] + '.txt', mimeType: 'text/plain',
      buffer: Buffer.from(markers[1] + ',' + markers[2]),
    });
    await panel.locator('[data-qci-variant=error]').first().waitFor();
  }
  function terminal(operation) {
    return page.waitForResponse(response => response.url() === endpoint &&
      response.request().postDataJSON().operation === operation &&
      response.request().postDataJSON().kind === 'terminal');
  }
  async function download(panel, operation, name) {
    const [file, response] = await Promise.all([
      page.waitForEvent('download'), terminal(operation),
      panel.getByRole('button', { name, exact: true }).click(),
    ]);
    assert(response.ok());
    const data = await readFile(await file.path());
    await file.delete();
    assert(data.length > 0);
    return data;
  }

  await fresh();
  await rejectedFile();
  await fresh();
  await consent(false);
  await examples();
  assert.equal(activity.length + posts.length, 0);
  await consent(true);
  const [, response] = await Promise.all([rejectedFile(), terminal('read')]);
  assert(response.ok());
  assert.deepEqual(posts.map(event => event.code), ['NONE', 'UNSUPPORTED_FORMAT']);
  await consent(false);
  await rejectedFile();
  assert.equal(posts.length, 2);

  await fresh();
  await consent(true);
  await examples();
  const panel = await bank();
  const session = await download(panel, 'save', 'احفظ جلسة حركات البنك');
  const workbook = await download(panel, 'export', 'صدّر حركات البنك إلى Excel');
  assert.equal(workbook.subarray(0, 2).toString(), 'PK');
  // A parseable source ensures both the filename and the cell canaries cross
  // the real Worker boundary. Restore must replace that source atomically.
  const [read] = await Promise.all([
    terminal('read'),
    panel.locator('input[type=file][accept=".csv,.xlsx"]').first().setInputFiles({
      name: markers[0] + '.csv', mimeType: 'text/csv',
      buffer: Buffer.from('date,reference,amount\n2025-02-01,' + markers[1] + ',' + markers[2] + '\n'),
    }),
  ]);
  assert(read.ok());
  await idle(panel);
  assert((await panel.innerText()).includes(markers[0]));
  assert.equal(await panel.locator('[data-alignment-strip]').count(), 0);
  const [restored] = await Promise.all([
    terminal('restore'),
    panel.getByLabel('استعد جلسة حركات البنك', { exact: true }).setInputFiles({
      name: markers[0] + '.json', mimeType: 'application/json', buffer: session,
    }),
  ]);
  assert(restored.ok());
  await panel.locator('[data-alignment-strip]').waitFor();
  await idle(panel);
  assert(results.get('bank') === await compare(panel));
  assert.equal(acknowledgements.length, posts.length);
  assert(acknowledgements.every(status => status === 201));
  assert.equal(page.frames().length, 2);
  for (const frame of page.frames()) {
    const persisted = await frame.evaluate(async () => ({
      local: Object.entries(localStorage), session: Object.entries(sessionStorage), cookie: document.cookie,
      caches: await caches.keys(), db: (await indexedDB.databases()).map(item => item.name),
    }));
    const serialized = JSON.stringify(persisted);
    assert(!leaked(serialized) && !/qci|telemetry|diagnostic/i.test(serialized));
    assert(!posts.some(event => serialized.includes(event.attempt_nonce)));
    if (frame !== page.mainFrame()) {
      assert(serialized === JSON.stringify({ local: [], session: [], cookie: '', caches: [], db: [] }));
    }
  }
  const pairs = new Map();
  for (const event of posts) {
    const key = event.attempt_nonce;
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(event);
  }
  for (const chain of pairs.values()) {
    assert.deepEqual(chain.map(event => event.kind), ['started', 'terminal']);
    assert.equal(chain[0].workspace, chain[1].workspace);
    assert.equal(chain[0].operation, chain[1].operation);
  }
  for (const domain of domains) {
    const completed = posts.filter(event => event.workspace === domain && event.operation === 'compare' &&
      event.status === 'completed');
    assert(completed.length > 0 && completed.every(event => event.example_state !== 'real'),
      domain + ' example attribution');
  }
  for (const operation of ['save', 'export', 'restore']) {
    assert(posts.some(event => event.workspace === 'bank' && event.operation === operation &&
      event.status === 'completed'));
  }

  // Reload resets the previous grant. A new grant followed by withdrawal must
  // keep every workspace offline even without a subsequent navigation.
  await fresh();
  await consent(true);
  await consent(false);
  const requests = posts.length + activity.length;
  await examples();
  assert.equal(posts.length + activity.length, requests);

  // Active worker results still match the refusal run when ingestion fails.
  await fresh();
  await consent(true);
  site.disable('technical');
  const [unavailable] = await Promise.all([
    page.waitForResponse(response => response.url() === endpoint), examples(),
  ]);
  assert.equal(unavailable.status(), 503);
  assert.equal(posts.length, pairs.size * 2 + 1);
  await page.locator('#qci-privacy[data-state=unavailable]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('iframe').count(), 0);
  await context.close();
  assert.deepEqual([...violations], []);
  console.log('QCI-5 local browser passed: 12 workspaces, refusal, consent, revocation, disabled ingestion, save/export/restore and canaries');
} finally {
  await browser.close();
  await site.close();
}
