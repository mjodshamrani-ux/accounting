import { ENGINE_VERSION } from '../reconciliation/types.ts';
import { classifyQciError } from './errors.ts';
import {
  bucketBytes,
  bucketDurationMs,
  bucketRows,
  buildQciDiagnosticReport,
  classifyFormatFromFilename,
  validateQciAttemptEvent,
  QCI_CONTRACT_VERSION,
  QCI_SCHEMA_VERSION,
  type QciDiagnosticReport,
  type QciDurationBucket,
  type QciEngineVersion,
  type QciErrorCode,
  type QciExampleState,
  type QciFormat,
  type QciOperation,
  type QciPhase,
  type QciReportCategory,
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
    Partial<Record<QciWorkspace, Readonly<{ started: number; terminal: number }>>>
  >;
}>;

type SequencedEvent = Readonly<{
  seq: number;
  event: QciTechnicalAttemptEvent;
}>;

type WorkspaceAttributionState = {
  latestEvent?: QciTechnicalAttemptEvent;
  latestTerminal?: SequencedEvent;
  latestError?: SequencedEvent;
  latestResult?: SequencedEvent;
};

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
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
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
  let activeWorkspace: QciWorkspace = 'supplier';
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
    for (const listener of listeners) {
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
      state = {};
      attributionByWorkspace.set(workspace, state);
    }
    return state;
  };

  const pushEvent = (candidate: unknown): QciTechnicalAttemptEvent | null => {
    const validated = validateQciAttemptEvent(candidate);
    if (!validated.ok) return null;
    const ev = validated.value;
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
    wsState.latestEvent = ev;

    if (ev.kind === 'started') {
      startedCount += 1;
      wsCount.started += 1;
    } else {
      terminalCount += 1;
      wsCount.terminal += 1;
      statusCounts[ev.status] += 1;
      const seq = ++sequence;
      const entry: SequencedEvent = { seq, event: ev };
      wsState.latestTerminal = entry;
      if (ev.status === 'completed') {
        wsState.latestResult = entry;
      } else if (ev.status !== 'cancelled') {
        // Record genuine failures/refusals separately from cancellations and
        // completed results so an active result is not overwritten by a failed
        // replacement upload, and a cancellation never masquerades as a fault.
        wsState.latestError = entry;
      }
    }
    workspaceCounts.set(ev.workspace, wsCount);
    notify();
    return ev;
  };

  function beginAttempt(input: QciAttemptStartInput): QciAttemptHandle {
    const nonce = generateNonceHex();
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

    pushEvent({
      ...base,
      kind: 'started',
      status: 'unknown',
      code: 'NONE',
      duration_bucket: 'unknown',
    });

    let settled = false;
    const settle = (
      status: QciStatus,
      code: QciErrorCode,
      override?: QciAttemptTerminalOverride,
    ): boolean => {
      if (settled) {
        deduplicatedCount += 1;
        return false;
      }
      settled = true;
      const elapsed: QciDurationBucket = bucketDurationMs(
        Math.max(0, nowMs() - startedAt),
      );
      pushEvent({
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
      });
      return true;
    };

    return {
      nonce,
      complete(override) {
        return settle('completed', 'NONE', override);
      },
      fail(error, override) {
        const classified = classifyQciError(error);
        return settle(classified.status, classified.code, override);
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
    return attributionByWorkspace.get(workspace)?.latestEvent;
  }

  function buildReportForWorkspace(input: {
    workspace: QciWorkspace;
    category_code: QciReportCategory;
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
    const wsState = attributionByWorkspace.get(input.workspace);

    // Separate error and result attribution strictly:
    // - Error context uses the latest workspace error ONLY when no newer
    //   completed attempt superseded it (prevents stale resolved timeouts or
    //   prior completed runs from leaking into a fresh local error).
    // - Result context uses the latest completed workspace attempt so a later
    //   cancelled action or rejected replacement upload never overwrites the
    //   visible result's attribution.
    let latestRelevant: QciTechnicalAttemptEvent | undefined;
    if (context === 'error') {
      if (
        wsState?.latestError &&
        (!wsState.latestResult ||
          wsState.latestError.seq > wsState.latestResult.seq)
      ) {
        latestRelevant = wsState.latestError.event;
      }
    } else if (wsState?.latestResult) {
      latestRelevant = wsState.latestResult.event;
    } else if (
      input.status === 'blocked_by_contract' &&
      wsState?.latestError
    ) {
      latestRelevant = wsState.latestError.event;
    }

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
      operation: input.operation ?? latestRelevant?.operation ?? 'unknown',
      phase: input.phase ?? latestRelevant?.phase ?? 'unknown',
      subfamily: input.subfamily ?? latestRelevant?.subfamily ?? 'unknown',
      status: derivedStatus,
      code: derivedCode,
      engine_version:
        input.engine_version ?? latestRelevant?.engine_version ?? ENGINE_VERSION,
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
          : (input.example_state ??
            latestRelevant?.example_state ??
            'unknown'),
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

  return {
    beginAttempt,
    recordImmediateFailure,
    getLatestForWorkspace,
    buildReportForWorkspace,
    getLogicalOperationCounts,
    clearWorkspace,
    setActiveWorkspace: (workspace: QciWorkspace) => {
      activeWorkspace = workspace;
    },
    getActiveWorkspace: (): QciWorkspace => activeWorkspace,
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
      activeWorkspace = 'supplier';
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
 * (`source-error`, `held`, `blocked`, etc.) so a contract hold is never
 * misreported as clean completion or accounting approval.
 */
export function classifyQciVisibleResult(
  resultStatus?: string,
): Readonly<{ status: QciStatus; code: QciErrorCode }> {
  if (resultStatus === 'source-error') {
    return { status: 'blocked_by_contract', code: 'READ_FAILED' };
  }
  if (
    resultStatus === 'held' ||
    resultStatus === 'blocked' ||
    resultStatus === 'unverified' ||
    resultStatus === 'invalid' ||
    resultStatus === 'incomplete'
  ) {
    return { status: 'unknown', code: 'UNKNOWN' };
  }
  return { status: 'completed', code: 'NONE' };
}
