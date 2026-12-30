import { APP_VERSION } from '../brand.ts';
import { ENGINE_VERSION } from '../reconciliation/types.ts';

export const QCI_SCHEMA_VERSION = 1 as const;
export const QCI_CONTRACT_VERSION = 'qci-v1' as const;
export const QCI_MAX_REPORT_JSON_BYTES = 2048;

export const QCI_PURPOSES = ['technical', 'report'] as const;
export type QciPurpose = (typeof QCI_PURPOSES)[number];

export const QCI_WORKSPACES = [
  'app',
  'supplier',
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
] as const;
export type QciWorkspace = (typeof QCI_WORKSPACES)[number];

export const QCI_OPERATIONS = [
  'startup',
  'read',
  'prepare',
  'compare',
  'decision',
  'save',
  'export',
  'restore',
  'assistant',
  'unknown',
] as const;
export type QciOperation = (typeof QCI_OPERATIONS)[number];

export const QCI_PHASES = [
  'startup',
  'load',
  'read',
  'prepare',
  'compare',
  'review',
  'decision',
  'save',
  'export',
  'restore',
  'assistant',
  'unknown',
] as const;
export type QciPhase = (typeof QCI_PHASES)[number];

export const QCI_SUBFAMILIES = [
  'default',
  'bank-statement-pdf',
  'bank-adjustment',
  'bank-roll',
  'bank-sheet',
  'bank-review',
  'bank-map',
  'bank-tolerance',
  'ar-statement-pdf',
  'ar-scope-details',
  'clearing-groups',
  'allocation-advice',
  'gl-tb-sections',
  'gl-tb-vertical',
  'tb-financial-hierarchy',
  'intercompany-batch',
  'gateway-batches',
  'gateway-signed',
  'stock-pdf',
  'stock-links',
  'stock-movement-bridge',
  'stock-sections',
  'stock-matrix',
  'stock-hierarchy',
  'stock-column',
  'assets-sections',
  'assets-long',
  'payroll-long',
  'visual-ocr',
  'unknown',
] as const;
export type QciSubfamily = (typeof QCI_SUBFAMILIES)[number];

export const QCI_EVENT_KINDS = ['started', 'terminal'] as const;
export type QciEventKind = (typeof QCI_EVENT_KINDS)[number];

export const QCI_STATUSES = [
  'completed',
  'blocked_by_contract',
  'invalid_input',
  'cancelled',
  'timeout',
  'worker_fault',
  'validation_failed',
  'internal_fault',
  'unknown',
] as const;
export type QciStatus = (typeof QCI_STATUSES)[number];

export const QCI_ERROR_CODES = [
  'NONE',
  'ENGINE_LOAD_FAILED',
  'WORKSPACE_LOAD_FAILED',
  'INPUT_FILE_LIMIT',
  'EMPTY_FILE',
  'UNSUPPORTED_FORMAT',
  'PDF_IMAGE_CONTENT',
  'PDF_NO_EXTRACTABLE_TEXT',
  'FORMAT_INVALID',
  'FORMAT_AMBIGUOUS_UNRESOLVED',
  'REQUEST_CANCELLED',
  'WORKER_TIMEOUT',
  'WORKER_CRASH',
  'WORKER_MESSAGE_ERROR',
  'WORKER_POST_FAILED',
  'REQUEST_BINDING_INVALID',
  'RESPONSE_VALIDATION_FAILED',
  'READ_FAILED',
  'COLUMN_MAPPING_FAILED',
  'LOCAL_INVARIANT_FAILED',
  'SAVE_FAILED',
  'RESTORE_FAILED',
  'EXPORT_FAILED',
  'UNKNOWN',
] as const;
export type QciErrorCode = (typeof QCI_ERROR_CODES)[number];

export const QCI_REPORT_CATEGORIES = [
  'error_report',
  'result_review',
  'wrong_match',
  'missed_match',
  'balance_issue',
  'file_read_issue',
  'column_mapping_issue',
  'save_export_issue',
  'slow_or_timeout',
  'other',
] as const;
export type QciReportCategory = (typeof QCI_REPORT_CATEGORIES)[number];

// The kind of result a report is about, when it starts from a result the
// accountant objects to. One of these words, and nothing of the rows.
export const QCI_RESULT_KINDS = [
  'engine_match',
  'accountant_match',
  'accepted_difference',
  'amount_difference',
  'needs_review',
  'no_counterpart',
  'rejected',
] as const;
export type QciResultKind = (typeof QCI_RESULT_KINDS)[number];

export const QCI_FORMATS = [
  'csv',
  'xlsx',
  'pdf',
  'image',
  'json',
  'other',
  'unknown',
] as const;
export type QciFormat = (typeof QCI_FORMATS)[number];

export const QCI_SIZE_BUCKETS = [
  '<=100KiB',
  '100KiB-1MiB',
  '1-4MiB',
  '4-8MiB',
  'over',
  'unknown',
] as const;
export type QciSizeBucket = (typeof QCI_SIZE_BUCKETS)[number];

export const QCI_ROW_BUCKETS = [
  '<=100',
  '101-1000',
  '1001-5000',
  '5001-20000',
  'over',
  'unknown',
] as const;
export type QciRowBucket = (typeof QCI_ROW_BUCKETS)[number];

export const QCI_DURATION_BUCKETS = [
  '<1s',
  '1-5s',
  '5-15s',
  '15-45s',
  '45-180s',
  'over',
  'unknown',
] as const;
export type QciDurationBucket = (typeof QCI_DURATION_BUCKETS)[number];

export const QCI_EXAMPLE_STATES = ['example', 'real', 'unknown'] as const;
export type QciExampleState = (typeof QCI_EXAMPLE_STATES)[number];

// Intake is append-only within this contract. Review each pair against release
// evidence. Never infer support from semver ranges or the running app's version.
// Newest first: the dashboard lists them so, and its samples use the first two.
export const QCI_REPORT_RELEASES_V1 = Object.freeze([
  Object.freeze({ app: '0.4.76', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.75', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.74', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.73', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.72', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.71', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.70', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.69', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.68', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.67', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.66', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.65', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.64', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.63', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.62', engine: '0.3.26-experimental' } as const),
  Object.freeze({ app: '0.4.61', engine: '0.3.26-experimental' } as const),
]);
export function supportsQciReportRelease(app: unknown, engine: unknown): boolean {
  return QCI_REPORT_RELEASES_V1.some(
    release => release.app === app && (engine === 'unknown' || release.engine === engine),
  );
}

export type QciEngineVersion = typeof ENGINE_VERSION | 'unknown';

export type QciTechnicalAttemptEvent = Readonly<{
  v: typeof QCI_SCHEMA_VERSION;
  purpose: 'technical';
  app_version: typeof APP_VERSION;
  engine_version: QciEngineVersion;
  contract_version: typeof QCI_CONTRACT_VERSION;
  workspace: QciWorkspace;
  operation: QciOperation;
  phase: QciPhase;
  subfamily: QciSubfamily;
  attempt_nonce: string;
  kind: QciEventKind;
  status: QciStatus;
  code: QciErrorCode;
  format: QciFormat;
  size_bucket: QciSizeBucket;
  row_bucket: QciRowBucket;
  duration_bucket: QciDurationBucket;
  example_state: QciExampleState;
}>;

export type QciDiagnosticReport = Readonly<{
  v: typeof QCI_SCHEMA_VERSION;
  purpose: 'report';
  app_version: (typeof QCI_REPORT_RELEASES_V1)[number]['app'];
  engine_version: (typeof QCI_REPORT_RELEASES_V1)[number]['engine'] | 'unknown';
  contract_version: typeof QCI_CONTRACT_VERSION;
  workspace: QciWorkspace;
  operation: QciOperation;
  phase: QciPhase;
  subfamily: QciSubfamily;
  category_code: QciReportCategory;
  /** Only in a report started from a supplier result the accountant objects to. */
  result_kind?: QciResultKind;
  status: QciStatus;
  code: QciErrorCode;
  format: QciFormat;
  size_bucket: QciSizeBucket;
  row_bucket: QciRowBucket;
  duration_bucket: QciDurationBucket;
  example_state: QciExampleState;
}>;

export type QciValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

const ATTEMPT_FIELDS = [
  'v',
  'purpose',
  'app_version',
  'engine_version',
  'contract_version',
  'workspace',
  'operation',
  'phase',
  'subfamily',
  'attempt_nonce',
  'kind',
  'status',
  'code',
  'format',
  'size_bucket',
  'row_bucket',
  'duration_bucket',
  'example_state',
] as const;

const REPORT_FIELDS = [
  'v',
  'purpose',
  'app_version',
  'engine_version',
  'contract_version',
  'workspace',
  'operation',
  'phase',
  'subfamily',
  'category_code',
  'status',
  'code',
  'format',
  'size_bucket',
  'row_bucket',
  'duration_bucket',
  'example_state',
] as const;

// Reports of earlier releases never carry it, and most later ones do not.
const REPORT_OPTIONAL_FIELDS = ['result_kind'] as const;

const WORKSPACE_SET = new Set<string>(QCI_WORKSPACES);
const OPERATION_SET = new Set<string>(QCI_OPERATIONS);
const PHASE_SET = new Set<string>(QCI_PHASES);
const SUBFAMILY_SET = new Set<string>(QCI_SUBFAMILIES);
const KIND_SET = new Set<string>(QCI_EVENT_KINDS);
const STATUS_SET = new Set<string>(QCI_STATUSES);
const CODE_SET = new Set<string>(QCI_ERROR_CODES);
const CATEGORY_SET = new Set<string>(QCI_REPORT_CATEGORIES);
const RESULT_KIND_SET = new Set<string>(QCI_RESULT_KINDS);
const FORMAT_SET = new Set<string>(QCI_FORMATS);
const SIZE_BUCKET_SET = new Set<string>(QCI_SIZE_BUCKETS);
const ROW_BUCKET_SET = new Set<string>(QCI_ROW_BUCKETS);
const DURATION_BUCKET_SET = new Set<string>(QCI_DURATION_BUCKETS);
const EXAMPLE_STATE_SET = new Set<string>(QCI_EXAMPLE_STATES);
const ENGINE_VERSION_SET = new Set<string>([ENGINE_VERSION, 'unknown']);
const NONCE_RE = /^[0-9a-f]{32}$/;

export const QCI_STATUS_CODES: Readonly<Record<QciStatus, ReadonlySet<QciErrorCode>>> = {
  completed: new Set<QciErrorCode>(['NONE']),
  blocked_by_contract: new Set<QciErrorCode>([
    'PDF_IMAGE_CONTENT',
    'PDF_NO_EXTRACTABLE_TEXT',
    'FORMAT_INVALID',
    'FORMAT_AMBIGUOUS_UNRESOLVED',
    'READ_FAILED',
    'COLUMN_MAPPING_FAILED',
  ]),
  invalid_input: new Set<QciErrorCode>([
    'INPUT_FILE_LIMIT',
    'EMPTY_FILE',
    'UNSUPPORTED_FORMAT',
    'SAVE_FAILED',
    'RESTORE_FAILED',
    'EXPORT_FAILED',
  ]),
  cancelled: new Set<QciErrorCode>(['REQUEST_CANCELLED']),
  timeout: new Set<QciErrorCode>(['WORKER_TIMEOUT']),
  worker_fault: new Set<QciErrorCode>([
    'WORKER_CRASH',
    'WORKER_MESSAGE_ERROR',
    'WORKER_POST_FAILED',
  ]),
  validation_failed: new Set<QciErrorCode>([
    'REQUEST_BINDING_INVALID',
    'RESPONSE_VALIDATION_FAILED',
    'LOCAL_INVARIANT_FAILED',
  ]),
  internal_fault: new Set<QciErrorCode>([
    'ENGINE_LOAD_FAILED',
    'WORKSPACE_LOAD_FAILED',
    'READ_FAILED',
    'COLUMN_MAPPING_FAILED',
    'SAVE_FAILED',
    'RESTORE_FAILED',
    'EXPORT_FAILED',
    'UNKNOWN',
  ]),
  unknown: new Set<QciErrorCode>(['NONE', 'UNKNOWN']),
};

export function bucketBytes(bytes: unknown): QciSizeBucket {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0)
    return 'unknown';
  if (bytes <= 100 * 1024) return '<=100KiB';
  if (bytes <= 1024 * 1024) return '100KiB-1MiB';
  if (bytes <= 4 * 1024 * 1024) return '1-4MiB';
  if (bytes <= 8 * 1024 * 1024) return '4-8MiB';
  return 'over';
}

export function bucketRows(rows: unknown): QciRowBucket {
  if (
    typeof rows !== 'number' ||
    !Number.isSafeInteger(rows) ||
    rows < 0
  )
    return 'unknown';
  if (rows <= 100) return '<=100';
  if (rows <= 1000) return '101-1000';
  if (rows <= 5000) return '1001-5000';
  if (rows <= 20000) return '5001-20000';
  return 'over';
}

export function bucketDurationMs(ms: unknown): QciDurationBucket {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0)
    return 'unknown';
  if (ms < 1000) return '<1s';
  if (ms < 5000) return '1-5s';
  if (ms < 15000) return '5-15s';
  if (ms < 45000) return '15-45s';
  if (ms <= 180000) return '45-180s';
  return 'over';
}

/** Extracts ONLY a closed format token from a filename extension. Never keeps the filename. */
export function classifyFormatFromFilename(name: unknown): QciFormat {
  if (typeof name !== 'string') return 'unknown';
  const dot = name.lastIndexOf('.');
  if (dot < 0 || dot === name.length - 1) return 'unknown';
  const ext = name.slice(dot + 1).trim().toLowerCase();
  if (!ext) return 'unknown';
  if (ext === 'csv') return 'csv';
  if (ext === 'xlsx' || ext === 'xls') return 'xlsx';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp')
    return 'image';
  if (ext === 'json') return 'json';
  return 'other';
}

function isPlainStrictObject(
  value: unknown,
  requiredKeys: readonly string[],
  optionalKeys: readonly string[] = [],
): { ok: true; record: Record<string, unknown> } | { ok: false; reason: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { ok: false, reason: 'DTO must be a plain object' };
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null)
    return { ok: false, reason: 'DTO must have null or Object prototype' };
  const ownKeys = Reflect.ownKeys(value);
  const given = new Set<PropertyKey>(ownKeys);
  const optional = optionalKeys.filter((key) => given.has(key)).length;
  if (ownKeys.length !== requiredKeys.length + optional)
    return { ok: false, reason: 'DTO key count does not match exact schema' };
  const allowedSet = new Set<string>([...requiredKeys, ...optionalKeys]);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  // Single-read snapshot into a null-prototype object prevents Proxy TOCTOU
  // multi-read bypasses between validation and Object.freeze.
  const snapshot = Object.create(null) as Record<string, unknown>;
  for (const key of ownKeys) {
    if (typeof key !== 'string' || !allowedSet.has(key))
      return { ok: false, reason: 'DTO contains unknown or symbol key' };
    if (key === '__proto__' || key === 'constructor' || key === 'prototype')
      return { ok: false, reason: 'DTO contains forbidden key' };
    const desc = descriptors[key];
    if (
      !desc ||
      !desc.enumerable ||
      !Object.hasOwn(desc, 'value') ||
      desc.get ||
      desc.set
    )
      return { ok: false, reason: 'DTO must hold plain enumerable data properties only' };
    snapshot[key] = desc.value;
  }
  return { ok: true, record: snapshot };
}

function validateCommonFields(
  r: Record<string, unknown>,
  expectedPurpose: QciPurpose,
): string | null {
  if (r.v !== QCI_SCHEMA_VERSION) return 'Unsupported schema version';
  if (r.purpose !== expectedPurpose) return 'Unexpected purpose';
  if (expectedPurpose === 'report') {
    if (!supportsQciReportRelease(r.app_version, r.engine_version))
      return 'Unsupported report release';
  } else {
    if (r.app_version !== APP_VERSION) return 'Unknown app_version';
    if (typeof r.engine_version !== 'string' || !ENGINE_VERSION_SET.has(r.engine_version))
      return 'Unknown engine_version';
  }
  if (r.contract_version !== QCI_CONTRACT_VERSION) return 'Unknown contract_version';
  if (typeof r.workspace !== 'string' || !WORKSPACE_SET.has(r.workspace))
    return 'Unknown workspace';
  if (typeof r.operation !== 'string' || !OPERATION_SET.has(r.operation))
    return 'Unknown operation';
  if (typeof r.phase !== 'string' || !PHASE_SET.has(r.phase))
    return 'Unknown phase';
  if (typeof r.subfamily !== 'string' || !SUBFAMILY_SET.has(r.subfamily))
    return 'Unknown subfamily';
  if (typeof r.status !== 'string' || !STATUS_SET.has(r.status))
    return 'Unknown status';
  if (typeof r.code !== 'string' || !CODE_SET.has(r.code))
    return 'Unknown code';
  if (!QCI_STATUS_CODES[r.status as QciStatus].has(r.code as QciErrorCode))
    return 'Status and error code pairing is not allowed';
  if (typeof r.format !== 'string' || !FORMAT_SET.has(r.format))
    return 'Unknown format';
  if (typeof r.size_bucket !== 'string' || !SIZE_BUCKET_SET.has(r.size_bucket))
    return 'Unknown size_bucket';
  if (typeof r.row_bucket !== 'string' || !ROW_BUCKET_SET.has(r.row_bucket))
    return 'Unknown row_bucket';
  if (
    typeof r.duration_bucket !== 'string' ||
    !DURATION_BUCKET_SET.has(r.duration_bucket)
  )
    return 'Unknown duration_bucket';
  if (
    typeof r.example_state !== 'string' ||
    !EXAMPLE_STATE_SET.has(r.example_state)
  )
    return 'Unknown example_state';
  return null;
}

export function validateQciAttemptEvent(
  value: unknown,
): QciValidationResult<QciTechnicalAttemptEvent> {
  try {
    const obj = isPlainStrictObject(value, ATTEMPT_FIELDS);
    if (!obj.ok) return obj;
    const r = obj.record;
    const commonErr = validateCommonFields(r, 'technical');
    if (commonErr) return { ok: false, reason: commonErr };
    if (typeof r.kind !== 'string' || !KIND_SET.has(r.kind))
      return { ok: false, reason: 'Unknown kind' };
    if (typeof r.attempt_nonce !== 'string' || !NONCE_RE.test(r.attempt_nonce))
      return { ok: false, reason: 'Invalid attempt_nonce' };
    if (r.kind === 'started') {
      if (r.status !== 'unknown' || r.code !== 'NONE' || r.duration_bucket !== 'unknown')
        return {
          ok: false,
          reason: 'Started event must carry unknown status, NONE code, and unknown duration',
        };
    } else if (r.status === 'unknown' && r.code === 'NONE') {
      return {
        ok: false,
        reason: 'Terminal unknown status must carry UNKNOWN code, not NONE',
      };
    }
    const clean: QciTechnicalAttemptEvent = Object.freeze({
      v: QCI_SCHEMA_VERSION,
      purpose: 'technical',
      app_version: APP_VERSION,
      engine_version: r.engine_version as QciEngineVersion,
      contract_version: QCI_CONTRACT_VERSION,
      workspace: r.workspace as QciWorkspace,
      operation: r.operation as QciOperation,
      phase: r.phase as QciPhase,
      subfamily: r.subfamily as QciSubfamily,
      attempt_nonce: r.attempt_nonce,
      kind: r.kind as QciEventKind,
      status: r.status as QciStatus,
      code: r.code as QciErrorCode,
      format: r.format as QciFormat,
      size_bucket: r.size_bucket as QciSizeBucket,
      row_bucket: r.row_bucket as QciRowBucket,
      duration_bucket: r.duration_bucket as QciDurationBucket,
      example_state: r.example_state as QciExampleState,
    });
    return { ok: true, value: clean };
  } catch {
    return { ok: false, reason: 'Validation failed closed' };
  }
}

export function validateQciDiagnosticReport(
  value: unknown,
): QciValidationResult<QciDiagnosticReport> {
  try {
    const obj = isPlainStrictObject(
      value,
      REPORT_FIELDS,
      REPORT_OPTIONAL_FIELDS,
    );
    if (!obj.ok) return obj;
    const r = obj.record;
    const commonErr = validateCommonFields(r, 'report');
    if (commonErr) return { ok: false, reason: commonErr };
    if (
      typeof r.category_code !== 'string' ||
      !CATEGORY_SET.has(r.category_code)
    )
      return { ok: false, reason: 'Unknown category_code' };
    const told = Object.hasOwn(r, 'result_kind');
    if (
      told &&
      (typeof r.result_kind !== 'string' ||
        !RESULT_KIND_SET.has(r.result_kind) ||
        r.workspace !== 'supplier')
    )
      return { ok: false, reason: 'Unknown result_kind' };
    if (r.status === 'unknown' && r.code === 'NONE') {
      return {
        ok: false,
        reason: 'Report with unknown status must carry UNKNOWN code, not NONE',
      };
    }
    const clean: QciDiagnosticReport = Object.freeze({
      v: QCI_SCHEMA_VERSION,
      purpose: 'report',
      app_version: r.app_version as QciDiagnosticReport['app_version'],
      engine_version: r.engine_version as QciDiagnosticReport['engine_version'],
      contract_version: QCI_CONTRACT_VERSION,
      workspace: r.workspace as QciWorkspace,
      operation: r.operation as QciOperation,
      phase: r.phase as QciPhase,
      subfamily: r.subfamily as QciSubfamily,
      category_code: r.category_code as QciReportCategory,
      ...(told ? { result_kind: r.result_kind as QciResultKind } : {}),
      status: r.status as QciStatus,
      code: r.code as QciErrorCode,
      format: r.format as QciFormat,
      size_bucket: r.size_bucket as QciSizeBucket,
      row_bucket: r.row_bucket as QciRowBucket,
      duration_bucket: r.duration_bucket as QciDurationBucket,
      example_state: r.example_state as QciExampleState,
    });
    return { ok: true, value: clean };
  } catch {
    return { ok: false, reason: 'Validation failed closed' };
  }
}

export type QciDiagnosticReportInput = {
  workspace: QciWorkspace;
  operation?: QciOperation;
  phase?: QciPhase;
  subfamily?: QciSubfamily;
  category_code: QciReportCategory;
  result_kind?: QciResultKind;
  status?: QciStatus;
  code?: QciErrorCode;
  engine_version?: QciEngineVersion;
  format?: QciFormat;
  size_bucket?: QciSizeBucket;
  row_bucket?: QciRowBucket;
  duration_bucket?: QciDurationBucket;
  example_state?: QciExampleState;
};

/** Constructs a strictly allowlisted diagnostic report from primitive fields only. Never spreads input objects. */
export function buildQciDiagnosticReport(
  input: QciDiagnosticReportInput,
): QciDiagnosticReport {
  const status: QciStatus =
    input.status && STATUS_SET.has(input.status) ? input.status : 'unknown';
  let code: QciErrorCode =
    input.code && CODE_SET.has(input.code)
      ? input.code
      : status === 'completed'
        ? 'NONE'
        : 'UNKNOWN';
  if (!QCI_STATUS_CODES[status].has(code)) {
    code = status === 'completed' ? 'NONE' : 'UNKNOWN';
  }
  const resolvedStatus: QciStatus = QCI_STATUS_CODES[status].has(code)
    ? status
    : 'unknown';
  let resolvedCode: QciErrorCode = QCI_STATUS_CODES[resolvedStatus].has(code)
    ? code
    : 'UNKNOWN';
  if (resolvedStatus === 'unknown' && resolvedCode === 'NONE') {
    resolvedCode = 'UNKNOWN';
  }

  const candidate = {
    v: QCI_SCHEMA_VERSION,
    purpose: 'report' as const,
    app_version: APP_VERSION,
    engine_version:
      input.engine_version && ENGINE_VERSION_SET.has(input.engine_version)
        ? input.engine_version
        : ENGINE_VERSION,
    contract_version: QCI_CONTRACT_VERSION,
    workspace: WORKSPACE_SET.has(input.workspace) ? input.workspace : 'app',
    operation:
      input.operation && OPERATION_SET.has(input.operation)
        ? input.operation
        : 'unknown',
    phase:
      input.phase && PHASE_SET.has(input.phase) ? input.phase : 'unknown',
    subfamily:
      input.subfamily && SUBFAMILY_SET.has(input.subfamily)
        ? input.subfamily
        : 'unknown',
    category_code: CATEGORY_SET.has(input.category_code)
      ? input.category_code
      : 'result_review',
    ...(input.workspace === 'supplier' &&
    input.result_kind &&
    RESULT_KIND_SET.has(input.result_kind)
      ? { result_kind: input.result_kind }
      : {}),
    status: resolvedStatus,
    code: resolvedCode,
    format:
      input.format && FORMAT_SET.has(input.format) ? input.format : 'unknown',
    size_bucket:
      input.size_bucket && SIZE_BUCKET_SET.has(input.size_bucket)
        ? input.size_bucket
        : 'unknown',
    row_bucket:
      input.row_bucket && ROW_BUCKET_SET.has(input.row_bucket)
        ? input.row_bucket
        : 'unknown',
    duration_bucket:
      input.duration_bucket && DURATION_BUCKET_SET.has(input.duration_bucket)
        ? input.duration_bucket
        : 'unknown',
    example_state:
      input.example_state && EXAMPLE_STATE_SET.has(input.example_state)
        ? input.example_state
        : 'unknown',
  };

  const validated = validateQciDiagnosticReport(candidate);
  if (!validated.ok) {
    throw new Error(`QCI report failed closed validation: ${validated.reason}`);
  }
  return validated.value;
}

/** Rejects duplicate JSON object keys and nested containers before JSON.parse collapses them. */
export function hasDuplicateOrNestedJsonObjectKeys(raw: string): boolean {
  let i = 0;
  const n = raw.length;
  const skipWs = () => {
    while (i < n && (raw[i] === ' ' || raw[i] === '\n' || raw[i] === '\r' || raw[i] === '\t')) i++;
  };
  const readString = (): string | null => {
    if (raw[i] !== '"') return null;
    const start = i;
    i++;
    while (i < n) {
      const ch = raw[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        i++;
        try {
          return JSON.parse(raw.slice(start, i)) as string;
        } catch {
          return null;
        }
      }
      i++;
    }
    return null;
  };
  skipWs();
  if (raw[i] !== '{') return true;
  i++;
  skipWs();
  const seen = new Set<string>();
  if (raw[i] === '}') {
    i++;
    skipWs();
    return i !== n;
  }
  while (i < n) {
    skipWs();
    const key = readString();
    if (key === null) return true;
    if (seen.has(key)) return true;
    seen.add(key);
    skipWs();
    if (raw[i] !== ':') return true;
    i++;
    skipWs();
    if (i >= n) return true;
    const ch = raw[i];
    if (ch === '{' || ch === '[') return true; // Flat allowlisted DTO forbids nested objects/arrays
    if (ch === '"') {
      if (readString() === null) return true;
    } else {
      while (i < n && !',} \n\r\t'.includes(raw[i])) i++;
    }
    skipWs();
    if (raw[i] === ',') {
      i++;
      continue;
    }
    if (raw[i] === '}') {
      i++;
      skipWs();
      return i !== n;
    }
    return true;
  }
  return true;
}

export function parseAndValidateQciReportJson(
  rawJson: string,
): QciValidationResult<QciDiagnosticReport> {
  if (typeof rawJson !== 'string' || !rawJson.trim())
    return { ok: false, reason: 'Empty JSON payload' };
  const byteLength = new TextEncoder().encode(rawJson).byteLength;
  if (byteLength > QCI_MAX_REPORT_JSON_BYTES)
    return { ok: false, reason: 'Payload exceeds maximum size limit' };
  if (hasDuplicateOrNestedJsonObjectKeys(rawJson))
    return { ok: false, reason: 'Duplicate keys, nested structure, or malformed JSON object' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, reason: 'Invalid JSON syntax' };
  }
  return validateQciDiagnosticReport(parsed);
}

export function serializeQciDiagnosticReport(
  report: QciDiagnosticReport,
): string {
  const checked = validateQciDiagnosticReport(report);
  if (!checked.ok)
    throw new Error(`Cannot serialize invalid QCI report: ${checked.reason}`);
  const json = JSON.stringify(checked.value, null, 2);
  const roundtrip = parseAndValidateQciReportJson(json);
  if (!roundtrip.ok)
    throw new Error(`Serialized QCI report failed closed check: ${roundtrip.reason}`);
  return json;
}
