import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';
import { startHosted, token } from './testing/start.mjs';

// The closed trial as the founder will meet it: signed in by Access, no code,
// a report sent from one site and handled on the other.
const [hosted, opened] = await Promise.all([startHosted(), startHosted({ everyone: true })]);
const browser = await chromium.launch({ executablePath: process.env.MIZAN_CHROMIUM });
const faults = [];
async function open(origin, viewport, signed = true) {
  const page = await browser.newPage({ viewport });
  if (signed) await page.setExtraHTTPHeaders({ 'Cf-Access-Jwt-Assertion': token() });
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => faults.push(String(error)));
  page.on('request', request => {
    if (new URL(request.url()).origin !== origin) faults.push('outbound ' + request.url());
  });
  await page.goto(origin);
  await page.locator('#language').waitFor();
  return page;
}
async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name);
  if (process.env.QCI_PREVIEW_DIR && !process.env.CI) {
    await page.screenshot({ path: join(process.env.QCI_PREVIEW_DIR, name + '.png'), fullPage: true });
  }
}
try {
  const founder = await open(hosted.quality, { width: 1440, height: 960 });
  await founder.getByRole('heading', { level: 1, name: 'أولويات الإصلاح' }).waitFor();
  assert.equal(await founder.locator('#access, [data-reliability]').count(), 0);
  assert.equal(await founder.locator('.context').innerText(), 'تجربة مغلقة');

  const user = await open(hosted.reports, { width: 390, height: 844 });
  assert.equal(await user.locator('.context').innerText(), 'تجربة مغلقة');
  await user.locator('textarea').fill(JSON.stringify(
    buildQciDiagnosticReport({ workspace: 'bank', category_code: 'wrong_match' })));
  await user.locator('button[type=submit]').first().click();
  // Reading the terms while deciding keeps the report under review, in both languages.
  const terms = user.locator('#privacy');
  const reviewed = await user.locator('pre').textContent();
  for (const [language, open, close, unset] of [['ar', 'الخصوصية', 'إغلاق', 'يُحدد قبل فتح البلاغات'],
    ['en', 'Privacy', 'Close', 'Set before reports open']]) {
    for (const width of [320, 390, 1440]) {
      await user.setViewportSize({ width, height: 844 });
      await user.getByRole('button', { name: open, exact: true }).click();
      await terms.getByRole('heading', { level: 2 }).waitFor();
      assert.equal(await terms.getByText(unset).count(), 2);
      assert.equal(await terms.locator('section').count(), 7);
      assert(await terms.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'privacy ' + language + width);
      await shot(user, 'privacy-' + language + '-' + width);
      if (width === 390) await user.keyboard.press('Escape');
      else await terms.getByRole('button', { name: close, exact: true }).click();
      assert.equal(await terms.isVisible(), false);
      assert.equal(await user.evaluate(() => document.activeElement.id), 'openPrivacy');
    }
    await user.click('#language');
  }
  await user.setViewportSize({ width: 390, height: 844 });
  assert.equal(await user.locator('pre').textContent(), reviewed);
  await user.getByRole('button', { name: 'أوافق وأرسل البلاغ' }).click();
  await user.getByRole('heading', { name: 'وصل بلاغك' }).or(user.getByText('وصل بلاغك')).first().waitFor();
  await shot(user, 'hosted-received');

  await founder.getByRole('button', { name: 'تحديث', exact: true }).click();
  await founder.getByText('مطابقة غير صحيحة').first().waitFor();
  await shot(founder, 'hosted-dashboard');
  await founder.locator('tbody button').first().click();
  await founder.getByRole('heading', { name: 'قرار المعالجة' }).waitFor();

  // A lapsed sign-in leaves no issue on screen and says what to do.
  await founder.setExtraHTTPHeaders({});
  await founder.reload().catch(() => {});
  assert.equal(await founder.locator('body').innerText(), '{}');
  const lapsed = await open(hosted.quality, { width: 390, height: 844 });
  await lapsed.getByRole('heading', { level: 1, name: 'أولويات الإصلاح' }).waitFor();
  await lapsed.setExtraHTTPHeaders({});
  await lapsed.getByRole('button', { name: 'تحديث', exact: true }).click();
  await lapsed.getByText('انتهت صلاحية الدخول. سجّل الدخول من جديد.').waitFor();
  assert.equal(await lapsed.getByText('مطابقة غير صحيحة').count(), 0);
  await shot(lapsed, 'hosted-expired');

  // Opened to everyone: a visitor without any sign-in reads who is responsible
  // in either language, sends a report, and still cannot reach the dashboard.
  const visitor = await open(opened.reports, { width: 390, height: 844 }, false);
  assert.equal(await visitor.getByText('تجربة مغلقة').count(), 0);
  for (const [name, close, party] of [['الخصوصية', 'إغلاق', 'مؤسسة الاختبار'], ['Privacy', 'Close', 'Test Establishment']]) {
    await visitor.getByRole('button', { name, exact: true }).click();
    const facts = visitor.locator('#privacy dl.facts');
    await facts.getByText(party, { exact: true }).waitFor();
    assert.equal(await facts.getByRole('link').getAttribute('href'), 'mailto:privacy@example.test');
    await shot(visitor, 'open-privacy-' + close);
    await visitor.getByRole('button', { name: close, exact: true }).click();
    await visitor.click('#language');
  }
  await visitor.locator('textarea').fill(JSON.stringify(
    buildQciDiagnosticReport({ workspace: 'bank', category_code: 'balance_issue' })));
  await visitor.locator('button[type=submit]').first().click();
  await visitor.getByRole('button', { name: 'أوافق وأرسل البلاغ' }).click();
  await visitor.getByText('وصل بلاغك').first().waitFor();
  await shot(visitor, 'open-received');
  assert.equal((await fetch(opened.quality)).status, 403);
  assert.deepEqual(faults, []);
  console.log(JSON.stringify({ hostedBrowserCheck: 'passed' }));
} finally {
  await browser.close();
  await Promise.all([hosted.close(), opened.close()]);
}
