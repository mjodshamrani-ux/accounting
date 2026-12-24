import { createWorkerClient } from './worker-client.ts';
import { workspaceOpened, workspaceUsed } from './late-parts.ts';
import type { ProcessingProgress } from './processing-progress.ts';
import {
  qciLifecycle,
  tagQciError,
  type QciAttemptStartInput,
  type QciWorkerContext,
} from '../qci/index.ts';

// The engine's text is its own file (worker-engine.ts, UX-9). Its request
// starts as soon as this module runs, before the first page is drawn, and
// readiness still waits for it: prepareWorker resolves only once the worker
// has answered, and the page opens no file and no type before that (UX-3).
// A failed load is tried again by the next prepareWorker or request.
let Engine: (new () => Worker) | null = null;
let loading: Promise<void> | null = null;
function loadEngine() {
  loading ??= Promise.all([
    import('./worker-engine.ts'),
    // No file is read and no result shown without these two proofs, so the
    // engine is not ready before them either.
    import('./verification/originals.ts'),
    import('./verification/supplier.ts'),
  ]).then(
    ([module]) => {
      Engine = module.default;
    },
    (error: unknown) => {
      loading = null;
      tagQciError(error, 'ENGINE_LOAD_FAILED', 'internal_fault');
      qciLifecycle.recordImmediateFailure({
        workspace: 'app',
        operation: 'startup',
        phase: 'load',
        subfamily: 'default',
        status: 'internal_fault',
        code: 'ENGINE_LOAD_FAILED',
        engine_version: 'unknown',
      });
      throw error;
    },
  );
  return loading;
}
void loadEngine().catch(() => undefined);
const client = createWorkerClient(() => new Engine!(), undefined, qciLifecycle);
/** A request before the engine has loaded waits for it; once loaded, a request
 *  reaches the client in the same turn, so its payload is captured as before. */
export function workerTaskFor(context?: QciWorkerContext) {
  return function workerTask<T>(
    action: string,
    payload: unknown,
    signal?: AbortSignal,
    onProgress?: (progress: ProcessingProgress) => void,
  ): Promise<T> {
    workspaceUsed();
    const send = () =>
      client.request<T>(action, payload, signal, onProgress, context);
    return Engine ? send() : loadEngine().then(send);
  };
}

export const workerTask = workerTaskFor();

/** The bound task is private to a single callback, including across awaits. */
export function runWorkerOperation<T>(
  input: QciAttemptStartInput,
  run: (task: typeof workerTask) => Promise<T>,
): Promise<T> {
  return qciLifecycle.runLogicalOperation(input, (scope) =>
    run(workerTaskFor(scope)),
  );
}

export const prepareWorker = () =>
  loadEngine()
    .then(() => client.prepare())
    .then((ready) => {
      workspaceOpened('supplier');
      return ready;
    });

// Read-only. The isolated preview must not grant observation while an earlier
// worker request could still be awaiting the initial engine import.
export function hasLoadedEngine(): boolean {
  return Engine !== null;
}
