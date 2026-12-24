// Threat fixtures on our isolated loopback preview only. The shipped build
// and its stricter zero-connection gates are tested independently.
import { subscribe, unsubscribe } from 'node:diagnostics_channel';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from '../../scripts/domain-navigation-support.mjs';
import { startPreview } from '../server.mjs';

const site = await startPreview({ technical: true });
const { financialOrigin, bridgeOrigin, adminOrigin, intakeOrigin } = site;
const received = [];
const requests = 'http.server.request.start';
const observe = ({ request }) => {
  const { host, cookie, referer, authorization } = request.headers;
  if ('http://' + host === bridgeOrigin) {
    received.push({ path: request.url, credentials: Boolean(cookie || referer || authorization) });
  }
};
subscribe(requests, observe);
const browser = await chromium.launch({ executablePath: process.env.MIZAN_CHROMIUM });
try {
  assert.equal(new Set([financialOrigin, bridgeOrigin, adminOrigin, intakeOrigin]).size, 4);
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(15000);
  const assets = [];
  const errors = [];
  const observed = [];
  const endpoint = bridgeOrigin + '/api/technical';
  const bridge = bridgeOrigin + '/bridge';
  const panel = page.locator('#qci-privacy');
  const grant = page.locator('#qci-opt-in');
  const stop = page.locator('#qci-opt-out');
  const state = value => page.locator('#qci-privacy[data-state=' + value + ']').waitFor();
  const local = process.env.CI ? null : process.env.QCI_PREVIEW_DIR;
  async function capture(name) {
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 960 : 844 });
      await page.evaluate(async () => { await document.fonts.ready; });
      assert(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      if (local && width !== 320) await panel.screenshot({ path: join(local, name + '-' + width + '.png') });
    }
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  await page.context().addCookies([{ name: 'test', value: 'not-for-bridge', url: financialOrigin }]);
  page.on('pageerror', () => errors.push('page'));
  let lost = true;
  let refuse = false;
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === bridgeOrigin && response.request().method() === 'GET') {
      assets.push(response);
    }
  });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === financialOrigin && req.method() === 'GET') return route.continue();
    if (url.origin !== bridgeOrigin || url.search) {
      errors.push('unexpected origin');
      return route.abort();
    }
    if (req.url() === endpoint) {
      const headers = await req.allHeaders();
      if (headers.cookie || headers.referer || headers.authorization) errors.push('ambient authority');
      observed.push(req.postData());
      if (lost) {
        lost = false;
        // Playwright route.fetch would attach cookies from the test context.
        // Preserve the actual credentialless request without adding any.
        const response = await fetch(endpoint, {
          method: 'POST', redirect: 'error', headers, body: req.postData(),
        });
        assert.equal(response.status, 201);
        return route.abort();
      }
      if (refuse) return route.fulfill({ status: 307, headers: { Location: intakeOrigin + '/api/report' } });
    }
    return route.continue();
  });
  const app = await page.goto(financialOrigin);
  const policy = app.headers()['content-security-policy'];
  assert(policy.includes("connect-src 'none';") && policy.includes("worker-src blob:;"));
  assert(policy.endsWith('frame-src ' + bridge));
  const bank = await openDomainWorkspace(page, 'bank', { requiredSources: false });
  const reject = () => bank.locator('input[type=file][accept=".csv,.xlsx"]').first().setInputFiles({
    name: 'private.txt', mimeType: 'text/plain', buffer: Buffer.from('private'),
  });
  await panel.locator('summary').click();
  await grant.evaluate(node => node.click()); // No trusted activation.
  await state('off');
  await capture('consent');
  assert.deepEqual(assets, []);

  // A stale, partially loaded document cannot turn a revoked grant back on.
  const pending = Promise.withResolvers();
  await page.route(bridge + '.js', async route => {
    await pending.promise;
    await route.abort().catch(() => {});
  }, { times: 1 });
  const loading = page.waitForRequest(bridge + '.js');
  await grant.focus();
  await page.keyboard.press('Enter');
  await loading;
  await state('loading');
  await reject();
  await stop.click();
  pending.resolve();
  await state('off');
  assert.equal(await page.locator('iframe').count(), 0);

  const child = page.waitForResponse(bridge);
  await grant.click();
  const childPolicy = (await child).headers()['content-security-policy'];
  assert(childPolicy.includes('frame-ancestors ' + financialOrigin + ';'));
  assert(childPolicy.endsWith('connect-src ' + endpoint));
  await state('ready');
  assert(await page.locator('iframe').evaluate(frame => frame.credentialless &&
    frame.sandbox.value === 'allow-scripts allow-same-origin' && frame.referrerPolicy === 'no-referrer'));
  // Playwright may report the parent's provisional cookie on a paused
  // navigation. Observe actual incoming headers on Node, with a positive
  // control using the same listener. Retain only a boolean, never values.
  for (const response of assets) assert.equal(response.status(), 200);
  assert(received.some(r => r.path === '/bridge') && received.some(r => r.path === '/bridge.js'));
  assert(received.every(r => !r.credentials));
  assert.equal((await fetch(bridge, { headers: { Cookie: 'test=blocked' } })).status, 403);
  assert(received.pop().credentials);
  await capture('sharing');
  assert.equal(observed.length, 0);
  const ack = page.waitForResponse(response => response.url() === endpoint && response.status() === 200);
  const settled = page.waitForResponse(response => response.url() === endpoint && response.status() === 201);
  await reject();
  await Promise.all([ack, settled]);
  assert.equal(observed.length, 3);
  assert(observed[0] === observed[1] && !observed.join('').includes('private'));
  assert.equal(JSON.parse(observed[0]).attempt_nonce, JSON.parse(observed[2]).attempt_nonce);
  // A blocked redirect may only retry against the original technical endpoint.
  refuse = true;
  await reject();
  await state('unavailable');
  assert.equal(observed.length, 5);
  assert(observed[3] === observed[4]);
  assert.equal(await page.locator('iframe').count(), 0);
  await stop.click();
  await state('off');
  assert.deepEqual(errors, []);
  await grant.click();
  await state('ready');
  await page.reload();
  await state('off');
  assert.equal(await page.locator('iframe').count(), 0);
  for (const origin of [adminOrigin, financialOrigin, intakeOrigin]) {
    assert.equal((await fetch(origin + '/api/technical')).status, 404);
  }
  assert.equal((await fetch(bridgeOrigin + '/api/reliability')).status, 404);
  assert.equal((await fetch(bridge + '?unexpected')).status, 404);
  assert(received.every(r => !r.credentials));
  site.disable('bridge');
  assert.equal((await fetch(bridge)).status, 503);
  assert.equal((await fetch(intakeOrigin)).status, 200);
  assert.deepEqual(errors, []);
  console.log('QCI-5 isolation passed: credentialless handshake, revoke, lost ACK, no redirects, default off');
} finally {
  unsubscribe(requests, observe);
  await browser.close();
  await site.close();
}
