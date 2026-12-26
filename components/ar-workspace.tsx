import { DomainEvidenceAssistant } from '@/components/domain-evidence-assistant';
import { AlignmentStrip } from '@/components/alignment-strip';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import { ResultIndex, useResultParts } from '@/components/result-index';
import { ResultOutputs } from '@/components/result-outputs';
import { arStrip } from '@/lib/alignment-strip';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useResultFocus } from '@/components/result-focus';
import { NoteHint, useDecisionFocus } from '@/components/decision-platform';
import {
  WorkspaceHeader,
  WorkspaceIntro,
  WorkspaceSourceHeading,
  WorkspaceGroupTitle,
  WorkspaceFileInput,
  WorkspaceSources,
  WorkspaceAdvanced,
  WorkspaceStart,
  WorkspaceExampleButton,
  WorkspaceExampleResult,
  useExampleSources,
} from './workspace-chrome';
import { openedSession, SessionSave } from '@/components/session-lock';
import { gaveUp, lockedName, lockedWith } from '@/lib/session-lock';
import { Button } from './ui/button';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import { decisionPlatformCopy } from '@/lib/i18n/decision-platform';
import { noteReady } from '@/lib/decision-platform';
import {
  prepareWorker,
  runWorkerOperation,
  workerTaskFor,
} from '@/lib/reconciliation/client';
import { AR_PREPARED_HEADERS } from '@/lib/reconciliation/prepare-templates';
import { money } from '@/lib/reconciliation/core';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import type {
  ArInput,
  ArReading,
  ArScope,
  ArResult,
  ArEvent,
  ArCase,
} from '@/lib/reconciliation/ar';
import {
  isArScopeReading,
  suggestArScopeReading,
} from '@/lib/reconciliation/ar';
import {
  arScopeDemo,
  arScopeDemoScope,
} from '@/lib/reconciliation/ar-scope-demo';
import {
  arDemo,
  arDemoReadings,
  arDemoScope,
} from '@/lib/reconciliation/ar-demo';
import {
  RecordFields,
  RecordPager,
  RecordRows,
} from '@/components/record-table';
import { pageOfRow, recordPage } from '@/lib/record-page';
import { EvidenceDrawer, ThreadSources } from '@/components/evidence-drawer';
import { useEvidenceThread } from '@/hooks/use-evidence-thread';
import { arThread } from '@/lib/evidence-thread';
import { evidenceThreadCopy } from '@/lib/i18n/evidence-thread';
import { StatusBadge } from '@/components/status-badge';
import { arCaseTone } from '@/lib/status-tone';
import { ScopeCard, Sentence } from '@/components/scope-card';
import { scopeCardCopy } from '@/lib/i18n/scope-card';
import { useDeclaredScope } from '@/hooks/use-declared-scope';
import type {
  DeclaredScopeRule,
  ScopeOrigin,
} from '@/lib/reconciliation/declared-scope';
import {
  AR_CARD_FIELDS,
  AR_CARD_HEADERS,
  arCardBlock,
  arCardHeaders,
  arCardKind,
  type ArCardField,
} from '@/lib/ar-scope-card';
import './clearing-workspace.css';
import { SheetPrint, useSheetPrint } from '@/components/reconciliation-sheet-print';
import { sheetPrintCopy } from '@/lib/i18n/sheet-print';
import './ar-workspace.css';

const workerTask = workerTaskFor({ workspace: 'ar' });
const columns = [
  'posting',
  'kind',
  'document',
  'date',
  'amount',
  'entity',
  'ledger',
  'customer',
  'account',
  'currency',
  'related',
  'description',
] as const;
const scopeColumns = [
  'parent',
  'posting',
  'kind',
  'document',
  'date',
  'amount',
  'related',
  'open',
  'description',
] as const;
const readingColumn = (reading: ArReading, key: string) => {
  const value: unknown = Reflect.get(reading, key);
  return typeof value === 'number' ? value : -1;
};
// The card «ما فهمناه من ملفاتك» (UX-5(d)): the currency starts from SAR,
// marked as the default, while no file writes it; the period takes only
// YYYY-MM-DD; the other fields are asked until the files agree on them.
const isoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const cardRules: DeclaredScopeRule<ArCardField>[] = AR_CARD_FIELDS.map(
  (field) =>
    field === 'currency'
      ? { field, fallback: 'SAR' }
      : field === 'start' || field === 'end'
        ? { field, accepts: isoDate }
        : { field },
);
const cardColumns = AR_CARD_FIELDS.map((field) => ({
  field,
  header: AR_CARD_HEADERS[field],
}));
const freshOrigins = () =>
  Object.fromEntries(
    cardRules.map((r) => [
      r.field,
      r.fallback === undefined ? 'question' : 'default',
    ]),
  ) as Record<ArCardField, ScopeOrigin>;
// What each side gives the card, as its reader reads it. A printed
// statement is read by the worker at the run, not before: before the run
// it has no sheets to read and its headers name no column (arCardHeaders),
// and after a run it is held without sheets at all, so the card is given
// only files that hold sheets.
const cardFilesOf = (files: readonly (SourceFile | null)[]) =>
  files.map((file) => (file && Array.isArray(file.sheets) ? file : null));
const cardSheets = (readings: readonly ArReading[]) =>
  readings.map((r) => (r as { sheet?: number }).sheet ?? 0);
const cardHeadersOf = (
  files: readonly (SourceFile | null)[],
  readings: readonly ArReading[],
) => readings.map((r, side) => arCardHeaders(files[side], r));
const cardBlocksOf = (
  files: readonly (SourceFile | null)[],
  readings: readonly ArReading[],
) => readings.map((r, side) => arCardBlock(files[side], r));
const freshReading = (side: number): ArReading => ({
  ...arDemoReadings[side],
  ...Object.fromEntries(columns.map((k) => [k, -1])),
  confirmed: false,
});
// A printed customer statement (ar-statement-pdf-1) has no columns to map:
// the worker reads its sections from the PDF; the accountant confirms its role.
const statementReading = () =>
  ({
    family: 'ar-statement-pdf-1',
    role: 'company-issued-customer-statement',
    perspective: 'seller-receivable',
    basis: 'original-movement',
    confirmed: false,
  }) as unknown as ArReading;
const isStatementReading = (reading: ArReading) =>
  (reading as { family?: string }).family === 'ar-statement-pdf-1';
async function pdfSource(file: File): Promise<SourceFile> {
  const original = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', original);
  return {
    name: file.name,
    sha256: [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(''),
    original,
    sheets: [],
  };
}
const freshScope = (): ArScope => ({
  entity: '',
  ledger: '',
  customer: '',
  account: '',
  currency: 'SAR',
  start: '',
  end: '',
  confirmed: false,
});
function download(bytes: ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// The sheet on paper (UX-6(d)), composed on the page by the function the
// worker writes the workbook's first sheet with, from the state and result
// the export sends.
const composeSheet = async (
  { state, result }: { state: ArInput; result: ArResult },
  language: 'ar' | 'en',
) =>
  (await import('@/lib/reconciliation/ar-sheet')).arSheet(
    state,
    result,
    language,
  );

export function ArWorkspace({
  active,
  onBack,
}: {
  active: boolean;
  onBack: () => void;
}) {
  const { t: catalogue, lang } = useI18n(),
    t = catalogue.arDocuments;
  const [files, setFiles] = useState<[SourceFile | null, SourceFile | null]>([
    null,
    null,
  ]);
  const [readings, setReadings] = useState<[ArReading, ArReading]>([
    freshReading(0),
    freshReading(1),
  ]);
  // The card's scope and where each value came from (UX-5(d)): a new file,
  // sheet, family or column mapping changes what the sides say; what they
  // agree on fills the fields the accountant has not entered, and a value
  // it changes drops the confirmation.
  const cardFiles = useMemo(() => cardFilesOf(files), [files]),
    cardHeaders = useMemo(
      () => cardHeadersOf(files, readings),
      [files, readings],
    ),
    cardBlocks = useMemo(() => cardBlocksOf(files, readings), [files, readings]);
  const card = useDeclaredScope({
    initial: () => ({ scope: freshScope(), origins: freshOrigins() }),
    rules: cardRules,
    columns: cardColumns,
    files: cardFiles,
    sheets: cardSheets(readings),
    labels: t.sides,
    headers: cardHeaders,
    blocks: cardBlocks,
  });
  const { scope, origins, suggestions } = card;
  const [events, setEvents] = useState<ArEvent[]>([]),
    [result, setResult] = useState<ArResult | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [note, setNote] = useState(''),
    [page, setPage] = useState(0),
    [inventoryPage, setInventoryPage] = useState(0);
  const [memberPages, setMemberPages] = useState<Record<string, number>>({});
  const controller = useRef<AbortController | null>(null),
    serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
      controller.current?.abort();
    },
    [],
  );
  function invalidate() {
    setResult(null);
    setEvents([]);
    setNote('');
    setError(false);
    setPage(0);
    setInventoryPage(0);
    setMemberPages({});
  }
  function install(value: { state: ArInput; result: ArResult }) {
    setFiles(value.state.files);
    setReadings(value.state.readings);
    card.install(
      value.state.scope,
      cardFilesOf(value.state.files),
      cardSheets(value.state.readings),
      cardBlocksOf(value.state.files, value.state.readings),
      cardHeadersOf(value.state.files, value.state.readings),
    );
    setEvents(value.state.events);
    setResult(value.result);
    setPage(0);
    setInventoryPage(0);
    setMemberPages({});
  }
  // A run, an example or a restored session takes the reader to the result;
  // a decision inside the result does not (UX-2).
  const { heading: resultHeading, reveal } = useResultFocus();
  const resultParts = useResultParts(['summary', 'figures', 'cases', 'outputs', 'explain', 'evidence']);
  const shown: typeof install = (v) => {
    install(v);
    reveal();
  };
  // What an example loaded, so its result says its data is fictional.
  const example = useExampleSources(files);
  const showExample: typeof shown = (v) => {
    shown(v);
    example.mark(v.state.files);
  };
  // An example that only loads sources takes the reader to what it loaded.
  const { heading: loadedHeading, reveal: revealLoaded } = useResultFocus();
  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    const id = ++serial.current,
      control = new AbortController();
    controller.current = control;
    setBusy(true);
    setError(false);
    try {
      await prepareWorker();
      if (control.signal.aborted) return;
      await work(control.signal);
    } catch (error) {
      if (
        id === serial.current &&
        !control.signal.aborted &&
        !gaveUp(error)
      ) setError(true);
    } finally {
      if (id === serial.current) {
        setBusy(false);
        controller.current = null;
      }
    }
  }
  const input = (): ArInput => ({
    files: files as ArInput['files'],
    readings,
    scope,
    events,
  });
  const printed = useMemo(
    () =>
      files[0] && files[1] && result
        ? {
            state: {
              files: files as ArInput['files'],
              readings,
              scope,
              events,
            },
            result,
          }
        : null,
    [files, readings, scope, events, result],
  );
  const paper = useSheetPrint(printed, lang, composeSheet);
  function cancel() {
    serial.current++;
    controller.current?.abort();
    controller.current = null;
    setBusy(false);
  }
  const unknown = scopeCardCopy[lang].unknown;
  // A value inside a sentence, isolated so mixed scripts keep their order;
  // a date, a code or a ledger is never split across lines.
  const scopeValue = (v: string, whole = false) => (
    <bdi className={whole ? 'scope-card__whole' : undefined}>
      {v || unknown}
    </bdi>
  );
  // The rows the card read on one side: as many as any scope field read.
  const rowsReadOn = (label: string) =>
    Math.max(
      0,
      ...AR_CARD_FIELDS.flatMap((k) =>
        suggestions[k].read.filter((r) => r.label === label).map((r) => r.rows),
      ),
    );
  async function upload(side: 0 | 1, file: File) {
    // Only the customer statement may be a PDF; the ledger stays a table.
    const pdf = side === 1 && /\.pdf$/i.test(file.name);
    if (
      file.size > MAX_FILE_BYTES ||
      !(pdf || /\.(csv|xlsx)$/i.test(file.name))
    ) {
      recordQciPreReadRejection({
        workspace: 'ar',
        subfamily: pdf ? 'ar-statement-pdf' : 'default',
        file,
        maxBytes: MAX_FILE_BYTES,
      });
      setError(true);
      return;
    }
    await perform(async (signal) => {
      const source = pdf
        ? await pdfSource(file)
        : await workerTask<SourceFile>(
            'read',
            { name: file.name, buffer: await file.arrayBuffer() },
            signal,
          );
      if (signal.aborted) return;
      const next = [...files] as typeof files;
      next[side] = source;
      setFiles(next);
      // A new file's reading starts unconfirmed, as do a new family, sheet
      // or column below: that alone leaves the one box unticked until the
      // accountant confirms again (the card's own scope confirmation drops
      // only when a value changes).
      setReadings((previous) => {
        const next = [...previous] as typeof readings;
        next[side] = pdf
          ? statementReading()
          : isArScopeReading(previous[side])
            ? suggestArScopeReading(source, side)
            : freshReading(side);
        return next;
      });
      invalidate();
    });
  }
  const check = () =>
    perform(async (signal) =>
      shown(await workerTask('ar-reconcile', input(), signal)),
    );
  // The decision platform (UX-3): a decision needs a review reason of eight
  // characters, as the engine requires, and the sentence under the reason
  // says so; after a decision the focus returns to the pair's heading, on
  // the page that shows it, not to the page.
  const hint = useId(),
    caseHeading = useId(),
    settle = useDecisionFocus();
  const headingAt = (at: number) => `${caseHeading}-${at}`;
  const decide = (action: ArEvent['action'], target: ArCase) =>
    perform(async (signal) => {
      const value = await workerTask<{ state: ArInput; result: ArResult }>(
        'ar-reconcile',
        {
          ...input(),
          events: [
            ...events,
            {
              context: result!.context,
              at: new Date().toISOString(),
              action,
              ids: target.ids,
              note,
            },
          ],
        },
        signal,
      );
      install(value);
      const at = value.result.cases.findIndex((c) => c.id === target.id);
      if (at < 0) return;
      setPage(pageOfRow(at));
      settle(headingAt(at));
    });
  // Each case opens the movements the engine put in it, from either record
  // (UX-10). The cases keep their own page, which a decision moves to the
  // pair it changed; the way back takes them to the case's page.
  const thread = useEvidenceThread(active, result),
    words = evidenceThreadCopy[lang],
    opened =
      result && thread.open?.table === 'cases'
        ? { at: thread.open.at, case: result.cases[thread.open.at] }
        : null;
  const rowById = new Map(result?.rows.map((r) => [r.id, r]));
  if (!active) return null;
  const casesShown = recordPage(result?.cases.length ?? 0, page);
  return (
    <main
      className="app-shell clearing-workspace ar-workspace reconciliation-workspace"
      data-ar-workspace
      aria-busy={busy}
    >
      <WorkspaceHeader
        onBack={onBack}
        backLabel={t.back}
        disabled={busy}
        hasWork={files.some(Boolean)}
      />
      <WorkspaceIntro title={t.title} intro={t.intro} detail={t.introDetail}>
        <p>{t.limits}</p>
        <p>{t.pdfLimits}</p>
      </WorkspaceIntro>
      <fieldset disabled={busy}>
        <WorkspaceStart>
          <div className="clearing-actions workspace-toolbar">
            <WorkspaceExampleButton variant="outline"
              onClick={() =>
                perform((signal) =>
                  runWorkerOperation(
                    {
                      workspace: 'ar',
                      operation: 'compare',
                      phase: 'compare',
                      subfamily: 'default',
                      example_state: 'example',
                    },
                    async (workerTask) => {
                      const source: SourceFile[] = [];
                      for (const demo of arDemo())
                        source.push(await workerTask('read', demo, signal));
                      showExample(
                        await workerTask(
                          'ar-reconcile',
                          {
                            files: source,
                            readings: arDemoReadings,
                            scope: arDemoScope,
                            events: [],
                          },
                          signal,
                        ),
                      );
                    },
                  ),
                )
              }
            >
              {t.sample}
            </WorkspaceExampleButton>
            <WorkspaceExampleButton
              onClick={() =>
                perform((signal) =>
                  runWorkerOperation(
                    {
                      workspace: 'ar',
                      operation: 'read',
                      phase: 'read',
                      subfamily: 'ar-scope-details',
                      example_state: 'example',
                    },
                    async (workerTask) => {
                      const sources: SourceFile[] = [];
                      for (const demo of arScopeDemo())
                        sources.push(await workerTask('read', demo, signal));
                      const loaded: [ArReading, ArReading] = [
                        suggestArScopeReading(sources[0], 0),
                        suggestArScopeReading(sources[1], 1),
                      ];
                      setFiles(sources as ArInput['files']);
                      example.mark(sources);
                      setReadings(loaded);
                      card.install(
                        { ...arScopeDemoScope },
                        sources,
                        cardSheets(loaded),
                        cardBlocksOf(sources, loaded),
                        cardHeadersOf(sources, loaded),
                      );
                      invalidate();
                      revealLoaded();
                    },
                  ),
                )
              }
            >
              {t.scopeSample}
            </WorkspaceExampleButton>
            <label>
              {t.restore}
              <input
                type="file"
                accept=".json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) {
                    void perform(async (signal) =>
                      shown(
                        await workerTask(
                          'ar-restore',
                          {
                            buffer: await openedSession(
                              file,
                              32 * 1024 * 1024,
                              'AR_SESSION',
                            ),
                          },
                          signal,
                        ),
                      ),
                    );
                  }
                }}
              />
            </label>
          </div>
        </WorkspaceStart>
        <WorkspaceGroupTitle kind="sources" />
        <WorkspaceSources
          primaryIndices={[0, 1]}
          primaryReady={!!(files[0] && files[1])}
        >
          {[0, 1].map((value) => {
            const side = value as 0 | 1,
              source = files[side],
              r = readings[side];
            return (
              <section
                className="workspace-source"
                key={side}
                data-testid={`ar-source-${side}`}
              >
                <h2
                  ref={side === 0 ? loadedHeading : undefined}
                  tabIndex={side === 0 ? -1 : undefined}
                  data-result-heading={side === 0 ? 'loaded' : undefined}
                >
                  <WorkspaceSourceHeading>
                    {t.sides[side]}
                  </WorkspaceSourceHeading>
                </h2>
                <label>
                  {t.sides[side]}
                  <WorkspaceFileInput
                    aria-label={t.sides[side]}
                    template={AR_PREPARED_HEADERS}
                    type="file"
                    accept={side === 1 ? '.csv,.xlsx,.pdf' : '.csv,.xlsx'}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) void upload(side, file);
                    }}
                  />
                </label>
                {source && isStatementReading(r) && (
                  <>
                    <h3>{source.name}</h3>
                    <p data-ar-statement-pdf>{t.pdfStatement}</p>
                    <p>{t.pdfReading}</p>
                  </>
                )}
                {source && !isStatementReading(r) && (
                  <>
                    <h3>{source.name}</h3>
                    <label>
                      {t.sides[side]}: {t.family}
                      <select
                        aria-label={`${t.sides[side]}: ${t.family}`}
                        value={
                          isArScopeReading(r)
                            ? 'ar-scope-details-1'
                            : 'ar-limited-1'
                        }
                        onChange={(event) => {
                          const next = [...readings] as typeof readings;
                          next[side] =
                            event.target.value === 'ar-scope-details-1'
                              ? suggestArScopeReading(source, side, r.sheet)
                              : { ...freshReading(side), sheet: r.sheet };
                          setReadings(next);
                          invalidate();
                        }}
                      >
                        <option value="ar-limited-1">{t.rowFamily}</option>
                        <option value="ar-scope-details-1">
                          {t.scopeFamily}
                        </option>
                      </select>
                    </label>
                    <label>
                      {t.sides[side]}: {t.sheet}
                      <select
                        aria-label={`${t.sides[side]}: ${t.sheet}`}
                        value={r.sheet}
                        onChange={(event) => {
                          const next = [...readings] as typeof readings;
                          next[side] = isArScopeReading(r)
                            ? suggestArScopeReading(
                                source,
                                side,
                                Number(event.target.value),
                              )
                            : {
                                ...freshReading(side),
                                sheet: Number(event.target.value),
                              };
                          setReadings(next);
                          invalidate();
                        }}
                      >
                        {sheetChoices(source.sheets, hiddenSheetLabel[lang]).map(([value, name]) => (
                          <option key={value} value={value}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {isArScopeReading(r) && (
                      <>
                        <p>{t.scopeReading}</p>
                        <label>
                          {t.sides[side]}: {t.detailHeader}
                          <input
                            aria-label={`${t.sides[side]}: ${t.detailHeader}`}
                            type="number"
                            min={1}
                            max={20030}
                            value={r.header + 1}
                            onChange={(event) => {
                              const next = [...readings] as typeof readings;
                              next[side] = {
                                ...r,
                                header: Number(event.target.value) - 1,
                                confirmed: false,
                              };
                              setReadings(next);
                              invalidate();
                            }}
                          />
                        </label>
                        <WorkspaceAdvanced summary={t.scopeHeader}>
                          <div className="clearing-scroll">
                            <table>
                              <thead>
                                <tr>
                                  <th>{t.row}</th>
                                  <th>{t.sourceEvidence}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {source.sheets[r.sheet]?.rows
                                  .slice(0, Math.max(0, Math.min(r.header, 30)))
                                  .map((values, index) => (
                                    <tr key={index}>
                                      <td>{index + 1}</td>
                                      <td data-record-wrap>
                                        <RecordFields values={values} />
                                      </td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        </WorkspaceAdvanced>
                      </>
                    )}
                    <div className="clearing-grid">
                      {(isArScopeReading(r) ? scopeColumns : columns).map(
                        (key) => (
                          <label key={key}>
                            {t.sides[side]}: {t.fields[key]}
                            <select
                              aria-label={`${t.sides[side]}: ${t.fields[key]}`}
                              value={readingColumn(r, key)}
                              onChange={(event) => {
                                const next = [...readings] as typeof readings;
                                next[side] = {
                                  ...r,
                                  [key]: Number(event.target.value),
                                  confirmed: false,
                                } as ArReading;
                                setReadings(next);
                                invalidate();
                              }}
                            >
                              <option value={-1}>
                                {key === 'related' ||
                                key === 'description' ||
                                key === 'open'
                                  ? t.optional
                                  : t.column}
                              </option>
                              {(
                                source.sheets[r.sheet]?.rows[r.header] ?? []
                              ).map((heading, index) => (
                                <option key={index} value={index}>
                                  {index + 1}: {heading}
                                </option>
                              ))}
                            </select>
                          </label>
                        ),
                      )}
                    </div>
                    {isArScopeReading(r) && <p>{t.openLimit}</p>}
                  </>
                )}
              </section>
            );
          })}
        </WorkspaceSources>
        <ScopeCard
          hidden={!(files[0] && files[1])}
          summary={
            <Sentence
              parts={t.cardSummary(
                scopeValue(scope.entity),
                scopeValue(scope.ledger, true),
                scopeValue(scope.customer, true),
                scopeValue(scope.account, true),
                scopeValue(scope.start, true),
                scopeValue(scope.end, true),
                scopeValue(scope.currency, true),
                ([0, 1] as const)
                  .map((side) =>
                    t.cardRead(
                      t.sides[side],
                      arCardKind(files[side], readings[side]),
                      rowsReadOn(t.sides[side]),
                    ),
                  )
                  .join(t.cardReadJoin),
              )}
            />
          }
          rows={AR_CARD_FIELDS.map((k) => ({
            key: k,
            label: k === 'start' || k === 'end' ? t[k] : t.fields[k],
            origin: origins[k],
            value: scope[k],
            fixed: false,
            suggestion: suggestions[k],
            control: (describedBy: string) => (
              <input
                aria-label={k === 'start' || k === 'end' ? t[k] : t.fields[k]}
                aria-describedby={describedBy}
                type={k === 'start' || k === 'end' ? 'date' : 'text'}
                value={scope[k]}
                onChange={(event) => {
                  card.edit(k, event.target.value);
                  invalidate();
                }}
              />
            ),
          }))}
          confirm={
            <label className="scope-card__confirm">
              <input
                type="checkbox"
                checked={readings.every((r) => r.confirmed) && scope.confirmed}
                onChange={(event) => {
                  const confirmed = event.target.checked;
                  setReadings(
                    (previous) =>
                      previous.map((r) => ({
                        ...r,
                        confirmed,
                      })) as typeof readings,
                  );
                  card.confirm(confirmed);
                  invalidate();
                }}
              />
              <span>
                <Sentence
                  parts={t.cardConfirm(
                    scopeValue(scope.entity),
                    scopeValue(scope.customer, true),
                    scopeValue(scope.start, true),
                    scopeValue(scope.end, true),
                  )}
                />
              </span>
            </label>
          }
        />
        <Button
          disabled={
            !files[0] ||
            !files[1] ||
            !readings.every((r) => r.confirmed) ||
            !scope.confirmed
          }
          onClick={check}
        >
          {t.run}
        </Button>
      </fieldset>
      {busy && (
        <output>
          {t.working}
          <Button variant="outline" onClick={cancel}>
            {t.cancel}
          </Button>
        </output>
      )}
      {error && (
        <>
          <p role="alert">{t.error}</p>
          <QciDiagnosticReport
            workspace="ar"
            variant="error"
            exampleState={example.active ? 'example' : 'real'}
          />
        </>
      )}
      {result && (
        <section>
          <h2 {...resultParts.anchor('summary')} ref={resultHeading} tabIndex={-1} data-result-heading="result">{t.results}</h2>
          <WorkspaceExampleResult shown={example.active} />
          <AlignmentStrip
            strip={arStrip(result)}
            sides={[t.sides[0], t.sides[1]]}
            decimals={result.decimals}
            reason={(code) => t.reason[code as keyof typeof t.reason] ?? code}
            missing={t.unavailableTotal}
          />
          <QciDiagnosticReport
            workspace="ar"
            variant="result"
            phase="review"
            resultStatus={
              result.status ??
              (result.inventory.some((r) => r.kind === 'error')
                ? 'source-error'
                : result.cases.every((c) => c.status === 'matched')
                  ? 'matched'
                  : 'review')
            }
            exampleState={example.active ? 'example' : 'real'}
          />
          <ResultIndex map={resultParts} />
          <p>{t.coverage}</p>
          {result.status === 'source-error' && (
            <output data-ar-status>{t.sourceErrors}</output>
          )}
          {result.statement && (
            <section data-ar-statement-sections>
              <h3>{t.sections}</h3>
              <div className="clearing-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t.section}</th>
                      <th>{t.fields.customer}</th>
                      <th>{t.customerName}</th>
                      <th>{t.fields.account}</th>
                      <th>{t.fields.currency}</th>
                      <th>{t.period}</th>
                      <th>{t.pages}</th>
                      <th>{t.detailLines}</th>
                      <th>{t.sectionStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.statement.sections.map((s, i) => (
                      <tr key={i} data-ar-section={i + 1}>
                        <td>{i + 1}</td>
                        <td>{s.scope?.customer ?? '—'}</td>
                        <td>{s.name || '—'}</td>
                        <td>{s.scope?.account ?? '—'}</td>
                        <td>{s.scope?.currency ?? '—'}</td>
                        <td>
                          <bdi>
                            {s.scope ? `${s.scope.start} – ${s.scope.end}` : '—'}
                          </bdi>
                        </td>
                        <td>{s.pages.join(', ')}</td>
                        <td>{s.lines}</td>
                        <td data-ar-section-status>
                          {s.compared
                            ? t.sectionCompared
                            : s.scope
                              ? t.sectionOther
                              : t.sectionUnreadable}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.sourceIssues?.length ? (
                <>
                  <h3>{t.holds}</h3>
                  <ul data-ar-holds>
                    {result.sourceIssues.map((issue, i) => {
                      const first = result.inventory.find(
                        (item) => item.inventoryId === issue.inventoryIds[0],
                      );
                      return (
                        <li key={i} data-ar-hold={issue.code}>
                          {t.issue[issue.code as keyof typeof t.issue] ??
                            t.issue.other}
                          {first && (
                            <>
                              {' '}
                              · {t.sides[first.side]}{' '}
                              {first.pdf
                                ? `${t.page} ${first.pdf.page} · ${t.line} ${first.pdf.line}`
                                : `${t.row} ${first.row}`}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : null}
            </section>
          )}
          <div {...resultParts.anchor('figures')} className="clearing-grid" data-testid="ar-metrics">
            {/* What the strip says (matched documents, each record's total)
                is not repeated here (UX-4). */}
            {[
              [t.valid, result.rows.length],
              [
                t.errors,
                result.inventory.filter((i) => i.kind === 'error').length,
              ],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <span>{label}</span>
                <strong style={{ display: 'block' }}>{value}</strong>
              </div>
            ))}
          </div>
          <fieldset {...resultParts.anchor('cases')} disabled={busy}>
            <label>
              {t.note}
              <textarea
                aria-label={t.note}
                aria-describedby={hint}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <NoteHint id={hint} note={note} label={t.note}>
              {decisionPlatformCopy[lang].receivables}
            </NoteHint>
            {result.cases.slice(casesShown.from, casesShown.to).map((c, i) => (
              <article
                key={c.id}
                data-testid="ar-case"
                className="ar-case"
                {...thread.mark('cases', casesShown.from + i)}
              >
                <div
                  className="ar-case-heading"
                  id={headingAt(casesShown.from + i)}
                  tabIndex={-1}
                  data-decision-item
                >
                  <h3>
                    {t.kind[c.kind]}: {c.document}
                  </h3>
                  <StatusBadge tone={arCaseTone(c.status)} status={c.status}>
                    {c.status === 'matched'
                      ? c.basis === 'human-confirmation'
                        ? t.human
                        : t.automatic
                      : t.review}{' '}
                    · {t.reason[c.reason]}
                  </StatusBadge>
                  <Button
                    variant="outline"
                    {...thread.way('cases', casesShown.from + i)}
                    onClick={() => thread.show('cases', casesShown.from + i)}
                  >
                    {words.way}
                    <span className="sr-only">
                      {' · '}
                      {t.kind[c.kind]}: {c.document}
                    </span>
                  </Button>
                </div>
                <ul className="ar-case-members">
                  {c.ids
                    .slice(
                      recordPage(c.ids.length, memberPages[c.id] ?? 0).from,
                      recordPage(c.ids.length, memberPages[c.id] ?? 0).to,
                    )
                    .map((id) => {
                      const r = rowById.get(id)!;
                      return (
                        <li key={id}>
                          <div className="ar-member-heading">
                            <span>{t.sides[r.side]}</span>
                            <span className="ar-member-amount" dir="ltr">
                              {money(r.amount, result.decimals)}
                            </span>
                          </div>
                          <dl className="ar-member-meta">
                            {r.pdf ? (
                              <div>
                                <dt>{t.page}</dt>
                                <dd>
                                  {r.pdf.page} · {t.line} {r.pdf.line}
                                </dd>
                              </div>
                            ) : (
                              <>
                                <div>
                                  <dt>{t.row}</dt>
                                  <dd>{r.row}</dd>
                                </div>
                                <div>
                                  <dt>{t.fields.posting}</dt>
                                  <dd>{r.posting}</dd>
                                </div>
                              </>
                            )}
                            <div>
                              <dt>{t.fields.date}</dt>
                              <dd>
                                <bdi>{r.date}</bdi>
                              </dd>
                            </div>
                            {r.related && (
                              <div>
                                <dt>{t.fields.related}</dt>
                                <dd>{r.related}</dd>
                              </div>
                            )}
                          </dl>
                          {r.description && (
                            <p className="ar-member-description">
                              {r.description}
                            </p>
                          )}
                          {r.originalRaw !== undefined && (
                            <details className="ar-source-evidence">
                              <summary>{t.sourceEvidence}</summary>
                              <dl>
                                <dt>{t.originalRaw}</dt>
                                <dd>{r.originalRaw}</dd>
                                <dt>{t.openRaw}</dt>
                                <dd>{r.openBalanceRaw || '—'}</dd>
                                <dt>{t.fields.parent}</dt>
                                <dd>{r.parentScopeId ?? '—'}</dd>
                              </dl>
                              <p>{t.openLimit}</p>
                              {r.inheritedSourceCells &&
                              Object.keys(r.inheritedSourceCells).length ? (
                                <div className="clearing-scroll">
                                  <table>
                                    <thead>
                                      <tr>
                                        <th>{t.inherited}</th>
                                        <th>{t.sourceEvidence}</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {Object.entries(
                                        r.inheritedSourceCells,
                                      ).map(([field, cell]) => (
                                        <tr key={field}>
                                          <td>
                                            {t.fields[
                                              field as keyof typeof t.fields
                                            ] ?? field}
                                            : {cell.raw}
                                          </td>
                                          <td>
                                            {cell.sheetName} · {t.row}{' '}
                                            {cell.row} · {t.column}{' '}
                                            {cell.column}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : null}
                            </details>
                          )}
                        </li>
                      );
                    })}
                </ul>
                <RecordPager
                  label={`${t.kind[c.kind]}: ${c.document}`}
                  length={c.ids.length}
                  page={memberPages[c.id] ?? 0}
                  onPage={(to) =>
                    setMemberPages({ ...memberPages, [c.id]: to })
                  }
                />
                {c.note && <p>{c.note}</p>}
                {c.status === 'matched' ? (
                  <Button
                    variant="outline"
                    data-decision-action="reopen"
                    data-decision-target={headingAt(casesShown.from + i)}
                    aria-describedby={`${hint} ${headingAt(casesShown.from + i)}`}
                    disabled={!noteReady(note)}
                    onClick={() => decide('reopen', c)}
                  >
                    {t.reopen}
                  </Button>
                ) : (
                  ['unverified-document-role', 'reopened'].includes(
                    c.reason,
                  ) && (
                    <Button
                      data-decision-action="accept"
                      data-decision-target={headingAt(casesShown.from + i)}
                      aria-describedby={`${hint} ${headingAt(casesShown.from + i)}`}
                      disabled={!noteReady(note)}
                      onClick={() => decide('accept', c)}
                    >
                      {t.accept}
                    </Button>
                  )
                )}
              </article>
            ))}
            <RecordPager
              label={t.results}
              length={result.cases.length}
              page={page}
              onPage={setPage}
            />
          </fieldset>
          {opened?.case && (
            <EvidenceDrawer
              report={
                <QciDiagnosticReport
                  workspace="ar"
                  variant="result"
                  placement="row"
                  phase="review"
                  resultStatus={
                    result.status ??
                    (result.inventory.some((r) => r.kind === 'error')
                      ? 'source-error'
                      : result.cases.every((c) => c.status === 'matched')
                        ? 'matched'
                        : 'review')
                  }
                  exampleState={example.active ? 'example' : 'real'}
                />
              }
              id={thread.id}
              headingRef={thread.heading}
              heading={`${words.heading} · ${t.kind[opened.case.kind]}: ${opened.case.document}`}
              back={words.back}
              onBack={() => {
                setPage(pageOfRow(opened.at));
                thread.back();
              }}
            >
              <ThreadSources
                thread={arThread(result, opened.at)}
                role={(s) => t.sides[s.source]}
              />
            </EvidenceDrawer>
          )}
          <ResultOutputs anchor={resultParts.anchor('outputs')}>
            <SessionSave
              label={t.save}
              disabled={busy}
              onSave={(password) =>
                void perform(async (signal) =>
                  download(
                    await lockedWith(
                      await workerTask<ArrayBuffer>('ar-save', input(), signal),
                      password,
                    ),
                    lockedName('tarasuf-ar-session.json', password),
                    'application/json',
                  ),
                )
              }
            />
            <Button
              disabled={busy}
              onClick={() =>
                perform(async (signal) =>
                  download(
                    await workerTask(
                      'ar-export',
                      // The reconciliation sheet is written in the
                      // interface's language (UX-6).
                      { state: input(), result, lang },
                      signal,
                    ),
                    'tarasuf-ar.xlsx',
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  ),
                )
              }
            >
              {t.export}
            </Button>
            <Button disabled={busy} onClick={paper.print}>
              {sheetPrintCopy[lang].print}
            </Button>
          </ResultOutputs>
          <DomainEvidenceAssistant
            anchor={resultParts.anchor('explain')}
            result={result}
            snapshot={() => ({ domain: 'ar', input: input(), result })}
            busy={busy}
          />
          <h2 {...resultParts.anchor('evidence')}>{t.inventory}</h2>
          <RecordRows
            label={t.inventory}
            headers={[t.inventory, t.row, t.valid, t.errors]}
            page={inventoryPage}
            onPage={setInventoryPage}
            rows={result.inventory}
            wrap={[0, 2]}
            cells={(i) => [
              `${t.sides[i.side]} · ${t.inventoryKind[i.kind]}`,
              i.pdf
                ? `${t.page} ${i.pdf.page} · ${t.line} ${i.pdf.line}`
                : i.row,
              <RecordFields key="values" values={i.values} />,
              i.error ? t.readingIssue : '',
            ]}
          />
          <SheetPrint sheet={paper.sheet} />
        </section>
      )}
    </main>
  );
}
