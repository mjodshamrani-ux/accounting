// Offline A/B on the pinned base, requiring its Git object and prepared PDF module.
// Report time, never source contents. Timing is descriptive, not a CI oracle.
import assert from 'node:assert/strict';
import { readFile, writeFile, symlink, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  createPrivateTree,
  removePrivateTree,
} from './mutation-runner-support.mjs';
import { readFile as readSource } from '../lib/reconciliation/io.ts';
import { demoMappings, demoScope } from '../lib/reconciliation/demo.ts';
import {
  arDemo,
  arDemoScope,
  arDemoReadings,
} from '../lib/reconciliation/ar-demo.ts';
import {
  clearingDemo,
  clearingDemoScope,
  clearingDemoReading,
} from '../lib/reconciliation/clearing-demo.ts';
import { GL_TB_VERSION } from '../lib/reconciliation/gl-tb.ts';
import { intercompanyFixture } from '../audit/intercompany/fixtures.ts';
import { payrollFixture } from '../audit/payroll/fixtures.ts';
import { gatewayFixture } from '../audit/payment-gateway/fixtures.ts';
import { allocationFixture } from '../audit/allocation/fixtures.ts';
import { bankFixture } from '../audit/bank/fixtures.ts';
import { finishedFinancial } from '../audit/tb-financial/fixtures.ts';
import { stockFixture } from '../audit/inventory-register/fixtures.ts';
import { assetFixture } from '../audit/fixed-assets/fixtures.ts';

const baseline = 'b272adf1bb42c15a118085e69a3e3e68c73e2292';
const n = 40;
const csv = (name, text) =>
  readSource(name + '.csv', new TextEncoder().encode(text).buffer);
const fromLedger = async (key) =>
  csv(
    key,
    await readFile('audit/gl-tb/frozen/positive-' + key + '.csv', 'utf8'),
  );
const part = async (count) => {
  const rows = Array.from({ length: count }, (_, i) =>
    [
      '2026-08-18',
      'INV-' + (700000 + i),
      'Synthetic',
      10 + (i % 19),
      'SAR',
    ].join(','),
  );
  const file = (name, data) =>
    csv(
      name,
      ['Date,Reference,Description,Amount,Currency', ...data, ''].join('\n'),
    );
  return {
    files: [await file('A', rows), await file('B', rows.reverse())],
    mappings: demoMappings.map((m) => ({ ...m, opening: '', closing: '' })),
    scope: { ...demoScope, confirmed: true },
  };
};
const suite = [
  ['supplier-reconciliation', 'reconcileSupplierStatement', await part(32)],
  [
    'ar-io',
    'replayAr',
    {
      files: await Promise.all(
        arDemo().map((x) => readSource(x.name, x.buffer)),
      ),
      scope: arDemoScope,
      readings: arDemoReadings,
      events: [],
    },
  ],
  ['bank-io', 'replayBank', await bankFixture()],
  [
    'clearing-io',
    'replayClearing',
    {
      file: await csv('clear', clearingDemo),
      scope: clearingDemoScope,
      reading: clearingDemoReading,
      events: [],
    },
  ],
  ['allocation-io', 'replayAllocation', await allocationFixture()],
  [
    'intercompany-io',
    'replayIntercompany',
    await intercompanyFixture('pending'),
  ],
  ['payment-gateway-io', 'replayGateway', await gatewayFixture('pending')],
  [
    'gl-tb-io',
    'replayGlTb',
    {
      files: [await fromLedger('gl'), await fromLedger('tb')],
      scope: {
        ...JSON.parse(
          await readFile('audit/gl-tb/frozen/expected.json', 'utf8'),
        ).scope,
        confirmed: true,
      },
      readings: ['gl-detail', 'trial-balance'].map((role) => ({
        sheet: 0,
        role,
        confirmed: true,
        family: GL_TB_VERSION,
      })),
    },
  ],
  [
    'tb-financial-io',
    'replayFinancialPosition',
    (await finishedFinancial('whole-post-closing')).state,
  ],
  ['inventory-register-io', 'replayStock', (await stockFixture()).state],
  ['fixed-assets-io', 'replayAsset', (await assetFixture()).state],
  ['payroll-io', 'replayPayroll', (await payrollFixture()).state],
];
const large = [
  ['supplier-reconciliation', 'reconcileSupplierStatement', await part(2000)],
];
// A deterministic in-process port includes both structured clone boundaries,
// page validation, and native IO. Excludes actual thread scheduling and UI.
const actions = [
  'reconcile',
  'ar-reconcile',
  'bank-reconcile',
  'clearing-reconcile',
  'allocation-reconcile',
  'intercompany-reconcile',
  'gateway-reconcile',
  'gl-tb-reconcile',
  'tb-financial-reconcile',
  'stock-reconcile',
  'asset-reconcile',
  'payroll-reconcile',
];
async function load(root, ops, roundTrip) {
  const { createWorkerClient } = await import(
    pathToFileURL(join(root, 'lib/reconciliation/worker-client.ts'))
  );
  const tasks = [];
  for (const [mod, fn, input] of ops) {
    // Measure the same protected entry used by this head's worker and IO.
    const entry =
      mod === 'supplier-reconciliation' && root === resolve('.')
        ? 'supplier-verified'
        : mod;
    const code = await import(
      pathToFileURL(join(root, 'lib/reconciliation', entry + '.ts'))
    );
    if (!roundTrip) {
      tasks.push(() => code[fn](input));
      continue;
    }
    const action = actions[tasks.length];
    const port = {
      onmessage: null,
      onerror: null,
      onmessageerror: null,
      terminate() {},
      postMessage(message) {
        const { channel, id, payload } = structuredClone(message);
        Promise.resolve(code[fn](payload)).then(
          (value) =>
            this.onmessage({
              data: structuredClone({ channel, id, action, ok: true, value }),
            }),
          () => this.onerror(),
        );
      },
    };
    const client = createWorkerClient(() => port);
    tasks.push(() => client.request(action, input));
  }
  return async () => {
    const result = [];
    for (const task of tasks) result.push((await task()).result);
    return result;
  };
}
async function measure(root, ops, roundTrip = false) {
  const drivers = [
    await load(root, ops, roundTrip),
    await load(resolve('.'), ops, roundTrip),
  ];
  assert.deepEqual(await drivers[0](), await drivers[1]());
  const samples = [[], []];
  for (let pair = -8; pair < n; pair++) {
    for (const i of pair % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now();
      await drivers[i]();
      const took = performance.now() - start;
      if (pair >= 0) samples[i].push(took);
    }
  }
  const quantile = (data, p) =>
    Number(
      [...data]
        .sort((a, b) => a - b)
        [Math.ceil(data.length * p) - 1].toFixed(3),
    );
  const p95 = samples.map((s) => quantile(s, 0.95));
  return {
    p50: samples.map((s) => quantile(s, 0.5)),
    p95,
    overheadPercent: Number((100 * (p95[1] / p95[0] - 1)).toFixed(2)),
  };
}
const root = await createPrivateTree();
try {
  const file = join(root, 'base.tar');
  await writeFile(
    file,
    execFileSync('git', ['archive', baseline, 'lib', 'package.json'], {
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  execFileSync('tar', ['-xf', file, '-C', root]);
  await symlink(resolve('node_modules'), join(root, 'node_modules'), 'dir');
  const pdf = 'lib/reconciliation/pdfjs-native.generated.mjs';
  await copyFile(pdf, join(root, pdf));
  console.log(
    JSON.stringify({
      baseline,
      cpu: cpus()[0].model,
      node: process.version,
      n,
      warmups: 8,
      unit: 'ms',
      allTwelve: await measure(root, suite),
      allTwelveWithClient: await measure(root, suite, true),
      supplierTwoThousandPerSide: await measure(root, large),
    }),
  );
} finally {
  await removePrivateTree(root);
}
