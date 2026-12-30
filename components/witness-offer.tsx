import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { witnessOfferCopy } from '@/lib/i18n/witness-offer';
import { headerLabels } from '@/lib/reconciliation/header-view';
import { provenNonMovements } from '@/lib/reconciliation/non-movement';
import { witnessOffer } from '@/lib/reconciliation/witness-offer';
import type { Mapping, SourceFile } from '@/lib/reconciliation/types';

const SHOWN = 8;
const reasons = Object.values(witnessOfferCopy).map(({ reason }) => reason);

/** What the running balance proves and the reading lacks. It is only offered:
 * nothing changes before the accountant takes it, and it can be undone. */
export default function WitnessOffer({
  file,
  mapping,
  decimals,
  formatInDoubt,
  onChange,
  onFormat,
}: {
  file: SourceFile;
  mapping: Mapping;
  decimals: number;
  formatInDoubt: boolean;
  onChange: (patch: Partial<Mapping>) => void;
  onFormat: (value: Mapping['numberFormat']) => void;
}) {
  const { lang } = useI18n();
  const t = witnessOfferCopy[lang];
  const sheet = file.sheets[mapping.sheet];
  const offer = useMemo(
    () =>
      sheet && !file.visual
        ? witnessOffer(sheet, mapping, formatInDoubt, () =>
            provenNonMovements(file, mapping, decimals),
          )
        : undefined,
    [file, sheet, mapping, decimals, formatInDoubt],
  );
  const left = Object.entries(mapping.excluded)
    .filter(([, reason]) => reasons.includes(reason))
    .map(([row]) => row);
  const undo = left.length > 0 && (
    <p className="hint" data-witness-left>
      {t.left(left.join(', '), left.length)}{' '}
      <button
        type="button"
        className="inline-link"
        onClick={() =>
          onChange({
            excluded: Object.fromEntries(
              Object.entries(mapping.excluded).filter(
                ([row]) => !left.includes(row),
              ),
            ),
          })
        }
      >
        {t.undo}
      </button>
    </p>
  );
  if (!offer) return undo || null;
  const { patch, leave, reading } = offer;
  const names = headerLabels(sheet, mapping.header);
  const name = (column: number) => names[column]?.trim() || String(column + 1);
  const balance = name(reading.balance);
  // One thing at a time: the lines are only sure once the columns are set, and
  // a format is asked for again after either of them changes.
  const kind = patch.mode ? 'columns' : leave.length ? 'lines' : 'format';
  return (
    <>
      {undo}
      <div className="panel stack" data-witness-offer={kind}>
        {kind === 'columns' && (
          <>
            <strong>{t.columnsTitle}</strong>
            <p className="hint">{t.columnsWhy(balance, reading.proofs)}</p>
            <p className="summary-line">
              {patch.mode === 'signed' ? (
                <>
                  {t.amount} <strong>{name(patch.amount!)}</strong>
                </>
              ) : (
                <>
                  {t.debit} <strong>{name(patch.debit!)}</strong>
                  {' · '}
                  {t.credit} <strong>{name(patch.credit!)}</strong>
                </>
              )}
              {patch.reference !== undefined && (
                <>
                  {' · '}
                  {t.number} <strong>{name(patch.reference)}</strong>
                </>
              )}
            </p>
          </>
        )}
        {kind === 'lines' && (
          <>
            <strong>{t.linesTitle(leave.length)}</strong>
            <p className="hint">
              {t.linesWhy(balance, leave.length)}
              {reading.below.some((row) => leave.includes(row + 1)) &&
                ` ${t.belowWhy}`}
            </p>
            <ul className="hint">
              {leave.slice(0, SHOWN).map((row) => (
                <li key={row}>
                  <strong>{t.row(row)}</strong>{' '}
                  <bdi>
                    {sheet.rows[row - 1]
                      .filter((value) => value.trim())
                      .join(' · ')
                      .slice(0, 120)}
                  </bdi>
                </li>
              ))}
              {leave.length > SHOWN && <li>{leave.slice(SHOWN).join(', ')}</li>}
            </ul>
          </>
        )}
        {kind === 'format' && (
          <>
            <strong>{t.formatTitle}</strong>
            <p className="hint">
              {t.formatWhy(balance, reading.proofs)}{' '}
              <bdi>
                {patch.numberFormat === 'dot' ? '1,234.50' : '1.234,50'}
              </bdi>
            </p>
          </>
        )}
        <div>
          <Button
            variant="outline"
            onClick={() => {
              if (kind === 'format') onFormat(patch.numberFormat!);
              else if (kind === 'columns') {
                const { numberFormat: _, ...columns } = patch;
                onChange(columns);
              } else
                onChange({
                  excluded: {
                    ...mapping.excluded,
                    ...Object.fromEntries(
                      leave.map((row) => [String(row), t.reason]),
                    ),
                  },
                });
            }}
          >
            {kind === 'format'
              ? t.takeFormat
              : kind === 'columns'
                ? t.takeColumns
                : t.leaveLines(leave.length)}
          </Button>
        </div>
      </div>
    </>
  );
}
