import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPreview } from '../server.mjs';

const preview = await startPreview({ seed: true });
const browser = await chromium.launch({ executablePath: process.env.MIZAN_CHROMIUM });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const errors = [];
  let reads = 0;
  let simulate;
  page.setDefaultTimeout(7000);
  page.on('pageerror', () => errors.push('runtime'));
  await page.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname, search } = new URL(request.url());
    if (origin !== preview.adminOrigin || search) {
      errors.push('unexpected destination');
      return route.abort();
    }
    if (pathname === '/api/reliability') {
      reads++;
      const headers = await request.allHeaders();
      if (request.method() !== 'POST' || request.postData() !== '{}' ||
          !headers.authorization || !headers['x-qci-csrf'] || headers.cookie || headers.referer) {
        errors.push('request contract');
      }
      if (simulate) {
        const response = await route.fetch();
        const data = await response.json();
        simulate(data);
        return route.fulfill({ response, json: data });
      }
    }
    return route.continue();
  });
  const button = page.locator('[data-reliability]');
  const panel = page.locator('[data-reliability-panel]');
  const cards = panel.locator('.releases section');
  const refresh = panel.locator('button:not([data-back])');
  async function layout(width, name) {
    await page.setViewportSize({ width, height: width === 1440 ? 960 : 844 });
    await page.evaluate(async () => { await document.fonts.ready; });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (name && !process.env.CI && process.env.QCI_PREVIEW_DIR) {
      // Only seeded cohorts in this preview. No access code or report receipts.
      await page.screenshot({ fullPage: true,
        path: join(process.env.QCI_PREVIEW_DIR, 'reliability-' + name + '-' + width + '.png') });
    }
  }
  async function enlarged() {
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '32px');
    await layout(320);
    await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });
  }
  await page.goto(preview.adminOrigin);
  await page.fill('#access', preview.code);
  await page.click('button[type=submit]');
  await button.waitFor();
  assert.equal(reads, 0);
  await button.focus();
  await page.keyboard.press('Enter');
  await panel.waitFor();
  assert.equal(await page.locator('main h1').count(), 1);
  assert.equal(await page.locator('main table').count(), 0);
  assert.equal(await page.locator('main h1:focus').count(), 1);
  assert.equal(await cards.count(), 2);
  assert.deepEqual(await panel.locator('[data-completion]').allTextContents(), ['70%', '60%']);
  assert.deepEqual(await panel.locator('.completion code').allTextContents(), ['70 / 100', '60 / 100']);
  assert.match(await panel.locator('.repeated').textContent(), /WORKER_TIMEOUT/);
  assert.equal(await cards.first().locator('.repeatDay code').textContent(), 'WORKER_TIMEOUT');
  assert.equal(await cards.last().locator('.repeatDay').count(), 0);
  assert.match(await panel.textContent(), /لم تصل النهاية/);
  assert.match(await panel.textContent(), /لا يثبت صحة النتائج المحاسبية/);
  assert.match(await cards.first().locator('[data-percentile=p95]').textContent(), /من 5 إلى 15 ثانية/);
  assert.match(await cards.last().locator('[data-percentile=p95]').textContent(), /من 15 إلى 45 ثانية/);
  await panel.locator('summary').click();
  assert.match(await panel.textContent(), /جميع البدايات المرصودة/);
  for (const width of [1440, 390, 320]) await layout(width, width === 320 ? null : 'comparison');
  await enlarged();
  await page.click('#language');
  assert.equal(await page.getAttribute('html', 'dir'), 'ltr');
  assert.match(await panel.textContent(), /Technical completion cannot establish accounting accuracy/);
  for (const width of [320, 390, 1440]) await layout(width);
  await enlarged();
  await page.selectOption('#cohort', '1');
  assert.equal(await cards.count(), 1);
  assert.equal(await panel.locator('[data-withheld]').count(), 1);
  assert.equal(await panel.locator('meter, [data-completion], [data-percentile], .repeated, .repeatDay').count(), 0);
  await page.click('#language');
  assert.equal(await page.inputValue('#cohort'), '1');
  assert.equal(await page.getAttribute('html', 'dir'), 'rtl');
  await layout(1440, 'suppression');
  await layout(390, 'suppression');
  assert.equal(reads, 1);
  await panel.locator('[data-back]').click();
  await button.waitFor();
  assert(await button.evaluate(node => document.activeElement === node));
  await button.click();
  await panel.waitFor();
  simulate = data => { data.cohorts[0].releases[0].attempts--; };
  await refresh.click();
  await panel.getByText(/الخدمة غير متاحة/).waitFor();
  assert.equal(await cards.count(), 0);
  simulate = data => { data.cohorts = []; };
  await refresh.click();
  await panel.getByText(/لم تصل أي مجموعة/).waitFor();
  assert.equal(await cards.count(), 0);
  simulate = null;
  preview.disable('technical');
  preview.disable('manage');
  await refresh.click();
  await cards.first().waitFor();
  assert.equal(await cards.count(), 2);
  preview.disable('reliability');
  const failed = page.waitForResponse(r => r.url().endsWith('/api/reliability'));
  await refresh.click();
  assert.equal((await failed).status(), 503);
  await panel.getByText(/الخدمة غير متاحة/).waitFor();
  assert.equal(await cards.count(), 0);
  await panel.locator('[data-back]').click();
  await page.locator('tbody tr').first().waitFor();
  assert.match(await page.textContent('.health'), /القراءة فقط/);
  await button.click();
  await panel.waitFor();
  assert.equal(await cards.count(), 0);
  await page.click('header .group button:not(#language)');
  await page.locator('#access').waitFor();
  assert.equal(await panel.count(), 0);
  assert.equal(reads, 7);
  assert.deepEqual(errors, []);
  console.log('QCI-5 founder view passed: independent evidence, suppression, denominator, recurrence, AR/EN, outage');
} finally {
  await browser.close();
  await preview.close();
}
