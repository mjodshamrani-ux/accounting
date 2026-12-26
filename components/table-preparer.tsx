import { useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import { prepareTableCopy } from '@/lib/i18n/prepare-table';
import { workerTask } from '@/lib/reconciliation/client';
import {
  preparationFormats,
  prepareFields,
  prepareOptions,
  prepareTable,
  preparedCsv,
  preparedTotals,
  suggestPreparation,
  type DateFormat,
  type NumberFormat,
  type PrepareChoice,
  type PrepareField,
} from '@/lib/reconciliation/prepare-table';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import './table-preparer.css';

// The report of any program, written onto the template of one upload slot. The
// accountant answers here; lib/reconciliation/prepare-table.ts does the work.
// The prepared file then enters through the slot's own upload, like any other.

const SHOWN = 12;
const CONSTANT = 'constant',
  EMPTY = 'empty',
  SIGN = 'sign';

export default function TablePreparer({
  headers,
  label,
  onClose,
  onUse,
}: {
  headers: readonly string[];
  label: string;
  onClose: () => void;
  onUse: (file: File) => void;
}) {
  const { lang, dir } = useI18n();
  const t = prepareTableCopy[lang];
  const id = useId();
  const [file, setFile] = useState<SourceFile>();
  const [choice, setChoice] = useState<PrepareChoice>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [typing, setTyping] = useState<Record<string, boolean>>({});
  const request = useRef<AbortController>(null);
  const named = (name: string) =>
    Object.hasOwn(t.fields, name) ? `${t.fields[name]} (${name})` : name;
  const wordLabel = (name: string) =>
    Object.hasOwn(t.options, name) ? `${t.options[name]} (${name})` : name;
  const fields = useMemo(() => prepareFields(headers), [headers]);
  const settled = useDeferredValue(choice);
  const table = useMemo(
    () => (file && settled ? prepareTable(file, headers, settled) : undefined),
    [file, headers, settled],
  );
  const formats = useMemo(
    () =>
      file && settled ? preparationFormats(file, headers, settled) : undefined,
    [file, headers, settled],
  );
  const totals = useMemo(
    () => (table && !table.problems.length ? preparedTotals(table) : []),
    [table],
  );

  async function open(blob: File) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setFile(undefined);
    setChoice(undefined);
    setTyping({});
    try {
      if (blob.size > MAX_FILE_BYTES) throw new Error('8 MB');
      const read = await workerTask<SourceFile>(
        'read',
        { name: blob.name, buffer: await blob.arrayBuffer() },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setFile(read);
      setChoice(suggestPreparation(read, headers));
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }
  const change = (next: Partial<PrepareChoice>) =>
    setChoice((now) => now && { ...now, ...next });
  function restart(sheet: number, header?: number) {
    if (!file) return;
    setTyping({});
    setChoice(suggestPreparation(file, headers, sheet, header));
  }
  function pick(field: PrepareField, value: string) {
    if (!choice) return;
    const constants = { ...choice.constants };
    delete constants[field.name];
    if (value === EMPTY || value === CONSTANT) constants[field.name] = '';
    setTyping({ ...typing, [field.name]: value === CONSTANT });
    change({
      constants,
      columns: {
        ...choice.columns,
        [field.name]: /^\d+$/.test(value) ? Number(value) : -1,
      },
      ...(field.name === 'Cash direction' ? { bySign: value === SIGN } : {}),
    });
  }
  const sheet = choice && file?.sheets[choice.sheet];
  const header = (choice && sheet?.rows[choice.header]) ?? [];
  const chosen = (field: PrepareField) => {
    const column = choice?.columns[field.name] ?? -1;
    if (field.name === 'Cash direction' && choice?.bySign) return SIGN;
    if (column >= 0) return String(column);
    if (typing[field.name]) return CONSTANT;
    return choice && Object.hasOwn(choice.constants, field.name) ? EMPTY : '';
  };
  // A program's own words, where the template accepts only some.
  const words = useMemo(() => {
    if (!file || !settled) return [];
    return fields.flatMap((field) => {
      const options = prepareOptions(headers, field.name);
      const column = settled.columns[field.name] ?? -1;
      if (!options || column < 0) return [];
      const found = new Map<string, number[]>(),
        out = new Set(settled.excluded);
      file.sheets[settled.sheet]?.rows.forEach((row, i) => {
        const value = (row[column] ?? '').trim();
        if (i <= settled.header || !value || out.has(i + 1)) return;
        if (options.includes(value)) return;
        const rows = found.get(value);
        if (rows) rows.push(i + 1);
        else found.set(value, [i + 1]);
      });
      return found.size
        ? [{ field, options, found: [...found].slice(0, 30) }]
        : [];
    });
  }, [file, settled, fields, headers]);
  const prepared = () =>
    new File(
      [preparedCsv(table!)],
      `${file!.name.replace(/\.\w+$/, '')}.prepared.csv`,
      { type: 'text/csv' },
    );
  function download() {
    const url = URL.createObjectURL(prepared()),
      a = document.createElement('a');
    a.href = url;
    a.download = prepared().name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const usable =
    !!table && settled === choice && !table.problems.length && !busy;
  const left = table?.skipped.filter((s) => s.reason !== 'title') ?? [];

  return (
    <Dialog open onOpenChange={(now) => !now && onClose()}>
      <DialogContent
        className="table-preparer reconciliation-workspace"
        dir={dir}
        lang={lang}
        data-table-preparer
      >
        <DialogTitle>
          {t.title} — {label}
        </DialogTitle>
        <DialogDescription>{t.intro}</DialogDescription>
        <label className="table-preparer__field">
          {t.choose}
          <input
            type="file"
            accept=".csv,.xlsx,.txt"
            data-prepare-file
            onChange={(e) => {
              const blob = e.target.files?.[0];
              if (blob) void open(blob);
            }}
          />
        </label>
        {busy && <output>{t.reading}</output>}
        {error && (
          <p role="alert">
            {t.unread}: <bdi>{error}</bdi>
          </p>
        )}
        {file && choice && (
          <>
            <div className="table-preparer__grid">
              {file.sheets.length > 1 && (
                <label className="table-preparer__field">
                  {t.sheet}
                  <select
                    value={choice.sheet}
                    onChange={(e) => restart(Number(e.target.value))}
                  >
                    {sheetChoices(file.sheets, hiddenSheetLabel[lang]).map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="table-preparer__field">
                {t.headerRow}
                <input
                  type="number"
                  min={1}
                  max={sheet?.rows.length}
                  value={choice.header + 1}
                  data-prepare-header
                  onChange={(e) => {
                    const at = Number(e.target.value) - 1;
                    if (sheet?.rows[at]) restart(choice.sheet, at);
                  }}
                />
              </label>
            </div>
            <h3>{t.columns}</h3>
            <ul className="table-preparer__columns">
              {fields.map((field) => {
                const value = chosen(field);
                return (
                  <li
                    key={field.name}
                    data-prepare-open={value ? undefined : ''}
                  >
                    <label htmlFor={`${id}-${field.name}`}>
                      {Object.hasOwn(t.fields, field.name) && (
                        <>{t.fields[field.name]} </>
                      )}
                      <bdi>{field.name}</bdi>
                    </label>
                    <select
                      id={`${id}-${field.name}`}
                      data-prepare-field={field.name}
                      value={value}
                      onChange={(e) => pick(field, e.target.value)}
                    >
                      <option value="">{t.pick}</option>
                      {header.map(
                        (name, i) =>
                          name.trim() && (
                            <option key={i} value={i}>
                              {name}
                            </option>
                          ),
                      )}
                      {field.name === 'Cash direction' && (
                        <option value={SIGN}>{t.bySign}</option>
                      )}
                      {field.kind !== 'amount' && field.kind !== 'number' && (
                        <option value={CONSTANT}>{t.constant}</option>
                      )}
                      {field.kind === 'text' && (
                        <option value={EMPTY}>{t.empty}</option>
                      )}
                    </select>
                    {value === CONSTANT &&
                      prepareOptions(headers, field.name) && (
                        <select
                          aria-label={t.typed(named(field.name))}
                          data-prepare-constant={field.name}
                          value={choice.constants[field.name] ?? ''}
                          onChange={(e) =>
                            change({
                              constants: {
                                ...choice.constants,
                                [field.name]: e.target.value,
                              },
                            })
                          }
                        >
                          <option value="">{t.pick}</option>
                          {prepareOptions(headers, field.name)!.map((o) => (
                            <option key={o} value={o}>
                              {wordLabel(o)}
                            </option>
                          ))}
                        </select>
                      )}
                    {value === CONSTANT &&
                      !prepareOptions(headers, field.name) && (
                        <input
                          type={field.kind === 'date' ? 'date' : 'text'}
                          aria-label={t.typed(named(field.name))}
                          data-prepare-constant={field.name}
                          value={choice.constants[field.name] ?? ''}
                          onChange={(e) =>
                            change({
                              constants: {
                                ...choice.constants,
                                [field.name]: e.target.value,
                              },
                            })
                          }
                        />
                      )}
                    {field.kind === 'amount' && /^\d/.test(value) && (
                      <label className="table-preparer__check">
                        <input
                          type="checkbox"
                          data-prepare-flip={field.name}
                          checked={choice.flip.includes(field.name)}
                          onChange={(e) =>
                            change({
                              flip: e.target.checked
                                ? [...choice.flip, field.name]
                                : choice.flip.filter((f) => f !== field.name),
                            })
                          }
                        />
                        {t.flip}
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
            {words.map(({ field, options, found }) => (
              <fieldset key={field.name}>
                <legend>{t.words(named(field.name))}</legend>
                <div className="table-preparer__grid">
                  {found.map(([word, rows]) => (
                    <div key={word} className="table-preparer__field">
                      <label className="table-preparer__field">
                        <bdi>{word}</bdi>
                        <select
                          data-prepare-word={word}
                          value={choice.values[field.name]?.[word] ?? ''}
                          onChange={(e) => {
                            const map = { ...choice.values[field.name] };
                            if (e.target.value) map[word] = e.target.value;
                            else delete map[word];
                            change({
                              values: { ...choice.values, [field.name]: map },
                            });
                          }}
                        >
                          <option value="">{t.wordsPick}</option>
                          {options.map((o) => (
                            <option key={o} value={o}>
                              {wordLabel(o)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button
                        variant="outline"
                        size="sm"
                        data-prepare-leave-word={word}
                        onClick={() =>
                          change({
                            excluded: [
                              ...new Set([...choice.excluded, ...rows]),
                            ],
                          })
                        }
                      >
                        {t.leaveWord(word)}
                      </Button>
                    </div>
                  ))}
                </div>
              </fieldset>
            ))}
            <h3>{t.formats}</h3>
            {formats &&
              ((!formats.date.proven && !choice.dateFormat) ||
                (!formats.number.proven && !choice.numberFormat)) && (
                <p>{t.formatAsk}</p>
              )}
            <div className="table-preparer__grid">
              <label className="table-preparer__field">
                {t.date}
                <select
                  data-prepare-date
                  value={
                    choice.dateFormat ??
                    (formats?.date.proven ? formats.date.candidates[0] : '')
                  }
                  onChange={(e) =>
                    change({
                      dateFormat: (e.target.value || undefined) as
                        | DateFormat
                        | undefined,
                    })
                  }
                >
                  <option value="">{t.pick}</option>
                  {(['ymd', 'dmy', 'mdy'] as const).map((f) => (
                    <option key={f} value={f}>
                      {t.dates[f]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="table-preparer__field">
                {t.number}
                <select
                  data-prepare-number
                  value={
                    choice.numberFormat ??
                    (formats?.number.proven ? formats.number.candidates[0] : '')
                  }
                  onChange={(e) =>
                    change({
                      numberFormat: (e.target.value || undefined) as
                        | NumberFormat
                        | undefined,
                    })
                  }
                >
                  <option value="">{t.pick}</option>
                  {(['dot', 'comma'] as const).map((f) => (
                    <option key={f} value={f}>
                      {t.numbers[f]}
                    </option>
                  ))}
                </select>
              </label>
              {!headers.includes('Cash direction') && (
                <label className="table-preparer__field">
                  {t.side}
                  <select
                    data-prepare-side
                    value={choice.side}
                    onChange={(e) => change({ side: Number(e.target.value) })}
                  >
                    <option value={-1}>{t.noSide}</option>
                    {header.map(
                      (name, i) =>
                        name.trim() && (
                          <option key={i} value={i}>
                            {name}
                          </option>
                        ),
                    )}
                  </select>
                </label>
              )}
            </div>
            <details>
              <summary>{t.only}</summary>
              <div className="table-preparer__grid">
                <label className="table-preparer__field">
                  {t.onlyField}
                  <select
                    data-prepare-only
                    value={Object.keys(choice.only)[0] ?? ''}
                    onChange={(e) =>
                      change({
                        only: e.target.value ? { [e.target.value]: '' } : {},
                      })
                    }
                  >
                    <option value="">{t.everyRow}</option>
                    {fields
                      .filter((f) => f.kind === 'text')
                      .map((f) => (
                        <option key={f.name} value={f.name}>
                          {named(f.name)}
                        </option>
                      ))}
                  </select>
                </label>
                {Object.entries(choice.only).map(([name, value]) => (
                  <label key={name} className="table-preparer__field">
                    {t.onlyValue}
                    <input
                      data-prepare-only-value
                      value={value}
                      onChange={(e) =>
                        change({ only: { [name]: e.target.value } })
                      }
                    />
                  </label>
                ))}
                <label className="table-preparer__field">
                  {t.periodField}
                  <select
                    data-prepare-period
                    value={choice.period?.field ?? ''}
                    onChange={(e) =>
                      change({
                        period: e.target.value
                          ? {
                              from: '',
                              to: '',
                              ...choice.period,
                              field: e.target.value,
                            }
                          : undefined,
                      })
                    }
                  >
                    <option value="">{t.everyRow}</option>
                    {fields
                      .filter((f) => f.kind === 'date')
                      .map((f) => (
                        <option key={f.name} value={f.name}>
                          {named(f.name)}
                        </option>
                      ))}
                  </select>
                </label>
                {choice.period &&
                  (['from', 'to'] as const).map((end) => (
                    <label key={end} className="table-preparer__field">
                      {t[end]}
                      <input
                        type="date"
                        data-prepare-period-end={end}
                        value={choice.period![end]}
                        onChange={(e) =>
                          change({
                            period: {
                              ...choice.period!,
                              [end]: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
              </div>
              {(['net', 'dropZero'] as const).map((key) => (
                <label key={key} className="table-preparer__check">
                  <input
                    type="checkbox"
                    data-prepare-option={key}
                    checked={choice[key]}
                    onChange={(e) => change({ [key]: e.target.checked })}
                  />
                  {t[key]}
                </label>
              ))}
            </details>
            <div aria-live="polite">
              {!!table?.problems.length && (
                <section
                  className="table-preparer__problems"
                  data-prepare-problems={table.problems.length}
                >
                  <h3>{t.problems(table.problems.length)}</h3>
                  <ul>
                    {table.problems.slice(0, SHOWN).map((p, i) => (
                      <li key={i} data-prepare-problem={p.code}>
                        <span>
                          {p.row > 0 && <>{t.row(p.row)}: </>}
                          {t.codes[p.code]}
                          {p.field && <> ({named(p.field)})</>}
                          {p.value && (
                            <>
                              : <bdi>{p.value}</bdi>
                            </>
                          )}
                        </span>
                        {p.row > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            data-prepare-leave={p.row}
                            onClick={() =>
                              change({
                                excluded: [
                                  ...new Set([...choice.excluded, p.row]),
                                ],
                              })
                            }
                          >
                            {t.leaveOut}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {table.problems.length > SHOWN && (
                    <p>{t.more(table.problems.length - SHOWN)}</p>
                  )}
                </section>
              )}
              {table && !table.problems.length && (
                <p data-prepare-ready={table.rows.length - 1}>
                  {t.ready(table.rows.length - 1)}
                  {table.zeros > 0 && <> · {t.zeros(table.zeros)}</>}
                </p>
              )}
            </div>
            {!!left.length && (
              <details data-prepare-skipped={left.length}>
                <summary>{t.skipped(left.length)}</summary>
                <ul>
                  {left.slice(0, 200).map((s) => (
                    <li key={s.row}>
                      {t.row(s.row)}: {t.reasons[s.reason]}
                      {s.text && (
                        <>
                          {' '}
                          — <bdi>{s.text}</bdi>
                        </>
                      )}
                      {s.reason === 'manual' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            change({
                              excluded: choice.excluded.filter(
                                (r) => r !== s.row,
                              ),
                            })
                          }
                        >
                          {t.restore}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                {left.length > 200 && <p>{t.more(left.length - 200)}</p>}
              </details>
            )}
            {table && !table.problems.length && (
              <>
                {!!totals.length && (
                  <>
                    <h3>{t.totals}</h3>
                    <dl className="table-preparer__totals" data-prepare-totals>
                      {totals.map(([name, value]) => (
                        <div key={name}>
                          <dt>
                            <bdi>{name}</bdi>
                          </dt>
                          <dd dir="ltr">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </>
                )}
                <h3>{t.preview}</h3>
                <div className="table-preparer__scroll">
                  <table>
                    <thead>
                      <tr>
                        {table.rows[0].map((name) => (
                          <th key={name} scope="col">
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.slice(1, 6).map((row, i) => (
                        <tr key={i}>
                          {row.map((value, c) => (
                            <td key={c}>
                              <bdi>{value}</bdi>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>{t.keep}</p>
              </>
            )}
          </>
        )}
        <div className="table-preparer__actions">
          <Button
            disabled={!usable}
            data-prepare-use
            onClick={() => onUse(prepared())}
          >
            {t.use}
          </Button>
          <Button
            variant="outline"
            disabled={!usable}
            data-prepare-download
            onClick={download}
          >
            {t.download}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {t.cancel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
