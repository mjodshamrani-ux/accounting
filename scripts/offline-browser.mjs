// The page promises local work, so losing the network must not stop it. Six
// types run their synthetic example after the connection is cut on opening;
// for the supplier, so do two uploaded files and a session saved and restored.
// The other six load ExcelJS with their readers, which wait for the first use
// (UX-9(d)): they run, lose the connection, then run again. A proof or reader
// fetched late fails here.
//   node scripts/offline-browser.mjs [dist] [--domains=a,b] [--list]
// --list reports every workspace instead of stopping at a failure.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from './domain-navigation-support.mjs';
import { DOMAINS } from './ux-census-support.mjs';
import { en } from '../lib/i18n/locales/en.ts';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--domains='))?.slice(10).split(',');
const list = args.includes('--list');
const dist = path.resolve(
  args.find((a) => !a.startsWith('--')) ??
    path.join(root, 'dist'),
);
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const server = createServer(async (req, res) => {
  try {
    const rel = new URL(req.url, 'http://local').pathname;
    const file = path.resolve(dist, '.' + (rel === '/' ? '/index.html' : rel));
    if (!file.startsWith(dist + path.sep)) throw Error('path');
    const body = await readFile(file);
    res.setHeader(
      'Content-Type',
      types[path.extname(file)] ?? 'application/octet-stream',
    );
    res.end(body);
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

async function offline(domain, work, first) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  try {
    const page = await context.newPage();
    await page.goto(base + '/');
    await page.getByRole('button', { name: 'EN English', exact: true }).click();
    const panel = await openDomainWorkspace(page, domain, {
      advanced: true,
      requiredSources: false,
    });
    const table = () =>
      page.waitForFunction(
        (s) => !!document.querySelector(s)?.querySelector('table'),
        `[data-domain-panel="${domain}"]`,
        { timeout: 20000 },
      );
    if (first) await first(page, panel, table);
    // An open page finishes what it asked for before the connection drops.
    // Idle time comes within two seconds (late-parts.ts).
    await page.waitForTimeout(2500);
    await page.waitForLoadState('networkidle');
    // A late panel that cannot be fetched is left out without a word, so it has
    // to be here before the connection drops, whether this journey shows it or not.
    const here = await page.evaluate(() =>
      performance.getEntriesByType('resource').map(({ name }) => name),
    );
    for (const part of ['more-reviews', 'witness-offer', 'learned-numbering'])
      assert.ok(
        here.some((name) => name.includes(`/assets/${part}-`)),
        `${part} was not fetched while the connection was there`,
      );
    await context.setOffline(true);
    const late = [];
    page.on('request', (request) => {
      if (request.url().startsWith(base + '/'))
        late.push(new URL(request.url()).pathname);
    });
    let failure;
    const done = await work(page, panel, table).catch((e) => {
      failure = e;
    });
    assert.deepEqual(late, [], 'asked for a file after the connection dropped');
    if (failure) throw failure;
    return done;
  } finally {
    await context.close();
  }
}
const AFTER_USE = ['ar', 'gl-tb', 'bank', 'gateway', 'stock', 'assets'];
const example = (panel) =>
  panel
    .getByRole('button', { name: /example|sample/iu })
    .first()
    .click();
async function supplier() {
  const saved = await offline('supplier', async (page, panel, table) => {
    await example(panel);
    await panel
      .getByRole('button', { name: /Check and compare/u })
      .click({ timeout: 20000 });
    await table();
    const saving = page.waitForEvent('download', { timeout: 20000 });
    await panel
      .getByRole('button', { name: /^Save (?:work|session)/iu })
      .first()
      .click({ timeout: 20000 });
    return readFile(await (await saving).path());
  });
  await offline('supplier', async (page, panel, table) => {
    await page
      .getByLabel(en.app.upload.resumeLabel, { exact: true })
      .setInputFiles({
        name: 'session.json',
        mimeType: 'application/json',
        buffer: saved,
      });
    await table();
  });
  await offline('supplier', async (page) => {
    for (const [label, file] of [
      ['Supplier statement', 'supplier-demo.csv'],
      ['Accounts payable report', 'ledger-demo.xlsx'],
    ])
      await page
        .getByLabel(label, { exact: true })
        .setInputFiles(path.join(root, 'examples', file));
    await page
      .getByRole('button', { name: 'Confirm data', exact: true })
      .waitFor({ timeout: 20000 });
  });
}
async function check(domain) {
  try {
    if (domain === 'supplier') await supplier();
    else {
      const run = async (_, panel, table) => {
        await example(panel);
        await table();
      };
      if (!AFTER_USE.includes(domain)) await offline(domain, run);
      else
        await offline(
          domain,
          async (page, panel) => {
            // The workspace's own run button, or its example once more.
            const again = panel.locator(
              '.workspace-run-actions button:enabled',
            );
            if (await again.count()) await again.first().click();
            else await example(panel);
            await page.waitForTimeout(3000);
            await panel.locator('[aria-busy="true"]').waitFor({
              state: 'detached',
              timeout: 20000,
            });
            assert.equal(await panel.locator('.notice.error').count(), 0);
          },
          run,
        );
    }
    return 'works';
  } catch (error) {
    return 'STOPS ' + error.message.replace(/\s+/g, ' ').slice(0, 300);
  }
}
try {
  const report = {};
  const queue = DOMAINS.filter((d) => !only || only.includes(d));
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let d; (d = queue.shift()); ) report[d] = await check(d);
    }),
  );
  console.log(JSON.stringify({ offline: report }, null, 1));
  if (!list)
    assert.deepEqual(
      Object.entries(report).filter(([, state]) => state !== 'works'),
      [],
    );
} finally {
  await browser.close();
  server.close();
}
