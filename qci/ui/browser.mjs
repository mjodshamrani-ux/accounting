import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPreview } from '../server.mjs';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';

const synthetic = buildQciDiagnosticReport({ workspace: 'app', category_code: 'error_report' });
const marker = 'QCI-SYNTHETIC-PRIVATE-CELL-7917';
const { intakeOrigin, adminOrigin, code, close, disable } = await startPreview({ seed: true });
const posts = [];
const violations = new Set();
const submit = 'button[type=submit]';
const browser = await chromium.launch({ executablePath: process.env.MIZAN_CHROMIUM });
async function page(origin) {
  const target = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  target.setDefaultTimeout(6000);
  target.on('pageerror', () => violations.add('page error'));
  target.on('console', event => {
    if (event.text().includes(marker) || event.text().includes(code)) violations.add('console');
  });
  await target.route('**/*', async route => {
    const request = route.request();
    const { pathname, origin: destination, search } = new URL(request.url());
    const headers = await request.allHeaders();
    const raw = request.postData() ?? '';
    if (destination !== origin || search || headers.cookie || headers.referer ||
        [request.url(), JSON.stringify(headers), raw].some(value => value.includes(marker))) {
      violations.add('outbound data');
      return route.abort();
    }
    if (request.method() === 'POST') {
      posts.push(pathname);
      if (headers.origin !== origin) violations.add('origin');
      if (origin === intakeOrigin) {
        if (!['/api/report', '/api/track', '/api/delete'].includes(pathname) ||
            headers.authorization || headers['x-qci-csrf'] || raw.includes(code)) violations.add('public boundary');
        if (pathname === '/api/report' && (raw !== JSON.stringify(synthetic) ||
            headers['x-qci-consent'] !== 'report-v1' || !/^[a-f0-9]{32}$/.test(headers['idempotency-key']))) {
          violations.add('consent');
        }
      } else if (pathname !== '/api/login' && (!headers.authorization || !headers['x-qci-csrf'])) {
        violations.add('founder authentication');
      }
    } else if (request.method() !== 'GET') violations.add('method');
    return route.continue();
  });
  await target.goto(origin);
  await target.locator('#language').waitFor();
  return target;
}

async function layout(target, label) {
  await target.evaluate(async () => { await document.fonts.ready; });
  assert(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label);
  if (process.env.QCI_PREVIEW_DIR && !process.env.CI) {
    await target.screenshot({ path: join(process.env.QCI_PREVIEW_DIR, label + '.png'), fullPage: true });
  }
}
async function noStorage(target) {
  const empty = await target.evaluate(async () => !localStorage.length && !sessionStorage.length &&
    !document.cookie && !(await indexedDB.databases()).length && !(await caches.keys()).length);
  assert(empty);
}
async function post(target, action, trigger, status = 200) {
  const response = target.waitForResponse(r => new URL(r.url()).pathname === '/api/' + action);
  await trigger();
  assert.equal((await response).status(), status, action);
  await target.locator('main:not([inert])').waitFor();
}
try {
  const user = await page(intakeOrigin);
  await layout(user, 'report');
  await user.fill('#report', JSON.stringify({ ...synthetic, cell: marker }));
  await user.click(submit);
  assert.equal(await user.inputValue('#report'), '');
  await user.click('#language');
  assert.equal(await user.locator('html').getAttribute('dir'), 'ltr');
  await user.click('#language');
  await user.click('main button.quiet');
  await user.check('main input');
  await user.click(submit);
  await user.click('main button.quiet');
  const preview = async () => {
    await user.fill('#report', JSON.stringify(synthetic));
    await user.click(submit);
    assert(await user.isDisabled(submit));
    assert.deepEqual(JSON.parse(await user.textContent('pre')), synthetic);
  };
  await preview();
  await user.check('#consent');
  await user.click('main button.quiet');
  await preview();
  await user.setViewportSize({ width: 390, height: 844 });
  await layout(user, 'consent-mobile');
  assert.deepEqual(posts, []);
  await user.check('#consent');
  await post(user, 'report', () => user.click(submit), 201);
  const id = await user.textContent('#id');
  const secret = await user.textContent('#secret');
  assert(id.length === 22 && secret.length === 43);
  await noStorage(user);
  await user.click('main button.primary');
  async function credentials() {
    await user.fill('#id', id);
    await user.fill('#secret', secret);
  }
  await credentials();
  await post(user, 'track', () => user.click(submit));
  await user.click('summary.danger');
  await user.click('details button:not(.danger)');
  await user.click('main button.primary');
  disable('tracking');
  await user.click('header .group button:not(#language)');
  await credentials();
  await user.click('summary.danger');
  await post(user, 'delete', () => user.click('details button.danger'));
  assert.deepEqual(posts, ['/api/report', '/api/track', '/api/delete']);
  disable('intake');
  await preview();
  await user.check('#consent');
  await post(user, 'report', () => user.click(submit), 503);
  assert(await user.isDisabled(submit));
  assert.equal(await user.isChecked('#consent'), false);
  await noStorage(user);

  const founder = await page(adminOrigin);
  assert.equal(await founder.locator('table').count(), 0);
  await founder.fill('#access', code);
  await founder.click(submit);
  await founder.locator('table').waitFor();
  assert.equal(await founder.textContent('tbody tr:first-child .badge'), 'P0');
  assert.equal(await founder.locator('tbody tr').count(), 5);
  assert.equal(await founder.locator('tbody .warn').count(), 1);
  await layout(founder, 'dashboard');
  await founder.setViewportSize({ width: 390, height: 844 });
  await layout(founder, 'dashboard-mobile');
  await founder.setViewportSize({ width: 1440, height: 960 });
  await founder.selectOption('#workspace', 'bank');
  await post(founder, 'issues', () => founder.click(submit));
  assert.equal(await founder.locator('tbody tr').count(), 1);
  assert.equal(await founder.locator('.alert').count(), 1);
  await founder.click('tbody button');
  await layout(founder, 'repair');
  await founder.selectOption('#nextStep', 'triage');
  await post(founder, 'issues', () => founder.locator('.detail form').first().locator(submit).click());
  assert(posts.includes('/api/update'));
  assert(await founder.locator('#nextStep option[value=reproduction]').count());
  // Repair evidence is mandatory and reviewed by a person. A record never triggers a release.
  for (const [step, field, value] of [
    ['reproduction'], ['root_cause'], ['reference_test', 'testRef', 'T-123'],
    ['fix', 'fixCommit', 'c'.repeat(40)], ['verification', 'verificationRef', 'CI-13'],
    ['ready'], ['monitoring', 'fixedVersion', synthetic.app_version], ['closed'], ['reopened'],
  ]) {
    await founder.selectOption('#nextStep', step);
    if (field) await founder.fill('#' + field, value);
    await post(founder, 'issues', () => founder.locator('.detail form').first().locator(submit).click());
    assert.equal(await founder.inputValue('#nextStep'), '');
  }
  assert.equal(await founder.locator('#nextStep option[value=triage]').count(), 1);
  await founder.click('#language');
  await noStorage(founder);
  await post(founder, 'logout', () => founder.click('header .group button:not(#language)'));
  await founder.locator('#access').waitFor();
  assert.equal(await founder.locator('table').count(), 0);
  assert.deepEqual([...violations], []);
  console.log('QCI browser checks passed: consent, tracking, deletion, outage, founder review, zero canaries');
} finally {
  await browser.close();
  await close();
}
