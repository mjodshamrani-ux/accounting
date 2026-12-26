import { namesField } from './header-abbreviations.ts';
import { namesBalance } from './balance-column.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import type { Mapping } from './types.ts';

// A second table in one sheet can print the same columns in another order.
// Reading on by the first order would turn every debit into a credit.
type Side = 'debit' | 'credit' | 'amount';
const sides = (mapping: Mapping): [Side, number][] =>
  mapping.mode === 'signed'
    ? [['amount', mapping.amount]]
    : [
        ['debit', mapping.debit],
        ['credit', mapping.credit],
      ];
/** A row of names alone: no figure, no day, and more than a word or two. */
const names = (row: readonly string[]) =>
  row.filter((value) => value.trim()).length > 2 &&
  !/\p{Nd}/u.test(row.join(' '));

/** Whether the row names another figure where an amount is read, under the
 * heading `read`. */
export const changedHeading = (
  row: readonly string[],
  read: readonly string[],
  mapping: Mapping,
): boolean =>
  names(row) &&
  sides(mapping).some(([side, column]) => {
    const name = row[column] ?? '';
    if (normalizeHeaderLabel(name) === normalizeHeaderLabel(read[column] ?? ''))
      return false;
    return (
      namesBalance(name) ||
      (side === 'debit' && namesField('credit', name)) ||
      (side === 'credit' && namesField('debit', name))
    );
  });

/** Whether the row names the same figures again in the same columns. */
export const keepsHeading = (
  row: readonly string[],
  mapping: Mapping,
): boolean =>
  names(row) &&
  sides(mapping).every(([side, column]) => namesField(side, row[column] ?? ''));
