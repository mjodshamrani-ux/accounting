// R3, the order of a result: in the twelve workspaces, Arabic and English at
// 390 and 1440 px, after each workspace's synthetic example has run, the
// result reads overview first (its status, the alignment strip and the
// result index), then the review and decision area, then one save and export
// group, then the explanation, then the evidence. The save, download, export
// and print commands of the result are in that group and nowhere else, open,
// named, and reached from the result index with the keyboard, which leaves a
// reason being typed as it was. Every warning, held status and decision hint
// the result draws is still on the screen, not folded away. Where the
// figures show no difference and lines still wait for a decision (trial
// balance and financial position), the strip and the heading still say so
// before anything else. The bank's balances and items keep their own place:
// the result offers a way to them by their name, and that way opens them
// without running anything. The result explanation is folded by default under
// its one heading and opens from the keyboard. No request leaves the page.
//
// Synthetic examples only; no financial truth is asserted here. The engines,
// decisions, sessions and exports keep their own gates.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from './domain-navigation-support.mjs';

const root = join(process.cwd(), 'dist');
const ALL = [
  'supplier',
  'ar',
  'intercompany',
  'bank',
  'gateway',
  'allocation',
  'clearing',
  'gl-tb',
  'tb-financial',
  'stock',
  'assets',
  'payroll',
];
// RESULT_HIERARCHY_DOMAINS narrows a local run to some workspaces; CI runs
// all twelve.
const DOMAINS = process.env.RESULT_HIERARCHY_DOMAINS
  ? process.env.RESULT_HIERARCHY_DOMAINS.split(',').filter((d) => ALL.includes(d))
  : ALL;
const WIDTHS = [390, 1440];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let path = normalize(decodeURIComponent(url.pathname));
  if (path.endsWith(sep) || path === '/') path = join(path, 'index.html');
  const file = join(root, path);
  if (!file.startsWith(root)) {
    response.writeHead(403);
    return response.end();
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MIZAN_CHROMIUM,
});
const external = [];
const errors = [];
const words = {
  ar: {
    language: 'AR العربية',
    example: /مثال/u,
    outputs: 'الحفظ والتصدير',
    balance: 'تسوية الأرصدة وبنود البنك',
    explanation: 'تفسير النتيجة',
  },
  en: {
    language: 'EN English',
    example: /example|sample/iu,
    outputs: 'Save and export',
    balance: 'Bank balances and reconciliation items',
    explanation: 'Result explanation',
  },
};
// What a workspace runs after its example, where the example alone does not.
const RUN = {
  supplier: async (panel, language) => {
    const run = panel.getByRole('button', {
      name: language === 'ar' ? /قارن السجلين/u : /Check and compare/u,
    });
    await run.waitFor({ timeout: 60000 });
    await run.click();
  },
  clearing: async (panel) => {
    await panel
      .getByLabel(/راجعت معنى الأعمدة|I reviewed the column meanings/u)
      .check({ timeout: 30000 });
    await panel
      .getByRole('button', { name: /افحص المقاصة|Check clearing/u })
      .click();
  },
};
// The parts of the review and decision area each workspace names.
const REVIEW = ['figures', 'decision', 'cases', 'groups', 'pairs', 'links', 'lines', 'movements', 'allocations'];
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => setTimeout(resolve, 250)),
        ),
      ),
  );
const idle = (panel) =>
  panel
    .locator('[aria-busy="true"]')
    .first()
    .waitFor({ state: 'detached', timeout: 120000 })
    .catch(() => {});

// The result as the page draws it: where its parts begin, in page order.
const readResult = (panel, domain) =>
  panel.evaluate((root, domain) => {
    const y = (el) => el.getBoundingClientRect().top + scrollY;
    const shown = (el) =>
      !!el &&
      el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== 'hidden' &&
      !el.closest('details:not([open])');
    const text = (el) => el.textContent.replace(/\s+/gu, ' ').trim();
    const strip = root.querySelector('[data-alignment-strip]');
    const heading = root.querySelector('[data-result-heading="result"]');
    const groups = [...root.querySelectorAll('[data-result-outputs]')];
    const group = groups[0];
    const assistant =
      root.querySelector('[data-domain-evidence-assistant]') ??
      // The supplier's own result assistant, folded behind its trigger.
      [...root.querySelectorAll('button[aria-expanded]')].find((b) =>
        /^(Result assistant|مساعد فهم النتيجة)$/u.test(text(b)),
      );
    const evidence = root.querySelector('[data-result-part="evidence"]');
    const parts = [...root.querySelectorAll('[data-result-part]')].map(
      (el) => ({ part: el.dataset.resultPart, y: y(el) }),
    );
    // The result's own save, download, export and print commands: not a
    // section review's, not the bank's balances and items, not a source row.
    const COMMAND =
      /\b(save|export|download|print)\b|(^|[\s(])(احفظ|صدّ?ر|نزّ?ل|تنزيل|اطبع)/iu;
    const elsewhere = (b) =>
      b.closest(
        '[data-result-outputs], [data-section-review], .section-review, [data-bank-balance-flow], [data-domain-evidence-assistant], .workspace-run-actions, details',
      ) || b.matches('[data-thread-way], [data-bank-evidence-for]');
    const results =
      heading?.closest('.workspace-results, section, main') ?? root;
    const stray = [...results.querySelectorAll('button')]
      .filter(shown)
      .filter((b) => COMMAND.test(text(b)) && !elsewhere(b))
      .filter((b) => !/restore|استعد|استرجع/iu.test(text(b)))
      .filter(
        (b) =>
          // Only below the result's start: the run bar above keeps its run.
          y(b) >= y(strip) - 1,
      )
      .map(text);
    const commands = group
      ? [...group.querySelectorAll('button')].map((b) => ({
          name: (b.getAttribute('aria-label') || text(b)).trim(),
          disabled: b.disabled,
          shown: shown(b),
        }))
      : [];
    // What warns the reader, held or failed: each still on the screen.
    const warnings = [
      ...results.querySelectorAll(
        '[role="alert"], output, .notice, [data-decision-hint], [data-bank-decision-hint], [data-ar-status], [data-ar-holds]',
      ),
    ]
      .filter((el) => text(el))
      .filter((el) => !el.closest('[data-domain-evidence-assistant]'))
      // A table's own page count is not a warning; the evidence panels and
      // other disclosures were folded before R3 as they are now (R3 adds
      // none), so what is outside them has to be on the screen.
      .filter((el) => !(el.tagName === 'OUTPUT' && el.closest('nav')))
      .filter((el) => !el.closest('details'))
      .map((el) => ({ text: text(el).slice(0, 80), shown: shown(el) }));
    const review = strip?.querySelector('[data-strip-cell="review"]');
    const gap = strip?.querySelector('[data-strip-cell="gap"]');
    return {
      domain,
      status: heading ? text(heading) : '',
      start: strip ? y(heading ?? strip) : null,
      strip: strip ? y(strip) : null,
      groups: groups.length,
      group: group ? y(group) : null,
      groupHeading: group?.querySelector('h3') ? text(group.querySelector('h3')) : null,
      assistant: assistant ? y(assistant) : null,
      evidence: evidence ? y(evidence) : null,
      parts,
      commands,
      stray,
      warnings,
      review: review
        ? {
            count: review.dataset.count ?? null,
            kind: review.dataset.kind,
            shown: shown(review),
            y: y(review),
          }
        : null,
      differences: gap?.dataset.differences ?? null,
    };
  }, domain);

const report = [];
async function check(domain, language, width) {
  const stage = `${domain}/${language}/${width}`;
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (
      url.startsWith(base + '/') ||
      url.startsWith('blob:') ||
      url.startsWith('data:')
    )
      return route.continue();
    external.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`${stage}: ${error.message}`));
  await page.goto(base + '/');
  await page
    .getByRole('button', { name: words[language].language, exact: true })
    .click();
  const panel = await openDomainWorkspace(page, domain, {
    requiredSources: false,
  });
  await panel
    .getByRole('button', { name: words[language].example })
    .first()
    .click();
  await idle(panel);
  if (RUN[domain]) await RUN[domain](panel, language);
  await panel
    .locator('[data-alignment-strip]')
    .waitFor({ timeout: 120000 });
  await idle(panel);
  await settle(page);
  const r = await readResult(panel, domain);
  report.push({ stage, ...r });

  // One save and export group, named as the index names it, after the
  // overview and the review area and before the explanation and evidence.
  assert.equal(r.groups, 1, `${stage}: one save and export group`);
  assert.equal(r.groupHeading, words[language].outputs, `${stage}: the group is named`);
  assert.ok(r.strip < r.group, `${stage}: the overview comes before the group`);
  const reviewParts = r.parts.filter((p) => REVIEW.includes(p.part));
  assert.ok(reviewParts.length, `${stage}: the result names its review area`);
  for (const p of reviewParts)
    assert.ok(p.y < r.group, `${stage}: ${p.part} comes before the save and export group`);
  if (r.assistant !== null)
    assert.ok(r.group < r.assistant, `${stage}: the explanation follows the save and export group`);
  if (r.evidence !== null)
    assert.ok(
      r.group < r.evidence && (r.assistant === null || r.assistant < r.evidence),
      `${stage}: the evidence comes last`,
    );
  // Its commands: at least a save, each open after the run, named, drawn;
  // none of the result's commands anywhere else in it.
  assert.ok(r.commands.length >= 1, `${stage}: the group holds the result's commands`);
  for (const c of r.commands) {
    assert.ok(c.name.length > 1, `${stage}: a command has a name`);
    assert.ok(c.shown && !c.disabled, `${stage}: ${c.name} is open after the run`);
  }
  assert.deepEqual(r.stray, [], `${stage}: no save or export command outside the group`);
  // Every warning, held status and decision hint is on the screen.
  for (const w of r.warnings)
    assert.ok(w.shown, `${stage}: "${w.text}" is folded away`);
  // A zero difference does not hide what still waits for a decision.
  if (domain === 'tb-financial') {
    assert.equal(r.differences, '0', `${stage}: the example shows no difference`);
    assert.ok(Number(r.review?.count) > 0, `${stage}: lines still wait for a decision`);
    assert.ok(r.review.shown, `${stage}: the strip says so`);
    assert.ok(r.review.y < r.group, `${stage}: before the save and export group`);
    assert.ok(r.status.length > 0, `${stage}: the heading names the status`);
  }

  // The keyboard: a reason typed in the decision area stays while the index
  // takes the reader to the save and export group, which takes the focus.
  const field = panel
    .locator('[data-result-part="decision"] textarea, [data-result-part="decision"] input:not([type=checkbox]), [data-result-part="cases"] textarea')
    .first();
  let typed = null;
  if (await field.count()) {
    typed = 'R3 reason kept while moving';
    await field.fill(typed);
  }
  const nav = panel.locator('[data-result-index]');
  if (width < 600) {
    await nav.locator('button[aria-controls]').focus();
    await page.keyboard.press('Enter');
  }
  await nav.locator('a[data-result-link="outputs"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.activeElement?.closest('[data-result-outputs]') !== null,
    null,
    { timeout: 5000 },
  );
  const focus = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    inView: (() => {
      const b = document.activeElement.getBoundingClientRect();
      return b.top >= 0 && b.bottom <= innerHeight;
    })(),
  }));
  assert.equal(focus.tag, 'H3', `${stage}: the group's heading takes the focus`);
  assert.ok(focus.inView, `${stage}: the group is in view`);
  if (typed !== null)
    assert.equal(await field.inputValue(), typed, `${stage}: the typed reason is kept`);

  // The result explanation: folded by default under its one heading, opened
  // from the keyboard on its summary with the focus kept there, its four
  // questions then open (R3 closure). The supplier's own result assistant
  // keeps its trigger.
  if (domain !== 'supplier') {
    const explanation = panel.locator('details[data-domain-evidence-assistant]');
    assert.equal(await explanation.count(), 1, `${stage}: one result explanation`);
    assert.equal(await explanation.evaluate((d) => d.open), false, `${stage}: folded by default`);
    const summary = explanation.locator(':scope > summary');
    assert.equal((await summary.innerText()).trim(), words[language].explanation, `${stage}: named «${words[language].explanation}»`);
    assert.equal(await explanation.locator('h1, h2, h3, h4').count(), 0, `${stage}: no second heading inside`);
    await summary.focus();
    await page.keyboard.press('Enter');
    assert.equal(await explanation.evaluate((d) => d.open), true, `${stage}: Enter opens it`);
    assert.ok(
      await summary.evaluate((el) => el === document.activeElement),
      `${stage}: the focus stays on its summary`,
    );
    const questions = explanation.locator('[data-evidence-question]');
    assert.equal(await questions.count(), 4, `${stage}: the four questions`);
    for (const q of await questions.all())
      assert.ok((await q.isVisible()) && (await q.isEnabled()), `${stage}: a question is open`);
  }

  // The bank's balances and items: named in the result, opened by its way,
  // not run by it.
  if (domain === 'bank') {
    const link = panel.locator('a[data-bank-balance-flow-link]');
    assert.equal(await link.count(), 1, `${stage}: the result offers its balances and items`);
    assert.equal((await link.innerText()).trim(), words[language].balance, `${stage}: the way names the balances and items`);
    const flow = page.locator('details[data-bank-balance-flow]');
    assert.equal(await flow.evaluate((d) => d.open), false, `${stage}: closed until asked`);
    await link.focus();
    await page.keyboard.press('Enter');
    assert.equal(await flow.evaluate((d) => d.open), true, `${stage}: the way opens them`);
    assert.ok(
      await page.evaluate(() => document.activeElement?.tagName === 'SUMMARY'),
      `${stage}: the focus is on their summary`,
    );
    assert.equal(
      await flow.locator('[data-result-heading="result"]').count(),
      0,
      `${stage}: opening them runs nothing`,
    );
  }
  await context.close();
}

let failure = null;
try {
  for (const domain of DOMAINS)
    for (const language of ['ar', 'en'])
      for (const width of WIDTHS) await check(domain, language, width);
  assert.deepEqual(external, [], 'all requests remain local');
  assert.deepEqual(errors, [], 'no browser page errors');
} catch (error) {
  failure = error;
} finally {
  await browser.close();
  server.close();
}
console.log(
  JSON.stringify(
    {
      states: report.length,
      external: external.length,
      errors: errors.length,
      passed: !failure,
    },
    null,
    1,
  ),
);
if (failure) throw failure;
