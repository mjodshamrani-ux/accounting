// UI contract: select each existing domain, announce its heading, return to
// supplier work, and retain draft input. No financial truth is invented.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { chromium } from 'playwright';
import { scopeCardCopy } from '../lib/i18n/scope-card.ts';
import { ar as arCatalog } from '../lib/i18n/locales/ar.ts';
import { en as enCatalog } from '../lib/i18n/locales/en.ts';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const baseline = process.argv.includes('--baseline');
assert.ok(process.argv.slice(2).every((arg) => arg === '--baseline'));
const proofRoot =
  process.env.MIZAN_PROOF_DIR ?? path.join(root, 'work/qa-domain-navigation');
await mkdir(proofRoot, { recursive: true });
const out = await mkdtemp(
  path.join(proofRoot, baseline ? 'baseline-' : 'verification-'),
);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
// What the allocation files say about each scope field, read here from the
// CSV bytes with this check's own split, not the app's reader (UX-5(d)).
const allocationScopeHeaders = {
  entity: 'Entity',
  ledger: 'Ledger',
  party: 'Party',
  account: 'Account',
  currency: 'Currency',
  cutoff: 'Snapshot date',
  basis: 'Allocation basis',
};
// The five fields a supplier comparison may carry into an allocation.
const carriedFields = new Set([
  'entity',
  'party',
  'account',
  'currency',
  'cutoff',
]);
async function allocationFilesSay(names, labels) {
  const tables = [];
  for (const [side, name] of names.entries()) {
    const text = await readFile(
      path.join(root, 'audit/allocation/frozen', name),
      'utf8',
    );
    assert.ok(
      !text.includes('"'),
      'the frozen allocation sources are unquoted',
    );
    const [head, ...rows] = text
      .split(/\r?\n/u)
      .filter((line) => line.trim())
      .map((line) => line.split(','));
    tables.push({ label: labels[side], head, rows });
  }
  return Object.fromEntries(
    Object.entries(allocationScopeHeaders).map(([key, header]) => {
      const counts = new Map(),
        read = [];
      for (const { label, head, rows } of tables) {
        const at = head.indexOf(header);
        assert.ok(at >= 0, `${header} is a column of ${label}`);
        read.push({ label, rows: rows.length });
        for (const row of rows) {
          const value = (row[at] ?? '').trim(),
            bySide = counts.get(value) ?? new Map();
          bySide.set(label, (bySide.get(label) ?? 0) + 1);
          counts.set(value, bySide);
        }
      }
      return [key, { header, read, counts }];
    }),
  );
}
const domains = [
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
const binding = {
  synthetic: true,
  fieldAcceptance: false,
  appSha256: sha(await readFile(path.join(root, 'app/page.tsx'))),
  indexSha256: sha(await readFile(path.join(dist, 'index.html'))),
  scriptSha256: sha(await readFile(import.meta.filename)),
};
const server = createServer(async (req, res) => {
  try {
    const rel = new URL(req.url, 'http://local').pathname;
    const file = path.resolve(dist, '.' + (rel === '/' ? '/index.html' : rel));
    if (!file.startsWith(dist + path.sep)) throw Error('path');
    res.setHeader(
      'Content-Type',
      {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.svg': 'image/svg+xml',
        '.woff2': 'font/woff2',
      }[path.extname(file)] ?? 'application/octet-stream',
    );
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MIZAN_CHROMIUM,
});
const cases = [];
const external = [];
const errors = [];
let failure;
async function assertLanguageFocus(page, language) {
  // Let native layout apply aria-pressed styles before checking focus. A hidden
  // clicked button can retain focus briefly until the browser paints.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  assert.equal(
    await page.locator('.topbar .language-switch button:visible').count(),
    2,
    'both global language controls stay visible',
  );
  const clicked = page.locator(
    `.topbar .language-switch button[lang="${language}"]`,
  );
  assert.equal(
    await clicked.isVisible(),
    true,
    'clicked language stays visible',
  );
  assert.equal(
    await clicked.evaluate((element) => document.activeElement === element),
    true,
    'the exact clicked language control keeps focus after layout',
  );
  return { language, focusedVisible: true, visibleButtons: 2 };
}
async function assertHeaderBounds(page) {
  const geometry = await page.locator('.topbar').evaluate((header) => {
    const bounds = header.getBoundingClientRect();
    const style = getComputedStyle(header);
    return {
      left: bounds.left + parseFloat(style.paddingLeft),
      right: bounds.right - parseFloat(style.paddingRight),
      children: [
        ...header.querySelectorAll(':scope > .brand, :scope > .topbar-actions'),
      ].map((element) => element.getBoundingClientRect().toJSON()),
    };
  });
  assert.ok(
    geometry.children.every(
      (bounds) =>
        bounds.left >= geometry.left - 1 && bounds.right <= geometry.right + 1,
    ),
    `header actions fit inside their padding: ${JSON.stringify(geometry)}`,
  );
  return geometry;
}
try {
  for (const width of baseline ? [1440] : [1440, 320]) {
    for (const language of baseline ? ['ar'] : ['ar', 'en']) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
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
      let page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(base);
      if (
        (await page.evaluate(() => document.documentElement.lang)) !== language
      )
        await page
          .locator(`.language-switch button[lang="${language}"]:visible`)
          .first()
          .click();
      await assertHeaderBounds(page);
      const type = page.locator(
        'select[data-reconciliation-type-select]:visible',
      );
      assert.equal(await type.count(), 1);
      assert.equal(await type.locator('option').count(), domains.length + 1);
      await page.waitForFunction(
        () =>
          !document.querySelector('select[data-reconciliation-type-select]')
            ?.disabled,
      );
      for (const domain of domains) {
        const label = await type
          .locator(`option[value="${domain}"]`)
          .innerText();
        await type.focus();
        assert.equal(
          await type.evaluate((element) => document.activeElement === element),
          true,
          'type selector is keyboard reachable',
        );
        await type.selectOption(domain);
        const panel = page.locator(`[data-domain-panel="${domain}"]:visible`);
        await panel.waitFor();
        assert.equal(
          await page.locator('[data-domain-panel]:visible').count(),
          1,
          'exactly the requested domain is visible',
        );
        const heading = panel.locator('h1, h2').first();
        await heading.waitFor();
        const evidence = {
          domain,
          language,
          width,
          label,
          heading: await heading.innerText(),
        };
        cases.push(evidence);
        evidence.entryFocus = await heading.evaluate(
          (element) => document.activeElement === element,
        );
        evidence.headingBounds = await heading.boundingBox();
        if (!evidence.entryFocus) {
          evidence.actualFocus = await page.evaluate(() => ({
            tag: document.activeElement?.tagName,
            text: document.activeElement?.textContent?.slice(0, 120),
          }));
          await page.screenshot({
            path: path.join(out, `${language}-${width}-${domain}-focus.png`),
          });
        }
        assert.equal(
          evidence.entryFocus,
          true,
          `${domain}/${language}/${width}: domain heading receives focus`,
        );
        assert.ok(
          evidence.headingBounds.y >= 0 &&
            evidence.headingBounds.y + evidence.headingBounds.height <= 900,
          'heading is in viewport',
        );
        await page.keyboard.press('Tab');
        assert.equal(
          await page.evaluate(() => {
            const element = document.activeElement;
            return (
              element instanceof HTMLElement &&
              !element.closest('[hidden]') &&
              element.getClientRects().length > 0
            );
          }),
          true,
          'next keyboard control is visible',
        );
        const draft = page
          .locator('input[type="text"]:visible:not([disabled])')
          .first();
        const hasDraft = (await draft.count()) > 0;
        const note = `navigation-${domain}-${language}-${width}`;
        if (hasDraft) await draft.fill(note);
        await type.focus();
        assert.equal(
          await type.evaluate((element) => document.activeElement === element),
          true,
          'the shared native type selector receives keyboard focus',
        );
        await type.selectOption('supplier');
        const supplierHeading = page.locator('.workflow-title:visible').first();
        await supplierHeading.waitFor();
        assert.equal(
          await supplierHeading.evaluate(
            (element) => document.activeElement === element,
          ),
          true,
          'return focuses the supplier heading',
        );
        await type.selectOption(domain);
        await heading.waitFor();
        assert.equal(
          await heading.evaluate(
            (element) => document.activeElement === element,
          ),
          true,
        );
        if (hasDraft)
          assert.equal(
            await draft.inputValue(),
            note,
            'draft survives departure and return',
          );
        evidence.draftRetained = hasDraft;
        const other = language === 'ar' ? 'en' : 'ar';
        await page
          .locator(`.language-switch button[lang="${other}"]:visible`)
          .first()
          .click();
        assert.equal(
          await page.evaluate(() => document.documentElement.lang),
          other,
        );
        evidence.languageFocus = [await assertLanguageFocus(page, other)];
        assert.equal(
          await page.evaluate(() =>
            document.activeElement?.getAttribute('lang'),
          ),
          other,
          'language switch keeps its focus',
        );
        if (hasDraft) assert.equal(await draft.inputValue(), note);
        await page
          .locator(`.language-switch button[lang="${language}"]:visible`)
          .first()
          .click();
        assert.equal(
          await page.evaluate(() => document.documentElement.dir),
          language === 'ar' ? 'rtl' : 'ltr',
        );
        evidence.languageFocus.push(await assertLanguageFocus(page, language));
        evidence.headerBounds = await assertHeaderBounds(page);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 2,
          ),
          false,
          'no horizontal document overflow',
        );
        await type.selectOption('supplier');
        assert.equal(
          await supplierHeading.evaluate(
            (element) => document.activeElement === element,
          ),
          true,
        );
        if (domain === 'payroll')
          await page.screenshot({
            path: path.join(out, `${language}-${width}-returned.png`),
            fullPage: true,
          });
      }
      await page
        .getByRole('button', {
          name: language === 'ar' ? 'جرّب المثال' : 'Try the sample',
          exact: true,
        })
        .click();
      await page
        .locator('.in-session h1[tabindex="-1"]:visible')
        .first()
        .waitFor();
      let handoffButton = page.locator(
        'button[data-testid="allocation-workflow-handoff"]:visible',
      );
      assert.equal(
        await handoffButton.isDisabled(),
        true,
        'in-memory demo cannot claim original file provenance',
      );
      await page.locator('#allocation-handoff-source-required').waitFor();
      await handoffButton.evaluate((element) => element.click());
      assert.equal(
        await page
          .locator(
            '[data-domain-panel]:visible:not([data-domain-panel="supplier"])',
          )
          .count(),
        0,
        'disabled demo handoff retains supplier workflow',
      );
      cases.push({
        domain: 'unhashed-demo-handoff',
        language,
        width,
        status: 'PASS',
      });
      await page.close();
      page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(base);
      await page.waitForFunction(
        () =>
          !document.querySelector('select[data-reconciliation-type-select]')
            ?.disabled,
      );
      const originalSources = [];
      const fixtureDir = path.join(
        root,
        'audit/p2-main-integration-v1/frozen/native-ui-files',
      );
      const fixtureManifest = JSON.parse(
        await readFile(path.join(fixtureDir, 'fixture-manifest.json'), 'utf8'),
      );
      for (const [side, name] of [
        'native-main-A-supplier.csv',
        'native-main-A-ledger.csv',
      ].entries()) {
        const sha256 = sha(await readFile(path.join(fixtureDir, name)));
        assert.equal(
          sha256,
          fixtureManifest.files[name],
          'fixture retains its original independent hash',
        );
        originalSources.push({ name, sha256 });
        const upload = page
          .locator('.source-card input[type="file"]')
          .nth(side);
        await upload.setInputFiles(path.join(fixtureDir, name));
        await page
          .locator('.source-card__description')
          .getByText(name, { exact: true })
          .waitFor();
        await page.waitForFunction(() => !document.querySelector('.loading'));
      }
      await page
        .getByRole('button', {
          name: language === 'ar' ? 'أكّد البيانات' : 'Confirm data',
          exact: true,
        })
        .click();
      const supplierHeading = page
        .locator('.in-session h1[tabindex="-1"]:visible')
        .first();
      await supplierHeading.waitFor();
      handoffButton = page.locator(
        'button[data-testid="allocation-workflow-handoff"]:visible',
      );
      await page.waitForFunction(
        () =>
          !document.querySelector(
            'button[data-testid="allocation-workflow-handoff"]:not([hidden])',
          )?.disabled,
      );
      await page.locator('[data-stage-target="supplier"]').waitFor();
      // Only the workflow must survive unchanged. The off-screen animated
      // illustration defers turning its papers until it returns to view.
      // The reviews of less usual sources are fetched after the page has opened.
      await page
        .locator(
          '.in-session [data-domain-panel="supplier"] [data-testid="section-derived-disclosure"]',
        )
        .waitFor({ state: 'attached' });
      const supplierSnapshot = await page
        .locator('.in-session [data-domain-panel="supplier"]:visible')
        .innerText();
      const note = `handoff-retained-${language}-${width}`;
      for (let attempt = 1; attempt <= 2; attempt++) {
        await handoffButton.click();
        const allocation = page.locator(
          '[data-domain-panel="allocation"]:visible',
        );
        await allocation.waitFor();
        assert.equal(
          await allocation
            .locator('h1')
            .first()
            .evaluate((element) => document.activeElement === element),
          true,
          'fresh handoff focuses allocation heading',
        );
        const contextPanel = allocation.locator(
          'section[data-testid="allocation-workflow-handoff"]',
        );
        await contextPanel.waitFor();
        assert.deepEqual(
          await contextPanel.locator('li').evaluateAll((rows) =>
            rows.map((row) => ({
              name: row.querySelector('bdi')?.textContent,
              sha256: row.querySelector('code')?.textContent,
            })),
          ),
          originalSources,
          'context retains exact original source names and hashes',
        );
        assert.equal(
          await allocation.getByTestId('allocation-result').count(),
          0,
          'context handoff does not transfer a financial result',
        );
        assert.equal(
          await allocation.getByTestId('allocation-event').count(),
          0,
          'context does not transfer an approval',
        );
        for (const side of [0, 1, 2])
          assert.equal(
            await allocation
              .getByTestId(`allocation-source-${side}`)
              .locator('h3')
              .count(),
            0,
            'allocation source roles remain empty',
          );
        if (attempt === 1) {
          for (const side of [0, 1]) {
            const name = `one-to-one-${side}.csv`;
            await allocation
              .getByTestId(`allocation-source-${side}`)
              .locator('input[type="file"]')
              .setInputFiles(path.join(root, 'audit/allocation/frozen', name));
            await allocation.getByText(name, { exact: true }).waitFor();
            await page.waitForFunction(
              () =>
                !document.querySelector('[data-reconciliation-type-select]')
                  .disabled,
            );
          }
          // The card fills after the file is shown; wait for that paint.
          await page.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() => setTimeout(done, 0)),
              ),
          );
          // What the supplier comparison carried is marked as such, and the
          // allocation files never write over it: where they hold the same
          // value the card says so with their column and rows; where they
          // hold another, it asks, with their values listed and the fields
          // open. Every other field comes from the files.
          const copy = scopeCardCopy[language];
          const said = await allocationFilesSay(
            ['one-to-one-0.csv', 'one-to-one-1.csv'],
            (language === 'ar' ? arCatalog : enCatalog).allocation.sides,
          );
          const card = allocation.locator('[data-scope-card]');
          assert.equal(
            await card.count(),
            1,
            'the allocation files show the card «ما فهمناه من ملفاتك»',
          );
          let carried = 0,
            asked = 0;
          for (const [key, { header, read, counts }] of Object.entries(said)) {
            const field = card.locator(`[data-scope-field="${key}"]`);
            const origin = await field.getAttribute('data-origin'),
              value = await field.locator('input').inputValue(),
              hint = (await field.locator('.hint').textContent()).trim(),
              listed = (await field.locator('li').allTextContents()).map((t) =>
                t.trim(),
              );
            assert.equal(counts.size, 1, `${key}: one value in the two files`);
            const [fileValue] = counts.keys();
            if (origin !== 'handoff') {
              assert.equal(origin, 'file', `${key}: from the files`);
              assert.equal(value, fileValue, `${key}: the files' value`);
              assert.equal(hint, copy.fromFile(header, read));
              continue;
            }
            carried += 1;
            assert.ok(carriedFields.has(key), `${key} is not a carried field`);
            assert.ok(value, `${key}: a carried value is never empty`);
            if (value === fileValue) {
              assert.equal(hint, copy.fromHandoffSame(header, read), key);
              assert.deepEqual(listed, [], `${key}: nothing to ask`);
            } else {
              asked += 1;
              assert.equal(hint, copy.fromHandoffOther, key);
              assert.deepEqual(
                listed,
                [...counts].flatMap(([v, bySide]) =>
                  [...bySide].map(
                    ([side, n]) => `${copy.quote(v)} ${copy.valueIn(side, n)}`,
                  ),
                ),
                `${key}: the files' values are listed under the carried one`,
              );
            }
          }
          assert.ok(carried > 0, 'the supplier comparison carried a value');
          assert.equal(
            await card.locator('details').getAttribute('open'),
            asked ? '' : null,
            'the fields open exactly when a carried value meets another',
          );
          cases.push({
            domain: 'allocation-handoff-scope',
            language,
            width,
            carried,
            asked,
            status: 'PASS',
          });
          // Opened as an accountant would before typing.
          if ((await card.locator('details').getAttribute('open')) === null)
            await card.locator('details summary').click();
          const allocationDraft = allocation
            .locator(
              '.workspace-scope input[type="text"]:visible:not([readonly])',
            )
            .first();
          await allocationDraft.fill(note);
          assert.equal(
            await allocationDraft.inputValue(),
            note,
            'scope edit is reflected before navigating',
          );
          const scopeBefore = await allocation
            .locator('.workspace-scope input')
            .evaluateAll((inputs) =>
              inputs.map((input) => ({
                value: input.value,
                checked: input.checked,
                label: input.closest('label')?.textContent.trim(),
              })),
            );
          const handoffText = await contextPanel.innerText();
          const activeType = page.locator(
            'select[data-reconciliation-type-select]:visible',
          );
          await activeType.selectOption('supplier');
          await supplierHeading.waitFor();
          await activeType.selectOption('allocation');
          await contextPanel.waitFor();
          assert.equal(
            await contextPanel.innerText(),
            handoffText,
            'type selection retains the existing handoff provenance',
          );
          assert.equal(
            await allocationDraft.inputValue(),
            note,
            'type selection does not remount and discard the uploaded handoff scope draft',
          );
          assert.deepEqual(
            await allocation
              .locator('.workspace-scope input')
              .evaluateAll((inputs) =>
                inputs.map((input) => ({
                  value: input.value,
                  checked: input.checked,
                  label: input.closest('label')?.textContent.trim(),
                })),
              ),
            scopeBefore,
            'type selection preserves every handoff scope input',
          );
        }
        // A fresh handoff starts a fresh scope: what was typed under the
        // previous one is gone with its files.
        if (attempt === 2)
          assert.ok(
            (
              await allocation
                .locator('[data-scope-card] input')
                .evaluateAll((inputs) => inputs.map((input) => input.value))
            ).every((value) => value !== note),
            'a fresh handoff does not keep the scope typed under the last one',
          );
        if (attempt === 2)
          await page.screenshot({
            path: path.join(out, `${language}-${width}-handoff.png`),
            fullPage: true,
          });
        await page
          .locator('select[data-reconciliation-type-select]')
          .selectOption('supplier');
        await supplierHeading.waitFor();
        assert.equal(
          await supplierHeading.evaluate(
            (element) => document.activeElement === element,
          ),
          true,
          'shared type selection returns to the retained supplier workflow heading',
        );
        await page.locator('[data-stage-target="supplier"]').waitFor();
        assert.equal(
          await page
            .locator('.in-session [data-domain-panel="supplier"]:visible')
            .innerText(),
          supplierSnapshot,
          'supplier source and workflow state survive fresh allocation',
        );
        cases.push({
          domain: 'fresh-allocation-handoff',
          language,
          width,
          attempt,
          originalSources,
          status: 'PASS',
        });
      }
      await context.close();
    }
  }
  assert.deepEqual(external, [], 'all requests remain local');
  assert.deepEqual(errors, [], 'no browser page errors');
} catch (error) {
  failure = error;
} finally {
  await writeFile(
    path.join(out, 'REPORT.json'),
    JSON.stringify(
      {
        ...binding,
        mode: baseline ? 'baseline' : 'verification',
        status: failure ? 'FAIL' : 'PASS',
        cases,
        external,
        errors,
        failure: failure?.message,
      },
      null,
      2,
    ) + '\n',
  );
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  console.log(`Domain navigation proof: ${out} (${cases.length} cases)`);
}
if (failure) throw failure;
