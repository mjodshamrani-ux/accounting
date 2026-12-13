// A verdict belongs only to the assertion whose evidence was examined.
// Never forward evidence, exceptions or a blanket approval to the UI.
export type Verdict = 'verified' | 'failed' | 'unknown' | 'not_applicable';
const contradiction = Symbol();

export function check(ok: unknown): asserts ok {
  if (ok !== true) throw contradiction;
}

export function assess(applicable: boolean, proof: () => void): Verdict {
  if (applicable === false) return 'not_applicable';
  if (applicable !== true) return 'unknown';
  try {
    return proof() === undefined ? 'verified' : 'unknown';
  } catch (reason) {
    return reason === contradiction ? 'failed' : 'unknown';
  }
}

// Release the same object only after the synchronous proof. No fallback to
// recomputation by the engine that made the claim, or to a previous verdict.
export function guard<T>(result: T, proof: () => void): T {
  const verdict = assess(true, proof);
  if (verdict !== 'verified')
    throw new Error(verdict === 'failed' ? 'QCI3_FAILED' : 'QCI3_UNKNOWN');
  return result;
}
