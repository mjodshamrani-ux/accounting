import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { confirmedReadingsCopy } from '@/lib/i18n/confirmed-readings';
import { openReadings } from '@/lib/reconciliation/confirmed-readings';
import type {
  ConfirmedReadings as Answers,
  Mapping,
  SourceFile,
} from '@/lib/reconciliation/types';

const KINDS = ['datesAbove', 'lowers'] as const;
/** Long lists are cut on screen; the answer still holds for every row. */
const shown = (rows: readonly number[]) =>
  rows.slice(0, 12).join(', ') + (rows.length > 12 ? ' …' : '');

/** Asks about rows the file leaves unsaid. Nothing is read until answered. */
export function ConfirmedReadings({
  file,
  mapping,
  decimals,
  onChange,
}: {
  file: SourceFile;
  mapping: Mapping;
  decimals: number;
  onChange: (patch: Partial<Mapping>) => void;
}) {
  const { lang } = useI18n();
  const t = confirmedReadingsCopy[lang];
  const open = useMemo(
    () => openReadings(file, mapping, decimals),
    [file, mapping, decimals],
  );
  const given = mapping.confirmed;
  const answer = (kind: (typeof KINDS)[number], rows?: number[]) => {
    const next: Answers = { ...given, [kind]: rows };
    if (!rows) delete next[kind];
    // Reading more lines, or fewer, asks about their payments again.
    if (kind === 'datesAbove') delete next.lowers;
    onChange({ confirmed: Object.keys(next).length ? next : undefined });
  };
  return KINDS.map((kind) => {
    const rows = open[kind];
    if (!rows.length && !given?.[kind]) return null;
    const held = given?.[kind]?.join() === rows.join();
    return (
      <div key={kind} className="stack" data-confirm-reading={kind}>
        {held ? (
          <p className="hint">
            {t[kind].done(shown(rows), rows.length)}{' '}
            <button
              type="button"
              className="inline-link"
              onClick={() => answer(kind)}
            >
              {t.undo}
            </button>
          </p>
        ) : (
          <>
            <strong>{t[kind].title}</strong>
            {rows.length > 0 && (
              <p className="hint">{t[kind].why(shown(rows), rows.length)}</p>
            )}
            <div>
              {rows.length > 0 ? (
                <Button variant="outline" onClick={() => answer(kind, rows)}>
                  {t[kind].yes}
                </Button>
              ) : (
                <Button variant="outline" onClick={() => answer(kind)}>
                  {t.undo}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    );
  });
}
