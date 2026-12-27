import { useMemo, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n/context';
import { settlementCopy } from '@/lib/i18n/settlement';
import { money, parseMoney } from '@/lib/reconciliation/core';
import type { Settlement } from '@/lib/reconciliation/settlement';
import './settlement.css';

/** The difference that stays between the two balances and what it is made of.
 * The accountant says which older rows are still open and what last period
 * left; the figure follows. Nothing here takes a match. */
export function SettlementCard({
  settlement,
  decimals,
  currency,
  busy,
  onOpen,
  onCarried,
}: {
  settlement: Settlement;
  decimals: number;
  currency: string;
  busy: boolean;
  onOpen: (id: string, open: boolean, note: string) => void;
  onCarried: (amount: number) => void;
}) {
  const { dir } = useI18n();
  const w = settlementCopy[dir === 'rtl' ? 'ar' : 'en'];
  const { final, before, carried, inDocuments, open, older } = settlement;
  const [typed, setTyped] = useState(() =>
    carried ? money(carried, decimals) : '',
  );
  const read = useMemo(() => {
    if (!typed.trim()) return 0;
    try {
      return parseMoney(typed, 'dot', decimals);
    } catch {
      return null;
    }
  }, [typed, decimals]);
  const figure = (minor: number) => (
    <bdi dir="ltr" className="mono">
      {money(minor, decimals)}
    </bdi>
  );
  const parts = (
    [
      'supplierRaises',
      'supplierLowers',
      'ledgerRaises',
      'ledgerLowers',
    ] as const
  ).filter((key) => open[key].count);
  return (
    <section
      className="surface pad stack settlement"
      aria-labelledby="settlement-title"
      data-settlement={final}
    >
      <div>
        <h2 id="settlement-title">{w.title}</h2>
        <p className="muted">{w.lead}</p>
      </div>
      <p className="settlement-final">
        {figure(final)} <span>{currency}</span>
      </p>
      <p>
        {final !== 0 && (final > 0 ? w.supplierHigher : w.ledgerHigher)}{' '}
        {w.yours}
      </p>
      {settlement.summed.map((side) => (
        <p className="notice" key={side}>
          {w.summed[side]}
        </p>
      ))}
      {settlement.waiting > 0 && (
        <p className="muted" data-settlement-waiting={settlement.waiting}>
          {w.waiting(settlement.waiting)}
        </p>
      )}
      <div className="balance-lines">
        <div>
          <span>{w.before}</span>
          {figure(before)}
        </div>
        <div>
          <span>{w.inDocuments(inDocuments.count)}</span>
          {figure(inDocuments.amount)}
        </div>
        <div className="settlement-total">
          <strong>{w.final}</strong>
          <strong>{figure(final)}</strong>
        </div>
        {carried !== 0 && (
          <div>
            <span>{w.carried}</span>
            {figure(carried)}
          </div>
        )}
        {parts.map((key) => (
          <div key={key}>
            <span>{w.open[key](open[key].count)}</span>
            {figure(
              key.startsWith('ledger') ? -open[key].amount : open[key].amount,
            )}
          </div>
        ))}
        <div className="settlement-total">
          <span>{w.gap}</span>
          {figure(settlement.gap)}
        </div>
      </div>
      {older.length > 0 && (
        <details data-settlement-older={older.length}>
          <summary>
            {w.older(older.length, older.filter((o) => o.open).length)}
          </summary>
          <p className="muted">{w.olderHelp}</p>
          <ul>
            {older.map(({ row, open: marked }) => (
              <li key={row.id}>
                <label>
                  <Checkbox
                    checked={marked}
                    disabled={busy}
                    aria-label={w.stillOpen(row.reference || row.date)}
                    onCheckedChange={(value) =>
                      onOpen(
                        row.id,
                        value === true,
                        value === true ? w.markedNote : w.unmarkedNote,
                      )
                    }
                  />
                  <span>{w.sides[row.side]}</span>
                  <bdi>{row.date}</bdi>
                  <bdi className="settlement-reference">{row.reference}</bdi>
                  {figure(row.amount)}
                </label>
              </li>
            ))}
          </ul>
        </details>
      )}
      <label className="settlement-carried">
        <span>{w.carriedLabel}</span>
        <Input
          dir="ltr"
          inputMode="decimal"
          value={typed}
          disabled={busy}
          aria-invalid={read === null}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={() => read !== null && read !== carried && onCarried(read)}
        />
        <span className="muted" role={read === null ? 'alert' : undefined}>
          {read === null ? w.carriedInvalid : w.carriedHelp}
        </span>
      </label>
    </section>
  );
}
