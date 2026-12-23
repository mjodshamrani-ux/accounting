// The preparation screen on the built page. Every reconciliation offers it on
// its uploads; a general ledger and a trial balance as an accounting program
// prints them (titles, d/m/y dates, a total, no scope columns) go through it
// to a consistent result; one halala of difference does not; a date order the
// file cannot prove is asked, never guessed; nothing overflows on a phone.
// The expected figures below are typed by hand, not computed by the engine.
//   MIZAN_CHROMIUM=... node scripts/table-preparer-browser.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { prepareTableCopy } from '../lib/i18n/prepare-table.ts';
import { ar } from '../lib/i18n/locales/ar.ts';
import { en } from '../lib/i18n/locales/en.ts';
import { openDomainWorkspace } from './domain-navigation-support.mjs';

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
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MIZAN_CHROMIUM,
});

const DOMAINS = [
  'clearing',
  'ar',
  'gl-tb',
  'allocation',
  'bank',
  'tb-financial',
  'intercompany',
  'gateway',
  'stock',
  'assets',
  'payroll',
];
const LEDGER = [
  'Example Trading Co',
  'General Ledger 1100 Cash',
  '',
  'Entry,Type,Date,Debit,Credit',
  'OB,Opening Balance,01/09/2026,"1,000.00",',
  'INV/001,Journal Item,15/09/2026,300.50,',
  'PAY/001,Journal Item,16/09/2026,,100.25',
  'CB,Ending Balance,30/09/2026,"1,200.25",',
].join('\r\n');
const balance = (closing) =>
  [
    'Example Trading Co',
    'Trial Balance September 2026',
    '',
    'Code,Initial Debit,Initial Credit,Debit,Credit,End Debit,End Credit',
    `1100,"1,000.00",0.00,300.50,100.25,"${closing}",0.00`,
  ].join('\r\n');
const SCOPE = {
  Entity: 'Example Trading Co',
  Ledger: 'Main',
  'Complete dimensions': 'None',
  Currency: 'SAR',
  'Currency basis': 'functional',
  'Posting status': 'posted',
  'Posting layer': 'Current',
  'Period start': '2026-09-01',
  'Period end': '2026-09-30',
};
const csv = (name, text) => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(text),
});

async function openPage(language, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base);
  await page
    .getByRole('button', {
      name: language === 'ar' ? 'AR العربية' : 'EN English',
      exact: true,
    })
    .click();
  return { context, page, errors };
}
const noOverflow = async (page, what) =>
  assert.ok(
    await page.evaluate(() => {
      const d = document.querySelector('[data-table-preparer]');
      return (
        document.documentElement.scrollWidth <= window.innerWidth + 1 &&
        (!d || d.scrollWidth <= d.clientWidth + 1)
      );
    }),
    `${what}: nothing is wider than the screen`,
  );

async function everyType(language, width) {
  const { context, page, errors } = await openPage(language, width);
  const counts = {};
  for (const domain of DOMAINS) {
    const panel = await openDomainWorkspace(page, domain);
    const buttons = panel.locator('[data-prepare-table]:visible');
    await buttons.first().waitFor();
    counts[domain] = await buttons.count();
    await buttons.first().click();
    const dialog = page.locator('[data-table-preparer]');
    await dialog.waitFor();
    assert.equal(await dialog.locator('[data-prepare-use]').isDisabled(), true);
    await noOverflow(page, `${language} ${width} ${domain}`);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
  }
  assert.deepEqual(errors, []);
  await context.close();
  return counts;
}

async function prepare(page, panel, slot, file, answer) {
  await panel.locator('[data-prepare-table]:visible').nth(slot).click();
  const dialog = page.locator('[data-table-preparer]');
  await dialog.locator('[data-prepare-file]').setInputFiles(file);
  await dialog.locator('[data-prepare-header]').waitFor();
  await answer(dialog);
  return dialog;
}
async function constants(dialog, values) {
  for (const [name, value] of Object.entries(values)) {
    await dialog
      .locator(`[data-prepare-field="${name}"]`)
      .selectOption('constant');
    const field = dialog.locator(`[data-prepare-constant="${name}"]`);
    if (await field.evaluate((e) => e.tagName === 'SELECT'))
      await field.selectOption(value);
    else await field.fill(value);
  }
}
const column = (dialog, name, label) =>
  dialog.locator(`[data-prepare-field="${name}"]`).selectOption({ label });

async function ledgerToResult(language, width, closing, status) {
  const { context, page, errors } = await openPage(language, width);
  const what = `${language} ${width} ${closing}`;
  const t = prepareTableCopy[language];
  const text = (language === 'ar' ? ar : en).glTb;
  const panel = await openDomainWorkspace(page, 'gl-tb');
  const gl = await prepare(
    page,
    panel,
    0,
    csv('odoo-ledger.csv', LEDGER),
    async (dialog) => {
      assert.equal(
        await dialog.locator('[data-prepare-header]').inputValue(),
        '4',
        `${what}: the header row is found under the titles`,
      );
      await column(dialog, 'Record ID', 'Entry');
      await column(dialog, 'Record kind', 'Type');
      await column(dialog, 'Posting date', 'Date');
      await column(dialog, 'Debit', 'Debit');
      await column(dialog, 'Credit', 'Credit');
      await constants(dialog, { ...SCOPE, Account: '1100' });
      for (const [word, kind] of [
        ['Opening Balance', 'opening'],
        ['Journal Item', 'movement'],
        ['Ending Balance', 'closing'],
      ])
        await dialog
          .locator(`[data-prepare-word="${word}"]`)
          .selectOption(kind);
    },
  );
  await gl.locator('[data-prepare-ready="4"]').waitFor();
  const totals = await gl.locator('[data-prepare-totals]').innerText();
  assert.match(totals, /2,?500\.75/, `${what}: total debit ${totals}`);
  assert.match(totals, /100\.25/, `${what}: total credit`);
  await noOverflow(page, what);
  await page.screenshot({
    path: path.join(out, `preparer-${language}-${width}.png`),
  });
  await gl.getByRole('button', { name: t.use, exact: true }).click();
  await gl.waitFor({ state: 'detached' });
  await panel.getByText('odoo-ledger.prepared.csv').first().waitFor();
  const tb = await prepare(
    page,
    panel,
    1,
    csv('odoo-balance.csv', balance(closing)),
    async (dialog) => {
      await column(dialog, 'Account', 'Code');
      for (const [name, label] of [
        ['Opening debit', 'Initial Debit'],
        ['Opening credit', 'Initial Credit'],
        ['Period debit', 'Debit'],
        ['Period credit', 'Credit'],
        ['Closing debit', 'End Debit'],
        ['Closing credit', 'End Credit'],
      ])
        await column(dialog, name, label);
      await constants(dialog, { ...SCOPE, 'Snapshot ID': 'TB-2026-09' });
    },
  );
  await tb.locator('[data-prepare-ready="1"]').waitFor();
  await tb.getByRole('button', { name: t.use, exact: true }).click();
  await tb.waitFor({ state: 'detached' });
  await panel.getByText('odoo-balance.prepared.csv').first().waitFor();
  await panel
    .locator('[data-scope-card] input[type="checkbox"]')
    .first()
    .check();
  await panel.getByRole('button', { name: text.compare, exact: true }).click();
  await panel.getByTestId('gl-tb-status').waitFor();
  const shown = await panel.getByTestId('gl-tb-status').innerText();
  if (status === 'consistent')
    assert.equal(shown, text.status.consistent, what);
  else assert.notEqual(shown, text.status.consistent, what);
  assert.deepEqual(errors, []);
  await context.close();
  return shown;
}

async function asksInsteadOfGuessing() {
  const { context, page, errors } = await openPage('en', 1280);
  const panel = await openDomainWorkspace(page, 'clearing');
  // Every day is 12 or less: nothing in the file proves which part is the day.
  const file = [
    'Entry,Date,Debit,Credit,Memo',
    'A1,03/04/2026,50.00,,first',
    'A2,05/06/2026,,50.00,second',
    'A3,07/08/2026,ten,,third',
  ].join('\n');
  const dialog = await prepare(
    page,
    panel,
    0,
    csv('ambiguous.csv', file),
    async (d) => {
      await column(d, 'Posting ID', 'Entry');
      await column(d, 'Posting date', 'Date');
      await column(d, 'Debit', 'Debit');
      await column(d, 'Credit', 'Credit');
      await column(d, 'Description', 'Memo');
      await constants(d, { Account: '2100', Currency: 'SAR' });
      await d
        .locator('[data-prepare-field="Clearing reference"]')
        .selectOption('empty');
    },
  );
  await dialog.locator('[data-prepare-problem="DATE_FORMAT"]').waitFor();
  assert.equal(await dialog.locator('[data-prepare-use]').isDisabled(), true);
  await dialog.locator('[data-prepare-date]').selectOption('dmy');
  await dialog.locator('[data-prepare-problem="AMOUNT"]').waitFor();
  assert.equal(await dialog.locator('[data-prepare-use]').isDisabled(), true);
  await dialog.locator('[data-prepare-leave="4"]').click();
  await dialog.locator('[data-prepare-ready="2"]').waitFor();
  assert.equal(
    await dialog
      .locator('[data-prepare-skipped]')
      .getAttribute('data-prepare-skipped'),
    '1',
  );
  assert.match(await dialog.locator('table').innerText(), /2026-04-03/);
  const request = page.waitForEvent('download');
  await dialog.locator('[data-prepare-download]').click();
  assert.equal((await request).suggestedFilename(), 'ambiguous.prepared.csv');
  assert.deepEqual(errors, []);
  await context.close();
}

try {
  const settled = await Promise.allSettled([
    everyType('ar', 390),
    everyType('en', 1280),
    ledgerToResult('ar', 390, '1,200.25', 'consistent'),
    ledgerToResult('en', 1280, '1,200.26', 'different'),
    asksInsteadOfGuessing(),
  ]);
  const failed = settled.filter((r) => r.status === 'rejected');
  for (const f of failed) console.error(f.reason);
  console.log(
    JSON.stringify({
      tablePreparerBrowser: failed.length ? 'failed' : 'passed',
      results: settled.map((r) =>
        r.status === 'fulfilled' ? r.value : 'failed',
      ),
    }),
  );
  if (failed.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
