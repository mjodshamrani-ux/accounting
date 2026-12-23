// Templates of the two reconciliations whose engines map columns by name or by
// hand and so publish no fixed header list of their own.

/** The receivables ledger and statement: the names its reader looks for. */
export const AR_PREPARED_HEADERS = [
  'Posting ID',
  'Document type',
  'Own document number',
  'Posting date',
  'Original signed amount',
  'Entity',
  'Ledger',
  'Customer',
  'Account',
  'Currency',
  'Related invoice',
  'Description',
] as const;
/** A clearing account's lines, one amount on one of two sides. */
export const CLEARING_PREPARED_HEADERS = [
  'Posting ID',
  'Clearing reference',
  'Posting date',
  'Account',
  'Currency',
  'Debit',
  'Credit',
  'Description',
] as const;
