// Synthetic local preview only. No external reports, links or release evidence.
import { createHash, randomBytes } from 'node:crypto';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';

// Node-only synthetic participant. Real receipts are created in the browser.
export function syntheticReceipt(now = Date.now(), key = 'v2.' + Math.floor(now / 86400000) +
    '.' + randomBytes(16).toString('hex')) {
  const id = createHash('sha256').update('receipt-v2\0' + key).digest().subarray(0, 16).toString('base64url');
  const secret = randomBytes(32).toString('base64url');
  const verifier = createHash('sha256').update('followup\0' + id + '\0' + secret).digest('hex');
  return { key, verifier, id, secret };
}

export function seed(store, now = Date.now) {
  function add(input, count = 1) {
    const report = buildQciDiagnosticReport({
      format: 'xlsx', example_state: 'example', subfamily: 'default', ...input,
    });
    for (let i = 0; i < count; i++) {
      const { key, verifier } = syntheticReceipt(now());
      store.submit(report, key, verifier);
    }
    return report;
  }
  function review(workspace, changes) {
    for (const change of changes) {
      const { id, revision } = store.list({ days: 30, workspace })[0];
      store.update({ id, revision, ...change });
    }
  }
  const classify = (classification, severity) =>
    ({ action: 'classify', classification, severity, owner: 'founder' });
  const advance = (status, proof = {}) => ({ action: 'advance', status, ...proof });

  const bank = buildQciDiagnosticReport({
    format: 'xlsx', example_state: 'example',
    workspace: 'bank', operation: 'read', phase: 'read', subfamily: 'bank-sheet',
    category_code: 'file_read_issue', status: 'internal_fault', code: 'READ_FAILED',
    size_bucket: '1-4MiB', row_bucket: '1001-5000', duration_bucket: '5-15s',
  });
  const historical = { ...bank, app_version: '0.4.61', size_bucket: '<=100KiB',
    row_bucket: '<=100', duration_bucket: '<1s' };
  for (let i = 0; i < 3; i++) {
    const { key, verifier } = syntheticReceipt(now());
    store.submit(historical, key, verifier);
  }
  review('bank', [
    advance('triage'), classify('reader', 'P1'), advance('reproduction'),
    advance('root_cause'), advance('reference_test', { testRef: 'T-14' }),
    advance('fix', { fixCommit: randomBytes(20).toString('hex') }),
    advance('verification', { verificationRef: 'CI-15' }), advance('ready'),
    advance('monitoring', { fixedVersion: bank.app_version }),
  ]);
  add(bank);
  add({
    workspace: 'allocation', operation: 'compare', phase: 'review', subfamily: 'allocation-advice',
    category_code: 'wrong_match', status: 'completed', code: 'NONE',
  });
  add({
    workspace: 'stock', operation: 'prepare', phase: 'prepare', subfamily: 'stock-pdf',
    category_code: 'column_mapping_issue', status: 'internal_fault', code: 'COLUMN_MAPPING_FAILED',
    format: 'pdf',
  }, 2);
  review('stock', [advance('triage'), classify('reader', 'P2'), advance('clarification')]);
  add({
    workspace: 'supplier', operation: 'compare', phase: 'compare', format: 'csv',
    category_code: 'slow_or_timeout', status: 'timeout', code: 'WORKER_TIMEOUT',
  }, 5);
  review('supplier', [
    advance('triage'), classify('engine', 'P2'), advance('reproduction'),
    advance('root_cause'), advance('reference_test', { testRef: 'T-23' }),
  ]);
  add({
    workspace: 'payroll', operation: 'save', phase: 'save', subfamily: 'payroll-long',
    category_code: 'save_export_issue', status: 'internal_fault', code: 'SAVE_FAILED',
  }, 2);
}
