import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { learnedNumberingCopy } from '@/lib/i18n/learned-numbering';
import { money } from '@/lib/reconciliation/core';
import {
  UNRELATED_NUMBERS_RULE,
  acceptableTogether,
} from '@/lib/reconciliation/learned-numbering';
import type { Comparison, Decision } from '@/lib/reconciliation/types';

/** What the engine learned from the two books, what it counted to believe it,
 * and the pairs that wait under it. The accountant may take the pairs of equal
 * amount in one press; each becomes a decision of its own. */
export default function LearnedNumberingPanel({
  result,
  busy,
  onAccept,
}: {
  result: Comparison;
  busy: boolean;
  onAccept: (decisions: Decision[]) => void;
}) {
  const { dir } = useI18n();
  const w = learnedNumberingCopy[dir === 'rtl' ? 'ar' : 'en'];
  const { numbering } = result;
  if (!numbering) return null;
  const unrelated = result.cases.filter(
    (c) => c.matchingRule === UNRELATED_NUMBERS_RULE,
  ).length;
  if (!numbering.relations.length && !unrelated) return null;
  const reference = (side: 'supplier' | 'ledger', id: string) =>
    result[side].transactions.find((t) => t.id === id)?.reference;
  return (
    <section
      className="difference-levels learned-numbering"
      aria-labelledby="learned-numbering-title"
      data-learned-numbering={numbering.relations.length}
    >
      <h3 id="learned-numbering-title">{w.title}</h3>
      {numbering.relations.map((one, i) => {
        const { relation, proof, judged } = one;
        const pairs = result.cases.filter(
          (c) => c.learned === one && c.status === 'Needs Review',
        );
        const equal = acceptableTogether(pairs);
        return (
          <div key={i} data-learned-relation={relation.kind}>
            <p>
              {relation.kind === 'same'
                ? w.same
                : relation.kind === 'shift'
                  ? w.shift(relation.by)
                  : w.tail[relation.of](relation.digits)}{' '}
              {w.example}{' '}
              <bdi>{reference('supplier', proof[0].supplierId)}</bdi>
              {' / '}
              <bdi>{reference('ledger', proof[0].ledgerId)}</bdi>
            </p>
            <p className="muted">
              {w.counted(proof.length, judged)}{' '}
              {pairs.length ? w.waiting(pairs.length, equal.length) : w.none}
            </p>
            {equal.length > 0 && (
              <details>
                <summary>{w.list(equal.length)}</summary>
                <ol>
                  {equal.map(({ supplier: s, ledger: l }) => (
                    <li key={s.id}>
                      <bdi>{s.reference}</bdi>
                      {' / '}
                      <bdi>{l.reference}</bdi>
                      {' · '}
                      <bdi dir="ltr" className="mono">
                        {money(s.amount, result.scope.decimals)}
                      </bdi>
                      {' · '}
                      <bdi dir="ltr">{s.date}</bdi>
                      {' / '}
                      <bdi dir="ltr">{l.date}</bdi>
                    </li>
                  ))}
                </ol>
                <p className="muted">{w.acceptHelp}</p>
                <Button
                  variant="outline"
                  disabled={busy}
                  data-learned-accept={equal.length}
                  onClick={() =>
                    onAccept(
                      equal.map(({ supplier, ledger }) => ({
                        supplierId: supplier.id,
                        ledgerId: ledger.id,
                        note: w.note,
                      })),
                    )
                  }
                >
                  {w.accept(equal.length)}
                </Button>
              </details>
            )}
          </div>
        );
      })}
      {numbering.relations.length > 0 && <p className="muted">{w.basis}</p>}
      {unrelated > 0 && (
        <p className="muted" data-learned-unknown={unrelated}>
          {w.unknown(numbering.compared, unrelated)}
        </p>
      )}
    </section>
  );
}
