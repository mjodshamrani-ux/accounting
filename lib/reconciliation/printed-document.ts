import { normalizeReference } from './core.ts';
import { balanceOnlyError } from './localized-read-errors.ts';
import type { SourceResult, Transaction } from './types.ts';

/** The review rule for two rows that print one document number differently. */
export const PRINTED_DOCUMENT_RULE = 'PRINTED_DOCUMENT_NUMBER_REVIEW_V1';
/** The rule that matches them: one amount, one sign and nothing against it. */
export const PRINTED_DOCUMENT_MATCH_RULE =
  'PRINTED_DOCUMENT_NUMBER_SIGNED_AMOUNT_UNIQUE_V1';

// The number as a program prints it, with one mark throughout; and the same
// letters, year and serial at the start of a reference whatever its marks,
// which is enough to stand in the way of a match.
const whole =
  /^(?:[A-Z]{2,5}-)?([A-Z]{2,6})([/_-])((?:19|20)\d{2})\2(?:(0[1-9]|1[0-2])\2)?(\d{3,10})(?=$|\s*\()/;
const start =
  /^(?:[A-Z]{2,5}-)?([A-Z]{2,6})([^A-Z0-9])((?:19|20)\d{2})[^A-Z0-9](?:(0[1-9]|1[0-2])[^A-Z0-9])?(\d{3,10})(?!\d)/;
const read = (pattern: RegExp, reference: string) => {
  const parts = pattern.exec(reference.normalize('NFKC').trim().toUpperCase());
  return parts
    ? [parts[1], parts[3], parts[4], parts[5]].filter(Boolean).join('/')
    : undefined;
};

/** The full document number a program prints as letters, year and serial:
 * INV/2026/70011. Odoo writes a note after it in brackets ("INV/2026/70011
 * (5550001)"), and the other book may write dashes or underscores for the
 * slashes, or a code of its own in front ("RTV-RFND/2026/70012"). Every letter
 * and digit of the number itself counts, leading zeros included. A number
 * without letters, or without a year, or with anything else around it, is not
 * one. */
export function printedDocumentNumber(reference: string): string | undefined {
  return read(whole, reference);
}

/** A row under the number it prints, so that two spellings of one number are
 * not taken for two numbers. Every other field stays as the source has it. */
export function underPrintedNumber(t: Transaction): Transaction {
  const as = (value: string | undefined) =>
    value && (printedDocumentNumber(value) ?? value);
  return {
    ...t,
    reference: as(t.reference)!,
    ...(t.chosenReference ? { chosenReference: as(t.chosenReference) } : {}),
    ...(t.statedReference ? { statedReference: as(t.statedReference) } : {}),
  };
}

/** Whether nothing else in either book could be this document: no other row
 * whose number begins with it (a part "…/2" or "…-A"), and no row that was
 * left out or not read that names it anywhere. */
export function printedNumberStandsAlone(
  supplier: SourceResult,
  ledger: SourceResult,
): (number: string) => boolean {
  const seen = new Map<string, number>();
  const unread: string[] = [];
  for (const source of [supplier, ledger]) {
    for (const t of source.transactions) {
      const name = read(start, t.reference);
      if (name) seen.set(name, (seen.get(name) ?? 0) + 1);
    }
    for (const row of source.excluded)
      if (row.kind !== 'non-movement')
        unread.push(...row.values.map(normalizeReference));
    for (const error of source.errors)
      if (!balanceOnlyError(error))
        unread.push(...(error.isolation?.keys ?? []));
  }
  // One row in each book.
  return (name) =>
    seen.get(name) === 2 &&
    !unread.some((text) => text.includes(normalizeReference(name)));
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
