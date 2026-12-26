import { money } from '@/lib/reconciliation/core';
import type { AcceptedDifferences as Totals } from '@/lib/reconciliation/accepted-difference';
import type { Scope } from '@/lib/reconciliation/types';
import { useI18n } from '@/lib/i18n/context';

/** What the accountant took with a difference, in total. Both directions are
 * said beside the net, which alone can read zero over two large amounts. */
export function AcceptedDifferences({
  totals,
  scope,
}: {
  totals: Totals;
  scope: Pick<Scope, 'decimals' | 'currency'>;
}) {
  const { t } = useI18n();
  if (!totals.count) return null;
  const words = t.app.results.differences;
  const lines = [
    [words.supplierHigher, totals.supplierHigher],
    [words.ledgerHigher, totals.ledgerHigher],
    [words.net, totals.net],
  ] as const;
  return (
    <section
      className="surface pad stack"
      aria-label={words.heading}
      data-accepted-differences
    >
      <div className="section-heading" style={{ padding: 0 }}>
        <h2>{words.heading}</h2>
        <span className="muted">{words.count(totals.count)}</span>
      </div>
      <div className="balance-lines">
        {lines.map(([label, minor]) => (
          <div key={label}>
            <span>{label}</span>
            <bdi className="mono">
              {money(minor, scope.decimals)} {scope.currency}
            </bdi>
          </div>
        ))}
      </div>
      <p className="muted">{words.note}</p>
    </section>
  );
}
