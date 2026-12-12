// Synthetic local preview only. No external reports, links or release evidence.
import { randomBytes } from 'node:crypto';
import { buildQciDiagnosticReport } from '../../lib/qci/schema.ts';

export function seed(store) {
  function add(input, count = 1) {
    const report = buildQciDiagnosticReport({
      format: 'xlsx', example_state: 'example', subfamily: 'default', ...input,
    });
    for (let i = 0; i < count; i++) store.submit(report, randomBytes(16).toString('hex'));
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

  const bank = add({
    workspace: 'bank', operation: 'read', phase: 'read', subfamily: 'bank-sheet',
    category_code: 'file_read_issue', status: 'internal_fault', code: 'READ_FAILED',
  }, 3);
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
