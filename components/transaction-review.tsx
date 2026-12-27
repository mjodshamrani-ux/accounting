import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { explainResult } from '@/lib/reconciliation/assistant';
import { money } from '@/lib/reconciliation/core';
import { mayAcceptDifference } from '@/lib/reconciliation/accepted-difference';
import {
  DIFFERENCE_LIMITS,
  differenceLevel,
  differencePercent,
} from '@/lib/reconciliation/difference-level';
import { StatusBadge } from '@/components/status-badge';
import { supplierCaseTone } from '@/lib/status-tone';
import { identityConflicts } from '@/lib/reconciliation/cases';
import type {
  Comparison,
  Decision,
  Transaction,
} from '@/lib/reconciliation/types';
import { useI18n } from '@/lib/i18n/context';
import { decisionPlatformCopy } from '@/lib/i18n/decision-platform';
import { useDecisionFocus } from '@/components/decision-platform';
import { invoiceOverlapIntegratedCopy } from '@/lib/i18n/invoice-overlap-review';
/** Whether the engine takes these two rows as one document with a difference:
 * the button is not offered where pressing it would only be refused. */
const canTake = (supplier: Transaction, ledger: Transaction) =>
  mayAcceptDifference(supplier, ledger) &&
  !identityConflicts(supplier, ledger).length;

export function TransactionReview({
  result,
  id,
  busy,
  onClose,
  onLink,
  onUnlink,
  onReview,
  onLeave,
  onGroupReview,
  onObject,
  onWithdrawObjection,
  report,
  reviewed = false,
  leftOpen = false,
  objected = false,
}: {
  result: Comparison;
  id: string;
  busy: boolean;
  reviewed?: boolean;
  leftOpen?: boolean;
  objected?: boolean;
  onClose: () => void;
  onLink: (d: Decision) => void;
  onUnlink: (supplierId: string, ledgerId: string, note: string) => void;
  onReview: (id: string, note: string) => void;
  /** The accountant leaves the pair's difference open: nothing is matched. */
  onLeave: (ids: [string, string], note: string) => void;
  onGroupReview?: () => void;
  /** The accountant doubts this result: it is noted, and nothing changes. */
  onObject: (ids: string[], note: string) => void;
  onWithdrawObjection: (note: string) => void;
  /** The report about this result, offered once it is objected to. */
  report?: ReactNode;
}) {
  const { t: m, engineText, lang } = useI18n();
  const [query, setQuery] = useState(''),
    [candidate, setCandidate] = useState(''),
    [note, setNote] = useState('');
  // The sentence under the decisions says which are open and what the
  // others wait for; a recorded review is shown, and takes the focus (UX-3).
  const hint = useId(),
    reviewLine = useId(),
    objectionLine = useId();
  const settle = useDecisionFocus();
  const all = [...result.supplier.transactions, ...result.ledger.transactions];
  const tx = all.find((t) => t.id === id);
  if (!tx) return null;
  const match = result.matches.find(
    (m) =>
      (m.supplierIds ?? [m.supplierId]).includes(id) ||
      (m.ledgerIds ?? [m.ledgerId]).includes(id),
  );
  const candidates = result.cases
    .filter((c) => c.status !== 'Matched')
    .flatMap((c) =>
      tx.side === 'supplier' ? c.ledgerMembers : c.supplierMembers,
    )
    .filter(
      (t) =>
        !query ||
        `${t.reference} ${t.description} ${t.row}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .slice(0, 50);
  const chosen = candidates.find((t) => t.id === candidate);
  const d = m.transactionReview.difference;
  const amountOf = (minor: number) =>
    `${money(minor, result.scope.decimals)} ${result.scope.currency}`;
  // The pair the engine found by its document number, with two amounts. Its
  // decision needs no search and no written reason: both amounts are here.
  const found = result.cases.find((c) =>
    c.sourceTrace.some((trace) => trace.sourceRowId === id),
  );
  const pair =
    !match &&
    found?.status === 'Needs Review' &&
    found.supplierMembers.length === 1 &&
    found.ledgerMembers.length === 1 &&
    canTake(found.supplierMembers[0], found.ledgerMembers[0])
      ? ([found.supplierMembers[0], found.ledgerMembers[0]] as const)
      : null;
  const level = pair && differenceLevel(pair[0].amount, pair[1].amount);
  const sides = chosen
    ? tx.side === 'supplier'
      ? ([tx, chosen] as const)
      : ([chosen, tx] as const)
    : null;
  const equal = !!chosen && chosen.amount === tx.amount;
  const takes = !!sides && canTake(sides[0], sides[1]);
  const take = (
    [supplier, ledger]: readonly [Transaction, Transaction],
    reason: string,
  ) =>
    onLink({
      supplierId: supplier.id,
      ledgerId: ledger.id,
      note: reason,
      accepted: { supplier: supplier.amount, ledger: ledger.amount },
    });
  // With a transaction id the engine explains that transaction; the wording of
  // the question does not change the answer.
  const explanation = explainResult(result, m.assistant.presets.explain, id);
  const r = m.transactionReview;
  const o = m.transactionReview.objection;
  const linkReady = equal || takes;
  const hintKey = !note.trim() && !match?.accepted
    ? 'reason'
    : match
      ? 'unlink'
      : linkReady
        ? 'both'
        : 'link';
  const hintText =
    hintKey === 'reason'
      ? decisionPlatformCopy[lang].reason(r.noteLabel)
      : hintKey === 'unlink'
        ? decisionPlatformCopy[lang].review.opens(
            match?.accepted ? d.withdraw : r.unlink,
          )
        : hintKey === 'both'
          ? r.hint.both(equal ? r.link : d.accept, r.reviewOnly)
          : r.hint.link(r.reviewOnly, r.link);
  return (
    <section className="review-detail stack" aria-label={m.transactionReview.region}>
      <div className="actions" style={{ justifyContent: 'space-between' }}>
        <h2>
          {m.transactionReview.heading}{' '}
          <bdi>{tx.reference || m.transactionReview.row(tx.row)}</bdi>
        </h2>
        <Button variant="ghost" onClick={onClose}>
          {m.transactionReview.close}
        </Button>
      </div>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {engineText(explanation.text)}
      </p>
      <p>
        {m.transactionReview.originalAmount}
        <bdi>{tx.originalAmount}</bdi>
        {m.transactionReview.rowId} <bdi>{tx.id}</bdi>
        {tx.sourcePage && <>{m.transactionReview.pdfPage(tx.sourcePage)}</>}
      </p>
      {pair && (
        <section
          className="difference-choice"
          aria-label={d.heading}
          data-difference-choice
        >
          <h3>{d.heading}</h3>
          {level && (
            <div data-difference-level={level}>
              <StatusBadge
                tone={supplierCaseTone[`${level}Difference`]}
                status={`${level}Difference`}
              >
                {m.app.results.status[`${level}Difference`]}
              </StatusBadge>
              <p>
                {d.level[level](
                  differencePercent(pair[0].amount, pair[1].amount),
                  `${DIFFERENCE_LIMITS[level === 'near' ? 'near' : 'small'] / 10}%`,
                )}
              </p>
            </div>
          )}
          <div className="balance-lines">
            <div>
              <span>{d.supplier}</span>
              <bdi className="mono">{amountOf(pair[0].amount)}</bdi>
            </div>
            <div>
              <span>{d.ledger}</span>
              <bdi className="mono">{amountOf(pair[1].amount)}</bdi>
            </div>
            <div>
              <strong>{d.amount}</strong>
              <bdi className="mono" data-difference>
                {amountOf(Math.abs(pair[0].amount - pair[1].amount))}
              </bdi>
            </div>
          </div>
          <p>
            {pair[0].amount > pair[1].amount
              ? d.supplierHigher
              : d.ledgerHigher}{' '}
            {d.yours}
          </p>
          {leftOpen && (
            <p className="muted" data-left-open>
              {m.app.results.leftOpen}
            </p>
          )}
          <div className="actions">
            <Button
              disabled={busy}
              onClick={() => take(pair, note.trim() || d.acceptedNote)}
            >
              {d.accept}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                onLeave([pair[0].id, pair[1].id], note.trim() || d.leftNote)
              }
            >
              {d.leave}
            </Button>
          </div>
        </section>
      )}
      {!match && (
        <>
          <p className="muted">{m.transactionReview.candidatesNote}</p>
          <Input
            aria-label={m.transactionReview.searchLabel}
            placeholder={m.transactionReview.searchPlaceholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCandidate('');
            }}
          />
          <Select
            value={candidate}
            onValueChange={(v) => setCandidate(String(v))}
          >
            <SelectTrigger aria-label={m.transactionReview.counterpartLabel}>
              <SelectValue placeholder={m.transactionReview.counterpartPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.reference || m.transactionReview.noReference} ·{' '}
                  {money(t.amount, result.scope.decimals)}
                  {m.transactionReview.candidateRow(t.row)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {chosen && (
            <p className={chosen.amount === tx.amount ? 'muted' : 'notice'}>
              {chosen.date} · {chosen.description} ·{' '}
              {equal
                ? m.transactionReview.amountsEqual
                : takes
                  ? m.transactionReview.amountsDiffer(
                      amountOf(Math.abs(chosen.amount - tx.amount)),
                    )
                  : m.transactionReview.cannotLink}
            </p>
          )}
        </>
      )}
      {reviewed && (
        <p className="muted" id={reviewLine} tabIndex={-1} data-decision-state>
          {m.app.results.reviewedStillOpen}
        </p>
      )}
      <Textarea
        aria-label={m.transactionReview.noteLabel}
        aria-describedby={match?.reviewedAggregate ? undefined : hint}
        placeholder={m.transactionReview.notePlaceholder}
        maxLength={1000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="actions">
        {match?.reviewedAggregate ? (
          <Button variant="outline" disabled={busy || !onGroupReview} onClick={onGroupReview}>
            {invoiceOverlapIntegratedCopy(lang).wholeComponentUndo}
          </Button>
        ) : match ? (
          <Button
            variant="outline"
            aria-describedby={hint}
            disabled={busy || (!match.accepted && !note.trim())}
            onClick={() =>
              onUnlink(
                match.supplierId,
                match.ledgerId,
                note.trim() || (match.accepted ? d.withdrawnNote : note),
              )
            }
          >
            {match.accepted ? d.withdraw : m.transactionReview.unlink}
          </Button>
        ) : (
          <>
            <Button
              aria-describedby={hint}
              disabled={busy || !linkReady || !note.trim()}
              onClick={() =>
                equal
                  ? onLink({
                      supplierId: sides![0].id,
                      ledgerId: sides![1].id,
                      note,
                    })
                  : take(sides!, note)
              }
            >
              {chosen && takes ? d.accept : m.transactionReview.link}
            </Button>
            <Button
              variant="outline"
              aria-describedby={hint}
              disabled={busy || !note.trim()}
              onClick={() => {
                onReview(id, note);
                setNote('');
                settle(reviewLine);
              }}
            >
              {m.transactionReview.reviewOnly}
            </Button>
          </>
        )}
      </div>
      {!match?.reviewedAggregate && (
        <p id={hint} className="decision-hint" data-decision-hint={hintKey}>
          {hintText}
        </p>
      )}
      {found && (
        <section
          className="difference-choice"
          aria-label={o.heading}
          data-objection={objected ? 'stated' : 'open'}
        >
          <h3>{o.heading}</h3>
          <p id={objectionLine} tabIndex={-1}>
            {objected ? o.stated : o.explain}
          </p>
          <div className="actions">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (objected) onWithdrawObjection(o.withdrawnNote);
                else
                  onObject(
                    found.sourceTrace.map((trace) => trace.sourceRowId),
                    note.trim() || o.statedNote,
                  );
                settle(objectionLine);
              }}
            >
              {objected ? o.withdraw : o.object}
            </Button>
          </div>
          {objected && report}
        </section>
      )}
    </section>
  );
}
