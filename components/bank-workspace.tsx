import { DomainEvidenceAssistant } from '@/components/domain-evidence-assistant';
import { AlignmentStrip } from '@/components/alignment-strip';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import {
  ResultIndex,
  useResultParts,
  type ResultAnchor,
} from '@/components/result-index';
import { ResultOutputs } from '@/components/result-outputs';
import { EvidenceSections } from '@/components/evidence-sections';
import { bankStrip } from '@/lib/alignment-strip';
import { BankAdjustmentWorkspace } from './bank-adjustment-workspace';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useResultFocus } from '@/components/result-focus';
import { useDecisionFocus } from '@/components/decision-platform';
import { RecordRows } from '@/components/record-table';
import { EvidenceDrawer, ThreadSources } from '@/components/evidence-drawer';
import { bankThread } from '@/lib/evidence-thread';
import { readSessionFile, SessionSave } from '@/components/session-lock';
import { lockedName, lockedWith } from '@/lib/session-lock';
import { Button } from '@/components/ui/button';
import {
  WorkspaceHeader,
  WorkspaceIntro,
  WorkspaceSourceHeading,
  WorkspaceGroupTitle,
  WorkspaceFileInput,
  WorkspaceSources,
  WorkspaceStart,
  WorkspaceExampleButton,
  WorkspaceExampleResult,
  useExampleSources,
} from './workspace-chrome';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import { bankStatementCopy } from '@/lib/i18n/bank-statement';
import { bankSessionFormat } from '@/lib/reconciliation/bank-statement-view';
import {
  BankStatementResults,
  BankStatementSources,
  useBankStatement,
} from './bank-statement-workspace';
import { workspaceCopy } from '@/lib/i18n/workspace';
import { pageOfRow } from '@/lib/record-page';
import {
  prepareWorker,
  runWorkerOperation,
  workerTaskFor,
} from '@/lib/reconciliation/client';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import { money } from '@/lib/reconciliation/core';
import {
  BANK_SCOPE_FIELDS,
  BANK_SCOPE_HEADERS,
  BANK_VERSION,
  BANK_WD_FAMILY,
  type BankInput,
  type BankScope,
  type BankReading,
  type BankResult,
  type BankEvent,
  BANK_HEADERS,
  BANK_WD_HEADERS,
} from '@/lib/reconciliation/bank';
import {
  bankDemo,
  bankDemoReadings,
  bankDemoScope,
} from '@/lib/reconciliation/bank-demo';
import { StatusBadge } from '@/components/status-badge';
import { bankCaseTone } from '@/lib/status-tone';
import { ScopeCard, Sentence } from '@/components/scope-card';
import { scopeCardCopy } from '@/lib/i18n/scope-card';
import { useDeclaredScope } from '@/hooks/use-declared-scope';
import type {
  DeclaredScopeRule,
  ScopeOrigin,
} from '@/lib/reconciliation/declared-scope';
import './workspace-record.css';
import { SheetPrint, useSheetPrint } from '@/components/reconciliation-sheet-print';
import { sheetPrintCopy } from '@/lib/i18n/sheet-print';
import './bank-workspace.css';

const workerTask = workerTaskFor({ workspace: 'bank' });
const freshScope = (): BankScope => ({
  ...bankDemoScope,
  entity: '',
  ledger: '',
  account: '',
  start: '',
  end: '',
  confirmed: false,
});
type BankScopeField = (typeof BANK_SCOPE_FIELDS)[number];
// What the card may put in each field (UX-5(d)): the period dates take only
// a date the engine reads; currency starts from its default while no file
// has the column.
const isoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const scopeRules: DeclaredScopeRule<BankScopeField>[] = BANK_SCOPE_FIELDS.map(
  (field) =>
    field === 'currency'
      ? { field, fallback: bankDemoScope.currency }
      : field === 'start' || field === 'end'
        ? { field, accepts: isoDate }
        : { field },
);
const scopeColumns = BANK_SCOPE_FIELDS.map((field, i) => ({
  field,
  header: BANK_SCOPE_HEADERS[i],
}));
const freshOrigins = () =>
  Object.fromEntries(
    scopeRules.map((r) => [
      r.field,
      r.fallback === undefined ? 'question' : 'default',
    ]),
  ) as Record<BankScopeField, ScopeOrigin>;
const freshReading = (side: number): BankReading => ({
  ...bankDemoReadings[side],
  confirmed: false,
});
function download(buffer: ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// The sheet on paper (UX-6(d)), composed on the page by the function the
// worker writes the workbook's first sheet with, from the state and result
// the export sends.
const composeSheet = async (
  { state, result }: { state: BankInput; result: BankResult },
  language: 'ar' | 'en',
) =>
  (await import('@/lib/reconciliation/bank-movements-sheet')).bankMovementsSheet(
    state,
    result,
    language,
  );

export function BankWorkspace({
  active,
  onBack,
}: {
  active: boolean;
  onBack: () => void;
}) {
  const { t: catalogue, lang } = useI18n(),
    t = catalogue.bank;
  const [files, setFiles] = useState<[SourceFile | null, SourceFile | null]>([
      null,
      null,
    ]),
    [readings, setReadings] = useState<BankInput['readings']>([
      freshReading(0),
      freshReading(1),
    ]),
    [events, setEvents] = useState<BankEvent[]>([]),
    [result, setResult] = useState<BankResult | null>(null),
    [busy, setBusy] = useState(false),
    [balanceBusy, setBalanceBusy] = useState(false),
    [balanceHasWork, setBalanceHasWork] = useState(false),
    [failed, setFailed] = useState<'general' | 'native-display' | null>(null),
    [pages, setPages] = useState<Record<string, number>>({}),
    [reference, setReference] = useState(''),
    [note, setNote] = useState(''),
    [bankId, setBankId] = useState(''),
    [cashId, setCashId] = useState(''),
    [evidenceId, setEvidenceId] = useState('');
  // The card's scope and where each value came from (UX-5(d)).
  const card = useDeclaredScope({
    initial: () => ({ scope: freshScope(), origins: freshOrigins() }),
    rules: scopeRules,
    columns: scopeColumns,
    files,
    sheets: [readings[0].sheet, readings[1].sheet],
    labels: t.sides,
  });
  const { scope, origins, suggestions } = card;
  const unknown = scopeCardCopy[lang].unknown;
  // A value inside a sentence, isolated so mixed scripts keep their order;
  // a date, an account or a currency code is never split across lines.
  const scopeValue = (v: string, whole = false) => (
    <bdi className={whole ? 'scope-card__whole' : undefined}>
      {v || unknown}
    </bdi>
  );
  const rowsRead = Math.max(
    0,
    ...BANK_SCOPE_FIELDS.map((k) =>
      suggestions[k].read.reduce((n, r) => n + r.rows, 0),
    ),
  );
  // The bank source type: movement files in the settlement template, or a
  // statement as the bank issues it. Each keeps its own work while the other
  // is shown.
  const [mode, setMode] = useState<'movements' | 'statement'>('movements'),
    statement = useBankStatement(),
    sourceMode = useId(),
    s = bankStatementCopy[lang];
  const serial = useRef(0),
    controller = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      serial.current++;
      controller.current?.abort();
    },
    [],
  );
  const decisionHint = useId();
  const drawerId = `bank-evidence-${useId().replace(/:/g, '')}`;
  const balanceFlowId = `bank-balance-flow-${useId().replace(/:/g, '')}`;
  // The evidence of a hidden workspace or of the other source type is not
  // left open behind it: hiding the movements closes it (UX-10).
  const movementsShown = active && mode === 'movements',
    [wereShown, setWereShown] = useState(movementsShown);
  if (movementsShown !== wereShown) {
    setWereShown(movementsShown);
    if (!movementsShown) setEvidenceId('');
  }
  // Opening a movement's evidence takes the reader to its drawer, and
  // returning takes them back to that movement's row, after the render that
  // shows either. The drawer is fixed over the page, so opening it scrolls
  // nothing (UX-10).
  const evidenceHeading = useRef<HTMLHeadingElement>(null),
    [focusRequest, setFocusRequest] = useState<{
      to: 'evidence' | 'row';
      id: string;
    } | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    const element =
      focusRequest.to === 'evidence'
        ? evidenceHeading.current
        : document.querySelector<HTMLElement>(
            `[data-bank-evidence-for="${CSS.escape(focusRequest.id)}"]`,
          );
    if (focusRequest.to === 'row') element?.scrollIntoView({ block: 'center' });
    element?.focus({ preventScroll: true });
  }, [focusRequest]);
  function invalidate() {
    setResult(null);
    setEvents([]);
    setFailed(null);
    setPages({});
    setBankId('');
    setCashId('');
    setEvidenceId('');
    setReference('');
    setNote('');
  }
  const input = (): BankInput => ({
    files: files as BankInput['files'],
    readings,
    scope,
    events,
  });
  const printed = useMemo(
    () =>
      files[0] && files[1] && result
        ? {
            state: {
              files: files as BankInput['files'],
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
  function install(v: { state: BankInput; result: BankResult }) {
    setFiles(v.state.files);
    setReadings(v.state.readings);
    card.install(v.state.scope, v.state.files, [
      v.state.readings[0].sheet,
      v.state.readings[1].sheet,
    ]);
    setEvents(v.state.events);
    setResult(v.result);
    setPages({});
    setBankId('');
    setCashId('');
    setEvidenceId('');
    setReference('');
    setNote('');
  }
  // A run, an example or a restored session takes the reader to the result;
  // a decision inside the result does not (UX-2).
  const { heading: resultHeading, reveal } = useResultFocus();
  const resultParts = useResultParts([
    'summary',
    'decision',
    'cases',
    'movements',
    'outputs',
    'explain',
    'evidence',
  ]);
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
  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    const id = ++serial.current,
      control = new AbortController();
    controller.current = control;
    setBusy(true);
    setFailed(null);
    try {
      await prepareWorker();
      if (!control.signal.aborted) await work(control.signal);
    } catch (error) {
      if (id === serial.current && !control.signal.aborted)
        setFailed(
          error instanceof Error && error.message === 'BANK_NATIVE_DISPLAY'
            ? 'native-display'
            : 'general',
        );
    } finally {
      if (id === serial.current) {
        setBusy(false);
        controller.current = null;
      }
    }
  }
  async function upload(side: 0 | 1, blob: File) {
    if (blob.size > MAX_FILE_BYTES || !/\.(csv|xlsx)$/i.test(blob.name)) {
      recordQciPreReadRejection({
        workspace: 'bank',
        file: blob,
        maxBytes: MAX_FILE_BYTES,
      });
      setFailed('general');
      return;
    }
    await perform(async (signal) => {
      const source = await workerTask<SourceFile>(
        'read',
        { name: blob.name, buffer: await blob.arrayBuffer() },
        signal,
      );
      setFiles((previous) => {
        const next = [...previous] as typeof files;
        next[side] = source;
        return next;
      });
      setReadings((previous) => {
        const next = [...previous] as typeof readings;
        next[side] = freshReading(side);
        return next;
      });
      invalidate();
    });
  }
  // The decision platform (UX-3): after a decision the focus returns to
  // the case it changed, on the page that shows it, not to the page.
  const caseRow = useId(),
    settle = useDecisionFocus();
  const caseAt = (at: number) => `${caseRow}-${at}`;
  async function decide(
    type: BankEvent['type'],
    bankIds: string[],
    cashIds: string[],
  ) {
    if (!result) return;
    const event: BankEvent = {
      id: crypto.randomUUID(),
      type,
      context: result.context,
      at: new Date().toISOString(),
      reference: reference.trim(),
      note: note.trim(),
      bankIds,
      cashIds,
    };
    await perform(async (signal) => {
      const next = await workerTask<{ state: BankInput; result: BankResult }>(
        'bank-reconcile',
        { ...input(), events: [...events, event] },
        signal,
      );
      setEvents(next.state.events);
      setResult(next.result);
      setBankId('');
      setCashId('');
      const member = bankIds[0] ?? cashIds[0],
        at = next.result.cases.findIndex(
          (g) => g.bankIds.includes(member) || g.cashIds.includes(member),
        );
      if (at < 0) return;
      setPages((p) => ({ ...p, cases: pageOfRow(at) }));
      settle(caseAt(at));
    });
  }
  // Each table pages on its own through the record kit (UX-3), as the
  // printed statement tables do, so turning one table's page leaves the
  // others where they are. The pages are held here, so that the evidence can
  // return the reader to its movement's page.
  function table<T>(
    name: string,
    title: string,
    headers: string[],
    data: T[],
    cells: (r: T, at: number) => ReactNode[],
    target?: (r: T, at: number) => string,
    hook?: Record<`data-${string}`, string>,
    anchor?: ResultAnchor,
    mark?: (r: T, at: number) => Record<`data-${string}`, string> | undefined,
  ) {
    return (
      <section
        className="bank-movement-table"
        data-bank-movement-table={name}
        {...hook}
        {...anchor}
      >
        <h2>{title}</h2>
        <RecordRows
          label={title}
          headers={headers}
          rows={data}
          cells={cells}
          mark={mark}
          target={target}
          page={pages[name] ?? 0}
          onPage={(to) => setPages((p) => ({ ...p, [name]: to }))}
        />
      </section>
    );
  }
  const missingIds = new Set(
    result?.cases
      .filter((g) => g.kind === 'missing')
      .flatMap((g) => [...g.bankIds, ...g.cashIds]),
  );
  const format = (n: number) => money(n, result?.decimals ?? 2),
    // Amounts and identities keep their own direction and never wrap: the
    // tables scroll inside their frame instead (bank-workspace.css).
    amount = (n: number) => (
      <bdi dir="ltr" className="bank-movement-amount">
        {format(n)}
      </bdi>
    ),
    id = (text: string) => <bdi className="bank-movement-id">{text}</bdi>,
    date = (text: string) => (
      <bdi dir="ltr" className="bank-movement-date">
        {text}
      </bdi>
    ),
    byId = new Map(result?.records.map((r) => [r.id, r])),
    memberNames = (ids: string[]) =>
      ids.map((id) => byId.get(id)?.reference ?? id).join(' · '),
    members = (ids: string[]) =>
      ids.flatMap((member, i) => [
        i ? ' · ' : '',
        <bdi key={member} className="bank-movement-id">
          {byId.get(member)?.reference ?? member}
        </bdi>,
      ]),
    evidence = byId.get(evidenceId),
    canDecide =
      !!result &&
      result.status !== 'source-error' &&
      !!reference.trim() &&
      !!note.trim(),
    // Why the decisions are closed, or when each one opens: the same
    // conditions as canDecide and each button, in the reader's words.
    hint: keyof typeof t.decisionHint =
      result?.status === 'source-error'
        ? 'sourceError'
        : !reference.trim() && !note.trim()
          ? 'both'
          : !reference.trim()
            ? 'reference'
            : !note.trim()
              ? 'reason'
              : 'ready';
  function openEvidence(record: string) {
    setEvidenceId(record);
    setFocusRequest({ to: 'evidence', id: record });
  }
  // The way back closes the evidence and returns the reader to the
  // movement's row, on its page of the table (UX-10).
  function backToMovement() {
    const index = result?.records.findIndex((r) => r.id === evidenceId) ?? -1;
    if (index < 0) return;
    setPages((p) => ({ ...p, movements: pageOfRow(index) }));
    setFocusRequest({ to: 'row', id: evidenceId });
    setEvidenceId('');
  }
  const locked = busy || balanceBusy || statement.busy;
  return (
    <>
      {active && (
        <main
          className="app-shell gl-tb-workspace bank-workspace reconciliation-workspace"
          aria-busy={locked}
        >
          <WorkspaceHeader
            onBack={onBack}
            backLabel={t.back}
            disabled={locked}
            hasWork={files.some(Boolean) || balanceHasWork || statement.hasWork}
          />
          <WorkspaceIntro title={t.title} intro={t.intro} detail={t.introDetail}>
            <p>{t.limits}</p>
            <p>{t.claim}</p>
          </WorkspaceIntro>
          <fieldset disabled={locked}>
            <WorkspaceStart examples={mode === 'movements'}>
              <div className="gl-tb-actions workspace-toolbar">
                <WorkspaceExampleButton
                  hidden={mode !== 'movements'}
                  onClick={() =>
                    perform((signal) =>
                      runWorkerOperation(
                        {
                          workspace: 'bank',
                          operation: 'compare',
                          phase: 'compare',
                          subfamily: 'default',
                          example_state: 'example',
                        },
                        async (workerTask) => {
                          const sources: SourceFile[] = [];
                          for (const demo of bankDemo())
                            sources.push(
                              await workerTask('read', demo, signal),
                            );
                          showExample(
                            await workerTask(
                              'bank-reconcile',
                              {
                                files: sources,
                                readings: bankDemoReadings,
                                scope: bankDemoScope,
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
                <label>
                  {t.restore}
                  <input
                    type="file"
                    accept=".json"
                    aria-label={t.restore}
                    onChange={(e) => {
                      const blob = e.target.files?.[0];
                      e.target.value = '';
                      if (!blob) return;
                      // The declared format alone routes a session; each
                      // path then checks every byte it restores.
                      void readSessionFile(blob).then((buffer) => {
                        if (!buffer) return;
                        if (buffer.byteLength > 32 * 1024 * 1024) {
                          setFailed('general');
                          return;
                        }
                        if (bankSessionFormat(buffer) === 'statement') {
                          setMode('statement');
                          return statement.restore(buffer);
                        }
                        setMode('movements');
                        return perform(async (signal) =>
                          shown(
                            await workerTask(
                              'bank-restore',
                              { buffer },
                              signal,
                            ),
                          ),
                        );
                      });
                    }}
                  />
                </label>
              </div>
            </WorkspaceStart>
            <fieldset className="bank-source-mode" data-bank-source-mode>
              <legend>{s.modeTitle}</legend>
              {(['movements', 'statement'] as const).map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={sourceMode}
                    value={value}
                    checked={mode === value}
                    onChange={() => setMode(value)}
                  />
                  <strong>{s.modes[value]}</strong>
                  <small>{s.modeHints[value]}</small>
                </label>
              ))}
            </fieldset>
            {mode === 'statement' ? (
              <BankStatementSources s={statement} />
            ) : (
              <>
                <WorkspaceGroupTitle kind="sources" />
                <WorkspaceSources
                  primaryIndices={[0, 1]}
                  primaryReady={!!(files[0] && files[1])}
                >
                  {([0, 1] as const).map((side) => (
                    <section
                      className="workspace-source"
                      key={side}
                      data-testid={`bank-source-${side}`}
                    >
                      <h2>
                        <WorkspaceSourceHeading>
                          {t.sides[side]}
                        </WorkspaceSourceHeading>
                      </h2>
                      <WorkspaceFileInput
                        type="file"
                        accept=".csv,.xlsx"
                        aria-label={t.sides[side]}
                        template={
                          readings[side].family === BANK_WD_FAMILY
                            ? BANK_WD_HEADERS
                            : BANK_HEADERS
                        }
                        onChange={(e) => {
                          const blob = e.target.files?.[0];
                          e.target.value = '';
                          if (blob) void upload(side, blob);
                        }}
                      />
                      {files[side] && (
                        <>
                          <p>{files[side]!.name}</p>
                          <label>
                            {t.sheet}
                            <select
                              aria-label={`${t.sides[side]} ${t.sheet}`}
                              value={readings[side].sheet}
                              onChange={(e) => {
                                setReadings((previous) => {
                                  const next = [...previous] as typeof readings;
                                  next[side] = {
                                    ...next[side],
                                    sheet: Number(e.target.value),
                                    confirmed: false,
                                  };
                                  return next;
                                });
                                invalidate();
                              }}
                            >
                              {sheetChoices(files[side]!.sheets, hiddenSheetLabel[lang]).map(([value, name]) => (
                                <option key={value} value={value}>
                                  {name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            {t.sourceFamily}
                            <select
                              aria-label={`${t.sides[side]} ${t.sourceFamily}`}
                              value={readings[side].family}
                              onChange={(e) => {
                                setReadings((previous) => {
                                  const next = [...previous] as typeof readings;
                                  next[side] = {
                                    ...next[side],
                                    family: e.target
                                      .value as BankReading['family'],
                                    confirmed: false,
                                  };
                                  return next;
                                });
                                invalidate();
                              }}
                            >
                              <option value={BANK_VERSION}>
                                {t.amountDirection}
                              </option>
                              <option value={BANK_WD_FAMILY}>
                                {t.withdrawalDeposit}
                              </option>
                            </select>
                          </label>
                          {readings[side].family === BANK_WD_FAMILY && (
                            <p className="bank-source-basis">
                              {t.withdrawalDepositHint}
                            </p>
                          )}
                        </>
                      )}
                    </section>
                  ))}
                </WorkspaceSources>
                <ScopeCard
                  hidden={!(files[0] && files[1])}
                  summary={
                    <Sentence
                      parts={t.cardSummary(
                        scopeValue(scope.entity),
                        scopeValue(scope.account, true),
                        scopeValue(scope.start, true),
                        scopeValue(scope.end, true),
                        scopeValue(scope.currency, true),
                        rowsRead,
                      )}
                    />
                  }
                  rows={BANK_SCOPE_FIELDS.map((key) => ({
                    key,
                    label: t.fields[key],
                    origin: origins[key],
                    value: scope[key],
                    suggestion: suggestions[key],
                    control: (describedBy) => (
                      <input
                        aria-label={t.fields[key]}
                        aria-describedby={describedBy}
                        type={
                          key === 'start' || key === 'end' ? 'date' : 'text'
                        }
                        value={scope[key]}
                        onChange={(e) => {
                          card.edit(key, e.target.value);
                          invalidate();
                        }}
                      />
                    ),
                  }))}
                  confirm={
                    <label className="scope-card__confirm">
                      <input
                        type="checkbox"
                        checked={
                          readings.every((r) => r.confirmed) && scope.confirmed
                        }
                        onChange={(e) => {
                          const confirmed = e.target.checked;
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
                    !files.every(Boolean) ||
                    !readings.every((r) => r.confirmed) ||
                    !scope.confirmed
                  }
                  onClick={() =>
                    perform(async (signal) =>
                      shown(
                        await workerTask('bank-reconcile', input(), signal),
                      ),
                    )
                  }
                >
                  {t.compare}
                </Button>
              </>
            )}
          </fieldset>
          {mode === 'statement' && (
            <BankStatementResults s={statement} locked={locked} />
          )}
          {mode === 'movements' && busy && (
            <Button
              variant="outline"
              onClick={() => {
                serial.current++;
                controller.current?.abort();
                controller.current = null;
                setBusy(false);
              }}
            >
              {t.cancel}
            </Button>
          )}
          {mode === 'movements' && failed && (
            <>
              <p role="alert">
                {failed === 'native-display' ? t.displayFailed : t.failed}
              </p>
              <QciDiagnosticReport
                workspace="bank"
                subfamily="default"
                variant="error"
                exampleState={example.active ? 'example' : 'real'}
              />
            </>
          )}
          {mode === 'movements' && result && (
            <>
              <h2
                {...resultParts.anchor('summary')}
                data-testid="bank-result"
                ref={resultHeading}
                tabIndex={-1}
                data-result-heading="result"
              >
                {t.status[result.status]}
              </h2>
              <WorkspaceExampleResult shown={example.active} />
              <AlignmentStrip
                strip={bankStrip(result)}
                sides={[t.sides[0], t.sides[1]]}
                decimals={result.decimals}
                reason={(code) =>
                  (t.reasons as Record<string, string>)[code] ?? code
                }
              />
              <QciDiagnosticReport
                workspace="bank"
                variant="result"
                phase="review"
                resultStatus={result.status}
                exampleState={example.active ? 'example' : 'real'}
              />
              <p className="result-related">
                <a
                  href={`#${balanceFlowId}`}
                  data-bank-balance-flow-link=""
                  onClick={(event) => {
                    event.preventDefault();
                    const flow = document.getElementById(balanceFlowId);
                    if (!(flow instanceof HTMLDetailsElement)) return;
                    flow.open = true;
                    flow.querySelector('summary')?.focus();
                    flow.scrollIntoView({ block: 'start' });
                  }}
                >
                  {workspaceCopy[lang].bankBalanceFlow}
                </a>
              </p>
              <ResultIndex map={resultParts} />
              <fieldset {...resultParts.anchor('decision')} disabled={locked}>
                <label>
                  {t.reference}
                  <input
                    aria-label={t.reference}
                    aria-describedby={decisionHint}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <label>
                  {t.reason}
                  <textarea
                    aria-label={t.reason}
                    aria-describedby={decisionHint}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <p
                  id={decisionHint}
                  className="bank-source-basis"
                  data-bank-decision-hint={hint}
                  data-decision-hint={hint}
                >
                  {t.decisionHint[hint]}
                </p>
                {table(
                  'cases',
                  t.groups,
                  [
                    t.settlement,
                    t.kind,
                    t.policy,
                    t.bankTotal,
                    t.cashTotal,
                    t.difference,
                    t.members,
                    t.eligible,
                    t.reason,
                    t.caseState,
                    t.approve,
                    t.undo,
                  ],
                  result.cases,
                  (g, at) => [
                    g.kind === 'reference' ? id(g.key) : t.caseKinds[g.kind],
                    t.caseKinds[g.kind],
                    g.policy ? t.policies[g.policy] : '',
                    amount(g.bankMinor),
                    amount(g.cashMinor),
                    amount(g.deltaMinor),
                    <span key="members">
                      {t.sides[0]}: {members(g.bankIds)}; {t.sides[1]}:{' '}
                      {members(g.cashIds)}
                    </span>,
                    g.eligible ? t.yes : t.no,
                    t.reasons[g.reason],
                    <StatusBadge
                      key="status"
                      tone={bankCaseTone[g.status]}
                      status={g.status}
                    >
                      {t.caseStatus[g.status]}
                    </StatusBadge>,
                    <Button
                      key="approve"
                      data-decision-action="accept"
                      data-decision-target={caseAt(at)}
                      aria-describedby={decisionHint}
                      disabled={
                        !canDecide || !g.eligible || g.status !== 'needs-review'
                      }
                      onClick={() => decide('accept', g.bankIds, g.cashIds)}
                    >
                      {t.approve}
                    </Button>,
                    <Button
                      key="undo"
                      variant="outline"
                      data-decision-action="undo"
                      data-decision-target={caseAt(at)}
                      aria-describedby={decisionHint}
                      disabled={!canDecide || !g.status.startsWith('matched')}
                      onClick={() => decide('undo', g.bankIds, g.cashIds)}
                    >
                      {t.undo}
                    </Button>,
                  ],
                  (_, at) => caseAt(at),
                  undefined,
                  resultParts.anchor('cases'),
                )}
                <section>
                  <h2>{t.manual}</h2>
                  <div className="gl-tb-grid">
                    {([0, 1] as const).map((side) => (
                      <label key={side}>
                        {side ? t.selectCash : t.selectBank}
                        <select
                          aria-label={side ? t.selectCash : t.selectBank}
                          value={side ? cashId : bankId}
                          onChange={(e) =>
                            side
                              ? setCashId(e.target.value)
                              : setBankId(e.target.value)
                          }
                        >
                          <option value="">{t.choose}</option>
                          {result.records
                            .filter(
                              (r) =>
                                r.side === side &&
                                !r.settlement &&
                                r.policy === 'individual' &&
                                missingIds.has(r.id),
                            )
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.reference} · {format(r.signed)}
                              </option>
                            ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <Button
                    data-decision-action="accept"
                    aria-describedby={decisionHint}
                    disabled={!canDecide || !bankId || !cashId}
                    onClick={() => decide('accept', [bankId], [cashId])}
                  >
                    {t.approveManual}
                  </Button>
                </section>
                {table(
                  'movements',
                  t.movements,
                  // The way to a movement's evidence opens each row, on the
                  // side the drawer never covers (UX-10).
                  [
                    t.reviewCells,
                    t.side,
                    t.row,
                    t.own,
                    t.settlement,
                    t.date,
                    t.valueDate,
                    t.direction,
                    t.role,
                    t.parent,
                    t.reverses,
                    t.amount,
                  ],
                  result.records,
                  (r) => [
                    <Button
                      key="evidence"
                      variant="outline"
                      data-bank-evidence-for={r.id}
                      aria-expanded={evidenceId === r.id}
                      aria-controls={
                        evidenceId === r.id ? drawerId : undefined
                      }
                      onClick={() => openEvidence(r.id)}
                    >
                      {t.reviewCells}
                      <span className="sr-only">
                        {' · '}
                        {r.reference}
                      </span>
                    </Button>,
                    t.sides[r.side],
                    r.row,
                    id(r.reference),
                    r.settlement && id(r.settlement),
                    date(r.movementDate),
                    date(r.valueDate),
                    t.directions[r.direction],
                    t.roles[r.role],
                    r.parent && id(r.parent),
                    r.reverses && id(r.reverses),
                    amount(r.signed),
                  ],
                  undefined,
                  undefined,
                  resultParts.anchor('movements'),
                  (r) =>
                    r.id === evidenceId
                      ? { 'data-thread-open': '' }
                      : undefined,
                )}
                {evidence && (
                  <EvidenceDrawer
                    report={
                      <QciDiagnosticReport
                        workspace="bank"
                        variant="result"
                        placement="row"
                        phase="review"
                        resultStatus={result.status}
                        exampleState={example.active ? 'example' : 'real'}
                      />
                    }
                    id={drawerId}
                    headingRef={evidenceHeading}
                    heading={
                      <>
                        {t.evidence} · {t.sides[evidence.side]} ·{' '}
                        {evidence.reference} · {t.row} {evidence.row}
                      </>
                    }
                    back={t.backToMovement}
                    onBack={backToMovement}
                    amount={amount(evidence.signed)}
                  >
                    <ThreadSources
                      thread={bankThread(result, evidence.id)}
                      role={(s) => t.sides[s.source as 0 | 1]}
                      field={(c) =>
                        t.sourceFields[c.field as keyof typeof t.sourceFields]
                      }
                      extra={
                        evidence.withdrawalDeposit
                          ? {
                              header: t.cashCellState,
                              cell: (c) =>
                                c.field === 'Withdrawal' ||
                                c.field === 'Deposit'
                                  ? t.cashCellStates[
                                      evidence.withdrawalDeposit![
                                        c.field === 'Withdrawal'
                                          ? 'withdrawal'
                                          : 'deposit'
                                      ].state
                                    ]
                                  : '',
                            }
                          : undefined
                      }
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
                            await workerTask<ArrayBuffer>(
                              'bank-save',
                              input(),
                              signal,
                            ),
                            password,
                          ),
                          lockedName('tarasuf-bank-session.json', password),
                          'application/json',
                        ),
                      )
                    }
                  />
                  <Button
                    onClick={() =>
                      perform(async (signal) =>
                        download(
                          await workerTask(
                            'bank-export',
                            // The reconciliation sheet is written in the
                            // interface's language (UX-6).
                            { state: input(), result, lang },
                            signal,
                          ),
                          'tarasuf-bank-workpaper.xlsx',
                          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                        ),
                      )
                    }
                  >
                    {t.export}
                  </Button>
                  <Button onClick={paper.print}>
                    {sheetPrintCopy[lang].print}
                  </Button>
                </ResultOutputs>
                <DomainEvidenceAssistant
                  anchor={resultParts.anchor('explain')}
                  result={result}
                  snapshot={() => ({ domain: 'bank', input: input(), result })}
                  busy={locked}
                />
                <EvidenceSections
                  anchor={resultParts.anchor('evidence')}
                  level={2}
                  sections={[
                    {
                      key: 'timingItems',
                      name: t.timing,
                      count: result.timingItems.length,
                      node: (
                        <>
                          <p>{t.retainedTiming}</p>
                          {table(
                            'timing',
                            t.timing,
                            [
                              t.side,
                              t.row,
                              t.own,
                              t.date,
                              t.valueDate,
                              t.validMovement,
                            ],
                            result.timingItems,
                            (r) => [
                              t.sides[r.side],
                              r.row,
                              id(r.reference),
                              date(r.movementDate),
                              date(r.valueDate),
                              r.validMovement ? t.yes : t.no,
                            ],
                            undefined,
                            { 'data-evidence-section': 'timingItems' },
                          )}
                        </>
                      ),
                    },
                    {
                      key: 'events',
                      name: t.events,
                      count: result.events.length,
                      node: table(
                        'events',
                        t.events,
                        [
                          t.own,
                          t.kind,
                          t.deviceTime,
                          t.reference,
                          t.reason,
                          t.members,
                        ],
                        result.events,
                        (e) => [
                          e.id,
                          t.eventType[e.type],
                          date(e.at),
                          e.reference,
                          e.note,
                          `${memberNames(e.bankIds)} · ${memberNames(e.cashIds)}`,
                        ],
                        undefined,
                        { 'data-evidence-section': 'events' },
                      ),
                    },
                    {
                      key: 'inventory',
                      name: t.inventory,
                      count: result.inventory.length,
                      node: table(
                        'inventory',
                        t.inventory,
                        [t.side, t.row, t.kind, t.reason, t.original],
                        result.inventory,
                        (i) => [
                          t.sides[i.side],
                          i.row,
                          t.inventoryKinds[i.kind],
                          i.error
                            ? (t.rowErrors[
                                i.error as keyof typeof t.rowErrors
                              ] ?? t.rowErrors.BANK_ROW)
                            : '',
                          <pre key="original">{i.values.join(' · ')}</pre>,
                        ],
                        undefined,
                        { 'data-evidence-section': 'inventory' },
                      ),
                    },
                  ]}
                />
              </fieldset>
              <SheetPrint sheet={paper.sheet} />
            </>
          )}
        </main>
      )}
      <div
        className="app-shell gl-tb-workspace bank-workspace reconciliation-workspace workspace-bank-continuation"
        hidden={!active || mode !== 'movements'}
        style={{
          display: active && mode === 'movements' ? undefined : 'none',
        }}
      >
        <details
          id={balanceFlowId}
          className="workspace-bank-balance-flow"
          data-bank-balance-flow
        >
          <summary>{workspaceCopy[lang].bankBalanceFlow}</summary>
          <BankAdjustmentWorkspace
            bank={result ? input() : null}
            disabled={busy}
            onBusy={setBalanceBusy}
            onWorkChange={setBalanceHasWork}
            onRestoreBank={install}
          />
        </details>
      </div>
    </>
  );
}
