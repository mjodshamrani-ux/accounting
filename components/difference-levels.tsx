import { StatusBadge } from './status-badge';
import { useI18n } from '@/lib/i18n/context';
import { money, safeSum } from '@/lib/reconciliation/core';
import { differenceLevel } from '@/lib/reconciliation/difference-level';
import type { Comparison } from '@/lib/reconciliation/types';
import { supplierCaseTone } from '@/lib/status-tone';

/** How many of the rows that stand alone are older than the other statement. */
export function EarlierRows({ result }: { result: Comparison }) {
  const { t } = useI18n();
  const count = result.cases.filter((c) => c.otherBegins).length;
  if (!count) return null;
  return (
    <div className="difference-levels" data-earlier-rows={count}>
      <p className="muted">{t.app.results.earlier(count)}</p>
    </div>
  );
}

/** The documents that wait with a difference, counted by its size. It decides
 * nothing: each one stays open until the accountant takes it. */
export function DifferenceLevels({ result }: { result: Comparison }) {
  const { t } = useI18n();
  const words = t.app.results;
  const open = result.cases.filter(
    (c) =>
      c.classification === 'AMOUNT_VARIANCE' && c.status === 'Needs Review',
  );
  if (!open.length) return null;
  return (
    <div className="difference-levels" data-difference-levels>
      <p className="muted">{words.levels}</p>
      <ul>
        {(['near', 'small', 'large'] as const).map((level) => {
          const cases = open.filter(
            (c) => differenceLevel(c.supplierTotal, c.ledgerTotal) === level,
          );
          const status = `${level}Difference` as const;
          return cases.length ? (
            <li key={level}>
              <StatusBadge tone={supplierCaseTone[status]} status={status}>
                {words.status[status]}
              </StatusBadge>{' '}
              <bdi>
                {words.levelCount(
                  cases.length,
                  `${money(
                    safeSum(cases.map((c) => Math.abs(c.variance))),
                    result.scope.decimals,
                  )} ${result.scope.currency}`,
                )}
              </bdi>
            </li>
          ) : null;
        })}
      </ul>
    </div>
  );
}
