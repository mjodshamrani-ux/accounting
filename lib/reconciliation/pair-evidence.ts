import { normalizeReference } from "./core.ts";
import type { SourceResult, Transaction } from "./types.ts";

// What only the two files together can show about how one of them was read.

const identity = (value: string | undefined) =>
  value ? normalizeReference(value) : "";

/** Rows whose identity is used once on their side. */
function byIdentity(
  source: SourceResult,
  pick: (t: Transaction) => string | undefined,
) {
  const found = new Map<string, Transaction | null>();
  for (const t of source.transactions) {
    const key = identity(pick(t));
    if (key) found.set(key, found.has(key) ? null : t);
  }
  return found;
}
const chosen = (t: Transaction) => t.chosenReference ?? t.reference;

/** A ledger numbers its own postings ("Document Number 5100049572") beside the
 * supplier's number ("Reference INV-20413"). The posting number is internal
 * when the statement knows none of them, gives one number per row itself, and
 * most ledger rows name a statement document in the chosen column. */
export function ledgerNumbersAreInternal(
  supplier: SourceResult,
  ledger: SourceResult,
): boolean {
  const own = ledger.transactions.filter(
    (t) => t.documentReference && t.documentReference !== t.chosenReference,
  );
  if (!own.length || own.some((t) => !t.chosenReference)) return false;
  // A second number on the statement could contradict the posting number.
  if (
    supplier.transactions.some(
      (t) => t.documentReference && t.documentReference !== t.chosenReference,
    )
  )
    return false;
  const known = new Set(
    supplier.transactions.flatMap((t) =>
      [
        t.reference,
        t.chosenReference,
        t.documentReference,
        t.relatedInvoiceReference,
        t.voucherReference,
        t.statedReference,
        ...(t.retainedEvidence ?? []).map((item) => item.value),
      ]
        .map(identity)
        .filter(Boolean),
    ),
  );
  if (own.some((t) => known.has(identity(t.documentReference)))) return false;
  const named = own.filter((t) => known.has(identity(t.chosenReference)));
  return named.length * 2 > own.length;
}

/** Both reports state the same documents with opposite signs: one of them was
 * read the wrong way round, and the few rows that still agree are the wrong
 * ones to approve. */
export function assertSameDirection(
  supplier: SourceResult,
  ledger: SourceResult,
) {
  const other = byIdentity(ledger, chosen);
  let same = 0;
  let opposite = 0;
  for (const [key, t] of byIdentity(supplier, chosen)) {
    const match = other.get(key);
    if (!t || !match || !t.amount) continue;
    if (t.amount === match.amount) same++;
    else if (t.amount === -match.amount) opposite++;
  }
  if (opposite >= 2 && opposite > same)
    throw new Error(
      `إشارة المبالغ معكوسة بين الملفين: ${opposite} من المراجع المشتركة لها المبلغ نفسه بإشارة معاكسة. اعكس اتجاه المبالغ في بطاقة أحد الملفين، ثم أعد المقارنة.`,
    );
}
