import type { Transaction } from './types.ts';

/** The review rule for two rows that print one document number differently. */
export const PRINTED_DOCUMENT_RULE = 'PRINTED_DOCUMENT_NUMBER_REVIEW_V1';

/** The full document number a program prints as letters, year and serial:
 * INV/2026/70011. Odoo writes a note after it in brackets ("INV/2026/70011
 * (5550001)"), and the other book may write dashes for the slashes, or a code
 * of its own in front ("RTV-RFND/2026/70012"). Every letter and digit of the
 * number itself counts, leading zeros included. A number without letters, or
 * without a year, or with anything else around it, is not one. */
export function printedDocumentNumber(reference: string): string | undefined {
  const text = reference.normalize('NFKC').trim().toUpperCase();
  const parts =
    /^(?:[A-Z]{2,5}-)?([A-Z]{2,6})([/-])((?:19|20)\d{2})\2(?:(0[1-9]|1[0-2])\2)?(\d{3,10})(?=$|\s*\()/.exec(
      text,
    );
  if (!parts) return;
  return [parts[1], parts[3], parts[4], parts[5]].filter(Boolean).join('/');
}

/** Rows of each book under the number they print. A number two rows of one
 * book print names neither of them. */
export function printedDocumentPairs(
  supplier: readonly Transaction[],
  ledger: readonly Transaction[],
): { number: string; supplier: Transaction; ledger: Transaction }[] {
  const index = (rows: readonly Transaction[]) => {
    const byNumber = new Map<string, Transaction[]>();
    for (const row of rows) {
      const number = printedDocumentNumber(row.reference);
      if (number) byNumber.set(number, [...(byNumber.get(number) ?? []), row]);
    }
    return byNumber;
  };
  const other = index(ledger);
  return [...index(supplier)].flatMap(([number, a]) => {
    const b = other.get(number) ?? [];
    return a.length === 1 && b.length === 1
      ? [{ number, supplier: a[0], ledger: b[0] }]
      : [];
  });
}
