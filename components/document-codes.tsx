import { useId, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { useI18n } from '@/lib/i18n/context';
import { documentCodesCopy } from '@/lib/i18n/document-codes';
import {
  STATED_DOCUMENT_TYPES,
  documentCodes,
} from '@/lib/reconciliation/document-codes';
import type {
  Mapping,
  SourceFile,
  StatedDocumentType,
} from '@/lib/reconciliation/types';

/** Asks once what each document code of the file stands for. */
export function DocumentCodes({
  file,
  mapping,
  onChange,
}: {
  file: SourceFile;
  mapping: Mapping;
  onChange: (patch: Partial<Mapping>) => void;
}) {
  const { lang } = useI18n();
  const t = documentCodesCopy[lang];
  const id = useId();
  const { sheet, header, date } = mapping;
  const found = useMemo(
    () => documentCodes(file, { sheet, header, date } as Mapping),
    [file, sheet, header, date],
  );
  if (!found) return null;
  const meanings =
    mapping.documentTypes?.header === found.header
      ? mapping.documentTypes.meanings
      : {};
  // One press for all of them, and each can still be changed after it.
  const offered = found.codes.filter(
    ({ code, usual }) => usual && !meanings[code],
  );
  return (
    <fieldset className="stack" data-document-codes={found.codes.length}>
      <legend>{t.title}</legend>
      <p className="hint">{t.why}</p>
      {offered.length > 1 && (
        <div>
          <Button
            size="sm"
            variant="outline"
            data-take-usual={offered.length}
            onClick={() =>
              onChange({
                documentTypes: {
                  header: found.header,
                  meanings: {
                    ...meanings,
                    ...Object.fromEntries(
                      offered.map(({ code, usual }) => [code, usual!]),
                    ),
                  },
                },
              })
            }
          >
            {t.take}
          </Button>
        </div>
      )}
      {found.codes.map(({ code, rows, usual }) => (
        <div key={code} className="stack">
          <label htmlFor={`${id}-${code}`}>
            <bdi>{code}</bdi> · {t.rows(rows)}
          </label>
          <NativeSelect
            id={`${id}-${code}`}
            data-document-code={code}
            value={meanings[code] ?? ''}
            onChange={(e) => {
              const next = { ...meanings };
              if (e.target.value)
                next[code] = e.target.value as StatedDocumentType;
              else delete next[code];
              onChange({
                documentTypes: Object.keys(next).length
                  ? { header: found.header, meanings: next }
                  : undefined,
              });
            }}
          >
            <NativeSelectOption value="">{t.choose}</NativeSelectOption>
            {STATED_DOCUMENT_TYPES.map((role) => (
              <NativeSelectOption key={role} value={role}>
                {t.roles[role]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {usual && !meanings[code] && (
            <p className="hint">{t.usual(t.roles[usual])}</p>
          )}
        </div>
      ))}
    </fieldset>
  );
}
