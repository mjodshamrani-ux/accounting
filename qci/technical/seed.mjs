import { QCI_REPORT_RELEASES_V1, QCI_CONTRACT_VERSION } from '../../lib/qci/schema.ts';

// Local examples only, constructed outside the ingestion API. The previous
// reporting release is illustrative, never a supported historical sender.
export function syntheticAttempts() {
  const rows = [];
  const bank = {
    workspace: 'bank', operation: 'read', phase: 'read', subfamily: 'bank-sheet',
    format: 'xlsx', size_bucket: '1-4MiB', row_bucket: '1001-5000',
    contract_version: QCI_CONTRACT_VERSION,
  };
  function add(input, version, count, duration_bucket, status = 'completed', code = 'NONE') {
    const { app: app_version, engine: engine_version } = QCI_REPORT_RELEASES_V1[version];
    const started = { ...input, app_version, engine_version, duration_bucket: 'unknown', code: 'NONE' };
    const terminal = status === 'incomplete' ? null : { ...started, duration_bucket, status, code };
    for (let i = 0; i < count; i++) rows.push({ started, terminal });
  }
  for (const version of [0, 1]) {
    const slow = version ? '15-45s' : '5-15s';
    add(bank, version, version ? 10 : 20, '<1s');
    add(bank, version, 50, '1-5s');
    add(bank, version, version ? 20 : 10, slow, 'timeout', 'WORKER_TIMEOUT');
    add(bank, version, 10, slow, 'blocked_by_contract', 'READ_FAILED');
    add(bank, version, 10, 'unknown', 'incomplete');
  }
  const supplier = { ...bank, workspace: 'supplier', subfamily: 'default' };
  add(supplier, 0, 19, '<1s');
  add(supplier, 0, 1, '1-5s', 'cancelled', 'REQUEST_CANCELLED');
  return { current: rows, previous: rows.slice(0, 100) };
}
