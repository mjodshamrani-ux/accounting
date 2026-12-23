import { normalizeSource } from './core.ts';
import { assertInputFormats } from './input-readiness.ts';
import { assertNativeAccountingSource } from './source-boundary.ts';
import { assertVisualAccountingReading } from './visual-accounting-source.ts';
import { ledgerNumbersAreInternal } from './pair-evidence.ts';
import { inferStatementDirection } from './statement-direction.ts';
import type { Mapping, Scope, SourceFile, SourceResult } from './types.ts';

// The boundary every reconciliation shares before its own matching: the
// sources are already read (SourceFile); here each reading is checked and the
// sources are normalised. Nothing after normalisation belongs here.

/** A reading must be an object before any gate can look inside it. */
function assertReading(mapping: Mapping) {
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping))
    throw new Error('إعدادات قراءة المصدر غير صالحة');
}

/** Moved unchanged from io.ts (which still re-exports it); only its first
 * check is now shared with prepareVerifiedSources. */
export function verifyDirectionEvidence(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): Mapping {
  assertReading(mapping);
  if (mapping.directionEvidence === undefined) return mapping;
  const claimed = mapping.directionEvidence;
  const proven = inferStatementDirection(file, mapping, decimals);
  if (
    !claimed ||
    typeof claimed !== 'object' ||
    Array.isArray(claimed) ||
    !proven ||
    claimed.multiplier !== proven.multiplier ||
    mapping.multiplier !== proven.multiplier ||
    claimed.balanceColumn !== proven.balanceColumn ||
    claimed.checkedRows !== proven.checkedRows
  )
    throw new Error(
      'دليل اتجاه المدين والدائن لا يطابق المصدر. أعد التحقق من اتجاه المبالغ.',
    );
  return { ...mapping, directionEvidence: proven };
}

export type SourceRole = 'supplier' | 'ledger';

/** Check and normalise the sources of one reconciliation, in a fixed order:
 * 1. every reading is an object;
 * 2. the amount and date formats of every source (assertInputFormats);
 * 3. every claimed debit/credit direction, re-proved from its own source;
 * 4. normalisation of each source under its proven reading.
 * All sources pass a gate before any source meets the next one, so which
 * refusal is reported does not depend on which source carries it. The
 * direction proof reads dates and amounts with the reading's formats, so it
 * only runs once those formats have passed their guard. */
export function prepareVerifiedSources(
  files: readonly SourceFile[],
  mappings: readonly Mapping[],
  scope: Scope,
  roles: readonly SourceRole[],
): { mappings: Mapping[]; sources: SourceResult[] } {
  // One file, one reading and one role per source, and at least one source:
  // a source without its counterpart is refused, never dropped, and no
  // sources at all is refused rather than returned as an empty success.
  if (
    !Array.isArray(files) ||
    !Array.isArray(mappings) ||
    !Array.isArray(roles) ||
    !roles.length ||
    files.length !== roles.length ||
    mappings.length !== roles.length ||
    !roles.every((role) => role === 'supplier' || role === 'ledger') ||
    !files.every(
      (file) =>
        !!file && typeof file === 'object' && Array.isArray(file.sheets),
    )
  )
    throw new Error(
      'مصادر المقارنة وإعدادات قراءتها وأدوارها غير متطابقة في العدد أو غير صالحة.',
    );
  roles.forEach((_, i) => assertReading(mappings[i]));
  files.forEach(assertNativeAccountingSource);
  files.forEach((file, i) => assertVisualAccountingReading(file, mappings[i], scope, roles[i]));
  assertInputFormats(files, mappings, scope);
  const proven = roles.map((_, i) =>
    verifyDirectionEvidence(files[i], mappings[i], scope.decimals),
  );
  const sources = roles.map((role, i) =>
    normalizeSource(files[i], proven[i], scope, role),
  );
  // Only the pair shows whether the ledger's own numbers mean anything to the
  // supplier, so that reading is settled once both sides are known.
  if (
    roles.length === 2 &&
    roles[0] === 'supplier' &&
    roles[1] === 'ledger' &&
    ledgerNumbersAreInternal(sources[0], sources[1])
  )
    sources[1] = normalizeSource(files[1], proven[1], scope, 'ledger', true);
  return { mappings: proven, sources };
}
