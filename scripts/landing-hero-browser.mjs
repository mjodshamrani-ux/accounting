// R1, the landing refinement, in the built application (synthetic page only).
// Arabic and English at 320×568, 390×664, 390×844, 768×1024, 1024×768 and
// 1440×900 with motion reduced: the owner's approved words exactly and the
// retired ones gone; the headline in its display face with the gradient on
// its second line, two Arabic lines on phones; text of 13 px or more, the
// action's of 15 px or more, in the secondary colour where it is secondary;
// targets of 44 px; the action whole in the first screen; centred on phones
// and beside the scene above 750 px; no sideways page. With motion on, the
// scene still plays. From the keyboard: the order of the hero, a visible
// focus on each of its controls, and the example details opened and closed.
// Across 751 to 901 px the header keeps one line and every section it links
// to stays reachable. The header's start action shows on the first page and not once any of the
// twelve workspaces is open (D5), and comes back on the first page. A
// workspace keeps its result when another is opened and it is opened again.
// At 200% zoom (1280×1024 seen at 640×512) and at 400% (320×256), and with
// WCAG 1.4.12 text spacing, nothing is pushed sideways or broken in a word.
//   node scripts/landing-hero-browser.mjs
// LANDING_HERO_DIST names another build; LANDING_HERO_DIR the output folder.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from './domain-navigation-support.mjs';
import { DOMAINS } from './ux-census-support.mjs';
import {
  approved,
  assertHero,
  assertLandingHeader,
  assertSessionHeader,
  readHero,
} from './landing-hero-support.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.resolve(
  process.env.LANDING_HERO_DIST ?? path.join(root, 'dist'),
);
const outRoot =
  process.env.LANDING_HERO_DIR ?? path.join(root, 'work/landing-hero');
await mkdir(outRoot, { recursive: true });
const out = await mkdtemp(path.join(outRoot, 'run-'));
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
};
const server = createServer(async (req, res) => {
  try {
    const rel = new URL(req.url, 'http://local').pathname;
    const file = path.resolve(dist, '.' + (rel === '/' ? '/index.html' : rel));
    if (!file.startsWith(dist + path.sep)) throw Error('path');
    res.setHeader(
      'Content-Type',
      types[path.extname(file)] ?? 'application/octet-stream',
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
const external = [],
  errors = [],
  consoleErrors = [];
const words = {
  ar: { language: 'AR العربية', example: /مثال/u },
  en: { language: 'EN English', example: /example|sample/iu },
};
const SIZES = [
  [320, 568],
  [390, 664],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];

async function open(language, width, height, options = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: options.scale ?? 1,
    reducedMotion: options.motion ?? 'reduce',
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
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(base + '/');
  await page
    .getByRole('button', { name: words[language].language, exact: true })
    .click();
  await page.waitForFunction(
    () =>
      document.querySelector('select[data-reconciliation-type-select]')
        ?.disabled === false,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  return { context, page };
}
const select = (page) =>
  page.locator('select[data-reconciliation-type-select]:visible');

const report = {
  dist,
  states: [],
  keyboard: [],
  zoom: [],
  spacing: [],
  passed: false,
};
let failure;
try {
  for (const language of ['ar', 'en']) {
    // The first screen at every reference size.
    for (const [width, height] of SIZES) {
      const { context, page } = await open(language, width, height);
      const hero = await readHero(page);
      report.states.push({
        language,
        width,
        height,
        hero: {
          lines: hero.lines.map((l) => [
            l.text,
            l.rows,
            Math.round(l.top),
            Math.round(l.bottom),
          ]),
          cta: [
            Math.round(hero.cta.top),
            Math.round(hero.cta.bottom),
            hero.cta.size,
          ],
          copyMinusStage: Math.round(hero.copy.cy - hero.stage.cy),
        },
      });
      await page.screenshot({
        path: path.join(out, `${language}-${width}x${height}.png`),
      });
      assertHero(hero, language, 'first page');
      assertLandingHeader(hero, `${language} ${width}x${height}`);
      await context.close();
    }

    // The header's section links give way below 900 px (owner-approved):
    // across the change, every header item keeps one line and each section
    // stays reachable from a visible link.
    for (const width of [751, 800, 850, 899, 900, 901]) {
      const { context, page } = await open(language, width, 900);
      const hero = await readHero(page);
      assertHero(hero, language, 'header transition');
      assert.equal(
        hero.destinations.every((d) => d.inHeader),
        width > 900,
        `${language} ${width}: the section links show only above 900 px`,
      );
      await context.close();
    }

    // Phone widths: the approved header action keeps its words and the
    // header's brand and actions stay inside its padding at every width.
    for (const width of [320, 340, 360, 375, 390, 414, 430]) {
      const { context, page } = await open(language, width, 800);
      assertHero(await readHero(page), language, `header at ${width}`);
      await context.close();
    }

    // Motion on: the words hold and the scene still plays.
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      const { context, page } = await open(language, width, height, {
        motion: 'no-preference',
      });
      await page.waitForTimeout(600);
      assertHero(await readHero(page), language, 'motion on');
      const motion = await page.evaluate(() => ({
        running: document.querySelector('.document-scene')?.dataset.running,
        animations: document.getAnimations().length,
      }));
      assert.equal(
        motion.running,
        'true',
        `${language} ${width}: the scene plays`,
      );
      assert.ok(motion.animations > 0, `${language} ${width}: it animates`);
      await context.close();
    }

    // The keyboard: the hero's controls in reading order, each with a visible
    // focus, and the example details opened and closed by key.
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      const { context, page } = await open(language, width, height);
      await page.evaluate(() => {
        document.activeElement?.blur();
        window.scrollTo(0, 0);
      });
      await page.locator('body').focus();
      const order = [];
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const f = await page.evaluate(() => {
          const el = document.activeElement;
          const s = getComputedStyle(el);
          return {
            inHero: !!el.closest('.landing-intro'),
            role: el.matches('.primary-link')
              ? 'action'
              : el.matches('.quiet-link')
                ? 'how'
                : el.matches('.document-scene__motion-toggle')
                  ? 'motion'
                  : el.matches('.document-scene__act-button')
                    ? 'act'
                    : el.matches('.document-scene__act-details > summary')
                      ? 'details'
                      : el.tagName.toLowerCase(),
            ring:
              (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) ||
              /\d+px/.test(s.boxShadow),
            inView: (() => {
              const r = el.getBoundingClientRect();
              return r.bottom > 0 && r.top < innerHeight;
            })(),
          };
        });
        if (f.inHero) order.push(f);
        if (f.role === 'details') break;
      }
      report.keyboard.push({
        language,
        width,
        order: order.map((f) => f.role),
      });
      const roles = order
        .map((f) => f.role)
        .filter((r, i, all) => r !== 'act' || all[i - 1] !== 'act');
      // The motion toggle is disabled while motion is reduced, so it is not a stop.
      assert.deepEqual(
        roles,
        ['action', 'how', 'act', 'details'],
        `${language} ${width}: the hero's controls in reading order`,
      );
      for (const f of order) {
        assert.ok(f.ring, `${language} ${width}: ${f.role} shows its focus`);
        assert.ok(
          f.inView,
          `${language} ${width}: ${f.role} is scrolled into view`,
        );
      }
      let hero = await readHero(page);
      assert.equal(
        hero.details.open,
        false,
        `${language} ${width}: details start closed`,
      );
      assert.equal(
        hero.details.lineShown,
        false,
        `${language} ${width}: the sentence waits`,
      );
      await page.keyboard.press('Enter');
      hero = await readHero(page);
      assert.equal(
        hero.details.open,
        true,
        `${language} ${width}: Enter opens the details`,
      );
      assert.equal(
        hero.details.lineShown,
        true,
        `${language} ${width}: the sentence shows`,
      );
      await page.keyboard.press('Space');
      hero = await readHero(page);
      assert.equal(
        hero.details.open,
        false,
        `${language} ${width}: Space closes them`,
      );
      await context.close();
    }

    // D5 across the twelve entry points, at a phone and a desktop width.
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      const { context, page } = await open(language, width, height);
      const options = await select(page).evaluate((s) =>
        [...s.options].map((o) => o.value).filter(Boolean),
      );
      const byName = (a, b) => a.localeCompare(b);
      assert.deepEqual(
        [...options].sort(byName),
        [...DOMAINS].sort(byName),
        `${language}: twelve entry points`,
      );
      for (const domain of options.filter((d) => d !== 'supplier')) {
        await select(page).selectOption(domain);
        await page.locator(`[data-domain-panel="${domain}"]:visible`).waitFor();
        assertSessionHeader(
          await readHero(page),
          `${language} ${width} ${domain}`,
        );
        assert.equal(
          await page.evaluate(() =>
            [...document.querySelectorAll('a.nav-start')].some((a) =>
              a.checkVisibility(),
            ),
          ),
          false,
          `${language} ${width} ${domain}: the hidden action takes no focus`,
        );
      }
      // Back to suppliers with nothing loaded: the first page again.
      await select(page).selectOption('supplier');
      await page.waitForFunction(() => !document.querySelector('.in-session'));
      assertLandingHeader(await readHero(page), `${language} ${width} back`);
      await context.close();
    }

    // Work kept: a result survives opening another workspace and coming back.
    {
      const { context, page } = await open(language, 1440, 900);
      const panel = await openDomainWorkspace(page, 'bank', {
        advanced: false,
        requiredSources: false,
      });
      await panel
        .getByRole('button', { name: words[language].example })
        .first()
        .click();
      await page.waitForFunction(
        () => !!document.querySelector('[data-domain-panel="bank"] table'),
        null,
        { timeout: 60000 },
      );
      const before = await page
        .locator('[data-domain-panel="bank"] table')
        .count();
      await select(page).selectOption('clearing');
      await page.locator('[data-domain-panel="clearing"]:visible').waitFor();
      await select(page).selectOption('bank');
      await page.locator('[data-domain-panel="bank"]:visible').waitFor();
      assert.equal(
        await page.locator('[data-domain-panel="bank"] table').count(),
        before,
        `${language}: the bank result is kept across a switch`,
      );
      assertSessionHeader(
        await readHero(page),
        `${language} bank after switch`,
      );
      await context.close();
    }

    // Zoom: 1280×1024 at 200% and 400%, as CSS pixels at that scale.
    for (const [width, height, scale] of [
      [640, 512, 2],
      [320, 256, 4],
    ]) {
      const { context, page } = await open(language, width, height, { scale });
      const hero = await readHero(page);
      report.zoom.push({
        language,
        width,
        height,
        scale,
        scroll: hero.scrollWidth,
        broken: hero.titleBroken,
      });
      assert.ok(
        hero.scrollWidth <= hero.vw,
        `${language} zoom ${scale * 100}%: no sideways page`,
      );
      assert.deepEqual(
        hero.titleBroken,
        [],
        `${language} zoom ${scale * 100}%: no headline word broken`,
      );
      assert.deepEqual(
        hero.descriptionBroken,
        [],
        `${language} zoom ${scale * 100}%: no description word broken`,
      );
      await page.screenshot({
        path: path.join(out, `${language}-zoom-${scale * 100}.png`),
      });
      await context.close();
    }

    // WCAG 1.4.12 text spacing, at a phone and a desktop width.
    for (const [width, height] of [
      [390, 844],
      [1440, 900],
    ]) {
      const { context, page } = await open(language, width, height);
      await page.addStyleTag({
        content:
          '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }',
      });
      await page.waitForTimeout(200);
      const hero = await readHero(page);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('.landing-intro *')]
          .filter((el) => {
            const s = getComputedStyle(el);
            return (
              el.getClientRects().length &&
              !el.closest('.document-scene__stage') &&
              // Visually hidden labels are clipped on purpose.
              !el.matches('.sr-only') &&
              /hidden|clip/.test(s.overflow) &&
              (el.scrollHeight > el.clientHeight + 1 ||
                el.scrollWidth > el.clientWidth + 1)
            );
          })
          .map((el) => el.className.toString().slice(0, 60)),
      );
      report.spacing.push({
        language,
        width,
        scroll: hero.scrollWidth,
        clipped,
      });
      assert.ok(
        hero.scrollWidth <= hero.vw,
        `${language} ${width} spacing: no sideways page`,
      );
      assert.deepEqual(
        clipped,
        [],
        `${language} ${width} spacing: nothing clipped`,
      );
      await page.screenshot({
        path: path.join(out, `${language}-${width}-spacing.png`),
      });
      await context.close();
    }
  }
  assert.deepEqual(external, [], 'all requests remain local');
  assert.deepEqual(errors, [], 'no page errors');
  assert.deepEqual(consoleErrors, [], 'no console errors');
  report.passed = true;
} catch (error) {
  failure = error;
} finally {
  report.failure = failure?.message;
  report.external = external;
  report.errors = errors;
  report.consoleErrors = consoleErrors;
  report.approved = approved;
  await writeFile(
    path.join(out, 'REPORT.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  console.log(`Landing hero (R1): ${failure ? 'FAIL' : 'PASS'}, ${out}`);
}
if (failure) throw failure;
