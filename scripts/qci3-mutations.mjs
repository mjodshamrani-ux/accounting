const holdout =
  '72e65bc81bac72e7254a991455e18573a09df33060e74f1fdcbf6c7f3f6f9dcd';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isAssertionKill } from './mutation-runner-support.mjs';

const root = 'lib/reconciliation/';
const test = (name) => 'tests/qci3-' + name + '.test.ts';
const content = (name) => readFileSync(name, 'utf8');
assert.equal(
  createHash('sha256')
    .update(readFileSync(test('holdout')))
    .digest('hex'),
  holdout,
);

// One independently switchable proof per fault. Also require the production
// seams, since a direct test of an uncalled proof could still kill a mutant.
const plan = [
  ['supplier', 'Supplier', 'supplier', 'supplier-verified'],
  ['supplier', 'SupplierReply', 'supplier', 'worker-client'],
  ['originals', 'Read', 'integrity', 'worker-client'],
  ['binding', 'BoundReply', 'binding', 'worker-client'],
  ['receivables', 'ArPdf', 'pdf', 'ar-io'],
  ['statement', 'StatementPdf', 'pdf', 'bank-statement-lifecycle'],
  ['registers', 'StockPdf', 'pdf', 'inventory-register'],
  ['receivables', 'Ar', 'receivables', 'ar-io'],
  ['gateway', 'Gateway', 'receivables', 'payment-gateway-io'],
  ['gateway', 'Batches', 'receivables', 'payment-gateway-batches-io'],
  ['payroll', 'Payroll', 'receivables', 'payroll-io'],
  ['payroll', 'LongRegister', 'receivables', 'payroll-long-register-io'],
  ['ledger', 'Balances', 'ledger', 'gl-tb-io'],
  ['ledger', 'Position', 'ledger', 'tb-financial-io'],
  ['registers', 'Assets', 'ledger', 'fixed-assets-io'],
  [
    'registers',
    'Stock',
    'ledger',
    'inventory-register',
    'inventory-register-io',
  ],
  ['capacity', 'Allocation', 'settlements', 'allocation-io'],
  ['capacity', 'Advice', 'settlements', 'allocation-advice-io'],
  ['clearing', 'Clearing', 'settlements', 'clearing-io', 'clearing-groups-io'],
  ['bank', 'Bank', 'settlements', 'bank-io'],
  ['bank', 'Balances', 'settlements', 'bank-balance-io'],
  ['bank', 'Adjustments', 'settlements', 'bank-adjustment-io'],
  ['statement', 'Statement', 'settlements', 'bank-statement-lifecycle'],
  ['reciprocal', 'Intercompany', 'settlements', 'intercompany-io'],
  ['sections', 'Sections', 'sections', 'gl-tb-sections-io'],
  ['sections', 'Batches', 'sections', 'intercompany-batch-io'],
  ['sections', 'Hierarchy', 'hierarchy', 'tb-financial-hierarchy-io'],
  ['sections', 'Movements', 'sections', 'inventory-movement-bridge-io'],
  ['sections', 'AssetSections', 'sections', 'fixed-assets-sections-io'],
];
function run(names, preload = []) {
  return spawnSync(
    process.execPath,
    [...preload, '--test', '--test-reporter=tap', ...names.map(test)],
    { encoding: 'utf8', timeout: 90000 },
  );
}
const positive = run([
  ...new Set([
    ...plan.map((p) => p[2]),
    'gate',
    'properties',
    'printed',
    'snapshot',
    'holdout',
    'settlements-capture',
  ]),
]);
assert.equal(positive.status, 0, positive.stdout + positive.stderr);

for (const seam of ['worker', 'session', 'io']) {
  const src = content(root + seam + '.ts');
  assert(
    src.includes(
      "import { reconcileSupplierStatement } from './supplier-verified.ts'",
    ) && !src.includes("from './supplier-reconciliation.ts'"),
    seam + ' lacks supplier proof',
  );
}
for (const seam of ['worker', 'worker-client']) {
  const src = content(root + seam + '.ts');
  assert(
    src.includes('await replayVerifiedGatewayBatches(') &&
      !src.includes('replayGatewayBatches('),
    seam + ' lacks the PG-1 assertion gate',
  );
}

for (const [file, name, suite, ...seams] of plan) {
  const fn = 'verify' + name;
  for (const seam of seams) {
    const body = content(root + seam + '.ts');
    assert(
      body.includes('./verification/' + file + '.ts') &&
        body.includes(fn + '('),
      seam + ' disconnected',
    );
  }
  const path = root + 'verification/' + file + '.ts';
  const original = content(path);
  const asyncReply = name === 'BoundReply' || name === 'Read';
  const declaration =
    (asyncReply ? 'export async function ' : 'export function ') +
    fn +
    (name === 'Clearing' ? '<' : '(');
  const offset = original.indexOf(declaration);
  assert(
    offset >= 0 && original.indexOf(declaration, offset + 1) === -1,
    'ambiguous ' + fn,
  );
  const start = original.indexOf(') {', offset);
  assert(start > offset && start - offset < 340, fn);
  const at = start + 3;
  const bypass = asyncReply
    ? 'return value;'
    : name === 'SupplierReply'
      ? 'return;'
      : 'return ' +
        ({ Supplier: 'result', Ar: 'result', Advice: 'v' }[name] ?? 'r') +
        ';';
  // The loader exists only in this child. No source writes or shared caches.
  const hook = `
    import {registerHooks} from 'node:module';
    import {readFileSync} from 'node:fs';
    registerHooks({load(url,context,next){
      if(url!==${JSON.stringify(pathToFileURL(path).href)})return next(url,context);
      const code=readFileSync(new URL(url),'utf8');
      return {format:'module-typescript',shortCircuit:true,source:code.slice(0,${at})+${JSON.stringify(bypass)}+code.slice(${at})};
    }});`;
  const result = run(
    [suite],
    [
      '--import',
      'data:text/javascript;base64,' + Buffer.from(hook).toString('base64'),
    ],
  );
  assert(
    isAssertionKill(result) &&
      /Missing expected (exception|rejection)/.test(result.stdout),
    path +
      ' ' +
      fn +
      ' inconclusive or survived\n' +
      result.stdout +
      result.stderr,
  );
  console.log('Killed', file, fn);
}
console.log(
  'QCI-3 sealed positives, integration anchors and ' +
    plan.length +
    ' independent omissions verified.',
);
