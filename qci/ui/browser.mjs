import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startPreview } from '../server.mjs';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';

const current = buildQciDiagnosticReport({ workspace: 'app', category_code: 'error_report' });
const synthetic = { ...current, app_version: '0.4.61' };
let lost = false;
let firstHeaders;
let expectedSecret;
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
            headers['x-qci-consent'] !== 'report-v1' || !/^v2\.\d+\.[a-f0-9]{32}$/.test(headers['idempotency-key']) ||
            !/^[a-f0-9]{64}$/.test(headers['x-qci-verifier']) ||
            JSON.stringify(headers).includes(expectedSecret))) {
          violations.add('consent');
        }
        if (pathname === '/api/report' && !lost) {
          firstHeaders = headers;
          const committed = await route.fetch({ maxRedirects: 0 });
          if (committed.status() !== 201) violations.add('no committed write');
          lost = true;
          return route.abort('failed'); // the database committed but the receipt response never arrived
        }
        if (pathname === '/api/report' && posts.length === 2 &&
            ['idempotency-key', 'x-qci-verifier'].some(k => firstHeaders[k] !== headers[k])) {
          violations.add('changed retry key');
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
async function sizes(target, name) {
  const original = target.viewportSize();
  for (const lang of ['en', 'ar']) {
    await target.click('#language');
    assert.equal(await target.getAttribute('html', 'dir'), lang === 'en' ? 'ltr' : 'rtl');
    assert.equal(await target.locator('main h1').count(), 1);
    for (const width of [320, 390, 1440]) {
      await target.setViewportSize({ width, height: 844 });
      await layout(target, name + '-' + lang + '-' + width);
    }
  }
  await target.setViewportSize(original);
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
  await user.locator('.reportDetails').waitFor();
  await user.click('main button.quiet');
  const preview = async () => {
    await user.fill('#report', JSON.stringify(synthetic));
    await user.click(submit);
    await user.locator('.reportDetails').waitFor();
    assert.equal(await user.locator('#id').count(), 0);
    assert.deepEqual(JSON.parse(await user.textContent('pre')), synthetic);
  };
  await preview();
  assert.match(await user.textContent(submit), /أوافق وأرسل/);
  await user.click('main button.quiet');
  // A complete paste opens the local review, never a submission.
  await user.locator('#report').evaluate((field, report) => {
    field.value = JSON.stringify(report);
    field.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
  }, synthetic);
  await user.locator('.reportDetails').waitFor();
  await user.click('main button.quiet');
  // One press reads the clipboard once. A refusal, a foreign text or planted
  // data keeps the page as it is, and a valid report only opens the review.
  const clipboard = value => user.evaluate(text => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      async readText() { if (text === null) throw new Error('denied'); return text; },
    } });
  }, value);
  for (const [value, message] of [[null, /الحقل/], [marker, /لم نتعرف/],
    [JSON.stringify({ ...synthetic, cell: marker }), /لم نتعرف/]]) {
    await clipboard(value);
    await user.click('#pasteReport');
    await user.locator('#notice').filter({ hasText: message }).waitFor();
    assert.equal(await user.locator('.reportDetails').count(), 0);
    assert.equal(await user.inputValue('#report'), '');
  }
  await clipboard(JSON.stringify(synthetic));
  await user.click('#pasteReport');
  await user.locator('.reportDetails').waitFor();
  assert.deepEqual(JSON.parse(await user.textContent('pre')), synthetic);
  await user.setViewportSize({ width: 390, height: 844 });
  assert(await user.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(posts, []);
  await sizes(user, 'review');
  assert.equal(await user.locator('#id').count(), 0);
  // The one press on the labelled button is the consent.
  await user.click(submit);
  await user.locator('#notice').filter({ hasText: 'لم يصل التأكيد' }).waitFor();
  assert(lost);
  // The database committed but the reply was lost: the receipt is now beside the retry.
  const id = await user.textContent('#id');
  const secret = await user.textContent('#secret');
  expectedSecret = secret;
  assert(!JSON.stringify(firstHeaders).includes(secret));
  assert(await user.evaluate(() => document.querySelector('#notice').getBoundingClientRect().bottom <=
    document.querySelector('#id').getBoundingClientRect().top));
  await sizes(user, 'retry');
  await noStorage(user);
  await post(user, 'report', () => user.click(submit));
  assert((await user.textContent('#id')) === id && (await user.textContent('#secret')) === secret);
  assert(id.length === 22 && secret.length === 43);
  const receipt = id + '\n' + secret;
  await user.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText() { throw new Error('denied'); },
    } });
  });
  await user.focus('#copyReceipt');
  await user.keyboard.press('Enter');
  assert.match(await user.textContent('.receipt [role=status]'), /يدويًا/);
  await user.evaluate(() => {
    navigator.clipboard.writeText = async value => { window.testReceipt = value; };
  });
  await user.click('#copyReceipt');
  assert(await user.evaluate(expected => window.testReceipt === expected, receipt));
  const downloadPromise = user.waitForEvent('download');
  await user.click('#downloadReceipt');
  const file = await downloadPromise;
  assert.equal(file.suggestedFilename(), 'tarasuf-receipt.txt');
  assert((await readFile(await file.path(), 'utf8')) === receipt);
  await file.delete();
  await sizes(user, 'received');
  await noStorage(user);
  await user.click('main .panel > .group button.quiet');
  async function credentials() {
    await user.fill('#id', id);
    await user.fill('#secret', secret);
  }
  await user.locator('#id').evaluate(input => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', window.testReceipt);
    delete window.testReceipt;
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  });
  assert((await user.inputValue('#id')) === id && (await user.inputValue('#secret')) === secret);
  assert.equal(posts.length, 2);
  await post(user, 'track', () => user.click(submit));
  await user.click('summary.danger');
  await user.click('details button:not(.danger)');
  await user.click('main button.primary');
  disable('tracking');
  await user.click('header .group button:not(#language)');
  await credentials();
  await user.click('summary.danger');
  await post(user, 'delete', () => user.click('details button.danger'));
  assert.deepEqual(posts, ['/api/report', '/api/report', '/api/track', '/api/delete']);
  await preview();
  await user.route('**/api/report', route => route.fulfill({ status: 409 }), { times: 1 });
  await post(user, 'report', () => user.click(submit), 409);
  assert.equal(await user.textContent('#notice'), 'تعذّر تأكيد الطلب. تحقق من حالة البلاغ قبل إعادة الإرسال.');
  assert.equal(await user.locator(submit).count(), 0);
  await user.click('#language');
  assert.match(await user.textContent('#notice'), /not confirmed/);
  await user.click('#language');
  await user.click('main button.quiet');
  disable('intake');
  await preview();
  await post(user, 'report', () => user.click(submit), 503);
  assert.match(await user.textContent(submit), /إعادة المحاولة/);
  await noStorage(user);

  const founder = await page(adminOrigin);
  assert.equal(await founder.locator('table').count(), 0);
  await founder.fill('#access', code);
  await founder.click(submit);
  await founder.locator('table').waitFor();
  assert.equal(await founder.textContent('tbody tr:first-child .badge'), 'P0');
  assert.equal(await founder.locator('tbody tr').count(), 5);
  assert.equal(await founder.locator('tbody .warn').count(), 1);
  const totals = async () => founder.locator('.overview strong').allTextContents();
  assert.deepEqual(await totals(), ['1', '2', '0', '1', '14']);
  assert.match(await founder.textContent('.health'), /15 \/ 500/);
  // Each figure stands beside the number of issues it rests on.
  const figures = await founder.locator('[data-outcomes] dd').allInnerTexts();
  assert.equal(figures.length, 3);
  for (const figure of figures) assert.match(figure, /^(لا يوجد بعد|\d+(\.5)?\s*القضايا المحسوبة: [1-9]\d*)$/u);
  await sizes(founder, 'priorities');
  await layout(founder, 'dashboard');
  await founder.setViewportSize({ width: 390, height: 844 });
  await layout(founder, 'dashboard-mobile');
  for (const [scope, rows] of [['openP0', 1], ['newIssues', 2], ['overdue', 0], ['recurring', 1], ['today', 5]]) {
    const selector = '[data-scope=' + scope + ']';
    await post(founder, 'issues', () => founder.click(selector));
    assert.equal(await founder.getAttribute(selector, 'aria-pressed'), 'true');
    assert.equal(await founder.locator('tbody tr').count(), rows);
    assert.deepEqual(await totals(), ['1', '2', '0', '1', '14']);
    assert.equal(await founder.locator('.alert').count(), 1);
    if (rows) assert(await founder.locator('tbody tr').first().evaluate(row => row.offsetHeight < 260));
    assert(!await founder.locator('.compactFilters').evaluate(node => node.open));
  }
  await founder.setViewportSize({ width: 320, height: 740 });
  await founder.click('.compactFilters > summary');
  await layout(founder, 'today-open');
  await post(founder, 'issues', () => founder.click('[data-scope=today]'));
  await founder.setViewportSize({ width: 1440, height: 960 });
  await post(founder, 'issues', () => founder.click('.tools > button'));
  await founder.selectOption('#workspace', 'bank');
  await founder.click('.tools summary');
  await founder.selectOption('#app_version', '0.4.61');
  await founder.selectOption('#engine_version', current.engine_version);
  await post(founder, 'issues', () => founder.click(submit));
  await founder.click('tbody button');
  const fact = key => founder.textContent('[data-field=' + key + ']');
  assert.equal(await fact('app_version'), '0.4.61');
  assert.equal(await fact('count'), '3');
  assert.equal(await fact('size_bucket'), 'حتى 100 KiB');
  assert.equal(await fact('row_bucket'), 'حتى 100 صف');
  assert.equal(await fact('duration_bucket'), 'أقل من ثانية');
  await founder.click('.queue > .group button.quiet');
  await founder.selectOption('#app_version', current.app_version);
  assert.equal(await founder.inputValue('#engine_version'), current.engine_version);
  assert.equal(await founder.getAttribute('#engine_version', 'dir'), 'ltr');
  await post(founder, 'issues', () => founder.click(submit));
  assert.equal(await founder.locator('tbody tr').count(), 1);
  assert.equal(await founder.locator('.alert').count(), 1);
  await founder.click('tbody button');
  assert.equal(await fact('count'), '1');
  assert.equal(await fact('app_version'), current.app_version);
  assert.equal(await fact('size_bucket'), 'من 1 إلى 4 MiB');
  assert.equal(await fact('row_bucket'), 'من 1,001 إلى 5,000 صف');
  assert.equal(await fact('duration_bucket'), 'من 5 إلى 15 ثانية');
  await sizes(founder, 'diagnostics');
  assert(await founder.locator('.detail > section:first-child [data-field=size_bucket]').isVisible());
  for (const name of ['metadata', 'references', 'history']) {
    const panel = founder.locator('.' + name);
    assert(!await panel.evaluate(node => node.open));
    await panel.locator('summary').click();
    assert(await panel.locator('dd').first().isVisible());
    await panel.locator('summary').click();
  }
  const checkProgress = async status => {
    assert.equal(await founder.getAttribute('.progress [aria-current=step]', 'data-status'), status);
    assert.deepEqual(await founder.locator('.progress [data-next]').evaluateAll(nodes =>
      nodes.map(n => n.dataset.next)), await founder.locator('#nextStep option').evaluateAll(nodes =>
      nodes.slice(1).map(n => n.value)));
  };
  await checkProgress('reopened');
  await layout(founder, 'repair');
  await founder.selectOption('#nextStep', 'triage');
  await post(founder, 'issues', () => founder.locator('.detail form').first().locator(submit).click());
  assert(posts.includes('/api/update'));
  await checkProgress('triage');
  assert(await founder.locator('#nextStep option[value=reproduction]').count());
  // Repair evidence is mandatory and reviewed by a person. A record never triggers a release.
  for (const [step, field, value] of [
    ['reproduction'], ['root_cause'], ['reference_test', 'testRef', 'T-123'],
    ['fix', 'fixCommit', 'c'.repeat(40)], ['verification', 'verificationRef', 'CI-13'],
    ['ready'], ['monitoring', 'fixedVersion', current.app_version], ['closed'], ['reopened'],
  ]) {
    await founder.selectOption('#nextStep', step);
    if (field === 'fixedVersion') await founder.selectOption('#fixedVersion', value);
    else if (field) await founder.fill('#' + field, value);
    await post(founder, 'issues', () => founder.locator('.detail form').first().locator(submit).click());
    assert.equal(await founder.inputValue('#nextStep'), '');
    await checkProgress(step);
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
