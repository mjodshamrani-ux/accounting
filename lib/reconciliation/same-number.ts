import { latinDigits } from './core.ts';
import { hasUnsafeReferenceText } from './transaction-references.ts';
import type { Transaction } from './types.ts';

/** The review rule for one document number that each book holds once. */
export const SAME_NUMBER_RULE = 'SAME_DOCUMENT_NUMBER_REVIEW_V1';

/** Whether one number, printed alike and held once by each book, is enough to
 * show two rows together. A buyer books an invoice when the goods arrive, so the days between
 * them prove nothing either way. A short number without letters is also the next
 * number of any other series, so it needs the amount or the day to agree. */
export function sameDocumentNumber(
  supplier: Transaction,
  ledger: Transaction,
): boolean {
  if (
    supplier.reference.trim() !== ledger.reference.trim() ||
    supplier.amount === 0 ||
    Math.sign(supplier.amount) !== Math.sign(ledger.amount) ||
    hasUnsafeReferenceText(supplier) ||
    hasUnsafeReferenceText(ledger)
  )
    return false;
  const number = latinDigits(supplier.normalizedReference);
  const digits = number.replace(/\D/g, '').length;
  if (/\p{L}/u.test(number)) return digits > 0 && number.length >= 4;
  return (
    /^\d+$/.test(number) &&
    (digits > 4 ||
      (digits === 4 &&
        (supplier.amount === ledger.amount || supplier.date === ledger.date)))
  );
}
