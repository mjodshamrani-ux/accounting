import { liveLease, type Lease } from './live.ts';
import { ENGINE_VERSION } from '../reconciliation/types.ts';
import { classifyQciError, type QciClassifiedError } from './errors.ts';
import type { QciActionMeta, QciPayloadBuckets } from './action-map.ts';
import {
  bucketBytes,
  bucketDurationMs,
  bucketRows,
  buildQciDiagnosticReport,
  classifyFormatFromFilename,
  validateQciAttemptEvent,
  QCI_CONTRACT_VERSION,
  QCI_SCHEMA_VERSION,
  QCI_STATUS_CODES,
  type QciDiagnosticReport,
  type QciDurationBucket,
  type QciEngineVersion,
  type QciErrorCode,
  type QciExampleState,
  type QciFormat,
  type QciOperation,
  type QciPhase,
  type QciReportCategory,
  type QciResultKind,
  type QciRowBucket,
  type QciSizeBucket,
  type QciStatus,
  type QciSubfamily,
  type QciTechnicalAttemptEvent,
  type QciWorkspace,
} from './schema.ts';
import { APP_VERSION } from '../brand.ts';

const MAX_IN_MEMORY_EVENTS = 20;
const MAX_DEDUP_KEYS = 200;

export type QciLogicalOperationCounts = Readonly<{
  started: number;
  terminal: number;
  deduplicated: number;
  byStatus: Readonly<Record<QciStatus, number>>;
  byWorkspace: Readonly<
    Partial<
      Record<QciWorkspace, Readonly<{ started: number; terminal: number }>>
    >
  >;
}>;

type SequencedEvent = Readonly<{
  seq: number;
  // No event means observation failed. Keep the sequence barrier so an
  // earlier operation settling late cannot supply this attempt's metadata.
  event?: QciTechnicalAttemptEvent;
}>;

type FamilyAttribution = {
  latest: SequencedEvent;
  result?: SequencedEvent;
};

type WorkspaceAttributionState = {
  latest?: SequencedEvent;
  families: Map<QciSubfamily, FamilyAttribution>;
};

// Only the callback receiving this capability may attach a worker step. It
// never crosses postMessage and exposes no state, payload, or error object.
export type QciLogicalScope = (
  meta: QciActionMeta,
  buckets: QciPayloadBuckets,
  genericRead: boolean,
) => QciAttemptHandle | null;

export type QciWorkerContext =
  | QciLogicalScope
  | Readonly<{ workspace: QciWorkspace; subfamily?: QciSubfamily }>;

const AUTHORITATIVE_COMPLETED_RESULT_STATUSES = new Set<string>([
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
]);

function createEmptyStatusCounts(): Record<QciStatus, number> {
  return {
    completed: 0,
    blocked_by_contract: 0,
    invalid_input: 0,
    cancelled: 0,
    timeout: 0,
    worker_fault: 0,
    validation_failed: 0,
    internal_fault: 0,
    unknown: 0,
  };
}

export type QciAttemptStartInput = {
  workspace: QciWorkspace;
  operation: QciOperation;
  phase: QciPhase;
  subfamily?: QciSubfamily;
  engine_version?: QciEngineVersion;
  format?: QciFormat;
  size_bucket?: QciSizeBucket;
  row_bucket?: QciRowBucket;
  example_state?: QciExampleState;
};

export type QciAttemptTerminalOverride = {
  status?: QciStatus;
  code?: QciErrorCode;
  phase?: QciPhase;
  format?: QciFormat;
  size_bucket?: QciSizeBucket;
  row_bucket?: QciRowBucket;
  example_state?: QciExampleState;
};

export type QciAttemptHandle = {
  readonly nonce: string;
  complete: (override?: QciAttemptTerminalOverride) => boolean;
  fail: (error: unknown, override?: QciAttemptTerminalOverride) => boolean;
};

function generateNonceHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function nowMs(): number {
  try {
    return performance.now();
  } catch {
    return NaN; // No usable duration. Never mix monotonic and wall clocks.
  }
}

const inactiveAttempt: QciAttemptHandle = Object.freeze({
  nonce: '',
  complete: () => false,
  fail: () => false,
});

function emitLive(lease: Lease, event: QciTechnicalAttemptEvent) {
  try {
    lease.listener?.(event);
  } catch {
    // Never propagate observer faults into the accounting operation.
  }
}

export function createQciLifecycleStore() {
  const events: QciTechnicalAttemptEvent[] = [];
  const attributionByWorkspace = new Map<
    QciWorkspace,
    WorkspaceAttributionState
  >();
  const seenKeysQueue: string[] = [];
  const seenKeysSet = new Set<string>();
  const listeners = new Set<() => void>();
  let sequence = 0;
  let startedCount = 0;
  let terminalCount = 0;
  let deduplicatedCount = 0;
  let statusCounts = createEmptyStatusCounts();
  const workspaceCounts = new Map<
    QciWorkspace,
    { started: number; terminal: number }
  >();

  const notify = () => {
    const snapshot = [...listeners];
    for (const listener of snapshot) {
      try {
        listener();
      } catch {
        // Read-only instrumentation never propagates observer exceptions.
      }
    }
  };

  const getOrCreateWorkspaceState = (
    workspace: QciWorkspace,
  ): WorkspaceAttributionState => {
    let state = attributionByWorkspace.get(workspace);
    if (!state) {
      state = { families: new Map() };
      attributionByWorkspace.set(workspace, state);
    }
    return state;
  };

  const pushEvent = (
    candidate: unknown,
    seq: number,
  ): QciTechnicalAttemptEvent | null => {
    const validated = validateQciAttemptEvent(candidate);
    if (!validated.ok) return null;
    const ev = Object.freeze(validated.value);
    const dedupKey = `${ev.attempt_nonce}:${ev.kind}`;
    if (seenKeysSet.has(dedupKey)) {
      deduplicatedCount += 1;
      return null;
    }
    seenKeysSet.add(dedupKey);
    seenKeysQueue.push(dedupKey);
    if (seenKeysQueue.length > MAX_DEDUP_KEYS) {
      const evicted = seenKeysQueue.shift();
      if (evicted !== undefined) seenKeysSet.delete(evicted);
    }

    events.push(ev);
    if (events.length > MAX_IN_MEMORY_EVENTS) {
      events.splice(0, events.length - MAX_IN_MEMORY_EVENTS);
    }

    const wsCount = workspaceCounts.get(ev.workspace) ?? {
      started: 0,
      terminal: 0,
    };
    const wsState = getOrCreateWorkspaceState(ev.workspace);
    // Submission order, not completion order. A late failure from an older
    // attempt must never resurface after a newer retry, even within a family.
    const entry = { seq, event: ev };
    if (!wsState.latest || seq >= wsState.latest.seq) wsState.latest = entry;
    const family = wsState.families.get(ev.subfamily) ?? { latest: entry };
    if (seq >= family.latest.seq) family.latest = entry;
    if (ev.kind === 'started') {
      startedCount += 1;
      wsCount.started += 1;
    } else {
      terminalCount += 1;
      wsCount.terminal += 1;
      statusCounts[ev.status] += 1;
      if (
        ev.status === 'completed' &&
        (ev.operation === 'compare' || ev.operation === 'restore') &&
        (!family.result || seq > family.result.seq)
      ) {
        family.result = entry;
      }
    }
    wsState.families.set(ev.subfamily, family);
    workspaceCounts.set(ev.workspace, wsCount);
    return ev;
  };

  function beginAttempt(input: QciAttemptStartInput): QciAttemptHandle {
    try {
      return start(input) ?? inactiveAttempt;
    } catch {
      // In particular, a browser without usable crypto still runs the task.
      return inactiveAttempt;
    }
  }

  function start(input: QciAttemptStartInput):
    | (QciAttemptHandle & {
        workspace: QciWorkspace;
        subfamily: QciSubfamily;
        operation: QciOperation;
      })
    | null {
    // Snapshot before calling the clock, randomness or other listeners. A
    // terminal never acquires a replacement lease. Startup failures can be
    // observed after an earlier lazy import and have no provable start here.
    const lease = liveLease;
    let nonce: string | undefined;
    try {
      nonce = generateNonceHex();
    } catch {
      // No substitute identifier. Invalidate stale attribution below.
    }
    const startedAt = nowMs();
    const base = {
      v: QCI_SCHEMA_VERSION,
      purpose: 'technical' as const,
      app_version: APP_VERSION,
      engine_version: input.engine_version ?? ENGINE_VERSION,
      contract_version: QCI_CONTRACT_VERSION,
      workspace: input.workspace,
      operation: input.operation,
      phase: input.phase,
      subfamily: input.subfamily ?? 'default',
      attempt_nonce: nonce,
      format: input.format ?? 'unknown',
      size_bucket: input.size_bucket ?? 'unknown',
      row_bucket: input.row_bucket ?? 'unknown',
      example_state: input.example_state ?? 'unknown',
    };

    const seq = ++sequence;
    const initial = nonce && pushEvent(
      {
        ...base,
        kind: 'started',
        status: 'unknown',
        code: 'NONE',
        duration_bucket: 'unknown',
      },
      seq,
    );
    if (!initial) {
      const state = attributionByWorkspace.get(base.workspace);
      if (state) {
        const gap = { seq };
        state.latest = gap;
        const family = state.families.get(base.subfamily);
        if (family) {
          family.latest = gap;
          if (base.operation === 'compare' || base.operation === 'restore')
            family.result = gap;
        }
        notify();
      }
      return null;
    }
    const owner = attributionByWorkspace.get(initial.workspace);
    if (lease && initial.operation !== 'startup') emitLive(lease, initial);
    notify();

    let settled = false;
    const settle = (
      status: QciStatus,
      code: QciErrorCode,
      override?: QciAttemptTerminalOverride,
    ): boolean => {
      // Clearing a workspace invalidates any handles that might settle later.
      if (!owner || attributionByWorkspace.get(initial.workspace) !== owner)
        return false;
      if (settled) {
        deduplicatedCount += 1;
        return false;
      }
      settled = true;
      const elapsed: QciDurationBucket = bucketDurationMs(
        Math.max(0, nowMs() - startedAt),
      );
      const terminal = pushEvent(
        {
          ...base,
          phase: override?.phase ?? base.phase,
          format: override?.format ?? base.format,
          size_bucket: override?.size_bucket ?? base.size_bucket,
          row_bucket: override?.row_bucket ?? base.row_bucket,
          example_state: override?.example_state ?? base.example_state,
          kind: 'terminal',
          status: override?.status ?? status,
          code: override?.code ?? code,
          duration_bucket: elapsed,
        },
        seq,
      );
      if (terminal) {
        if (lease && initial.operation !== 'startup') emitLive(lease, terminal);
        notify();
      }
      return terminal !== null;
    };

    return {
      nonce: initial.attempt_nonce,
      workspace: initial.workspace,
      subfamily: initial.subfamily,
      operation: initial.operation,
      complete(override) {
        try {
          return settle('completed', 'NONE', override);
        } catch {
          return false;
        }
      },
      fail(error, override) {
        try {
          const classified = classifyQciError(error);
          return settle(classified.status, classified.code, override);
        } catch {
          return false;
        }
      },
    };
  }

  /** Records an immediate single-shot local refusal or load failure (e.g. file limit, empty file, unsupported format, lazy load fail). */
  function recordImmediateFailure(input: {
    workspace: QciWorkspace;
    operation: QciOperation;
    phase: QciPhase;
    subfamily?: QciSubfamily;
    status: QciStatus;
    code: QciErrorCode;
    engine_version?: QciEngineVersion;
    filename?: string;
    sizeBytes?: number;
    rowCount?: number;
    example_state?: QciExampleState;
  }): boolean {
    try {
      const handle = beginAttempt({
        workspace: input.workspace,
        operation: input.operation,
        phase: input.phase,
        subfamily: input.subfamily ?? 'default',
        engine_version: input.engine_version ?? ENGINE_VERSION,
        format: input.filename
          ? classifyFormatFromFilename(input.filename)
          : 'unknown',
        size_bucket:
          typeof input.sizeBytes === 'number'
            ? bucketBytes(input.sizeBytes)
            : 'unknown',
        row_bucket:
          typeof input.rowCount === 'number'
            ? bucketRows(input.rowCount)
            : 'unknown',
        example_state: input.example_state ?? 'unknown',
      });
      return handle.fail(null, { status: input.status, code: input.code });
    } catch {
      return false;
    }
  }

  function getLatestForWorkspace(
    workspace: QciWorkspace,
  ): QciTechnicalAttemptEvent | undefined {
    return attributionByWorkspace.get(workspace)?.latest?.event;
  }

  function buildReportForWorkspace(input: {
    workspace: QciWorkspace;
    category_code: QciReportCategory;
    result_kind?: QciResultKind;
    reportContext?: 'error' | 'result';
    operation?: QciOperation;
    phase?: QciPhase;
    subfamily?: QciSubfamily;
    status?: QciStatus;
    code?: QciErrorCode;
    engine_version?: QciEngineVersion;
    example_state?: QciExampleState;
    format?: QciFormat;
    size_bucket?: QciSizeBucket;
    row_bucket?: QciRowBucket;
    duration_bucket?: QciDurationBucket;
  }): QciDiagnosticReport {
    const context: 'error' | 'result' =
      input.reportContext ??
      (input.category_code === 'error_report' ? 'error' : 'result');
    const workspace = attributionByWorkspace.get(input.workspace);
    const family = workspace?.families.get(input.subfamily ?? 'default');
    // An unscoped workspace alert (e.g. a failed stock PDF replacement)
    // describes the attempted source, even when the old result is still visible.
    const latest = input.subfamily
      ? family?.latest.event
      : workspace?.latest?.event;
    // A blocked visible result still belongs to compare/restore, never to a
    // subsequent failed upload. A new attempt invalidates a previous error.
    const latestRelevant =
      context === 'result'
        ? family?.result?.event
        : latest?.kind === 'terminal' &&
            latest.status !== 'completed' &&
            latest.status !== 'cancelled' &&
            (!input.operation || input.operation === latest.operation) &&
            (!input.code || input.code === latest.code)
          ? latest
          : undefined;

    const derivedStatus: QciStatus =
      input.status ??
      (latestRelevant && latestRelevant.kind === 'terminal'
        ? latestRelevant.status
        : 'unknown');
    const derivedCode: QciErrorCode =
      input.code ??
      (latestRelevant && latestRelevant.kind === 'terminal'
        ? latestRelevant.code
        : derivedStatus === 'completed'
          ? 'NONE'
          : 'UNKNOWN');
    return buildQciDiagnosticReport({
      workspace: input.workspace,
      category_code: input.category_code,
      result_kind: input.result_kind,
      operation: input.operation ?? latestRelevant?.operation ?? 'unknown',
      phase: input.phase ?? latestRelevant?.phase ?? 'unknown',
      subfamily: input.subfamily ?? latestRelevant?.subfamily ?? 'unknown',
      status: derivedStatus,
      code: derivedCode,
      engine_version:
        input.engine_version ??
        latestRelevant?.engine_version ??
        ENGINE_VERSION,
      format: input.format ?? latestRelevant?.format ?? 'unknown',
      size_bucket:
        input.size_bucket ?? latestRelevant?.size_bucket ?? 'unknown',
      row_bucket: input.row_bucket ?? latestRelevant?.row_bucket ?? 'unknown',
      duration_bucket:
        input.duration_bucket ?? latestRelevant?.duration_bucket ?? 'unknown',
      example_state:
        context === 'error' &&
        latestRelevant?.kind === 'terminal' &&
        latestRelevant.example_state !== 'unknown'
          ? latestRelevant.example_state
          : (input.example_state ?? latestRelevant?.example_state ?? 'unknown'),
    });
  }

  function getLogicalOperationCounts(): QciLogicalOperationCounts {
    const byWorkspace: Partial<
      Record<QciWorkspace, Readonly<{ started: number; terminal: number }>>
    > = {};
    for (const [ws, counts] of workspaceCounts.entries()) {
      byWorkspace[ws] = { started: counts.started, terminal: counts.terminal };
    }
    return {
      started: startedCount,
      terminal: terminalCount,
      deduplicated: deduplicatedCount,
      byStatus: { ...statusCounts },
      byWorkspace,
    };
  }

  function clearWorkspace(workspace: QciWorkspace): void {
    attributionByWorkspace.delete(workspace);
    notify();
  }

  function openScope(input: QciAttemptStartInput) {
    const handle = start(input);
    if (!handle) return null;
    const { workspace, subfamily, operation } = handle;
    let closed = false;
    let failure: (QciClassifiedError & { phase: QciPhase }) | undefined;
    const observed: QciAttemptTerminalOverride = {};
    const scope: QciLogicalScope = (meta, buckets, genericRead) => {
      if (closed) return null;
      // Restoring a PDF register also replays its CSV companions through
      // stock-read. They belong to this restore, never to a separate upload.
      const companionRead =
        workspace === 'stock' && subfamily === 'stock-pdf' &&
        operation === 'restore' && meta.workspace === workspace &&
        meta.subfamily === 'default' && meta.operation === 'read';
      if (
        !genericRead && !companionRead &&
        (meta.workspace !== workspace || meta.subfamily !== subfamily)
      ) {
        return beginAttempt({ ...meta, ...buckets });
      }
      const observe = () => {
        if (buckets.format !== 'unknown') observed.format = buckets.format;
        if (buckets.size_bucket !== 'unknown')
          observed.size_bucket = buckets.size_bucket;
        if (buckets.row_bucket !== 'unknown')
          observed.row_bucket = buckets.row_bucket;
      };
      return {
        nonce: handle.nonce,
        complete() {
          if (!closed && !failure) observe();
          return false;
        },
        fail(error, override) {
          if (!closed && !failure) {
            observe();
            // Snapshot closed tokens now. Never retain an Error, its cause,
            // diagnosis, stack or a reference to a mutable override object.
            const { code, status } = override ?? {};
            const classified =
              typeof code === 'string' &&
              typeof status === 'string' &&
              Object.hasOwn(QCI_STATUS_CODES, status) &&
              QCI_STATUS_CODES[status].has(code)
                ? { code, status }
                : classifyQciError(error);
            failure = { ...classified, phase: meta.phase };
          }
          return false;
        },
      };
    };
    return {
      scope,
      finish(ok: boolean, error?: unknown) {
        closed = true;
        if (failure) handle.fail(null, { ...observed, ...failure });
        else if (ok) handle.complete(observed);
        else handle.fail(error, observed);
      },
    };
  }

  async function runLogicalOperation<T>(
    input: QciAttemptStartInput,
    fn: (scope: QciLogicalScope) => Promise<T>,
  ): Promise<T> {
    let operation: ReturnType<typeof openScope> = null;
    try {
      operation = openScope(input);
    } catch {
      // The callback always runs exactly once, even if setup failed.
    }
    const finish = (ok: boolean, error?: unknown) => {
      try {
        operation?.finish(ok, error);
      } catch {
        // Never replace a business result or rejection with an observer fault.
      }
    };
    try {
      const value = await fn(operation?.scope ?? (() => null));
      finish(true);
      return value;
    } catch (error) {
      finish(false, error);
      throw error;
    }
  }

  return {
    beginAttempt,
    runLogicalOperation,
    recordImmediateFailure,
    getLatestForWorkspace,
    buildReportForWorkspace,
    getLogicalOperationCounts,
    clearWorkspace,
    getEvents: (): readonly QciTechnicalAttemptEvent[] => [...events],
    clear: () => {
      events.length = 0;
      attributionByWorkspace.clear();
      seenKeysQueue.length = 0;
      seenKeysSet.clear();
      workspaceCounts.clear();
      sequence = 0;
      startedCount = 0;
      terminalCount = 0;
      deduplicatedCount = 0;
      statusCounts = createEmptyStatusCounts();
      notify();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type QciLifecycleStore = ReturnType<typeof createQciLifecycleStore>;

// Strictly in-memory singleton: never writes to localStorage, IndexedDB,
// cookies, or network.
export const qciLifecycle: QciLifecycleStore = createQciLifecycleStore();

/**
 * Records a pre-worker file-size, empty-file, or format refusal strictly from
 * file size and extension token (never retaining filename or file content).
 */
export function recordQciPreReadRejection(input: {
  workspace: QciWorkspace;
  subfamily?: QciSubfamily;
  file: { name: string; size: number };
  maxBytes: number;
  store?: QciLifecycleStore;
}): void {
  try {
    const target = input.store ?? qciLifecycle;
    const code: QciErrorCode =
      input.file.size > input.maxBytes
        ? 'INPUT_FILE_LIMIT'
        : input.file.size <= 0
          ? 'EMPTY_FILE'
          : 'UNSUPPORTED_FORMAT';
    target.recordImmediateFailure({
      workspace: input.workspace,
      operation: 'read',
      phase: 'read',
      subfamily: input.subfamily ?? 'default',
      status: 'invalid_input',
      code,
      filename: input.file.name,
      sizeBytes: input.file.size,
      example_state: 'real',
    });
  } catch {
    // Fail silent toward accounting upload handlers.
  }
}

/**
 * Separates transport completion (`ok: true`) from visible accounting holds
 * and requires an explicit authoritative completion status; unrecognized or
 * unverified statuses preserve `unknown` rather than claiming `completed`.
 */
export function classifyQciVisibleResult(
  resultStatus?: string,
): Readonly<{ status: QciStatus; code: QciErrorCode }> {
  if (resultStatus === 'source-error') {
    return { status: 'blocked_by_contract', code: 'READ_FAILED' };
  }
  if (
    typeof resultStatus === 'string' &&
    AUTHORITATIVE_COMPLETED_RESULT_STATUSES.has(resultStatus)
  ) {
    return { status: 'completed', code: 'NONE' };
  }
  return { status: 'unknown', code: 'UNKNOWN' };
}
