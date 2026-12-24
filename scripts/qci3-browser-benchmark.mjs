// Local only. Build the same client and inline module Worker at each revision.
// No server, UI, remote requests, financial inputs or runtime instrumentation.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  readFile,
  writeFile,
  copyFile,
  symlink,
  cp,
  realpath,
} from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { cpus } from 'node:os';
import { sampleProcessRss } from './process-memory.mjs';
import { syntheticPdf } from '../tests/helpers/pdf-fixture.ts';
import ExcelJS from 'exceljs';
import { chromium } from 'playwright';
import { build } from 'vite';
import {
  createPrivateTree,
  removePrivateTree,
} from './mutation-runner-support.mjs';
import {
  contracts,
  verifyFrozen,
} from '../audit/large-statements/frozen/checks.mjs';
import { demoMappings, demoScope } from '../lib/reconciliation/demo.ts';
import {
  clearingDemoReading,
  clearingDemoScope,
} from '../lib/reconciliation/clearing-demo.ts';

const base = 'b272adf1bb42c15a118085e69a3e3e68c73e2292';
const previous = '1004d96ffce7604700fd21f6c105b4aa0800924a';
const small = process.argv.includes('--small');
const smoke = process.argv.includes('--smoke');
const pairs = smoke ? 3 : 40;
const warm = smoke ? 1 : 6;
const rounds = smoke || process.argv.includes('--before') ? 1 : 3;
const revisions = [
  base,
  process.argv.includes('--before') ? previous : 'candidate',
];
const physical = (name, bytes) => ({
  name,
  data: Buffer.from(bytes).toString('base64'),
});
async function source(name, rows, format) {
  if (format === 'csv')
    return physical(
      name + '.csv',
      rows.map((r) => r.join(',')).join('\n') + '\n',
    );
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Lines').addRows(rows);
  return physical(name + '.xlsx', await book.xlsx.writeBuffer());
}
async function supplier(format, n) {
  const header = ['Date', 'Reference', 'Description', 'Amount', 'Currency'];
  const data = Array.from({ length: n }, (_, i) => [
    '2026-08-18',
    'INV-' + (700000 + i),
    'Synthetic',
    (i % 7 ? 1 : -1) * (10 + (i % 19)),
    'SAR',
  ]);
  return {
    format,
    files: [
      await source('A', [header, ...data], format),
      await source('B', [header, ...data.toReversed()], format),
    ],
    mappings: demoMappings.map((m) => ({ ...m, opening: '', closing: '' })),
    scope: { ...demoScope, confirmed: true },
    expected: data.map((r, i) => [i + 2, n + 1 - i, r[1], r[3] * 100, null]),
  };
}
async function smallPdf() {
  const header = ['Date', 'Reference', 'Amount', 'Description'];
  const data = Array.from({ length: 24 }, (_, i) => [
    '2026-08-18',
    'INV-' + (700000 + i),
    String(i + 10),
    'Synthetic',
  ]);
  return {
    format: 'pdf',
    files: [
      physical('native-1.pdf', syntheticPdf([[header, ...data]])),
      await source('ledger-1', [header, ...data.toReversed()], 'csv'),
    ],
    mappings: [contracts.mapping, { ...contracts.mapping, pdfReviewed: false }],
    scope: contracts.scope,
    pdfCuts: contracts.pdfCuts,
    expected: data.map((r, i) => [
      i + 2,
      data.length + 1 - i,
      r[1],
      (i + 10) * 100,
      1,
    ]),
  };
}

async function pdf() {
  await verifyFrozen();
  const fixture = (name) =>
    readFile('audit/large-statements/frozen/fixtures/' + name);
  const oracle = JSON.parse(await fixture('oracle-100.json'));
  return {
    format: 'pdf',
    files: [
      physical('native-100.pdf', await fixture('native-100.pdf')),
      physical('ledger-100.csv', await fixture('ledger-100.csv')),
    ],
    mappings: [contracts.mapping, { ...contracts.mapping, pdfReviewed: false }],
    scope: contracts.scope,
    pdfCuts: contracts.pdfCuts,
    expected: oracle.transactions.map((t) => [
      t.supplierSourceRow,
      t.ledgerSourceRow,
      t.reference,
      t.amountMinor,
      t.sourcePage,
    ]),
  };
}
async function clearing() {
  const rows = [
    [
      'Posting ID',
      'Clearing Reference',
      'Date',
      'Amount',
      'Account',
      'Currency',
      'Description',
    ],
  ];
  for (let i = 0; i < 2000; i++) {
    rows.push(
      ['A' + i, 'C' + i, '2026-09-01', '20.50', '2150', 'SAR', 'Invoice'],
      [
        'B' + i,
        'C' + i,
        '2026-09-02',
        i === 1999 ? '-20.49' : '-20.50',
        '2150',
        'SAR',
        'Payment',
      ],
    );
  }
  return {
    format: 'clearing',
    files: [await source('C', rows, 'xlsx')],
    scope: clearingDemoScope,
    reading: clearingDemoReading,
  };
}

async function bundle(rev, root) {
  if (rev === 'candidate') {
    await cp('lib', join(root, 'lib'), { recursive: true });
    await copyFile('package.json', join(root, 'package.json'));
  } else {
    const archive = join(root, 'base.tar');
    await writeFile(
      archive,
      execFileSync('git', ['archive', rev, 'lib', 'package.json'], {
        maxBuffer: 64 * 1024 * 1024,
      }),
    );
    execFileSync('tar', ['-xf', archive, '-C', root]);
    const native = 'lib/reconciliation/pdfjs-native.generated.mjs';
    await copyFile(native, join(root, native));
  }
  await symlink(resolve('node_modules'), join(root, 'node_modules'), 'dir');
  await writeFile(
    join(root, 'index.html'),
    '<script type="module" src="./bench.js"></script>',
  );
  await writeFile(
    join(root, 'bench.js'),
    `
    import {prepareWorker,workerTask} from './lib/reconciliation/client.ts';
    window.task=workerTask;window.ready=prepareWorker();`,
  );
  const output = await build({
    root: await realpath(root),
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    base: './',
    worker: {
      format: 'es',
      rolldownOptions: { output: { codeSplitting: false } },
    },
    build: { target: 'es2022', write: false },
  });
  return new Map(
    output.output.map((o) => ['/' + o.fileName, o.code ?? o.source]),
  );
}
async function driver(browser, assets) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const origin = 'http://127.0.0.1';
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    assert(url.origin === origin && assets.has(url.pathname));
    return route.fulfill({
      body: assets.get(url.pathname),
      headers: {
        'Content-Security-Policy':
          "default-src 'self'; worker-src blob:; connect-src 'none'",
      },
      contentType: url.pathname.endsWith('.html')
        ? 'text/html'
        : 'text/javascript',
    });
  });
  await page.goto(origin + '/index.html');
  await page.evaluate(async () => {
    await window.ready;
    window.readyMs = performance.now();
  });
  assert.equal(page.workers().length, 1);
  return page;
}
async function load(page, workload) {
  await page.evaluate((input) => {
    const files = input.files.map((f) => ({
      name: f.name,
      buffer: Uint8Array.fromBase64(f.data).buffer,
    }));
    window.measure = async (check) => {
      const start = performance.now();
      const read = [];
      for (const [i, file] of files.entries())
        read.push(
          await window.task(
            'read',
            i === 0 && input.pdfCuts
              ? { ...file, pdfCuts: input.pdfCuts }
              : file,
          ),
        );
      const middle = performance.now();
      const { scope, reading, mappings, expected } = input;
      const { result } = reading
        ? await window.task('clearing-reconcile', {
            file: read[0],
            reading,
            scope,
            events: [],
          })
        : await window.task('reconcile', {
            files: read,
            scope,
            mappings,
            decisions: [],
            rejected: [],
          });
      const end = performance.now();
      if (reading) {
        if (
          result.rows.length !== 4000 ||
          result.inventory.length !== 4001 ||
          result.cases.length !== 2000 ||
          result.cases.some((c) =>
            c.reference === 'C1999'
              ? c.net !== 1 || c.status !== 'review'
              : c.net !== 0 || c.status !== 'cleared',
          ) ||
          result.total !== 1
        )
          throw Error('clearing inventory or disposition');
      } else {
        if (
          result.matches.length !== expected.length ||
          result.supplier.errors.length ||
          result.ledger.errors.length
        )
          throw Error('incomplete pairs');
        if (check) {
          const map = (s) => new Map(s.transactions.map((t) => [t.id, t]));
          const a = map(result.supplier),
            b = map(result.ledger);
          const pairs = result.matches
            .map((m) => {
              const left = a.get(m.supplierId),
                right = b.get(m.ledgerId);
              if (
                m.kind !== 'auto' ||
                left.reference !== right.reference ||
                left.amount !== right.amount
              )
                throw Error('wrong member');
              return [
                left.row,
                right.row,
                left.reference,
                left.amount,
                left.sourcePage ?? null,
              ];
            })
            .sort((a, b) => a[0] - b[0]);
          if (JSON.stringify(pairs) !== JSON.stringify(expected))
            throw Error('source facts');
        }
      }
      const times = [middle - start, end - middle, end - start];
      if (check)
        return {
          readyMs: window.readyMs,
          times,
          digest: [
            ...new Uint8Array(
              await crypto.subtle.digest(
                'SHA-256',
                new TextEncoder().encode(JSON.stringify(result)),
              ),
            ),
          ],
        };
      return times;
    };
  }, workload);
}
const quantile = (data, p) =>
  data.toSorted((a, b) => a - b)[Math.ceil(data.length * p) - 1];
function stats(samples) {
  return Object.fromEntries(
    ['read', 'reconcile', 'total'].map((stage, i) => {
      const series = samples.map((s) => s.map((x) => x[i]));
      const [p50, p95] = [0.5, 0.95].map((p) =>
        series.map((s) => +quantile(s, p).toFixed(2)),
      );
      return [
        stage,
        { p50, p95, percent: +(100 * (p95[1] / p95[0] - 1)).toFixed(2) },
      ];
    }),
  );
}
// One browser per revision and workload. Sample after the timed operations.
// RSS includes all Chromium processes, not just this worker's heap.
async function residentBytes(browser) {
  const cdp = await browser.newBrowserCDPSession();
  try {
    const sample = await sampleProcessRss({
      listProcesses: async () =>
        (await cdp.send('SystemInfo.getProcessInfo')).processInfo,
      readRss: async (ids) =>
        execFileSync('ps', ['-o', 'pid=,rss=', '-p', ids.join(',')], {
          encoding: 'utf8',
          timeout: 4000,
        }),
      isAlive: (id) => {
        try {
          process.kill(id, 0);
          return true;
        } catch (e) {
          if (e.code === 'ESRCH') return false;
          throw e;
        }
      },
    });
    return sample.rssBytes;
  } finally {
    await cdp.detach();
  }
}

const roots = [];
try {
  const bundles = [];
  for (const rev of revisions) {
    const root = await createPrivateTree();
    roots.push(root);
    bundles.push(await bundle(rev, root));
  }
  const workloads = small
    ? [await supplier('csv', 24), await supplier('xlsx', 24), await smallPdf()]
    : [
        await supplier('csv', 5000),
        await supplier('xlsx', 2500),
        await pdf(),
        await clearing(),
      ];
  for (const workload of workloads) {
    const browsers = [];
    try {
      const pages = [];
      const checks = [];
      for (const assets of bundles) {
        const browser = await chromium.launch({ headless: true });
        browsers.push(browser);
        const page = await driver(browser, assets);
        pages.push(page);
        await load(page, workload);
        checks.push(await page.evaluate(() => window.measure(true)));
      }
      assert.deepEqual(checks[0].digest, checks[1].digest);
      if (workload === workloads[0])
        console.log(
          JSON.stringify({
            revisions,
            chromium: browsers[0].version(),
            cpu: cpus()[0].model,
            node: process.version,
            rounds,
            warm,
            pairs,
            unit: 'ms',
            size: small ? 'small' : 'large',
            sampleOrder: ['read', 'reconcile', 'total'],
          }),
        );
      const rows = workload.expected ? 2 * workload.expected.length : 4000;
      for (let round = 0; round < rounds; round++) {
        const samples = [[], []];
        for (let k = -warm; k < pairs; k++) {
          for (const i of (k + round) % 2 ? [1, 0] : [0, 1]) {
            const times = await pages[i].evaluate(() => window.measure(false));
            if (k >= 0) samples[i].push(times);
          }
        }
        for (const series of samples) {
          assert.equal(series.length, pairs);
          assert(
            series.every(
              (t) =>
                t.length === 3 && t.every((x) => Number.isFinite(x) && x > 0),
            ),
          );
        }
        const metrics = stats(samples);
        console.log(
          JSON.stringify({
            format: workload.format,
            round: round + 1,
            rows,
            ...metrics,
            rowsPerSecondAtMedian: metrics.total.p50.map((ms) =>
              Math.round((rows * 1000) / ms),
            ),
            ...(round === 0
              ? {
                  navigationToReady: checks.map((c) => c.readyMs),
                  firstTask: checks.map((c) => c.times),
                }
              : {}),
            rssAfterBytes: await Promise.all(browsers.map(residentBytes)),
            ...(process.argv.includes('--samples') ? { samples } : {}),
          }),
        );
      }
    } finally {
      await Promise.all(browsers.map((b) => b.close()));
    }
  }
} finally {
  for (const root of roots) await removePrivateTree(root);
}
