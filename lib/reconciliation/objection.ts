import { ACCEPTED_DIFFERENCE_RULE } from './accepted-difference.ts';
import type { AuditEvent, ReconciliationCase } from './types.ts';

/** The rows whose result the accountant doubts. An objection changes nothing
 * in the comparison, and no other decision answers it: it stands until the
 * accountant withdraws it. */
export function objectedRows(events: readonly AuditEvent[]): Set<string> {
  const objected = new Set<string>();
  for (const event of events)
    for (const id of event.ids)
      if (event.action === 'object') objected.add(id);
      else if (event.action === 'withdraw-objection') objected.delete(id);
  return objected;
}

/** The rows doubted together with this one: they are withdrawn together too,
 * even where a later decision has parted them. */
export function objectedWith(
  events: readonly AuditEvent[],
  id: string,
): string[] {
  const standing = objectedRows(events);
  const last = events.findLast(
    (event) => event.action === 'object' && event.ids.includes(id),
  );
  return standing.has(id) && last
    ? last.ids.filter((each) => standing.has(each))
    : [];
}

/** The decisions a saved session file does not hold yet. Running the comparison
 * is no decision: the file is compared again whenever it opens. */
export function unsavedDecisions(
  events: readonly AuditEvent[],
  saved: readonly AuditEvent[],
): number {
  const kept = new Set(saved);
  return events.filter(
    (event) => event.action !== 'compare' && !kept.has(event),
  ).length;
}

/** What a report may say about the doubted result: one of these words, and
 * nothing of the rows. The number, the amount and the place of the document
 * stay with the accountant. */
export const RESULT_KINDS = [
  'engine_match',
  'accountant_match',
  'accepted_difference',
  'amount_difference',
  'needs_review',
  'no_counterpart',
  'rejected',
] as const;
export type ResultKind = (typeof RESULT_KINDS)[number];

export function resultKind(
  item: Pick<
    ReconciliationCase,
    'status' | 'classification' | 'matchingRule' | 'reviewedAggregate'
  >,
): ResultKind {
  if (item.status === 'Rejected') return 'rejected';
  if (item.status === 'Unmatched') return 'no_counterpart';
  if (item.status === 'Needs Review')
    return item.classification === 'AMOUNT_VARIANCE'
      ? 'amount_difference'
      : 'needs_review';
  if (item.matchingRule === ACCEPTED_DIFFERENCE_RULE)
    return 'accepted_difference';
  return item.matchingRule === 'MANUAL_REVIEW' || item.reviewedAggregate
    ? 'accountant_match'
    : 'engine_match';
}
