import { ImportDiagnosticError } from '../reconciliation/import-diagnostics.ts';
import { InputReadinessError } from '../reconciliation/input-readiness.ts';
import {
  QCI_STATUS_CODES,
  type QciErrorCode,
  type QciStatus,
} from './schema.ts';

export type QciClassifiedError = Readonly<{
  code: QciErrorCode;
  status: QciStatus;
}>;

export type QciInternalErrorCode = QciErrorCode | 'REQUEST_BUSY';

type InternalClassification =
  | { kind: 'busy' }
  | { kind: 'classified'; code: QciErrorCode; status: QciStatus };

// Side-table attachment keeps Error instances byte- and shape-identical for all
// existing callers, assertions, and structuredClone boundaries.
const taggedErrors = new WeakMap<Error, InternalClassification>();

export function tagQciError<E>(
  error: E,
  code: QciErrorCode,
  status: QciStatus,
): E {
  try {
    if (!(error instanceof Error)) return error;
    if (
      typeof status === 'string' &&
      typeof code === 'string' &&
      Object.hasOwn(QCI_STATUS_CODES, status) &&
      QCI_STATUS_CODES[status].has(code)
    ) {
      taggedErrors.set(error, { kind: 'classified', code, status });
    } else {
      taggedErrors.set(error, {
        kind: 'classified',
        code: 'UNKNOWN',
        status: 'unknown',
      });
    }
  } catch {
    // Never throw from read-only error tagging.
  }
  return error;
}

export function tagQciBusyError<E extends Error>(error: E): E {
  try {
    taggedErrors.set(error, { kind: 'busy' });
  } catch {
    // Never throw from read-only error tagging.
  }
  return error;
}

export function isQciBusyError(error: unknown): boolean {
  try {
    if (!(error instanceof Error)) return false;
    return taggedErrors.get(error)?.kind === 'busy';
  } catch {
    return false;
  }
}

/**
 * Classifies an error strictly from authoritative typed boundaries.
 * Never parses arbitrary localized or raw error message strings.
 */
export function classifyQciError(error: unknown): QciClassifiedError {
  try {
    if (error instanceof Error) {
      const tagged = taggedErrors.get(error);
      if (tagged?.kind === 'classified') {
        return { code: tagged.code, status: tagged.status };
      }
      if (error instanceof ImportDiagnosticError) {
        const diagnosis: unknown = Object.getOwnPropertyDescriptor(
          error,
          'diagnosis',
        )?.value;
        if (diagnosis && typeof diagnosis === 'object') {
          const code: unknown = Object.getOwnPropertyDescriptor(
            diagnosis,
            'code',
          )?.value;
          if (
            code === 'PDF_IMAGE_CONTENT' ||
            code === 'PDF_NO_EXTRACTABLE_TEXT'
          )
            return { code, status: 'blocked_by_contract' };
        }
      }
      if (error instanceof InputReadinessError) {
        const code = extractWorkerReadinessCode(
          Object.getOwnPropertyDescriptor(error, 'readiness')?.value,
        );
        if (code) return { code, status: 'blocked_by_contract' };
      }
    }
  } catch {
    // Fail closed to UNKNOWN without propagating observer exceptions.
  }
  return { code: 'UNKNOWN', status: 'unknown' };
}

/**
 * Extracts ONLY the closed InputReadinessCode from a worker reply without
 * retaining or trusting readiness.source or readiness.candidates.
 */
export function extractWorkerReadinessCode(
  readiness: unknown,
): 'FORMAT_INVALID' | 'FORMAT_AMBIGUOUS_UNRESOLVED' | null {
  try {
    if (!readiness || typeof readiness !== 'object' || Array.isArray(readiness))
      return null;
    const code: unknown = Object.getOwnPropertyDescriptor(
      readiness,
      'code',
    )?.value;
    if (code === 'FORMAT_INVALID' || code === 'FORMAT_AMBIGUOUS_UNRESOLVED') {
      return code;
    }
  } catch {
    return null;
  }
  return null;
}
