import type { ReactNode } from 'react';
import type { ResultAnchor } from '@/components/result-index';
import { resultIndexCopy } from '@/lib/i18n/result-index';
import { useI18n } from '@/lib/i18n/context';
import './result-outputs.css';

/**
 * Where a result is saved, downloaded, exported and printed (R3): after the
 * result's overview and its review area, before the explanation and the
 * evidence, so the reader finds them without passing every evidence row. The
 * section is drawn only with its result, so its commands go with it. Each
 * command keeps its own words, its conditions and the reason a closed one
 * gives; the section adds one heading the result index links to.
 */
export function ResultOutputs({
  anchor,
  children,
}: {
  anchor: ResultAnchor;
  children: ReactNode;
}) {
  const { lang } = useI18n();
  return (
    <section
      className="result-outputs"
      aria-labelledby={anchor.id}
      data-result-outputs=""
    >
      <h3 {...anchor}>{resultIndexCopy[lang].parts.outputs}</h3>
      <div className="result-outputs__actions">{children}</div>
    </section>
  );
}
