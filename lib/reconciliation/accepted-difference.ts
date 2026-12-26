import { safeSum } from './core.ts';
import type { AuditEvent, ReconciliationCase, Transaction } from './types.ts';

/** The rule of a pair the accountant took with a difference between its amounts.
 * How much may pass depends on the vendor and the company, so nothing here sets
 * a limit, proposes one or accepts by itself. */
export const ACCEPTED_DIFFERENCE_RULE = 'ACCOUNTANT_ACCEPTED_DIFFERENCE_V1';

/** The two amounts the accountant saw, in minor units. Keeping only their
 * difference would let an old decision pass for another invoice whose two
 * amounts moved together. */
export type AcceptedAmounts = { supplier: number; ledger: number };

/** Whether two rows can be taken as one document with different amounts: both
 * move the balance the same way, and neither is empty. */
export const mayAcceptDifference = (
  supplier: Pick<Transaction, 'amount'>,
  ledger: Pick<Transaction, 'amount'>,
): boolean =>
  supplier.amount !== ledger.amount &&
  supplier.amount !== 0 &&
  Math.sign(supplier.amount) === Math.sign(ledger.amount);

/** Whether the amounts in a decision are still those of the two rows. */
export const acceptedAsShown = (
  accepted: AcceptedAmounts,
  supplier: Pick<Transaction, 'amount'>,
  ledger: Pick<Transaction, 'amount'>,
): boolean =>
  !!accepted &&
  accepted.supplier === supplier.amount &&
  accepted.ledger === ledger.amount &&
  mayAcceptDifference(supplier, ledger);

/** What is noted beside a pair without deciding it. */
const asides = new Set<AuditEvent['action']>([
  'review',
  'object',
  'withdraw-objection',
]);

/** The rows whose last recorded decision left the difference open. */
export function leftOpenRows(events: readonly AuditEvent[]): Set<string> {
  const open = new Set<string>();
  for (const event of events)
    for (const id of event.ids)
      if (event.action === 'leave-open') open.add(id);
      else if (!asides.has(event.action)) open.delete(id);
  return open;
}

export type AcceptedDifferences = {
  /** Pairs taken with a difference. */
  count: number;
  /** What they add to the supplier's balance over ours, and to ours over the
   * supplier's. Both are positive: a net of zero must not hide either. */
  supplierHigher: number;
  ledgerHigher: number;
  net: number;
};

/** What the accepted pairs leave between the two balances. The amounts stay in
 * the difference of the balances; this only says how much of it they are. */
export function acceptedDifferences(
  cases: readonly Pick<
    ReconciliationCase,
    'matchingRule' | 'status' | 'variance'
  >[],
): AcceptedDifferences {
  const variances = cases
    .filter(
      (c) =>
        c.matchingRule === ACCEPTED_DIFFERENCE_RULE && c.status === 'Matched',
    )
    .map((c) => c.variance);
  return {
    count: variances.length,
    supplierHigher: safeSum(variances.filter((v) => v > 0)),
    ledgerHigher: safeSum(variances.filter((v) => v < 0).map((v) => -v)),
    net: safeSum(variances),
  };
}
