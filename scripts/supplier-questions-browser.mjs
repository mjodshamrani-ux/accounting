// What only the accountant knows is asked on the built page, in both languages:
// which side of a ledger raises the balance, and what a program's own document
// codes mean. Nothing is matched before the answers; the pairs below, typed by
// hand, are matched after them. The ledger arrives as the text file SAP saves.
//   MIZAN_CHROMIUM=... node scripts/supplier-questions-browser.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ar } from '../lib/i18n/locales/ar.ts';
import { en } from '../lib/i18n/locales/en.ts';
import { documentCodesCopy } from '../lib/i18n/document-codes.ts';

const dist = path.resolve(process.env.MIZAN_DIST_DIR ?? 'dist');
const out = path.resolve(process.env.MIZAN_QA_DIR ?? 'work/qa');
await mkdir(out, { recursive: true });
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.png': 'image/png',
};
const server = createServer(async (req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.resolve(dist, '.' + rel);
    if (!file.startsWith(dist + path.sep)) throw Error('outside');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MIZAN_CHROMIUM,
});
const statement = [
  'Date,Document No,Document Type,Amount,Currency',
  '2026-08-13,INV-20413,Invoice,11500.00,SAR',
  '2026-08-24,CN-3071,Credit Note,-575.00,SAR',
  '2026-08-26,INV-20470,Invoice,3450.05,SAR',
].join('\r\n');
const ledger = [
  'Date\tReference\tDocument Type\tDebit\tCredit\tCurrency',
  '13/08/2026\tINV-20413\tKR\t\t11,500.00\tSAR',
  '24/08/2026\tCN-3071\tKG\t575.00\t\tSAR',
  '26/08/2026\tINV-20470\tKR\t\t3,450.06\tSAR',
].join('\r\n');

async function run(language, width, answer) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page
    .getByRole('button', {
      name: language === 'ar' ? 'AR العربية' : 'EN English',
      exact: true,
    })
    .click();
  const t = language === 'ar' ? ar : en,
    codes = documentCodesCopy[language];
  const type = page.locator('select[data-reconciliation-type-select]:visible');
  await type.selectOption('supplier');
  const panel = page.locator('[data-domain-panel="supplier"]:visible');
  const inputs = panel.locator('input[type="file"]:not([accept=".json"])');
  await inputs.first().waitFor({ state: 'attached' });
  // The file window of the browser hides what the input does not accept.
  for (const i of [0, 1])
    assert.match(await inputs.nth(i).getAttribute('accept'), /\.txt\b/);
  await inputs
    .nth(0)
    .setInputFiles({
      name: 'statement.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(statement),
    });
  await panel.getByText('statement.csv').first().waitFor();
  await panel
    .locator('input[type="file"]:not([accept=".json"])')
    .nth(1)
    .setInputFiles({
      name: 'sap.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(ledger),
    });
  await panel.getByText('sap.txt').first().waitFor();
  await panel
    .getByRole('button', {
      name: language === 'ar' ? 'أكّد البيانات' : 'Confirm data',
      exact: true,
    })
    .click();
  const asked = panel.locator('[data-document-codes]');
  await asked.waitFor();
  assert.equal(await asked.getAttribute('data-document-codes'), '2');
  assert.equal(
    await asked.locator('[data-document-code="KR"]').inputValue(),
    '',
    'the usual meaning is told, never chosen',
  );
  await asked
    .getByText(codes.usual(codes.roles.Invoice), { exact: true })
    .waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'nothing is wider than the screen',
  );
  await asked.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(out, `supplier-questions-${language}-${width}.png`),
  });
  const say = (arabic, english) => (language === 'ar' ? arabic : english);
  const compare = () =>
    page.getByRole('button', {
      name: say('قارن السجلين', 'Check and compare'),
      exact: true,
    });
  assert.ok(
    await compare().isDisabled(),
    'no comparison before the side that raises the balance is known',
  );
  await page
    .getByRole('combobox', {
      name: say(
        'أي عمود يزيد المبلغ المستحق للمورد؟',
        'Which column increases the amount owed to the supplier?',
      ),
      exact: true,
    })
    .click();
  await page
    .getByRole('option', {
      name: say('الدائن يزيد المستحق', 'Credit increases the amount owed'),
      exact: true,
    })
    .click();
  if (answer) {
    await asked.locator('[data-document-code="KR"]').selectOption('Invoice');
    await asked
      .locator('[data-document-code="KG"]')
      .selectOption('Credit Note');
  }
  const cutoff = page.getByLabel(
    t.app.scope?.cutoff ?? say('تاريخ المقارنة', 'Comparison date'),
    { exact: true },
  );
  if (
    await cutoff
      .first()
      .isVisible()
      .catch(() => false)
  )
    await cutoff.first().fill('2026-08-31');
  await page.waitForFunction(
    (name) =>
      [...document.querySelectorAll('button')].some(
        (b) => b.textContent.trim() === name && !b.disabled,
      ),
    say('قارن السجلين', 'Check and compare'),
  );
  await compare().click();
  await page.locator('.metric').first().waitFor();
  const seen = Number(
    await page.locator('.metric').first().locator('strong').innerText(),
  );
  await context.close();
  assert.deepEqual(errors, []);
  return seen;
}
try {
  const matched = await Promise.all([
    run('ar', 390, true),
    run('en', 1280, true),
    run('ar', 1280, false),
  ]);
  // Two of the three documents agree; the third differs by one halala.
  assert.deepEqual(matched, [2, 2, 0]);
  console.log(JSON.stringify({ supplierQuestionsBrowser: 'passed', matched }));
} finally {
  await browser.close();
  server.close();
}
