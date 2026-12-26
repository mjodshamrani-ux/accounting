import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { qciReportCopy } from '../lib/i18n/qci-report.ts';
import {
  APP_VERSION,
} from '../lib/brand.ts';
import { ENGINE_VERSION } from '../lib/reconciliation/types.ts';
import { RESULT_KINDS } from '../lib/reconciliation/objection.ts';
import { WORKER_CHANNEL } from '../lib/reconciliation/protocol.ts';
import {
  createWorkerClient,
  type WorkerPort,
} from '../lib/reconciliation/worker-client.ts';
import {
  QCI_CONTRACT_VERSION,
  QCI_DURATION_BUCKETS,
  QCI_EXAMPLE_STATES,
  QCI_FORMATS,
  QCI_OPERATIONS,
  QCI_PHASES,
  QCI_REPORT_CATEGORIES,
  QCI_REPORT_RELEASES_V1,
  QCI_RESULT_KINDS,
  QCI_ROW_BUCKETS,
  QCI_SCHEMA_VERSION,
  QCI_SIZE_BUCKETS,
  QCI_STATUS_CODES,
  QCI_STATUSES,
  QCI_SUBFAMILIES,
  QCI_WORKSPACES,
  bucketBytes,
  bucketDurationMs,
  bucketRows,
  buildQciDiagnosticReport,
  classifyFormatFromFilename,
  classifyQciError,
  classifyQciVisibleResult,
  createQciLifecycleStore,
  extractSafePayloadBuckets,
  isQciBusyError,
  mapWorkerActionToQci,
  parseAndValidateQciReportJson,
  recordQciPreReadRejection,
  serializeQciDiagnosticReport,
  tagQciError,
  validateQciAttemptEvent,
  validateQciDiagnosticReport,
  type QciDiagnosticReport,
} from '../lib/qci/index.ts';

function validReport(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    v: QCI_SCHEMA_VERSION,
    purpose: 'report',
    app_version: APP_VERSION,
    engine_version: ENGINE_VERSION,
    contract_version: QCI_CONTRACT_VERSION,
    workspace: 'supplier',
    operation: 'compare',
    phase: 'compare',
    subfamily: 'default',
    category_code: 'wrong_match',
    status: 'completed',
    code: 'NONE',
    format: 'xlsx',
    size_bucket: '100KiB-1MiB',
    row_bucket: '101-1000',
    duration_bucket: '1-5s',
    example_state: 'real',
    ...overrides,
  };
}

function emitMsg(port: WorkerPort, data: unknown) {
  port.onmessage?.call(port as unknown as Worker, { data } as MessageEvent);
}

const mockCsv = () => new TextEncoder().encode('date,amount\n2026-07-01,100\n').buffer;
function mockOriginal(payload: unknown) {
  const original = (payload as { buffer: ArrayBuffer }).buffer.slice(0);
  return { original, sha256: createHash('sha256').update(new Uint8Array(original)).digest('hex') };
}

function makeMockPort(
  onPost: (message: Record<string, unknown>, port: WorkerPort) => void,
): WorkerPort {
  const port: WorkerPort = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    postMessage(message: unknown) {
      onPost(message as Record<string, unknown>, port);
    },
    terminate() {},
  };
  return port;
}

void test('a report names the kind of result objected to by one fixed word, only for a supplier result', () => {
  assert.deepEqual([...QCI_RESULT_KINDS], [...RESULT_KINDS]);
  for (const kind of QCI_RESULT_KINDS) {
    const checked = validateQciDiagnosticReport(validReport({ result_kind: kind }));
    assert.ok(checked.ok);
    assert.equal(checked.value.result_kind, kind);
    const json = serializeQciDiagnosticReport(checked.value);
    assert.deepEqual(JSON.parse(json), validReport({ result_kind: kind }));
  }
  // Without it a report is what it was: no empty field says something was held back.
  const plain = validateQciDiagnosticReport(validReport());
  assert.ok(plain.ok);
  assert.equal(Object.hasOwn(plain.value, 'result_kind'), false);
  for (const value of ['INV-1001', '1500.00', '', 'Engine_match', 'other', null, undefined, 3, ['rejected']])
    assert.equal(
      validateQciDiagnosticReport(validReport({ result_kind: value })).ok,
      false,
      String(value),
    );
  assert.equal(
    validateQciDiagnosticReport(
      validReport({ workspace: 'bank', result_kind: 'engine_match' }),
    ).ok,
    false,
  );
  // It stands for no other field: one missing beside it is still missing.
  const { phase: _, ...missing } = validReport({ result_kind: 'engine_match' });
  assert.equal(validateQciDiagnosticReport(missing).ok, false);
  const build = (input: object) =>
    buildQciDiagnosticReport({
      workspace: 'supplier',
      category_code: 'wrong_match',
      ...input,
    } as Parameters<typeof buildQciDiagnosticReport>[0]);
  assert.equal(build({ result_kind: 'rejected' }).result_kind, 'rejected');
  for (const input of [
    {},
    { result_kind: undefined },
    { result_kind: 'INV-1001' },
    { workspace: 'bank', result_kind: 'rejected' },
  ])
    assert.equal(Object.hasOwn(build(input), 'result_kind'), false);
  assert.equal(
    createQciLifecycleStore().buildReportForWorkspace({
      workspace: 'supplier',
      category_code: 'wrong_match',
      result_kind: 'no_counterpart',
    }).result_kind,
    'no_counterpart',
  );
});

void test('QCI report validator rejects unknown keys, prototype/accessor properties, nested values, duplicate JSON keys, and oversized payloads', () => {
  const ok = validateQciDiagnosticReport(validReport());
  assert.equal(ok.ok, true);

  // Unknown key
  assert.equal(
    validateQciDiagnosticReport(validReport({ extra: 'nope' })).ok,
    false,
  );
  // Missing key
  const missing = validReport();
  delete missing.workspace;
  assert.equal(validateQciDiagnosticReport(missing).ok, false);

  // Symbol key
  const withSym = validReport();
  (withSym as Record<PropertyKey, unknown>)[Symbol('secret')] = 'leak';
  assert.equal(validateQciDiagnosticReport(withSym).ok, false);

  // Accessor property (getter)
  const withGetter = validReport();
  Object.defineProperty(withGetter, 'workspace', {
    enumerable: true,
    get() {
      return 'supplier';
    },
  });
  assert.equal(validateQciDiagnosticReport(withGetter).ok, false);

  // Non-plain prototype
  class EvilDto {}
  const evil = Object.assign(new EvilDto(), validReport());
  assert.equal(validateQciDiagnosticReport(evil).ok, false);

  // Invalid status/code pairings
  assert.equal(
    validateQciDiagnosticReport(
      validReport({ status: 'completed', code: 'WORKER_CRASH' }),
    ).ok,
    false,
  );
  assert.equal(
    validateQciDiagnosticReport(
      validReport({ status: 'blocked_by_contract', code: 'NONE' }),
    ).ok,
    false,
  );
  assert.equal(
    validateQciDiagnosticReport(
      validReport({ status: 'unknown', code: 'NONE' }),
    ).ok,
    false,
  );
  assert.equal(
    validateQciDiagnosticReport(
      validReport({ status: 'unknown', code: 'UNKNOWN' }),
    ).ok,
    true,
  );

  // Exact numeric count instead of bucket
  assert.equal(
    validateQciDiagnosticReport(validReport({ row_bucket: 432 })).ok,
    false,
  );
  assert.equal(
    validateQciDiagnosticReport(validReport({ size_bucket: '123456' })).ok,
    false,
  );

  // Unknown version / family
  assert.equal(
    validateQciDiagnosticReport(validReport({ app_version: '9.9.9' })).ok,
    false,
  );
  assert.equal(
    validateQciDiagnosticReport(validReport({ subfamily: 'invented' })).ok,
    false,
  );

  // Duplicate JSON key rejection (JSON.parse alone would silently overwrite)
  const serialized = serializeQciDiagnosticReport(
    buildQciDiagnosticReport({
      workspace: 'bank',
      category_code: 'balance_issue',
      status: 'completed',
      code: 'NONE',
    }),
  );
  assert.equal(parseAndValidateQciReportJson(serialized).ok, true);

  const dupJson = serialized.replace(
    '"workspace": "bank",',
    '"workspace": "supplier",\n  "workspace": "bank",',
  );
  assert.equal(parseAndValidateQciReportJson(dupJson).ok, false);

  // Nested object/array in JSON rejected
  const nestedJson = serialized.replace('"code": "NONE"', '"code": ["NONE"]');
  assert.equal(parseAndValidateQciReportJson(nestedJson).ok, false);

  // Prototype pollution key in JSON rejected
  const protoJson = serialized.replace(
    '"purpose": "report",',
    '"purpose": "report",\n  "__proto__": "evil",',
  );
  assert.equal(parseAndValidateQciReportJson(protoJson).ok, false);

  // Oversized JSON (> 2048 bytes) rejected
  const padded = serialized + ' '.repeat(2100);
  assert.equal(parseAndValidateQciReportJson(padded).ok, false);
});

void test('QCI attempt event validator enforces nonce format and started vs terminal invariants', () => {
  const baseAttempt = {
    v: 1,
    purpose: 'technical',
    app_version: APP_VERSION,
    engine_version: ENGINE_VERSION,
    contract_version: QCI_CONTRACT_VERSION,
    workspace: 'allocation',
    operation: 'compare',
    phase: 'compare',
    subfamily: 'default',
    attempt_nonce: '0123456789abcdef0123456789abcdef',
    kind: 'started',
    status: 'unknown',
    code: 'NONE',
    format: 'csv',
    size_bucket: '<=100KiB',
    row_bucket: '<=100',
    duration_bucket: 'unknown',
    example_state: 'example',
  };
  assert.equal(validateQciAttemptEvent(baseAttempt).ok, true);
  assert.equal(validateQciAttemptEvent({ ...baseAttempt, app_version: '0.4.61' }).ok, false);

  // Invalid nonce (uppercase or short)
  assert.equal(
    validateQciAttemptEvent({
      ...baseAttempt,
      attempt_nonce: '0123456789ABCDEF0123456789ABCDEF',
    }).ok,
    false,
  );
  assert.equal(
    validateQciAttemptEvent({ ...baseAttempt, attempt_nonce: 'short' }).ok,
    false,
  );

  // Started with duration or completed status rejected
  assert.equal(
    validateQciAttemptEvent({ ...baseAttempt, duration_bucket: '<1s' }).ok,
    false,
  );
  assert.equal(
    validateQciAttemptEvent({ ...baseAttempt, status: 'completed' }).ok,
    false,
  );

  // Terminal unknown with NONE rejected
  assert.equal(
    validateQciAttemptEvent({
      ...baseAttempt,
      kind: 'terminal',
      status: 'unknown',
      code: 'NONE',
      duration_bucket: '<1s',
    }).ok,
    false,
  );
});

void test('Property-based (deterministic seeded): report roundtrip, quantizer totality, and filename isolation', () => {
  // Deterministic PRNG (Mulberry32)
  let seed = 0x51c12026;
  const next = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: readonly T[]): T =>
    arr[Math.floor(next() * arr.length)]!;

  // 250 generated valid reports satisfy exact parse(serialize(r)) deepEqual r
  for (let i = 0; i < 250; i++) {
    const status = pick(QCI_STATUSES);
    const allowedCodes = [...QCI_STATUS_CODES[status]].filter(
      (c) => !(status === 'unknown' && c === 'NONE'),
    );
    const code = pick(allowedCodes);
    const report: QciDiagnosticReport = buildQciDiagnosticReport({
      workspace: pick(QCI_WORKSPACES),
      operation: pick(QCI_OPERATIONS),
      phase: pick(QCI_PHASES),
      subfamily: pick(QCI_SUBFAMILIES),
      category_code: pick(QCI_REPORT_CATEGORIES),
      status,
      code,
      format: pick(QCI_FORMATS),
      size_bucket: pick(QCI_SIZE_BUCKETS),
      row_bucket: pick(QCI_ROW_BUCKETS),
      duration_bucket: pick(QCI_DURATION_BUCKETS),
      example_state: pick(QCI_EXAMPLE_STATES),
    });
    const json = serializeQciDiagnosticReport(report);
    const reparsed = parseAndValidateQciReportJson(json);
    assert.equal(reparsed.ok, true);
    if (reparsed.ok) assert.deepEqual(reparsed.value, report);
  }

  // Quantizers are total and fail-closed to 'unknown' on non-finite/negative values
  for (const bad of [
    NaN,
    Infinity,
    -Infinity,
    -1,
    -0.01,
    null,
    undefined,
    '100',
    {},
  ]) {
    assert.equal(bucketBytes(bad), 'unknown');
    assert.equal(bucketRows(bad), 'unknown');
    assert.equal(bucketDurationMs(bad), 'unknown');
  }
  assert.equal(bucketRows(12.5), 'unknown');

  // Monotonicity on valid boundaries
  assert.equal(bucketBytes(0), '<=100KiB');
  assert.equal(bucketBytes(100 * 1024), '<=100KiB');
  assert.equal(bucketBytes(100 * 1024 + 1), '100KiB-1MiB');
  assert.equal(bucketBytes(8 * 1024 * 1024), '4-8MiB');
  assert.equal(bucketBytes(8 * 1024 * 1024 + 1), 'over');
  assert.equal(bucketRows(100), '<=100');
  assert.equal(bucketRows(101), '101-1000');
  assert.equal(bucketRows(20000), '5001-20000');
  assert.equal(bucketRows(20001), 'over');
  assert.equal(bucketDurationMs(0), '<1s');
  assert.equal(bucketDurationMs(180000), '45-180s');
  assert.equal(bucketDurationMs(180001), 'over');

  // Filename format classifier never leaks filename tokens
  const canaries = [
    'CANARY_ACME_SA0380000000608010167519.xlsx',
    'secret-payroll-john-doe-991234.pdf',
    'noext_CANARY_999',
    'weird.CANARYEXT',
  ];
  for (const name of canaries) {
    const fmt = classifyFormatFromFilename(name);
    assert.ok((QCI_FORMATS as readonly string[]).includes(fmt));
    assert.ok(!fmt.includes('CANARY'));
    assert.ok(!fmt.includes('secret'));
  }
});

void test('Privacy canary: sensitive payloads, filenames, raw errors, and readiness metadata never leak into QCI events or reports', () => {
  const CANARIES = [
    'CANARY_VENDOR_ALPHA_9981',
    'CANARY_INV_774120',
    'SA0380000000608010167519',
    '987654.32',
    'secret_column_header_xyz',
  ];
  const store = createQciLifecycleStore();

  // Extract buckets from canary-laden payload
  const buckets = extractSafePayloadBuckets({
    name: `${CANARIES[0]}-${CANARIES[2]}.xlsx`,
    buffer: new ArrayBuffer(250_000),
    sheets: [{ name: CANARIES[4], rows: [[CANARIES[1], CANARIES[3]]] }],
  });
  assert.equal(buckets.format, 'xlsx');
  assert.equal(buckets.size_bucket, '100KiB-1MiB');
  assert.equal(buckets.row_bucket, '<=100');

  // Raw error with canary strings stays UNKNOWN without parsing or copying message
  const rawErr = new Error(
    `Failed parsing ${CANARIES[0]} invoice ${CANARIES[1]} amount ${CANARIES[3]}`,
  );
  const classified = classifyQciError(rawErr);
  assert.deepEqual(classified, { code: 'UNKNOWN', status: 'unknown' });

  // Simulate attempt with canary error + canary filename
  store.recordImmediateFailure({
    workspace: 'supplier',
    operation: 'read',
    phase: 'read',
    status: 'invalid_input',
    code: 'INPUT_FILE_LIMIT',
    filename: `${CANARIES[0]}-${CANARIES[1]}.pdf`,
    sizeBytes: 9_000_000,
    example_state: 'real',
  });

  const report = store.buildReportForWorkspace({
    workspace: 'supplier',
    category_code: 'error_report',
  });
  const dump = JSON.stringify({ events: store.getEvents(), report }) + serializeQciDiagnosticReport(report);
  for (const canary of CANARIES) {
    assert.equal(
      dump.includes(canary),
      false,
      `Canary leaked into QCI output: ${canary}`,
    );
  }
});

void test('Worker lifecycle instrumentation: single start+terminal, REQUEST_BUSY ignored, typed errors preserved, stale replies ignored', async () => {
  const store = createQciLifecycleStore();

  // 1. Completed operation + REQUEST_BUSY while in flight + stale reply ignored
  let releaseFirst!: () => void;
  const firstClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        if (msg.action === 'ready') {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: 'ready',
            ok: true,
            value: { ready: true, engine: ENGINE_VERSION },
          });
          return;
        }
        releaseFirst = () => {
          // Foreign/stale message first: must be ignored
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: 999999,
            action: msg.action,
            ok: false,
            error: 'stale',
          });
          // Genuine reply
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: msg.action,
            ok: true,
            value: {
              name: 'CANARY_FILE.csv',
              ...mockOriginal(msg.payload),
              sheets: [
                {
                  name: 'Data',
                  rows: [
                    ['date', 'amount'],
                    ['2026-07-01', '100'],
                  ],
                  formulaRows: [],
                  hiddenRows: [],
                },
              ],
            },
          });
        };
      }),
    5000,
    store,
  );

  await firstClient.prepare();
  assert.equal(store.getEvents().length, 0, 'ready control action must not emit user events');

  const p1 = firstClient.request('read', { name: 'CANARY_FILE.csv', buffer: mockCsv() });
  // Concurrent request while inUse -> REQUEST_BUSY, zero extra QCI events
  let busyErr: unknown;
  try {
    await firstClient.request('read', {});
  } catch (err) {
    busyErr = err;
  }
  assert.equal(isQciBusyError(busyErr), true);
  assert.equal(store.getEvents().length, 1, 'only started event for p1; REQUEST_BUSY creates no attempt');

  releaseFirst();
  await p1;
  const evs = store.getEvents();
  assert.equal(evs.length, 2);
  assert.equal(evs[0]!.kind, 'started');
  assert.equal(evs[1]!.kind, 'terminal');
  assert.equal(evs[0]!.attempt_nonce, evs[1]!.attempt_nonce);
  assert.equal(evs[1]!.status, 'completed');
  assert.equal(evs[1]!.code, 'NONE');
  assert.equal(evs[1]!.workspace, 'supplier');
  assert.equal(evs[1]!.operation, 'read');
  assert.equal(evs[1]!.format, 'csv');

  // 2. Typed readiness refusal from worker -> blocked_by_contract (never internal_fault, never leaks source/candidates)
  store.clear();
  const readinessClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        emitMsg(port, {
          channel: WORKER_CHANNEL,
          id: msg.id,
          action: msg.action,
          ok: false,
          error: 'صيغة التواريخ غير محسومة CANARY_READINESS_TEXT',
          readiness: {
            code: 'FORMAT_AMBIGUOUS_UNRESOLVED',
            source: 'CANARY_SOURCE_NAME',
            field: 'dateFormat',
            candidates: ['DMY', 'MDY'],
          },
        });
      }),
    5000,
    store,
  );
  await assert.rejects(
    readinessClient.request('compare', {}),
    /صيغة التواريخ/,
  );
  const rEv = store.getEvents().at(-1)!;
  assert.equal(rEv.kind, 'terminal');
  assert.equal(rEv.status, 'blocked_by_contract');
  assert.equal(rEv.code, 'FORMAT_AMBIGUOUS_UNRESOLVED');
  assert.equal(JSON.stringify(store.getEvents()).includes('CANARY'), false);

  // 3. Typed PDF diagnosis -> blocked_by_contract / PDF_IMAGE_CONTENT
  store.clear();
  const pdfClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        emitMsg(port, {
          channel: WORKER_CHANNEL,
          id: msg.id,
          action: 'read',
          ok: false,
          error: 'PDF مصور',
          diagnosis: {
            schemaVersion: 1,
            format: 'pdf',
            totalPages: 2,
            page: 1,
            contentKind: 'image-only',
            textItems: 0,
            textChars: 0,
            imagePaints: 1,
            code: 'PDF_IMAGE_CONTENT',
            route: 'visual-extraction-required',
            inspectedAllPages: false,
          },
        });
      }),
    5000,
    store,
  );
  await assert.rejects(pdfClient.request('read', { name: 'stmt.pdf' }));
  assert.equal(store.getEvents().at(-1)!.status, 'blocked_by_contract');
  assert.equal(store.getEvents().at(-1)!.code, 'PDF_IMAGE_CONTENT');

  // 4. Worker crash (onerror), messageerror, postMessage throw, timeout, and abort
  const faultScenarios: Array<{
    name: string;
    setup: (port: WorkerPort, msg: Record<string, unknown>) => void;
    expectedStatus: string;
    expectedCode: string;
    timeout?: number;
    preAbort?: boolean;
  }> = [
    {
      name: 'worker.onerror',
      setup: (port) =>
        port.onerror?.call(port as unknown as Worker, {} as ErrorEvent),
      expectedStatus: 'worker_fault',
      expectedCode: 'WORKER_CRASH',
    },
    {
      name: 'worker.onmessageerror',
      setup: (port) =>
        port.onmessageerror?.call(
          port as unknown as Worker,
          {} as MessageEvent,
        ),
      expectedStatus: 'worker_fault',
      expectedCode: 'WORKER_MESSAGE_ERROR',
    },
    {
      name: 'postMessage throw',
      setup: () => {
        throw new Error('DataCloneError');
      },
      expectedStatus: 'worker_fault',
      expectedCode: 'WORKER_POST_FAILED',
    },
    {
      name: 'timeout',
      setup: () => {},
      expectedStatus: 'timeout',
      expectedCode: 'WORKER_TIMEOUT',
      timeout: 15,
    },
    {
      name: 'pre-aborted signal',
      setup: () => {},
      expectedStatus: 'cancelled',
      expectedCode: 'REQUEST_CANCELLED',
      preAbort: true,
    },
  ];

  for (const sc of faultScenarios) {
    store.clear();
    const client = createWorkerClient(
      () => makeMockPort((msg, port) => sc.setup(port, msg)),
      sc.timeout ?? 5000,
      store,
    );
    const ac = new AbortController();
    if (sc.preAbort) ac.abort();
    await assert.rejects(client.request('bank-reconcile', {}, ac.signal));
    const events = store.getEvents();
    assert.equal(events.length, 2, `${sc.name}: expected 1 started + 1 terminal`);
    assert.equal(events[1]!.status, sc.expectedStatus, sc.name);
    assert.equal(events[1]!.code, sc.expectedCode, sc.name);
    assert.equal(events[1]!.workspace, 'bank', sc.name);
  }

  // 5. Invalid envelope -> validation_failed / RESPONSE_VALIDATION_FAILED
  store.clear();
  const badReplyClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        emitMsg(port, {
          channel: WORKER_CHANNEL,
          id: msg.id,
          action: 'wrong-action',
          ok: true,
          value: {},
        });
      }),
    5000,
    store,
  );
  await assert.rejects(badReplyClient.request('allocation-reconcile', {}));
  assert.equal(store.getEvents().at(-1)!.status, 'validation_failed');
  assert.equal(store.getEvents().at(-1)!.code, 'RESPONSE_VALIDATION_FAILED');

  // 6. Early binding/snapshot rejection -> validation_failed / REQUEST_BINDING_INVALID
  store.clear();
  const bindingClient = createWorkerClient(
    () => makeMockPort(() => {}),
    5000,
    store,
  );
  await assert.rejects(bindingClient.request('asset-export', { bad: true }));
  assert.equal(store.getEvents().at(-1)!.status, 'validation_failed');
  assert.equal(store.getEvents().at(-1)!.code, 'REQUEST_BINDING_INVALID');

  // 7. Untyped worker error -> preserves UNKNOWN without guessing from string
  store.clear();
  const unknownClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        emitMsg(port, {
          channel: WORKER_CHANNEL,
          id: msg.id,
          action: msg.action,
          ok: false,
          error: 'timeout crash format_invalid arbitrary text',
        });
      }),
    5000,
    store,
  );
  await assert.rejects(unknownClient.request('clearing-reconcile', {}));
  assert.equal(store.getEvents().at(-1)!.status, 'unknown');
  assert.equal(store.getEvents().at(-1)!.code, 'UNKNOWN');

  // 8. Non-enumerable tagging leaves Error shape untouched
  const e = tagQciError(new Error('plain'), 'READ_FAILED', 'internal_fault');
  assert.deepEqual(Object.keys(e), []);
  assert.deepEqual(classifyQciError(e), {
    code: 'READ_FAILED',
    status: 'internal_fault',
  });
});

void test('Every worker action in lib/reconciliation/worker.ts is mapped explicitly in lib/qci/action-map.ts', () => {
  const src = fs.readFileSync('lib/reconciliation/worker.ts', 'utf8');
  const actions = [
    ...new Set([...src.matchAll(/action === '([^']+)'/g)].map((m) => m[1]!)),
  ];
  assert.ok(actions.length >= 80, `expected >=80 actions, found ${actions.length}`);
  const unmapped = actions.filter(
    (action) => mapWorkerActionToQci(action).operation === 'unknown',
  );
  assert.deepEqual(unmapped, []);
});

void test('Hardening (planted review regressions): Proxy TOCTOU, unknown/NONE coercion, stale error isolation, 0-byte limit, throwing getters, create() crash, and ok:true held results', async () => {
  // 1. Proxy TOCTOU multi-read bypass fails closed (single-read snapshot)
  let reads = 0;
  const proxyTarget = validReport();
  const mutatingProxy = new Proxy(proxyTarget, {
    get(target, prop, receiver) {
      if (prop === 'workspace') {
        reads++;
        return reads <= 2 ? 'supplier' : 'CANARY_LEAK_VIA_PROXY';
      }
      return Reflect.get(target, prop, receiver);
    },
    getOwnPropertyDescriptor(target, prop) {
      if (prop === 'workspace') {
        reads++;
        return {
          configurable: true,
          enumerable: true,
          writable: true,
          value: reads <= 1 ? 'supplier' : 'CANARY_LEAK_VIA_PROXY',
        };
      }
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
  });
  const proxyRes = validateQciDiagnosticReport(mutatingProxy);
  if (proxyRes.ok) {
    assert.equal(proxyRes.value.workspace, 'supplier');
    assert.equal(
      JSON.stringify(proxyRes.value).includes('CANARY_LEAK_VIA_PROXY'),
      false,
    );
  }

  // 2. buildQciDiagnosticReport coerces unknown+NONE -> unknown+UNKNOWN without throwing
  const normalized = buildQciDiagnosticReport({
    workspace: 'bank',
    category_code: 'error_report',
    status: 'unknown',
    code: 'NONE',
  });
  assert.equal(normalized.status, 'unknown');
  assert.equal(normalized.code, 'UNKNOWN');

  // 3. Stale completed/NONE does not leak into a subsequent local error_report
  const store = createQciLifecycleStore();
  const okHandle = store.beginAttempt({
    workspace: 'supplier',
    operation: 'read',
    phase: 'read',
  });
  okHandle.complete();
  const errReport = store.buildReportForWorkspace({
    workspace: 'supplier',
    category_code: 'error_report',
  });
  assert.equal(errReport.status, 'unknown');
  assert.equal(errReport.code, 'UNKNOWN');

  // 4. Empty (0-byte) file records EMPTY_FILE (never INPUT_FILE_LIMIT or UNSUPPORTED_FORMAT)
  store.clear();
  recordQciPreReadRejection({
    workspace: 'allocation',
    file: { name: 'empty.csv', size: 0 },
    maxBytes: 8 * 1024 * 1024,
    store,
  });
  assert.equal(store.getEvents().at(-1)!.status, 'invalid_input');
  assert.equal(store.getEvents().at(-1)!.code, 'EMPTY_FILE');
  assert.equal(store.getEvents().at(-1)!.format, 'csv');

  // Over-limit file still records INPUT_FILE_LIMIT; non-empty bad extension records UNSUPPORTED_FORMAT
  recordQciPreReadRejection({
    workspace: 'allocation',
    file: { name: 'huge.xlsx', size: 9 * 1024 * 1024 },
    maxBytes: 8 * 1024 * 1024,
    store,
  });
  assert.equal(store.getEvents().at(-1)!.code, 'INPUT_FILE_LIMIT');
  assert.equal(store.getEvents().at(-1)!.size_bucket, 'over');

  recordQciPreReadRejection({
    workspace: 'allocation',
    file: { name: 'notes.txt', size: 128 },
    maxBytes: 8 * 1024 * 1024,
    store,
  });
  assert.equal(store.getEvents().at(-1)!.code, 'UNSUPPORTED_FORMAT');

  // 5. ok: true with visible source-error / held / blocked is never conflated with clean completion
  assert.deepEqual(classifyQciVisibleResult('source-error'), {
    status: 'blocked_by_contract',
    code: 'READ_FAILED',
  });
  assert.deepEqual(classifyQciVisibleResult('held'), {
    status: 'unknown',
    code: 'UNKNOWN',
  });
  assert.deepEqual(classifyQciVisibleResult('blocked'), {
    status: 'unknown',
    code: 'UNKNOWN',
  });
  assert.deepEqual(classifyQciVisibleResult('ready'), {
    status: 'completed',
    code: 'NONE',
  });

  // 6. Throwing getter on payload never breaks worker-client abort/busy checks
  const throwingPayload = Object.defineProperty({}, 'name', {
    enumerable: true,
    get() {
      throw new Error('hostile getter');
    },
  });
  const ac = new AbortController();
  ac.abort();
  const abortClient = createWorkerClient(
    () => makeMockPort(() => {}),
    5000,
    store,
  );
  await assert.rejects(
    abortClient.request('compare', throwingPayload, ac.signal),
    /أُلغيت العملية/,
  );

  // 7. Synchronous create() throw settles QCI attempt as worker_fault / WORKER_CRASH
  store.clear();
  const brokenFactoryClient = createWorkerClient(
    () => {
      throw new Error('Worker constructor failed');
    },
    5000,
    store,
  );
  await assert.rejects(
    brokenFactoryClient.request('bank-reconcile', {}),
    /Worker constructor failed/,
  );
  const crashEvents = store.getEvents();
  assert.equal(crashEvents.length, 2);
  assert.equal(crashEvents[1]!.status, 'worker_fault');
  assert.equal(crashEvents[1]!.code, 'WORKER_CRASH');
});

void test('Logical-operation counting, deduplication, and diagnostic attribution across retries, cancellations, workspace switches, and stale results', async () => {
  const store = createQciLifecycleStore();

  // 1. Retries: failure followed by retry success produces exact logical counts (2 started, 2 terminal)
  //    and supersedes the resolved prior timeout so a later local error never inherits stale WORKER_TIMEOUT.
  let attemptNum = 0;
  const retryClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        if (msg.action === 'ready') {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: 'ready',
            ok: true,
            value: { version: ENGINE_VERSION },
          });
          return;
        }
        attemptNum += 1;
        if (attemptNum === 1) {
          // First attempt: simulate worker crash (onerror)
          queueMicrotask(() => {
            (port.onerror as ((ev: Event) => void) | null)?.(new Event('error'));
          });
          return;
        }
        // Second attempt (retry): succeeds cleanly
        queueMicrotask(() => {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: msg.action,
            ok: true,
            value: {
              name: 'retry.csv',
              ...mockOriginal(msg.payload),
              sheets: [
                {
                  name: 'S1',
                  rows: [['date', 'amount'], ['2026-07-01', '100']],
                  formulaRows: [],
                  hiddenRows: [],
                },
              ],
            },
          });
        });
      }),
    5000,
    store,
  );

  await assert.rejects(
    retryClient.request('read', { name: 'retry.csv', buffer: new ArrayBuffer(64) }),
  );
  // Error context immediately after failure sees WORKER_CRASH
  const afterFail = store.buildReportForWorkspace({
    workspace: 'supplier',
    category_code: 'error_report',
    reportContext: 'error',
  });
  assert.equal(afterFail.status, 'worker_fault');
  assert.equal(afterFail.code, 'WORKER_CRASH');

  // Retry succeeds
  await retryClient.request('read', {
    name: 'retry.csv',
    buffer: mockCsv(),
  });
  const countsAfterRetry = store.getLogicalOperationCounts();
  assert.equal(countsAfterRetry.started, 2);
  assert.equal(countsAfterRetry.terminal, 2);
  assert.equal(countsAfterRetry.byStatus.worker_fault, 1);
  assert.equal(countsAfterRetry.byStatus.completed, 1);
  assert.deepEqual(countsAfterRetry.byWorkspace.supplier, {
    started: 2,
    terminal: 2,
  });

  // Two distinct attempt_nonces for the two logical attempts
  const retryNonces = new Set(store.getEvents().map((e) => e.attempt_nonce));
  assert.equal(retryNonces.size, 2);

  // Stale prior failure must NOT leak into a new error report after retry succeeded
  const afterRetryLocalErr = store.buildReportForWorkspace({
    workspace: 'supplier',
    category_code: 'file_read_issue',
    reportContext: 'error',
  });
  assert.equal(afterRetryLocalErr.status, 'unknown');
  assert.equal(afterRetryLocalErr.code, 'UNKNOWN');

  // 2. Deduplication: calling complete()/fail() multiple times on the same handle
  //    or receiving a late worker reply after cancellation emits exactly 1 terminal event.
  const h = store.beginAttempt({
    workspace: 'bank',
    operation: 'compare',
    phase: 'compare',
    example_state: 'real',
  });
  assert.equal(h.complete(), true);
  assert.equal(h.complete(), false);
  assert.equal(h.fail(new Error('late')), false);
  assert.equal(store.getLogicalOperationCounts().deduplicated, 2);

  // 3. Cancellation + late reply after completed result:
  //    - Cancelled operation counts 1 started + 1 cancelled (late reply dropped).
  //    - Active visible result in 'bank' stays attributed to the completed 'compare',
  //      NOT overwritten by the subsequent cancelled 'export'.
  const held: { port: WorkerPort | null; id: number } = { port: null, id: 0 };
  const cancelClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        held.port = port;
        held.id = Number(msg.id);
      }),
    5000,
    store,
  );
  const cancelCtrl = new AbortController();
  const pendingExport = cancelClient.request(
    'bank-export',
    { lang: 'ar' },
    cancelCtrl.signal,
  );
  // Concurrent REQUEST_BUSY during in-flight work must NOT count as a new attempt
  const beforeBusy = store.getLogicalOperationCounts();
  await assert.rejects(
    cancelClient.request('bank-export', { lang: 'ar' }),
    /انتظر انتهاء العملية الحالية/,
  );
  assert.equal(store.getLogicalOperationCounts().started, beforeBusy.started);
  assert.equal(store.getLogicalOperationCounts().terminal, beforeBusy.terminal);

  cancelCtrl.abort();
  await assert.rejects(pendingExport, /أُلغيت العملية/);
  // Deliver a stale late reply after abort — must be completely ignored
  if (held.port) {
    emitMsg(held.port, {
      channel: WORKER_CHANNEL,
      id: held.id,
      action: 'bank-export',
      ok: true,
      value: { stale: true },
    });
  }
  await new Promise((r) => setTimeout(r, 15));

  const countsAfterCancel = store.getLogicalOperationCounts();
  assert.equal(countsAfterCancel.byStatus.cancelled, 1);
  // Bank's visible result report still attributes to completed 'compare', not cancelled 'export'
  const bankResultAfterCancel = store.buildReportForWorkspace({
    workspace: 'bank',
    category_code: 'wrong_match',
    reportContext: 'result',
  });
  assert.equal(bankResultAfterCancel.operation, 'compare');
  assert.equal(bankResultAfterCancel.status, 'completed');
  assert.equal(bankResultAfterCancel.code, 'NONE');

  // 4. Failed replacement upload while result remains visible:
  //    - Error context sees UNSUPPORTED_FORMAT / read / real.
  //    - Result context STILL sees completed compare / NONE.
  recordQciPreReadRejection({
    workspace: 'bank',
    file: { name: 'bad-replacement.txt', size: 256 },
    maxBytes: 8 * 1024 * 1024,
    store,
  });
  const bankErrReport = store.buildReportForWorkspace({
    workspace: 'bank',
    category_code: 'error_report',
    reportContext: 'error',
  });
  assert.equal(bankErrReport.operation, 'read');
  assert.equal(bankErrReport.status, 'invalid_input');
  assert.equal(bankErrReport.code, 'UNSUPPORTED_FORMAT');
  assert.equal(bankErrReport.example_state, 'real');

  const bankResultStillIntact = store.buildReportForWorkspace({
    workspace: 'bank',
    category_code: 'balance_issue',
    reportContext: 'result',
  });
  assert.equal(bankResultStillIntact.operation, 'compare');
  assert.equal(bankResultStillIntact.status, 'completed');
  assert.equal(bankResultStillIntact.code, 'NONE');

  // 5. Workspace switch mid-flight: generic 'read' started in 'ar' must settle under 'ar'
  //    even if activeWorkspace switches to 'clearing' before the worker responds, and
  //    'clearing' must never inherit 'ar' or 'bank' diagnostics.
  let finishArRead: (() => void) | null = null;
  const switchClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        finishArRead = () => {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: msg.action,
            ok: false,
            error: 'raw failure',
          });
        };
      }),
    5000,
    store,
  );
  const selected = { workspace: 'ar' as 'ar' | 'clearing' };
  const arReadPromise = switchClient.request(
    'read',
    { name: 'ledger.csv', buffer: new ArrayBuffer(128) },
    undefined,
    undefined,
    selected,
  );
  // Switch workspace while 'read' is in flight
  selected.workspace = 'clearing';
  finishArRead!();
  await assert.rejects(arReadPromise);

  // 'ar' received the failure; 'clearing' has zero events and stays clean unknown
  assert.deepEqual(store.getLogicalOperationCounts().byWorkspace.ar, {
    started: 1,
    terminal: 1,
  });
  assert.equal(store.getLogicalOperationCounts().byWorkspace.clearing, undefined);
  const clearingReport = store.buildReportForWorkspace({
    workspace: 'clearing',
    category_code: 'error_report',
    reportContext: 'error',
  });
  assert.equal(clearingReport.workspace, 'clearing');
  assert.equal(clearingReport.operation, 'unknown');
  assert.equal(clearingReport.status, 'unknown');
  assert.equal(clearingReport.code, 'UNKNOWN');

  // 6. Verify all 8 newly approved Arabic strings match owner specification verbatim
  assert.equal(qciReportCopy.ar.copied, 'تم نسخ التقرير.');
  assert.equal(qciReportCopy.ar.downloaded, 'بدأ تنزيل التقرير.');
  assert.equal(
    qciReportCopy.ar.copyFailed,
    'تعذر نسخ التقرير. يمكنك تنزيله بدلًا من ذلك.',
  );
  assert.equal(qciReportCopy.ar.reasonFileRead, 'مشكلة في قراءة الملف');
  assert.equal(qciReportCopy.ar.reasonColumnMapping, 'مشكلة في تحديد الأعمدة');
  assert.equal(qciReportCopy.ar.reasonSaveExport, 'مشكلة في الحفظ أو التصدير');
  assert.equal(
    qciReportCopy.ar.reasonSlowOrTimeout,
    'بطء أو توقف أثناء المعالجة',
  );
  assert.equal(qciReportCopy.ar.reasonOther, 'مشكلة أخرى');
});

void test('Planted regressions: multi-request logical counting, result/subfamily attribution, and authoritative visible-result allowlist', async () => {
  const store = createQciLifecycleStore();

  // 1. Multi-request workflow (4x read + 1x compare) counts as ONE logical operation
  const validCsvSheet = {
    name: 'S1',
    rows: [
      ['date', 'amount'],
      ['2026-07-01', '100'],
    ],
    formulaRows: [],
    hiddenRows: [],
  };
  // The mock must now carry an actual case certificate as a real worker does.
  const { demoFiles, demoMappings, demoScope } = await import('../lib/reconciliation/demo.ts');
  const { reconcileSupplierStatement } = await import('../lib/reconciliation/supplier-reconciliation.ts');
  const pair = { files: demoFiles, mappings: demoMappings, scope: { ...demoScope, confirmed: true } };
  const multiClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        if (msg.action === 'ready') {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: 'ready',
            ok: true,
            value: { version: ENGINE_VERSION },
          });
          return;
        }
        const reqName =
          msg.payload &&
          typeof msg.payload === 'object' &&
          'name' in msg.payload &&
          typeof (msg.payload as { name: unknown }).name === 'string'
            ? (msg.payload as { name: string }).name
            : 'source.csv';
        queueMicrotask(() => {
          emitMsg(port, {
            channel: WORKER_CHANNEL,
            id: msg.id,
            action: msg.action,
            ok: true,
            value:
              msg.action === 'read'
                ? {
                    name: reqName,
                    ...mockOriginal(msg.payload),
                    sheets: [validCsvSheet],
                  }
                : reconcileSupplierStatement(pair).result,
          });
        });
      }),
    5000,
    store,
  );

  await store.runLogicalOperation(
    {
      workspace: 'supplier',
      operation: 'compare',
      phase: 'compare',
      subfamily: 'default',
      example_state: 'example',
    },
    async (scope) => {
      for (let i = 0; i < 4; i++) {
        await multiClient.request(
          'read',
          { name: `pending-${i}.csv`, buffer: mockCsv() },
          undefined,
          undefined,
          scope,
        );
      }
      await multiClient.request('compare', pair, undefined, undefined, scope);
    },
  );

  const multiCounts = store.getLogicalOperationCounts();
  assert.equal(multiCounts.started, 1);
  assert.equal(multiCounts.terminal, 1);
  assert.equal(multiCounts.byStatus.completed, 1);
  assert.deepEqual(multiCounts.byWorkspace.supplier, {
    started: 1,
    terminal: 1,
  });
  const multiEvents = store.getEvents();
  assert.equal(multiEvents.length, 2);
  assert.equal(multiEvents[0]!.attempt_nonce, multiEvents[1]!.attempt_nonce);
  assert.equal(multiEvents[1]!.operation, 'compare');
  assert.equal(multiEvents[1]!.format, 'csv');
  assert.equal(multiCounts.deduplicated, 0);

  // Inner worker failure inside multi-request logical operation settles ONCE with exact typed error
  let failOnSecond = 0;
  const failMidClient = createWorkerClient(
    () =>
      makeMockPort((msg, port) => {
        failOnSecond += 1;
        const reqName =
          msg.payload &&
          typeof msg.payload === 'object' &&
          'name' in msg.payload &&
          typeof (msg.payload as { name: unknown }).name === 'string'
            ? (msg.payload as { name: string }).name
            : 'first.csv';
        if (failOnSecond === 1) {
          queueMicrotask(() => {
            emitMsg(port, {
              channel: WORKER_CHANNEL,
              id: msg.id,
              action: msg.action,
              ok: true,
              value: {
                name: reqName,
                ...mockOriginal(msg.payload),
                sheets: [validCsvSheet],
              },
            });
          });
          return;
        }
        queueMicrotask(() => {
          (port.onerror as ((ev: Event) => void) | null)?.(new Event('error'));
        });
      }),
    5000,
    store,
  );
  await assert.rejects(
    store.runLogicalOperation(
      {
        workspace: 'supplier',
        operation: 'compare',
        phase: 'compare',
        subfamily: 'default',
        example_state: 'example',
      },
      async (scope) => {
        for (const name of ['first.csv', 'second.csv']) {
          await failMidClient.request(
            'read',
            { name, buffer: mockCsv() },
            undefined,
            undefined,
            scope,
          );
        }
      },
    ),
  );
  const afterMidFail = store.getLogicalOperationCounts();
  assert.equal(afterMidFail.started, 2);
  assert.equal(afterMidFail.terminal, 2);
  assert.equal(afterMidFail.deduplicated, 0);
  assert.equal(afterMidFail.byStatus.worker_fault, 1);
  const midFailEvent = store.getEvents().at(-1)!;
  assert.equal(midFailEvent.phase, 'read');
  assert.equal(midFailEvent.code, 'WORKER_CRASH');
  assert.equal(midFailEvent.format, 'csv');

  // 2. latestResult must NOT be overwritten by read/save/export or another subfamily
  store.clear();
  store
    .beginAttempt({
      workspace: 'bank',
      operation: 'compare',
      phase: 'compare',
      subfamily: 'default',
      example_state: 'real',
    })
    .complete();
  // Subsequent save, export, and read complete cleanly
  for (const op of ['save', 'export', 'read'] as const) {
    store
      .beginAttempt({
        workspace: 'bank',
        operation: op,
        phase: op,
        subfamily: 'default',
        example_state: 'real',
      })
      .complete();
  }
  // Secondary subfamily compare completes cleanly
  store
    .beginAttempt({
      workspace: 'bank',
      operation: 'compare',
      phase: 'compare',
      subfamily: 'bank-statement-pdf',
      example_state: 'example',
    })
    .complete();

  const defaultBankResult = store.buildReportForWorkspace({
    workspace: 'bank',
    category_code: 'wrong_match',
    reportContext: 'result',
    subfamily: 'default',
  });
  assert.equal(defaultBankResult.operation, 'compare');
  assert.equal(defaultBankResult.subfamily, 'default');
  assert.equal(defaultBankResult.example_state, 'real');

  const pdfBankResult = store.buildReportForWorkspace({
    workspace: 'bank',
    category_code: 'missed_match',
    reportContext: 'result',
    subfamily: 'bank-statement-pdf',
  });
  assert.equal(pdfBankResult.operation, 'compare');
  assert.equal(pdfBankResult.subfamily, 'bank-statement-pdf');
  assert.equal(pdfBankResult.example_state, 'example');

  // 3. classifyQciVisibleResult requires authoritative completion evidence; unrecognized -> unknown
  for (const unrecognized of [
    undefined,
    '',
    'pending',
    'partial',
    'draft',
    'missing',
    'empty',
    'held',
    'blocked',
    'unverified',
    'unrecognized-future-status',
  ]) {
    assert.deepEqual(classifyQciVisibleResult(unrecognized), {
      status: 'unknown',
      code: 'UNKNOWN',
    });
  }
  assert.deepEqual(classifyQciVisibleResult('source-error'), {
    status: 'blocked_by_contract',
    code: 'READ_FAILED',
  });
  for (const okStatus of [
    'ready',
    'matched',
    'review',
    'cleared',
    'reviewed',
    'consistent',
    'consistent-with-evidence',
    'reconciled-with-evidence',
    'movements-consistent',
    'balances-consistent',
    'difference',
    'inconsistent',
    'needs-review',
  ]) {
    assert.deepEqual(classifyQciVisibleResult(okStatus), {
      status: 'completed',
      code: 'NONE',
    });
  }
});

const bankOperation = {
  workspace: 'bank',
  operation: 'compare',
  phase: 'compare',
} as const;

void test('Injected entropy, clock and observer failures preserve the exact callback result and rejection', async (t) => {
  const store = createQciLifecycleStore();
  const expected = Object.freeze({ local: true });
  const failure = new Error('SYNTHETIC_LOCAL_ERROR');
  let calls = 0;
  const exercise = async () => {
    const result = await store.runLogicalOperation(bankOperation, async () => {
      calls++;
      return expected;
    });
    assert.equal(result, expected);
    await assert.rejects(
      store.runLogicalOperation(bankOperation, async () => {
        calls++;
        throw failure;
      }),
      (error) => error === failure,
    );
  };

  const random = t.mock.method(crypto, 'getRandomValues', () => {
    throw Error('synthetic RNG outage');
  });
  await exercise();
  assert.equal(calls, 2);
  assert.deepEqual(store.getEvents(), []);
  random.mock.restore();

  const clock = t.mock.method(performance, 'now', () => {
    throw Error('synthetic clock outage');
  });
  store.subscribe(() => {
    throw Error('synthetic observer fault');
  });
  await exercise();
  clock.mock.restore();
  assert.equal(calls, 4);
  assert.deepEqual(
    store.getEvents().map((e) => [e.kind, e.status, e.duration_bucket]),
    [
      ['started', 'unknown', 'unknown'],
      ['terminal', 'completed', 'unknown'],
      ['started', 'unknown', 'unknown'],
      ['terminal', 'unknown', 'unknown'],
    ],
  );
});

void test('Missing entropy cannot recycle stale failures or results across an unobserved retry', async (t) => {
  const store = createQciLifecycleStore();
  const fault = tagQciError(new Error(), 'WORKER_TIMEOUT', 'timeout');
  const late = store.beginAttempt({ ...bankOperation, format: 'pdf' });
  store.beginAttempt({ ...bankOperation, format: 'xlsx' }).complete();
  store.beginAttempt({ ...bankOperation, subfamily: 'bank-adjustment' }).fail(fault);
  store.beginAttempt(bankOperation).fail(fault);
  const count = store.getEvents().length;
  t.mock.method(crypto, 'getRandomValues', () => {
    throw Error('synthetic RNG outage');
  });
  const error = { workspace: 'bank', category_code: 'error_report' } as const;
  const result = { workspace: 'bank', category_code: 'wrong_match' } as const;
  store.beginAttempt({ ...bankOperation, operation: 'read', phase: 'read' }).complete();
  assert.equal(store.buildReportForWorkspace(error).code, 'UNKNOWN');
  assert.equal(store.buildReportForWorkspace(result).format, 'xlsx');
  await store.runLogicalOperation(bankOperation, async () => true);
  assert.equal(store.getEvents().length, count);
  late.complete();
  assert.equal(store.getLatestForWorkspace('bank'), undefined);
  assert.equal(store.buildReportForWorkspace(result).format, 'unknown');
  assert.equal(store.buildReportForWorkspace({ ...error, subfamily: 'default' }).code, 'UNKNOWN');
  assert.equal(store.buildReportForWorkspace({ ...error, subfamily: 'bank-adjustment' }).code, 'WORKER_TIMEOUT');
});

void test('Explicit scopes isolate overlapping, nested and unrelated requests and freeze the first failure at the failing step', async () => {
  const store = createQciLifecycleStore();
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  const messages: string[][] = [];
  const client = createWorkerClient(
    () => makeMockPort((msg, port) => {
      messages.push(Object.keys(msg).sort());
      emitMsg(port, {
        channel: WORKER_CHANNEL,
        id: msg.id,
        action: msg.action,
        ok: false,
        error: 'SYNTHETIC_RAW_STACK',
        readiness: { code: 'FORMAT_INVALID', source: 'SYNTHETIC_PRIVATE' },
      });
    }),
    5000,
    store,
  );
  const original = store.runLogicalOperation(bankOperation, async (scope) => {
    await first.promise;
    const request = client.request('read', {
      name: 'SYNTHETIC_ORIGINAL.csv',
      buffer: new ArrayBuffer(500),
    }, undefined, undefined, scope);
    await assert.rejects(request, (error: unknown) => {
      assert.ok(error instanceof Error);
      // A scope retaining the Error until terminal settlement would change
      // the original classification when this same instance is retagged.
      tagQciError(error, 'WORKER_CRASH', 'worker_fault');
      return true;
    });
    await assert.rejects(
      client.request('read', {
        name: 'SYNTHETIC_LATER.xlsx',
        buffer: new ArrayBuffer(200_000),
      }, undefined, undefined, scope),
    );
    return 'recovered';
  });
  const replacement = store.runLogicalOperation(
    { ...bankOperation, subfamily: 'bank-adjustment' },
    async (scope) => {
      await second.promise;
      await store.runLogicalOperation(
        { ...bankOperation, workspace: 'ar' },
        async () => 'nested',
      );
      const signal = AbortSignal.abort();
      await assert.rejects(
        client.request('read', { name: 'SYNTHETIC.pdf' }, signal, undefined, scope),
      );
    },
  );
  // Neither operation may absorb a separate same-workspace request.
  await assert.rejects(
    client.request('bank-export', {}, AbortSignal.abort()),
  );
  first.resolve();
  assert.equal(await original, 'recovered');
  second.resolve();
  await replacement;
  const events = store.getEvents();
  assert.equal(events.length, 8);
  assert.equal(new Set(events.map((e) => e.attempt_nonce)).size, 4);
  assert.deepEqual(messages, Array(2).fill(['action', 'channel', 'id', 'payload']));
  assert.deepEqual(
    events.filter((event) => event.kind === 'terminal').map((e) =>
      [e.workspace, e.subfamily, e.operation, e.phase, e.code, e.format],
    ),
    [
      ['bank', 'default', 'export', 'export', 'REQUEST_CANCELLED', 'unknown'],
      ['bank', 'default', 'compare', 'read', 'FORMAT_INVALID', 'csv'],
      ['ar', 'default', 'compare', 'compare', 'NONE', 'unknown'],
      ['bank', 'bank-adjustment', 'compare', 'read', 'REQUEST_CANCELLED', 'pdf'],
    ],
  );
  assert.equal(events[4].size_bucket, '<=100KiB');
  assert.equal(JSON.stringify(events).includes('SYNTHETIC'), false);
  assert.equal('getActiveLogicalScope' in store, false);
});

void test('Stock PDF restore owns its CSV companion reads without absorbing other tasks', async () => {
  const store = createQciLifecycleStore();
  const restore = {
    workspace: 'stock',
    subfamily: 'stock-pdf',
    operation: 'restore',
    phase: 'restore',
  } as const;
  const buckets = (name: string) =>
    extractSafePayloadBuckets({ name, buffer: new ArrayBuffer(64) });
  const failure = tagQciError(new Error(), 'READ_FAILED', 'internal_fault');
  await assert.rejects(
    store.runLogicalOperation(restore, async (scope) => {
      const step = (action: string, name: string) =>
        scope(mapWorkerActionToQci(action), buckets(name), false);
      step('stock-pdf-restore', 'session.json')?.complete();
      step('stock-pdf-read', 'register.pdf')?.complete();
      step('stock-read', 'map.csv')?.complete();
      step('stock-read', 'policy.csv')?.fail(failure);
      throw failure;
    }),
    (error) => error === failure,
  );
  const events = store.getEvents();
  assert.equal(events.length, 2);
  assert.equal(events[0].attempt_nonce, events[1].attempt_nonce);
  const alert = store.buildReportForWorkspace({
    workspace: 'stock', category_code: 'error_report',
  });
  assert.deepEqual(
    [alert.subfamily, alert.operation, alert.phase, alert.format, alert.code],
    ['stock-pdf', 'restore', 'read', 'csv', 'READ_FAILED'],
  );

  store.clear();
  await store.runLogicalOperation(restore, async (scope) => {
    for (const action of ['stock-reconcile', 'asset-read']) {
      scope(mapWorkerActionToQci(action), buckets('other.csv'), false)?.complete();
    }
  });
  assert.deepEqual(store.getLogicalOperationCounts().byWorkspace, {
    stock: { started: 2, terminal: 2 },
    assets: { started: 1, terminal: 1 },
  });
});

void test('Independent family attribution resists reversed settlements, failed replacements, cancellation and clearing', () => {
  const store = createQciLifecycleStore();
  const fault = tagQciError(new Error(), 'WORKER_TIMEOUT', 'timeout');
  const other = { ...bankOperation, subfamily: 'bank-adjustment' } as const;
  const report = (subfamily: 'default' | 'bank-adjustment') =>
    store.buildReportForWorkspace({
      workspace: 'bank',
      subfamily,
      category_code: 'error_report',
    });
  const old = store.beginAttempt({ ...bankOperation, format: 'pdf' });
  store.beginAttempt(other).fail(fault);
  assert.equal(report('default').code, 'UNKNOWN');
  store.beginAttempt({ ...bankOperation, format: 'csv' }).complete();
  old.fail(fault);
  assert.equal(report('default').code, 'UNKNOWN');
  assert.equal(report('bank-adjustment').code, 'WORKER_TIMEOUT');
  const retry = store.beginAttempt(other);
  assert.equal(report('bank-adjustment').code, 'UNKNOWN');
  retry.fail(tagQciError(new Error(), 'REQUEST_CANCELLED', 'cancelled'));
  assert.equal(report('bank-adjustment').code, 'UNKNOWN');

  const olderResult = store.beginAttempt({ ...bankOperation, format: 'xlsx' });
  store.beginAttempt({
    ...bankOperation, operation: 'restore', phase: 'restore', format: 'json',
  }).complete();
  olderResult.complete();
  const result = store.buildReportForWorkspace({
    workspace: 'bank', category_code: 'wrong_match', subfamily: 'default',
  });
  assert.equal(result.operation, 'restore');
  assert.equal(result.format, 'json');
  assert.equal(store.getLatestForWorkspace('bank')?.operation, 'restore');
  assert.ok(Object.isFrozen(store.getLatestForWorkspace('bank')));

  store.beginAttempt({ ...other, format: 'pdf' }).fail(fault);
  const blocked = store.buildReportForWorkspace({
    workspace: 'bank',
    subfamily: 'bank-adjustment',
    category_code: 'balance_issue',
    status: 'blocked_by_contract',
    code: 'READ_FAILED',
  });
  assert.equal(blocked.operation, 'unknown');
  assert.equal(blocked.format, 'unknown');
  const pending = store.beginAttempt(bankOperation);
  store.clearWorkspace('bank');
  store.beginAttempt(other).complete();
  assert.equal(pending.fail(fault), false);
  assert.equal(report('default').code, 'UNKNOWN');
  const stale = store.beginAttempt(bankOperation);
  store.clear();
  assert.equal(stale.complete(), false);
  assert.deepEqual(store.getEvents(), []);
});

void test('Observers do not invoke getters or custom iterators, and a rejected replacement keeps its own family', async () => {
  let observed = 0;
  const poison = () => {
    observed++;
    throw Error('SYNTHETIC_PRIVATE');
  };
  const files = [{ name: 'SYNTHETIC.csv', buffer: new ArrayBuffer(64) }];
  Object.defineProperty(files, Symbol.iterator, { value: poison });
  const payload = Object.defineProperty({ files }, 'name', { get: poison });
  assert.deepEqual(extractSafePayloadBuckets(payload), {
    format: 'csv', size_bucket: '<=100KiB', row_bucket: 'unknown',
  });
  const err = Object.defineProperty(new Error(), 'readiness', { get: poison });
  assert.deepEqual(classifyQciError(err), { code: 'UNKNOWN', status: 'unknown' });
  assert.equal(observed, 0);
  const store = createQciLifecycleStore();
  const client = createWorkerClient(() => { throw err; }, undefined, store);
  await assert.rejects(
    client.request('read', {}, undefined, undefined, {
      workspace: 'bank', subfamily: 'bank-adjustment',
    }),
    (error) => error === err,
  );
  const alert = store.buildReportForWorkspace({
    workspace: 'bank', category_code: 'error_report', subfamily: 'bank-adjustment',
  });
  assert.equal(alert.code, 'WORKER_CRASH');
  assert.equal(alert.subfamily, 'bank-adjustment');
  store.beginAttempt({ ...bankOperation, workspace: 'stock' }).complete();
  recordQciPreReadRejection({
    workspace: 'stock', subfamily: 'stock-pdf',
    file: { name: 'SYNTHETIC.pdf', size: 2000 }, maxBytes: 1024, store,
  });
  const replacement = store.buildReportForWorkspace({
    workspace: 'stock', category_code: 'error_report',
  });
  assert.equal(replacement.subfamily, 'stock-pdf');
  assert.equal(replacement.code, 'INPUT_FILE_LIMIT');
  assert.equal(observed, 0);
});

void test('report v1 compatibility is explicit, immutable and lossless, never a semver range', () => {
  assert.ok(Object.isFrozen(QCI_REPORT_RELEASES_V1));
  assert.equal(QCI_REPORT_RELEASES_V1[0].app, APP_VERSION, 'the running version heads the list');
  const order = QCI_REPORT_RELEASES_V1.map((r) => r.app);
  assert.deepEqual(
    order,
    [...order].sort((a, b) => b.localeCompare(a, 'en', { numeric: true })),
    'releases are listed newest first',
  );
  assert.ok(QCI_REPORT_RELEASES_V1.some(r => r.app === APP_VERSION && r.engine === ENGINE_VERSION));
  assert.ok(QCI_REPORT_RELEASES_V1.some(r => r.app === '0.4.61' && r.engine === '0.3.26-experimental'));
  for (const release of QCI_REPORT_RELEASES_V1) {
    assert.ok(Object.isFrozen(release));
    for (const engine of [release.engine, 'unknown']) {
      const input = validReport({ app_version: release.app, engine_version: engine });
      const parsed = parseAndValidateQciReportJson(JSON.stringify(input));
      assert.ok(parsed.ok);
      assert.deepEqual(JSON.parse(serializeQciDiagnosticReport(parsed.value)), input);
      for (const extra of [
        { app_version: '0.4.061' }, { app_version: '0.4.61 ' }, { app_version: '0.4.60' },
        { app_version: '0.4.62+local' }, { engine_version: '0.3.26' },
        { engine_version: '0.3.25-experimental' }, { engine_version: null },
        { engine_version: [engine] }, { v: 2 }, { contract_version: 'qci-v2' },
        { duration_bucket: 1000 }, { status: 'unknown', code: 'NONE' }, { extra: 'canary' },
      ]) {
        assert.equal(parseAndValidateQciReportJson(JSON.stringify({ ...input, ...extra })).ok, false);
      }
    }
  }
});
