// What only the accountant knows is asked on the built page, in both languages:
// which side of a ledger raises the balance, and what a program's own document
// codes mean. Nothing is matched before the answers; the pairs below, typed by
// hand, are matched after them. The ledger arrives as the text file SAP saves.
// A company's own report, whose columns the accountant picks once, is known
// again by its headings the next month, and used only after a click.
// What two books numbered apart teach is told and linked by nobody but the
// accountant: one press takes the equal pairs, each is undone alone, and a saved
// session comes back with the same decisions.
// What the running balance of a statement proves is offered and never taken:
// its columns and a line that it does not count change only after a click, each
// can be undone, and a total of the invoices that is headed Balance offers none.
//   MIZAN_CHROMIUM=... node scripts/supplier-questions-browser.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { ar } from '../lib/i18n/locales/ar.ts';
import { en } from '../lib/i18n/locales/en.ts';
import { documentCodesCopy } from '../lib/i18n/document-codes.ts';
import { learnedNumberingCopy } from '../lib/i18n/learned-numbering.ts';
import { witnessOfferCopy } from '../lib/i18n/witness-offer.ts';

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
  await inputs.nth(0).setInputFiles({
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
    await asked.getByRole('button', { name: codes.take, exact: true }).click();
    assert.deepEqual(
      [
        await asked.locator('[data-document-code="KR"]').inputValue(),
        await asked.locator('[data-document-code="KG"]').inputValue(),
        await asked.locator('[data-take-usual]').count(),
      ],
      ['Invoice', 'Credit Note', 0],
      'one press takes every usual meaning, and each can still be changed',
    );
    await asked.locator('[data-document-code="KR"]').selectOption('');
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
    await list.getByRole('option').filter({ hasText: option }).first().click();
    // The next list opens only once this one has closed.
    await list.waitFor({ state: 'detached' });
  };
  const edit = first.panel.getByRole('button', {
    name: c.edit(1),
    exact: true,
  });
  if (
    !(await first.panel.getByRole('combobox', { name: c.amountMode }).count())
  )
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
  for (const word of [
    'Tag',
    'Belegnr',
    'Soll',
    'Haben',
    'SYN-',
    'Synthetic',
    '120',
  ])
    assert.ok(!kept.includes(word), `${word} is not kept in the browser`);

  const next = await open('08');
  const known = next.panel.locator('[data-known-report]');
  await known.getByText(c.knownReport, { exact: true }).waitFor();
  const shown = (await known.innerText()).replace(/\s+/g, ' ');
  for (const text of [
    'Tag (2026-08-03)',
    'Belegnr (SYN-0801)',
    'Haben (120.00)',
  ])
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
// The supplier's numbers run 5000 ahead of the ledger's; one pair differs by 0.75.
const apart = [1041, 1052, 1063, 1088, 1097, 1130, 1141];
const numbered = (number, change = 0) =>
  [
    'Date,Document No,Document Type,Amount,Currency',
    ...apart.map(
      (n, i) =>
        `2026-03-${String(3 * i + 2).padStart(2, '0')},${number(n)},Invoice,${(1000 + i * 137.25 - (i === 6 ? change : 0)).toFixed(2)},SAR`,
    ),
  ].join('\r\n');
async function runLearned(language, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  const t = (language === 'ar' ? ar : en).app.results,
    w = learnedNumberingCopy[language];
  const say = (arabic, english) => (language === 'ar' ? arabic : english);
  const errors = [];
  const open = async () => {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page
      .getByRole('button', {
        name: say('AR العربية', 'EN English'),
        exact: true,
      })
      .click();
    return page;
  };
  const page = await open();
  await page
    .locator('select[data-reconciliation-type-select]:visible')
    .selectOption('supplier');
  const panel = page.locator('[data-domain-panel="supplier"]:visible');
  for (const [i, name, text] of [
    [0, 'statement.csv', numbered((n) => `SI-${n + 5000}`)],
    [1, 'ledger.csv', numbered((n) => `${n}`, 0.75)],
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
      name: say('أكّد البيانات', 'Confirm data'),
      exact: true,
    })
    .click();
  await page
    .getByRole('button', {
      name: say('قارن السجلين', 'Check and compare'),
      exact: true,
    })
    .click();
  const matches = async (on) => {
    await on.locator('.metric').first().waitFor();
    return Number(
      await on.locator('.metric').first().locator('strong').innerText(),
    );
  };
  assert.equal(await matches(page), 0, 'nothing is linked by what was learned');
  await page.getByRole('tab', { name: t.tabReview(7), exact: true }).click();
  const learned = page.locator('[data-learned-numbering]');
  await learned.waitFor();
  const text = (await learned.innerText()).replace(/\s+/g, ' ');
  for (const part of [
    w.shift(-5000),
    'SI-6041',
    w.counted(6, 6),
    w.waiting(7, 6),
  ])
    assert.ok(text.includes(part), `${part} in: ${text}`);
  await learned.locator('summary').click();
  assert.equal(await learned.locator('li').count(), 6);
  await learned.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(out, `learned-numbering-${language}-${width}.png`),
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'nothing is wider than the screen',
  );
  await learned.getByRole('button', { name: w.accept(6), exact: true }).click();
  await learned.getByRole('button').waitFor({ state: 'detached' });
  const linked = page.locator('[data-learned-numbering]');
  assert.ok(
    (await linked.innerText()).replace(/\s+/g, ' ').includes(w.waiting(1, 0)),
    'the pair with a difference still waits',
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: t.saveSession, exact: true }).click(),
  ]);
  const saved = path.join(out, `learned-numbering-${language}-session.json`);
  await download.saveAs(saved);
  const again = await open();
  await again
    .locator('select[data-reconciliation-type-select]:visible:enabled')
    .waitFor();
  await again
    .getByLabel((language === 'ar' ? ar : en).app.upload.resumeLabel, {
      exact: true,
    })
    .setInputFiles(saved);
  const rows = async (on) => {
    await on.getByRole('tab', { name: t.tabMatched, exact: true }).click();
    return on.getByRole('button', { name: t.caseDetails, exact: true });
  };
  assert.equal(await (await rows(again)).count(), 6, 'the decisions come back');
  // Each pair is a decision of its own.
  const review = (language === 'ar' ? ar : en).transactionReview;
  await (await rows(page)).first().click();
  await page.getByRole('textbox', { name: review.noteLabel }).fill('SYN');
  await page.getByRole('button', { name: review.unlink, exact: true }).click();
  await page.waitForFunction(
    ([name, count]) =>
      [...document.querySelectorAll('button')].filter(
        (b) => b.textContent.trim() === name,
      ).length === count,
    [t.caseDetails, 5],
  );
  await context.close();
  assert.deepEqual(errors, []);
  return 'learned';
}
const book = (heading, lines) => [heading, ...lines].join('\r\n');
const ownBook = book(
  'Date,Document No,Description,Debit,Credit,Balance,Currency',
  [
    '2031-03-01,,Opening Balance,,,1000,SAR',
    '2031-03-04,INV-701,Bill,,500,1500,SAR',
    '2031-03-09,PAY-31,Transfer,200,,1300,SAR',
    '2031-03-14,INV-702,Bill,,650,1950,SAR',
    '2031-03-20,INV-703,Bill,,75,2025,SAR',
  '2031-03-25,PAY-32,Transfer,400,,1625,SAR',
  ],
);
async function runOffer(language, width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: 'block',
  });
  const say = (arabic, english) => (language === 'ar' ? arabic : english);
  const w = witnessOfferCopy[language];
  const errors = [];
  const open = async (statement) => {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page
      .getByRole('button', {
        name: say('AR العربية', 'EN English'),
        exact: true,
      })
      .click();
    await page
      .locator('select[data-reconciliation-type-select]:visible')
      .selectOption('supplier');
    const panel = page.locator('[data-domain-panel="supplier"]:visible');
    for (const [i, name, text] of [
      [0, 'statement.csv', statement],
      [1, 'company.csv', ownBook],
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
        name: say('أكّد البيانات', 'Confirm data'),
        exact: true,
      })
      .click();
    return page;
  };
  const page = await open(
    book('Date,Ref,Details,In,Out,Standing,Currency', [
      '2031-03-01,,Opening balance,,,1000,SAR',
      '2031-03-04,INV-701,Goods,500,,1500,SAR',
      '2031-03-09,PAY-31,Transfer,,200,1300,SAR',
      '2031-03-10,INV-709,Goods on hold,300,,1300,SAR',
      '2031-03-14,INV-702,Goods,650,,1950,SAR',
      '2031-03-20,INV-703,Goods,75,,2025,SAR',
      '2031-03-25,PAY-32,Transfer,,400,1625,SAR',
    ]),
  );
  const offer = (kind) => page.locator(`[data-witness-offer="${kind}"]`);
  await offer('columns').waitFor();
  assert.equal(await page.locator('[data-witness-offer]').count(), 1);
  assert.match(await offer('columns').innerText(), /In[\s\S]*Out/);
  await offer('columns')
    .getByRole('button', { name: w.takeColumns, exact: true })
    .click();
  await offer('lines').waitFor();
  assert.match(await offer('lines').innerText(), /INV-709/);
  await offer('lines').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(out, `witness-offer-${language}-${width}.png`),
  });
  const left = page.locator('[data-witness-left]');
  assert.equal(await left.count(), 0, 'nothing is left out before a click');
  const leave = () =>
    offer('lines')
      .getByRole('button', { name: w.leaveLines(1), exact: true })
      .click();
  await leave();
  await left.waitFor();
  assert.ok((await left.innerText()).includes(w.left('5', 1)));
  assert.equal(await page.locator('[data-witness-offer]').count(), 0);
  await left.getByRole('button', { name: w.undo, exact: true }).click();
  await offer('lines').waitFor();
  await leave();
  await left.waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'nothing is wider than the screen',
  );
  // The five other lines agree, and the line on hold is in no pair.
  const asked = page.getByRole('combobox', {
    name: say(
      'أي عمود يزيد المبلغ المستحق للمورد؟',
      'Which column increases the amount owed to the supplier?',
    ),
    exact: true,
  });
  // The company's own book says it by its words; the statement cannot.
  assert.equal(await asked.count(), 1);
  await asked.click();
  await page
    .getByRole('option', {
      name: say('المدين يزيد المستحق', 'Debit increases the amount owed'),
      exact: true,
    })
    .click();
  const compare = page.getByRole('button', {
    name: say('قارن السجلين', 'Check and compare'),
    exact: true,
  });
  await page.waitForFunction(
    (name) =>
      [...document.querySelectorAll('button')].some(
        (b) => b.textContent.trim() === name && !b.disabled,
      ),
    say('قارن السجلين', 'Check and compare'),
  );
  await compare.click();
  await page.locator('.metric').first().waitFor();
  const seen = Number(
    await page.locator('.metric').first().locator('strong').innerText(),
  );
  // The payments stand beside this total of the invoices and never lower it.
  const total = await open(
    book('Date,Ref,Details,Amount,Balance', [
      '2031-03-04,N-1,Entry,500,500',
      '2031-03-09,N-2,Entry,-200,500',
      '2031-03-14,N-3,Entry,650,1150',
      '2031-03-16,N-4,Entry,-300,1150',
      '2031-03-20,N-5,Entry,75,1225',
      '2031-03-22,N-6,Entry,40,1265',
      '2031-03-25,N-7,Entry,-90,1265',
    ]),
  );
  // The part is on the page already: the second card has loaded it.
  await total.waitForLoadState('networkidle');
  assert.equal(await total.locator('[data-witness-offer]').count(), 0);
  await context.close();
  assert.deepEqual(errors, []);
  return seen;
}
try {
  const [own, offered, ...matched] = await Promise.all([
    Promise.all([
      runOwnReport('ar', 390),
      runOwnReport('en', 1280),
      runLearned('ar', 390),
      runLearned('en', 1280),
    ]),
    Promise.all([runOffer('ar', 390), runOffer('en', 1280)]),
    run('ar', 390, true),
    run('en', 1280, true),
    run('ar', 1280, false),
  ]);
  // Two of the three documents agree; the third differs by one halala.
  assert.deepEqual(matched, [2, 2, 0]);
  assert.deepEqual(own, ['known', 'known', 'learned', 'learned']);
  assert.deepEqual(offered, [5, 5]);
  console.log(
    JSON.stringify({
      supplierQuestionsBrowser: 'passed',
      matched,
      own,
      offered,
    }),
  );
} finally {
  await browser.close();
  server.close();
}
