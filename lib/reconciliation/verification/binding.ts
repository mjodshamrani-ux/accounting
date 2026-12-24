// The submitted snapshot is the authority. A matching hash on a returned
// original cannot authenticate the worker's parsed rows or restored choices.
// Reuse each native reader and its independent assertion gate. In particular
// the session decoder re-proves direction, resets approval and validates the
// overlap archive before the comparison. The page owns the authoritative source state.
import { readCaptured } from './originals.ts';
import { check, guard } from './gate.ts';
import { readFile } from '../io.ts';
import { readPayrollFile } from '../payroll-io.ts';
import { readIntercompanyFile } from '../intercompany-source.ts';
import { assertFinancialNative } from '../tb-financial-native.ts';
import { assertIntercompanyNative } from '../intercompany-native.ts';
import { verifyPosition } from './ledger.ts';
import { verifyIntercompany } from './reciprocal.ts';
import { verifyPayroll } from './payroll.ts';
import { currencyPrecision } from '../currency-precision.ts';
import type { SourceFile } from '../types.ts';

// For these actions protocol.ts already reconstructs the complete
// result. Bind that check to locally read originals, not a worker cache.
// Only the native evidence and independent assertion proof are needed here.
async function fromOriginals<
  S extends { files: SourceFile[]; scope: { currency: string } },
  R,
>(
  request: unknown,
  value: unknown,
  count: number,
  read: (name: string, b: ArrayBuffer) => Promise<SourceFile>,
  proof: (s: S, r: R) => R,
  native?: (f: SourceFile, i: number, decimals: number) => Promise<void>,
) {
  const input = request as S;
  const response = value as { state: S; result: R };
  guard(input, () => check(input.files.length === count));
  const decimals = currencyPrecision(input.scope.currency);
  if (decimals === undefined) throw new Error('QCI3_FAILED');
  const files = await readCaptured(input.files, async (f, i) => {
    guard(f, () =>
      check(
        f.kind === undefined &&
          f.original instanceof ArrayBuffer &&
          f.name.length <= 255 &&
          /\.(csv|xlsx)$/i.test(f.name),
      ),
    );
    const file = await read(f.name, f.original!);
    guard(file, () => check(file.sha256 === f.sha256));
    if (native) await native(file, i, decimals);
    return file;
  });
  const state = { ...input, files };
  guard(state, () => bind(state, response.state));
  return { state, result: proof(state, response.result) };
}

async function fromSubmission(action: string, request: unknown) {
  const saved = (request as { buffer: ArrayBuffer }).buffer;
  function replay<T, R>(fn: (input: T) => Promise<R>) {
    return fn(request as T);
  }
  switch (action) {
    case 'restore-session':
      return (await import('../session.ts')).restoreSession(saved);
    case 'clearing-restore':
      return (await import('../clearing-io.ts')).restoreClearing(saved);
    case 'clearing-reconcile':
      return replay((await import('../clearing-io.ts')).replayClearing);
    case 'allocation-restore':
      return (await import('../allocation-io.ts')).restoreAllocation(saved);
    case 'allocation-reconcile':
      return replay((await import('../allocation-io.ts')).replayAllocation);
    case 'tb-financial-restore':
      return (await import('../tb-financial-io.ts')).restoreFinancialPosition(
        saved,
      );
    case 'intercompany-restore':
      return (await import('../intercompany-io.ts')).restoreIntercompany(saved);
    case 'intercompany-batch-reconcile':
      return replay(
        (await import('../intercompany-batch-io.ts')).replayIntercompanyBatches,
      );
    case 'payroll-restore':
      return (await import('../payroll-io.ts')).restorePayroll(saved);
    default:
      throw new Error('QCI3_UNKNOWN');
  }
}

// Walk the known, bounded native structure. JSON equality loses source bytes,
// holes, undefined values and the distinction between null and non-finite data.
function bind(expected: unknown, received: unknown): void {
  if (Object.is(expected, received)) return;
  if (expected instanceof ArrayBuffer) {
    check(
      received instanceof ArrayBuffer &&
        received.byteLength === expected.byteLength,
    );
    const a = new Uint8Array(expected),
      b = new Uint8Array(received);
    for (let i = 0; i < a.length; i++) check(a[i] === b[i]);
    return;
  }
  if (Array.isArray(expected)) {
    check(Array.isArray(received) && expected.length === received.length);
    for (let i = 0; i < expected.length; i++) {
      check(Object.hasOwn(expected, i) === Object.hasOwn(received, i));
      bind(expected[i], received[i]);
    }
    return;
  }
  check(
    expected !== null &&
      typeof expected === 'object' &&
      received !== null &&
      typeof received === 'object' &&
      Object.getPrototypeOf(received) === Object.prototype,
  );
  const keys = Object.keys(expected);
  check(Object.keys(received).length === keys.length);
  for (const key of keys) {
    check(Object.hasOwn(received, key));
    bind(Reflect.get(expected, key), Reflect.get(received, key));
  }
}

export async function verifyBoundReply(
  action: string,
  request: unknown,
  value: unknown,
) {
  let expected;
  try {
    if (action === 'gl-tb-sections-reconcile') {
      // Protocol independently recomputes the result, but does so on the
      // supplied sheets. Bind those sheets to freshly decoded CSV first.
      guard(value, () => {
        check(
          !!value && Object.keys(value).sort().join('|') === 'result|state',
        );
        const submitted = request as import('../gl-tb-sections.ts').GlsInput;
        check(submitted.files.every((f) => /\.csv$/i.test(f.name)));
      });
      const { verifySections } = await import('./sections.ts');
      return await fromOriginals(
        request,
        value,
        2,
        readFile,
        (
          s: import('../gl-tb-sections.ts').GlsInput,
          r: import('../gl-tb-sections.ts').GlsResult,
        ) => verifySections(r, s),
      );
    }
    if (action === 'payroll-reconcile')
      return await fromOriginals(
        request,
        value,
        5,
        readPayrollFile,
        verifyPayroll,
      );
    if (action === 'tb-financial-reconcile')
      return await fromOriginals(
        request,
        value,
        4,
        readFile,
        verifyPosition,
        assertFinancialNative,
      );
    if (action === 'intercompany-reconcile')
      return await fromOriginals(
        request,
        value,
        4,
        readIntercompanyFile,
        verifyIntercompany,
        assertIntercompanyNative,
      );
    expected = await fromSubmission(action, request);
  } catch (error) {
    if (error instanceof Error && error.message === 'QCI3_FAILED') throw error;
    throw new Error('QCI3_UNKNOWN');
  }
  return guard(expected, () => bind(expected, value));
}
