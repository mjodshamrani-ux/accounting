// What only the accountant knows is asked on the built page, in both languages:
// which side of a ledger raises the balance, and what a program's own document
// codes mean. Nothing is matched before the answers; the pairs below, typed by
// hand, are matched after them. The ledger arrives as the text file SAP saves.
// A company's own report, whose columns the accountant picks once, is known
// again by its headings the next month, and used only after a click.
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
// The same report for two months, under headings the reader does not know.
const month = (m) => ({
  statement: [
    'Date,Document No,Amount,Currency',
    `2026-${m}-03,SYN-${m}01,120.00,SAR`,
    `2026-${m}-09,SYN-${m}02,75.50,SAR`,
  ].join('\r\n'),
  ledger: (heading) =>
    [
      'Synthetic Co,,,,',
      heading,
      `2026-${m}-03,SYN-${m}01,Invoice,,120.00`,
      `2026-${m}-09,SYN-${m}02,Invoice,,75.50`,
    ].join('\r\n'),
});
async function runOwnReport(language, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  const c = (language === 'ar' ? ar : en).app.source;
  const errors = [];
  const open = async (m, heading = 'Tag,Belegnr,Buchungstext,Soll,Haben') => {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page
      .getByRole('button', {
        name: language === 'ar' ? 'AR العربية' : 'EN English',
        exact: true,
      })
      .click();
    await page
      .locator('select[data-reconciliation-type-select]:visible')
      .selectOption('supplier');
    const panel = page.locator('[data-domain-panel="supplier"]:visible');
    const files = month(m);
    for (const [i, name, text] of [
      [0, 'statement.csv', files.statement],
      [1, 'company.csv', files.ledger(heading)],
    ]) {
      const input = panel
        .locator('input[type="file"]:not([accept=".json"])')
        .nth(i);
      await input.waitFor({ state: 'attached' });
      await input.setInputFiles({
        name,
        mimeType: 'text/csv',
        buffer: Buffer.from(text),
      });
      await panel.getByText(name).first().waitFor();
    }
    await panel
      .getByRole('button', {
        name: language === 'ar' ? 'أكّد البيانات' : 'Confirm data',
        exact: true,
      })
      .click();
    return { page, panel };
  };
  const first = await open('07');
  assert.equal(await first.panel.locator('[data-known-report]').count(), 0);
  const pick = async (label, option) => {
    const box = first.panel.getByRole('combobox', { name: label }).last();
    await box.scrollIntoViewIfNeeded();
    await box.click();
    const list = first.page.getByRole('listbox');
    await list
      .getByRole('option')
      .filter({ hasText: option })
      .first()
      .click();
    // The next list opens only once this one has closed.
    await list.waitFor({ state: 'detached' });
  };
  const edit = first.panel.getByRole('button', { name: c.edit(1), exact: true });
  if (!(await first.panel.getByRole('combobox', { name: c.amountMode }).count()))
    await edit.click();
  await pick(c.amountMode, c.split);
  await pick(c.dateColumn, 'Tag');
  await pick(c.referenceColumn, 'Belegnr');
  await pick(c.debitColumn, 'Soll');
  await pick(c.creditColumn, 'Haben');
  const keep = first.panel.locator('[data-keep-report]');
  await keep.getByText(c.keepReport, { exact: true }).waitFor();
  // Above the fields it would push down the one about to be used.
  const [offer, lastField] = await Promise.all([
    keep.boundingBox(),
    first.panel
      .getByRole('combobox', { name: c.currencyColumn })
      .last()
      .boundingBox(),
  ]);
  assert.ok(
    offer.y >= lastField.y + lastField.height,
    'the offer appears below the fields',
  );
  await keep.getByRole('button', { name: c.keepReportAction }).click();
  await keep.waitFor({ state: 'detached' });
  const kept = await first.page.evaluate(() => JSON.stringify(localStorage));
  for (const word of ['Tag', 'Belegnr', 'Soll', 'Haben', 'SYN-', 'Synthetic', '120'])
    assert.ok(!kept.includes(word), `${word} is not kept in the browser`);

  const next = await open('08');
  const known = next.panel.locator('[data-known-report]');
  await known.getByText(c.knownReport, { exact: true }).waitFor();
  const shown = (await known.innerText()).replace(/\s+/g, ' ');
  for (const text of ['Tag (2026-08-03)', 'Belegnr (SYN-0801)', 'Haben (120.00)'])
    assert.ok(shown.includes(text), `${text} in: ${shown}`);
  assert.ok(
    await next.page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'nothing is wider than the screen',
  );
  await known.scrollIntoViewIfNeeded();
  await next.page.screenshot({
    path: path.join(out, `known-report-${language}-${width}.png`),
  });
  await known.getByRole('button', { name: c.useKnownReport }).click();
  await known.waitFor({ state: 'detached' });
  assert.equal(await next.panel.locator('[data-keep-report]').count(), 0);
  // The saved columns never carry a direction: it is asked of every file.
  await next.panel.getByText(c.directionField, { exact: true }).waitFor();

  const swapped = await open('08', 'Tag,Belegnr,Buchungstext,Haben,Soll');
  assert.equal(await swapped.panel.locator('[data-known-report]').count(), 0);
  await context.close();
  assert.deepEqual(errors, []);
  return 'known';
}
try {
  const [own, ...matched] = await Promise.all([
    Promise.all([runOwnReport('ar', 390), runOwnReport('en', 1280)]),
    run('ar', 390, true),
    run('en', 1280, true),
    run('ar', 1280, false),
  ]);
  // Two of the three documents agree; the third differs by one halala.
  assert.deepEqual(matched, [2, 2, 0]);
  assert.deepEqual(own, ['known', 'known']);
  console.log(
    JSON.stringify({ supplierQuestionsBrowser: 'passed', matched, own }),
  );
} finally {
  await browser.close();
  server.close();
}
