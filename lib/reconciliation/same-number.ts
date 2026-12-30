import { latinDigits } from './core.ts';
import { hasUnsafeReferenceText } from './transaction-references.ts';
import type { Transaction } from './types.ts';

/** The review rule for one document number that each book holds once. */
export const SAME_NUMBER_RULE = 'SAME_DOCUMENT_NUMBER_REVIEW_V1';

const SHORT_DAYS = 31;

/** Whether one number, printed alike and held once by each book, is enough to
 * show two rows together. A buyer books an invoice when the goods arrive, so the days between
 * them prove nothing either way. A short number is also the next number of any
 * other series, so it needs the amount or the day to agree, and one of two or
 * three digits alone needs the amount within a month. One digit says nothing. */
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
  const paid = supplier.amount === ledger.amount;
  const agrees = paid || supplier.date === ledger.date;
  if (/\p{L}/u.test(number))
    return digits > 0 && (number.length >= 4 || (digits > 1 && agrees));
  const days =
    Math.abs(Date.parse(supplier.date) - Date.parse(ledger.date)) / 86400000;
  return (
    /^\d+$/.test(number) &&
    (digits > 4 ||
      (digits === 4 && agrees) ||
      (digits > 1 && paid && days <= SHORT_DAYS))
  );
}
