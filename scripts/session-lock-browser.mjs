// A session saved with a password, in every workspace, in a real browser:
// - the downloaded file shows none of the session: only the lock's own five words;
// - it opens in a new page with its password only, to the same result;
// - giving up leaves the workspace as it was, and a wrong password opens nothing;
// - nothing of it is kept in the browser, and nothing leaves the page;
// - saving without a password still gives the session as it always was.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from './domain-navigation-support.mjs';

const root = join(process.cwd(), 'dist');
const ALL = [
  'supplier',
  'bank',
  'allocation',
  'ar',
  'clearing',
  'gl-tb',
  'tb-financial',
  'intercompany',
  'gateway',
  'stock',
  'assets',
  'payroll',
];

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
  let pathname = normalize(decodeURIComponent(url.pathname));
  if (pathname.endsWith(sep) || pathname === '/')
    pathname = join(pathname, 'index.html');
  const file = join(root, pathname);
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

const idle = (panel) =>
  panel
    .locator('[aria-busy="true"]')
    .first()
    .waitFor({ state: 'detached', timeout: 120000 })
    .catch(() => {});

const PASSWORD = 'كلمة سر 2026';
const out = await mkdtemp(join(tmpdir(), 'tarasuf-lock-'));
const faults = [];
const done = [];

async function check(context, domain) {
  const page = await context.newPage();
  page.on('pageerror', (error) => faults.push(`${domain}: ${error.message}`));
  await page.goto(base + '/');
  const panel = await openDomainWorkspace(page, domain, {
    requiredSources: false,
  });
  await panel
    .getByRole('button', { name: /مثال/u })
    .first()
    .click();
  await idle(panel);
  if (RUN[domain]) await RUN[domain](panel, 'ar');
  await panel.locator('[data-alignment-strip]').waitFor({ timeout: 120000 });
  await idle(panel);
  const result = await panel.locator('[data-alignment-strip]').innerText();

  const button = panel.locator('[data-save-locked]');
  assert.equal(await button.count(), 1, `${domain}: one command locks`);
  // Without a password: the session as it always was.
  const [plain] = await Promise.all([
    page.waitForEvent('download'),
    button.locator('xpath=following-sibling::button[1]').click(),
  ]);
  const open = JSON.parse(await readFile(await plain.path(), 'utf8'));
  assert.notEqual(open.format, 'tarasuf-locked-session');
  assert.ok(!plain.suggestedFilename().includes('locked'));
  await idle(panel);

  // With one: two different words are refused, and the file shows nothing.
  await button.click();
  const save = page.locator('[data-session-lock="save"]');
  const words = save.locator('input:not([type="checkbox"])');
  assert.deepEqual(
    await words.evaluateAll((inputs) => inputs.map((input) => input.type)),
    ['password', 'password'],
  );
  await words.nth(0).fill(PASSWORD);
  await words.nth(1).fill(`${PASSWORD}x`);
  await save.locator('button[type="submit"]').click();
  assert.equal(
    await save.locator('[data-lock-problem]').innerText(),
    'كلمتا المرور مختلفتان.',
  );
  await words.nth(1).fill(PASSWORD);
  const [locked] = await Promise.all([
    page.waitForEvent('download'),
    save.locator('button[type="submit"]').click(),
  ]);
  assert.match(locked.suggestedFilename(), /\.locked\.json$/u);
  const file = join(out, `${domain}-${locked.suggestedFilename()}`);
  await locked.saveAs(file);
  const raw = await readFile(file, 'utf8');
  assert.deepEqual(Object.keys(JSON.parse(raw)), [
    'format',
    'version',
    'salt',
    'iv',
    'data',
  ]);
  assert.equal(raw.includes(open.format), false, `${domain}: format is shown`);
  await page.close();

  // In a new page: giving up, a wrong password, then the right one.
  const next = await context.newPage();
  next.on('pageerror', (error) => faults.push(`${domain}: ${error.message}`));
  await next.goto(base + '/');
  const again = await openDomainWorkspace(next, domain, {
    requiredSources: false,
  });
  // The supplier page has other places for a JSON file: only this one opens a
  // session.
  const input = again
    .locator(
      domain === 'supplier'
        ? '.restore-session input[type="file"]'
        : 'input[type="file"][accept=".json"]',
    )
    .first();
  const ask = next.locator('[data-session-lock="open"]');
  await input.setInputFiles(file);
  await ask.locator('button[type="button"]').click();
  await ask.waitFor({ state: 'detached' });
  assert.equal(await again.locator('[data-alignment-strip]').count(), 0);
  await input.setInputFiles(file);
  assert.equal(
    await ask.locator('input:not([type="checkbox"])').inputValue(),
    '',
  );
  await ask.locator('input:not([type="checkbox"])').fill('كلمة أخرى 2026');
  await ask.locator('button[type="submit"]').click();
  await ask
    .locator('[data-lock-problem]')
    .filter({ hasText: 'لم تُفتح الجلسة.' })
    .waitFor();
  assert.equal(await again.locator('[data-alignment-strip]').count(), 0);
  await ask.locator('input:not([type="checkbox"])').fill(PASSWORD);
  await ask.locator('button[type="submit"]').click();
  await again.locator('[data-alignment-strip]').waitFor({ timeout: 120000 });
  assert.equal(await ask.count(), 0);
  assert.equal(
    await again.locator('[data-alignment-strip]').innerText(),
    result,
    `${domain}: the restored result is another`,
  );
  // Nothing of it stays in the browser.
  const kept = await next.evaluate(async () =>
    JSON.stringify([
      Object.entries(localStorage),
      Object.entries(sessionStorage),
      (await indexedDB.databases()).map((base) => base.name),
      document.cookie,
    ]),
  );
  assert.equal(/كلمة|locked|session/u.test(kept), false, `${domain}: ${kept}`);
  await next.close();
  done.push(domain);
}

const outside = [];
try {
  const queue = [...ALL];
  // Three workspaces side by side, each with storage of its own.
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (let domain; (domain = queue.shift());) {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
          reducedMotion: 'reduce',
          acceptDownloads: true,
          locale: 'ar',
        });
        await context.route('**/*', (route) => {
          const url = route.request().url();
          if (
            route.request().method() === 'GET' &&
            [base + '/', 'blob:', 'data:'].some((own) => url.startsWith(own))
          )
            return route.continue();
          outside.push(`${route.request().method()} ${url}`);
          return route.abort();
        });
        try {
          await check(context, domain);
        } catch (error) {
          faults.push(
            `${domain}: ${error.message.split('\n').slice(0, 4).join(' ')}`,
          );
        }
        await context.close();
      }
    }),
  );
  assert.deepEqual(faults, []);
  assert.deepEqual(outside, []);
  assert.deepEqual(new Set(done), new Set(ALL));
  console.log(
    JSON.stringify({ sessionLockBrowser: 'passed', workspaces: done }),
  );
} finally {
  await browser.close();
  server.close();
  await rm(out, { recursive: true, force: true });
}
