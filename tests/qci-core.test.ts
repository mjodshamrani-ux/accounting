import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  APP_VERSION,
} from '../lib/brand.ts';
import { ENGINE_VERSION } from '../lib/reconciliation/types.ts';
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
              original: new ArrayBuffer(1),
              sha256: 'a'.repeat(64),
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

  const p1 = firstClient.request('read', { name: 'CANARY_FILE.csv', buffer: new ArrayBuffer(500) });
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

  // 4. Empty (0-byte) valid-format file records INPUT_FILE_LIMIT (not UNSUPPORTED_FORMAT)
  store.clear();
  recordQciPreReadRejection({
    workspace: 'allocation',
    file: { name: 'empty.csv', size: 0 },
    maxBytes: 8 * 1024 * 1024,
    store,
  });
  assert.equal(store.getEvents().at(-1)!.code, 'INPUT_FILE_LIMIT');
  assert.equal(store.getEvents().at(-1)!.format, 'csv');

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
