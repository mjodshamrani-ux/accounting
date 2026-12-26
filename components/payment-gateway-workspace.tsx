import { DomainEvidenceAssistant } from '@/components/domain-evidence-assistant';
import { PaymentGatewayBatchesPanel } from '@/components/payment-gateway-batches-panel';
import { useEffect, useId, useRef, useState } from 'react';
import { useResultFocus } from '@/components/result-focus';
import { Amount, Figures } from '@/components/amount';
import { EvidenceDrawer, ThreadSources } from '@/components/evidence-drawer';
import { useEvidenceThread } from '@/hooks/use-evidence-thread';
import { gatewayThread, type GatewayTable } from '@/lib/evidence-thread';
import { evidenceThreadCopy } from '@/lib/i18n/evidence-thread';
import { AlignmentStrip } from '@/components/alignment-strip';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import { ResultIndex, useResultParts } from '@/components/result-index';
import { ResultOutputs } from '@/components/result-outputs';
import { EvidenceSections } from '@/components/evidence-sections';
import { gatewayStrip } from '@/lib/alignment-strip';
import {
  RecordFields,
  RecordTable,
  identityFields,
  memberPlace,
} from '@/components/record-table';
import { openedSession, SessionSave } from '@/components/session-lock';
import { gaveUp, lockedName, lockedWith } from '@/lib/session-lock';
import { Button } from '@/components/ui/button';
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
import { useI18n } from '@/lib/i18n/context';
import { runWorkerOperation, workerTask } from '@/lib/reconciliation/client';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import {
  PG_VERSION,
  PG_SIGNED_VERSION,
  PG_ROLES,
  PG_SCOPE_FIELDS,
  PG_SCOPE_HEADERS,
  type GatewayInput,
  type GatewayScope,
  type GatewayResult,
  type GatewayEvent,
  PG_HEADERS,
  PG_SIGNED_HEADERS,
} from '@/lib/reconciliation/payment-gateway';
import {
  gatewayDemo,
  gatewayDemoScope,
} from '@/lib/reconciliation/payment-gateway-demo';
import {
  gatewaySignedDemo,
  gatewaySignedDemoScope,
} from '@/lib/reconciliation/payment-gateway-signed-demo';
import { gatewayCopy } from '@/lib/i18n/payment-gateway';
import { ScopeCard, Sentence } from '@/components/scope-card';
import { scopeCardCopy } from '@/lib/i18n/scope-card';
import { useDeclaredScope } from '@/hooks/use-declared-scope';
import type {
  DeclaredScopeRule,
  ScopeOrigin,
} from '@/lib/reconciliation/declared-scope';
import './workspace-record.css';
import {
  SheetPrint,
  useSheetPrint,
} from '@/components/reconciliation-sheet-print';
import { sheetPrintCopy } from '@/lib/i18n/sheet-print';
import {
  DecisionButtons,
  DecisionHint,
  useDecisionFocus,
} from './decision-platform';
import type { DecisionInput } from '@/lib/decision-platform';
// The value positions that hold money in each role's records, after the
// source row: the transaction amount, the fee amount, the four summary
// totals, and the bank credit.
const AMOUNT_VALUES = [[3], [2], [2, 3, 4, 5], [2]];
const emptyScope = (): GatewayScope =>
  ({
    ...Object.fromEntries(PG_SCOPE_FIELDS.map((k) => [k, ''])),
    currencyBasis: 'functional',
    fxPolicy: 'same-currency-no-conversion',
    confirmed: false,
  }) as GatewayScope;
type PgScopeField = (typeof PG_SCOPE_FIELDS)[number];
// What the card may put in each field (UX-5(d)): the two one-option selects
// take only the value the engine accepts, and start from it while no file
// has the column; the three dates take only YYYY-MM-DD.
const ONLY = {
  currencyBasis: 'functional',
  fxPolicy: 'same-currency-no-conversion',
} as const;
const oneOption = (k: PgScopeField): k is keyof typeof ONLY => k in ONLY;
const isDate = (k: PgScopeField) =>
  k === 'start' || k === 'end' || k === 'asOf';
const isoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const scopeRules: DeclaredScopeRule<PgScopeField>[] = PG_SCOPE_FIELDS.map(
  (field) =>
    oneOption(field)
      ? {
          field,
          fallback: ONLY[field],
          accepts: (v) => v === ONLY[field],
          fixed: true,
        }
      : isDate(field)
        ? { field, accepts: isoDate }
        : { field },
);
// Every role writes the same scope columns on every row, as the engine's
// row check reads them.
const scopeColumns = PG_SCOPE_FIELDS.map((field, i) => ({
  field,
  header: PG_SCOPE_HEADERS[i],
}));
const freshOrigins = () =>
  Object.fromEntries(
    scopeRules.map((r) => [
      r.field,
      r.fallback === undefined ? 'question' : 'default',
    ]),
  ) as Record<PgScopeField, ScopeOrigin>;
const readings = () =>
  PG_ROLES.map((role) => ({
    sheet: 0,
    role,
    family: PG_VERSION,
    confirmed: false,
  })) as GatewayInput['readings'];
// The sheet on paper (UX-6(d)), composed on the page by the function the
// worker writes the workbook's first sheet with, from the result the export sends (the gateway sheet reads the result alone).
const composeSheet = async (result: GatewayResult, language: 'ar' | 'en') =>
  (await import('@/lib/reconciliation/payment-gateway-sheet')).gatewaySheet(
    result,
    language,
  );
function download(buffer: ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function GatewayWorkspace({
  active,
  onBack,
}: {
  active: boolean;
  onBack: () => void;
}) {
  const { engineText, lang } = useI18n();
  const copy = gatewayCopy[lang];
  const [files, setFiles] = useState<(SourceFile | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [reading, setReading] = useState(readings);
  // The card's scope and where each value came from (UX-5(d)): a new file
  // fills what the four files agree on into the fields the accountant has
  // not entered, and a value it changes drops the confirmation.
  const card = useDeclaredScope({
    initial: () => ({ scope: emptyScope(), origins: freshOrigins() }),
    rules: scopeRules,
    columns: scopeColumns,
    files,
    sheets: reading.map((r) => r.sheet),
    labels: copy.roles,
  });
  const { scope, origins, suggestions } = card;
  const [complete, setComplete] = useState<GatewayInput['completeness']>({
    confirmed: false,
    reference: '',
    note: '',
  });
  const [events, setEvents] = useState<GatewayEvent[]>([]),
    [result, setResult] = useState<GatewayResult | null>(null);
  // Composed only while this workspace is the one shown: it stays in the
  // page hidden otherwise, and would draw its table when another prints.
  const paper = useSheetPrint(active ? result : null, lang, composeSheet);
  // The totals open the transaction and fee rows they sum, and the residuals
  // every row of the batch, each with its cells (UX-10). Each table has one
  // row, so a table names its row.
  const thread = useEvidenceThread(active, result),
    words = evidenceThreadCopy[lang],
    opened = result && thread.open ? (thread.open.table as GatewayTable) : null,
    figures = opened && result?.[opened];
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [reference, setReference] = useState(''),
    [note, setNote] = useState('');
  const runtime = useRef({
    serial: 0,
    controller: null as AbortController | null,
    running: false,
  });
  function cancel() {
    runtime.current.serial++;
    runtime.current.controller?.abort();
    runtime.current.running = false;
    setBusy(false);
  }
  useEffect(() => {
    const live = runtime.current;
    return () => {
      live.serial++;
      live.controller?.abort();
    };
  }, []);
  function invalidate() {
    setResult(null);
    setEvents([]);
    setError('');
  }
  function state(): GatewayInput {
    return {
      files: files as GatewayInput['files'],
      readings: reading,
      scope,
      completeness: complete,
      events,
    };
  }
  function install(v: { state: GatewayInput; result: GatewayResult }) {
    setFiles(v.state.files);
    setReading(v.state.readings);
    card.install(
      v.state.scope,
      v.state.files,
      v.state.readings.map((r) => r.sheet),
    );
    setComplete(v.state.completeness);
    setEvents(v.state.events);
    setResult(v.result);
  }
  // A run, an example or a restored session takes the reader to the result;
  // a decision inside the result does not (UX-2).
  const { heading: resultHeading, reveal } = useResultFocus();
  const resultParts = useResultParts([
    'summary',
    'figures',
    'decision',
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
  async function perform<T>(
    work: (signal: AbortSignal) => Promise<T>,
    apply: (v: T) => void,
  ) {
    if (runtime.current.running) return;
    runtime.current.running = true;
    const id = ++runtime.current.serial,
      control = new AbortController();
    runtime.current.controller = control;
    setBusy(true);
    setError('');
    try {
      const value = await work(control.signal);
      if (id === runtime.current.serial && !control.signal.aborted)
        apply(value);
    } catch (e) {
      if (
        id === runtime.current.serial &&
        !control.signal.aborted &&
        !gaveUp(e)
      )
        setError(e instanceof Error ? e.message : '');
    } finally {
      if (id === runtime.current.serial) {
        runtime.current.running = false;
        setBusy(false);
      }
    }
  }
  function updateScope(key: PgScopeField, value: string) {
    card.edit(key, value);
    invalidate();
  }
  const unknown = scopeCardCopy[lang].unknown;
  // A value inside a sentence, isolated so mixed scripts keep their order;
  // a date or a currency code is never split across lines.
  const scopeValue = (v: string, whole = false) => (
    <bdi className={whole ? 'scope-card__whole' : undefined}>
      {v || unknown}
    </bdi>
  );
  const rowsRead = Math.max(
    0,
    ...PG_SCOPE_FIELDS.map((k) =>
      suggestions[k].read.reduce((n, r) => n + r.rows, 0),
    ),
  );
  const ready =
    files.every(Boolean) &&
    reading.every((r) => r.confirmed) &&
    scope.confirmed &&
    PG_SCOPE_FIELDS.every((k) => scope[k]);
  async function upload(file: File, source: number) {
    await perform(
      async (signal) => {
        if (file.size > MAX_FILE_BYTES) {
          recordQciPreReadRejection({
            workspace: 'gateway',
            file,
            maxBytes: MAX_FILE_BYTES,
          });
          throw Error('PG_SOURCE');
        }
        return workerTask<SourceFile>(
          'gateway-read',
          { name: file.name, buffer: await file.arrayBuffer() },
          signal,
        );
      },
      (value) => {
        const next = [...files];
        next[source] = value;
        setFiles(next);
        const r = [...reading] as GatewayInput['readings'];
        r[source] = { ...r[source], confirmed: false };
        setReading(r);
        setComplete({ ...complete, confirmed: false });
        invalidate();
      },
    );
  }
  async function demo(signed = false) {
    await perform(
      (signal) =>
        runWorkerOperation(
          {
            workspace: 'gateway',
            operation: 'compare',
            phase: 'compare',
            subfamily: 'default',
            example_state: 'example',
          },
          async (workerTask) => {
            const f: SourceFile[] = [];
            for (let i = 0; i < 4; i++)
              f.push(
                await workerTask<SourceFile>(
                  'gateway-read',
                  {
                    name: `${signed ? 'signed' : 'pending'}-${i}.csv`,
                    buffer: new TextEncoder().encode(
                      (signed ? gatewaySignedDemo : gatewayDemo)[i],
                    ).buffer,
                  },
                  signal,
                ),
              );
            const s: GatewayInput = {
              files: f as GatewayInput['files'],
              readings: readings().map((r, i) => ({
                ...r,
                family: signed && i === 0 ? PG_SIGNED_VERSION : PG_VERSION,
                confirmed: true,
              })) as GatewayInput['readings'],
              scope: {
                ...(signed ? gatewaySignedDemoScope : gatewayDemoScope),
                confirmed: true,
              },
              completeness: {
                confirmed: true,
                reference: 'Synthetic inventory attestation',
                note: 'Synthetic supplied inventory reviewed; not field evidence',
              },
              events: [],
            };
            return workerTask<{
              state: GatewayInput;
              result: GatewayResult;
            }>('gateway-reconcile', s, signal);
          },
        ),
      showExample,
    );
  }
  // The decision platform (UX-3): after a decision the focus returns to the
  // line that holds the state, not to the page.
  const hint = useId(),
    decisionState = useId(),
    settle = useDecisionFocus();
  const decided: typeof install = (v) => {
    install(v);
    settle(decisionState);
  };
  async function decide(type: GatewayEvent['type']) {
    if (!result) return;
    const e: GatewayEvent = {
      id: crypto.randomUUID(),
      type,
      batchId: result.scope.batchId,
      memberIds: [...result.memberIds],
      context: result.context,
      at: new Date().toISOString(),
      reference,
      note,
    };
    await perform(
      (signal) =>
        workerTask<{ state: GatewayInput; result: GatewayResult }>(
          'gateway-reconcile',
          { ...state(), events: [...events, e] },
          signal,
        ),
      decided,
    );
  }
  const amounts = (values: number[]) =>
    values.map((v, i) => (
      <Amount key={i} minor={v} decimals={result?.decimals ?? 2} />
    ));
  const wayIn = (table: GatewayTable) => (
    <Button
      key="thread"
      variant="outline"
      {...thread.way(table, 0)}
      onClick={() => thread.show(table, 0)}
    >
      {words.way}
      <span className="sr-only">
        {' · '}
        {result?.scope.batchId} · {copy.tableNames[table]}
      </span>
    </Button>
  );
  const status = (value: string) =>
    (copy.status as Record<string, string>)[value] ?? value;
  // What the decision buttons open on, as before: approval also needs the
  // completeness confirmation and a ready result, and the sentence under the
  // buttons says which of these is missing.
  const decision: DecisionInput | null = result
    ? {
        reference,
        reason: note,
        members: result.memberIds.length,
        review: result.review,
        acceptBlock: !complete.confirmed
          ? 'unconfirmed'
          : result.issues.length
            ? 'source-error'
            : result.missing.length
              ? 'missing'
              : result.financial === 'ready'
                ? null
                : result.financial,
      }
    : null;
  return (
    <div hidden={!active}>
      <section
        className="app-shell gl-tb-workspace reconciliation-workspace"
        data-gateway-workspace
        aria-busy={busy}
      >
        <WorkspaceHeader
          onBack={onBack}
          backLabel={copy.back}
          disabled={busy}
          hasWork={files.some(Boolean)}
        />
        <WorkspaceIntro
          title={copy.title}
          intro={copy.intro}
          detail={copy.introDetail}
        >
          <p>{copy.claim}</p>
          <p>{copy.family}</p>
        </WorkspaceIntro>
        <WorkspaceStart>
          <div className="gl-tb-actions workspace-toolbar">
            <WorkspaceExampleButton disabled={busy} onClick={() => void demo()}>
              {copy.demo}
            </WorkspaceExampleButton>
            <WorkspaceExampleButton
              disabled={busy}
              onClick={() => void demo(true)}
            >
              {copy.signedDemo}
            </WorkspaceExampleButton>
            <label>
              {copy.restore}
              <input
                type="file"
                accept=".json"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f)
                    void perform(async (signal) => {
                      return workerTask<{
                        state: GatewayInput;
                        result: GatewayResult;
                      }>(
                        'gateway-restore',
                        {
                          buffer: await openedSession(
                            f,
                            64 * 1024 * 1024,
                            'PG_SESSION',
                          ),
                        },
                        signal,
                      );
                    }, shown);
                }}
              />
            </label>
            {busy && (
              <Button variant="outline" onClick={cancel}>
                {copy.cancel}
              </Button>
            )}
          </div>
        </WorkspaceStart>
        <WorkspaceGroupTitle kind="sources" />
        <WorkspaceSources
          primaryIndices={[0, 2]}
          primaryReady={!!(files[0] && files[2])}
        >
          {PG_ROLES.map((role, i) => (
            <fieldset key={role} disabled={busy} className="workspace-source">
              <legend>
                <WorkspaceSourceHeading>{copy.roles[i]}</WorkspaceSourceHeading>
              </legend>
              <WorkspaceFileInput
                aria-label={copy.roles[i]}
                template={
                  i === 0 && reading[0].family === PG_SIGNED_VERSION
                    ? PG_SIGNED_HEADERS
                    : PG_HEADERS[i]
                }
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void upload(f, i);
                }}
              />
              <p>{files[i]?.name ?? copy.empty}</p>
              {i === 0 && (
                <label>
                  {copy.amountFamily}
                  <select
                    aria-label={copy.amountFamily}
                    value={reading[0].family}
                    onChange={(e) => {
                      const r = [...reading] as GatewayInput['readings'];
                      r[0] = {
                        sheet: 0,
                        role: 'transactions',
                        family:
                          e.target.value === PG_SIGNED_VERSION
                            ? PG_SIGNED_VERSION
                            : PG_VERSION,
                        confirmed: false,
                      };
                      setReading(r);
                      setComplete({ ...complete, confirmed: false });
                      invalidate();
                    }}
                  >
                    <option value={PG_VERSION}>{copy.unsignedFamily}</option>
                    <option value={PG_SIGNED_VERSION}>
                      {copy.signedFamily}
                    </option>
                  </select>
                  {reading[0].family === PG_SIGNED_VERSION && (
                    <span className="workspace-field-help">
                      {copy.signedHelp}
                    </span>
                  )}
                </label>
              )}
            </fieldset>
          ))}
        </WorkspaceSources>
        <fieldset disabled={busy} hidden={!(files[0] && files[2])}>
          <ScopeCard
            hidden={!(files[0] && files[2])}
            summary={
              <Sentence
                parts={copy.cardSummary(
                  scopeValue(scope.batchId, true),
                  scopeValue(scope.gateway),
                  scopeValue(scope.entity),
                  scopeValue(scope.start, true),
                  scopeValue(scope.end, true),
                  scopeValue(scope.currency, true),
                  rowsRead,
                )}
              />
            }
            rows={PG_SCOPE_FIELDS.map((k, i) => {
              const name = `${copy.scopePrefix} ${copy.scope[i]}`;
              return {
                key: k,
                label: copy.scope[i],
                origin: origins[k],
                value: scope[k],
                fixed: oneOption(k),
                suggestion: suggestions[k],
                control: (describedBy: string) =>
                  oneOption(k) ? (
                    <select
                      aria-label={name}
                      aria-describedby={describedBy}
                      value={scope[k]}
                      onChange={(e) => updateScope(k, e.target.value)}
                    >
                      <option value={ONLY[k]}>{copy.only[k]}</option>
                    </select>
                  ) : (
                    <input
                      aria-label={name}
                      aria-describedby={describedBy}
                      type={isDate(k) ? 'date' : 'text'}
                      value={scope[k]}
                      onChange={(e) => updateScope(k, e.target.value)}
                    />
                  ),
              };
            })}
            confirm={
              <label className="scope-card__confirm">
                <input
                  type="checkbox"
                  checked={reading.every((r) => r.confirmed) && scope.confirmed}
                  onChange={(e) => {
                    const confirmed = e.target.checked;
                    setReading(
                      (previous) =>
                        previous.map((r) => ({
                          ...r,
                          confirmed,
                        })) as GatewayInput['readings'],
                    );
                    card.confirm(confirmed);
                    invalidate();
                  }}
                />
                <span>
                  <Sentence
                    parts={copy.cardConfirm(
                      scopeValue(scope.batchId, true),
                      scopeValue(scope.entity),
                      scopeValue(scope.start, true),
                      scopeValue(scope.end, true),
                    )}
                  />
                </span>
              </label>
            }
          />
        </fieldset>
        <WorkspaceAdvanced summary={copy.completenessTitle}>
          <fieldset disabled={busy}>
            <legend>{copy.completenessTitle}</legend>
            <label>
              <input
                type="checkbox"
                checked={complete.confirmed}
                onChange={(e) => {
                  setComplete({ ...complete, confirmed: e.target.checked });
                  invalidate();
                }}
              />
              {copy.complete}
            </label>
            <label>
              {copy.completeReference}
              <input
                value={complete.reference}
                onChange={(e) => {
                  setComplete({ ...complete, reference: e.target.value });
                  invalidate();
                }}
              />
            </label>
            <label>
              {copy.completeNote}
              <input
                value={complete.note}
                onChange={(e) => {
                  setComplete({ ...complete, note: e.target.value });
                  invalidate();
                }}
              />
            </label>
          </fieldset>
        </WorkspaceAdvanced>
        <div className="gl-tb-actions workspace-run-actions">
          <Button
            disabled={busy || !ready}
            onClick={() =>
              void perform(
                (signal) =>
                  workerTask<{
                    state: GatewayInput;
                    result: GatewayResult;
                  }>('gateway-reconcile', state(), signal),
                shown,
              )
            }
          >
            {copy.compare}
          </Button>
        </div>
        <SheetPrint sheet={paper.sheet} />
        {error && (
          <>
            <p role="alert">
              {error.startsWith('PG_') || error.startsWith('BANK_NATIVE_DISPLAY')
                ? copy.failed
                : engineText(error)}
            </p>
            <QciDiagnosticReport
              workspace="gateway"
              variant="error"
              exampleState={example.active ? 'example' : 'real'}
            />
          </>
        )}
        {result && (
          <section className="workspace-results">
            <h2
              {...resultParts.anchor('summary')}
              data-gateway-status
              ref={resultHeading}
              tabIndex={-1}
              data-result-heading="result"
            >
              {status(result.status)}
            </h2>
            <WorkspaceExampleResult shown={example.active} />
            <AlignmentStrip
              strip={gatewayStrip(result)}
              sides={[copy.roles[0], copy.roles[3]]}
              decimals={result.decimals}
              state={status(result.status)}
            />
            <QciDiagnosticReport
              workspace="gateway"
              variant="result"
              phase="review"
              resultStatus={result.status}
              exampleState={example.active ? 'example' : 'real'}
            />
            <ResultIndex map={resultParts} />
            <p>
              {copy.amountsIn} <bdi dir="ltr">{result.scope.currency}</bdi>
            </p>
            <RecordTable
              anchor={resultParts.anchor('figures')}
              label={copy.tableNames.totals}
              headers={[words.way, ...copy.totals]}
              marks={[thread.mark('totals', 0)]}
              rows={
                result.totals
                  ? [[wayIn('totals'), ...amounts(result.totals)]]
                  : []
              }
            />
            <RecordTable
              label={copy.tableNames.residuals}
              wrapHeaders
              headers={[words.way, ...copy.residuals]}
              marks={[thread.mark('residuals', 0)]}
              rows={
                result.residuals
                  ? [[wayIn('residuals'), ...amounts(result.residuals)]]
                  : []
              }
            />
            {opened && figures && (
              <EvidenceDrawer
                report={
                  <QciDiagnosticReport
                    workspace="gateway"
                    variant="result"
                    placement="row"
                    phase="review"
                    resultStatus={result.status}
                    exampleState={example.active ? 'example' : 'real'}
                  />
                }
                id={thread.id}
                headingRef={thread.heading}
                heading={`${words.heading} · ${result.scope.batchId} · ${copy.tableNames[opened]}`}
                back={words.back}
                onBack={thread.back}
                amount={
                  <Figures
                    decimals={result.decimals}
                    items={copy[opened].map((label, i) => [label, figures[i]])}
                  />
                }
              >
                <ThreadSources
                  thread={gatewayThread(result, opened)}
                  role={(s) => copy.roles[s.source]}
                />
              </EvidenceDrawer>
            )}
            <fieldset
              {...resultParts.anchor('decision')}
              disabled={busy}
              data-decision-platform
            >
              <legend>{copy.decisionTitle}</legend>
              <label>
                {copy.reference}
                <input
                  aria-describedby={hint}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </label>
              <label>
                {copy.note}
                <input
                  aria-describedby={hint}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <p id={decisionState} tabIndex={-1} data-decision-state>
                {result.scope.batchId} · {status(result.review)} ·{' '}
                {copy.members}: {result.memberIds.length}
              </p>
              {decision && (
                <>
                  <DecisionButtons
                    input={decision}
                    labels={copy}
                    busy={busy}
                    describedBy={hint}
                    onDecide={(type) => void decide(type)}
                  />
                  <DecisionHint
                    id={hint}
                    input={decision}
                    labels={{ reference: copy.reference, reason: copy.note }}
                  />
                </>
              )}
            </fieldset>
            <ResultOutputs anchor={resultParts.anchor('outputs')}>
              <SessionSave
                label={copy.save}
                disabled={busy || !result}
                onSave={(password) =>
                  void perform(
                    async (signal) =>
                      lockedWith(
                        await workerTask<ArrayBuffer>(
                          'gateway-save',
                          state(),
                          signal,
                        ),
                        password,
                      ),
                    (b) =>
                      download(
                        b,
                        lockedName('tarasuf-gateway-session.json', password),
                        'application/json',
                      ),
                  )
                }
              />
              <Button
                variant="outline"
                disabled={busy || !result}
                onClick={() =>
                  void perform(
                    (signal) =>
                      workerTask<ArrayBuffer>(
                        'gateway-export',
                        { state: state(), result, lang },
                        signal,
                      ),
                    (b) =>
                      download(
                        b,
                        'tarasuf-gateway-workpaper.xlsx',
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                      ),
                  )
                }
              >
                {copy.export}
              </Button>
              <Button
                variant="outline"
                disabled={busy || !result}
                onClick={paper.print}
              >
                {sheetPrintCopy[lang].print}
              </Button>
            </ResultOutputs>
            <DomainEvidenceAssistant
              anchor={resultParts.anchor('explain')}
              result={result}
              snapshot={() => ({ domain: 'gateway', input: state(), result })}
              busy={busy}
            />
            <EvidenceSections
              anchor={resultParts.anchor('evidence')}
              sections={[
                ...result.records.map((records, i) => ({
                  key: `records.${i}`,
                  name: copy.roles[i],
                  count: records.length,
                  node: (
                    <details data-evidence-section={`records.${i}`}>
                      <summary>
                        {copy.roles[i]} ({records.length})
                      </summary>
                      <RecordTable
                        source={copy.roles[i]}
                        headers={
                          i === 0 &&
                          result.readings[0].family === PG_SIGNED_VERSION
                            ? copy.signedRecords
                            : copy.records[i]
                        }
                        rows={records.map((e) => [
                          e.row,
                          ...e.values.map((v, j) =>
                            i === 0 && j === 1 ? (
                              v === 'sale' ? (
                                copy.sale
                              ) : (
                                copy.refund
                              )
                            ) : i === 0 && j === 3 && e.signedAmount ? (
                              e.signedAmount.raw
                            ) : AMOUNT_VALUES[i].includes(j) &&
                              typeof v === 'number' ? (
                              <Amount
                                key={j}
                                minor={v}
                                decimals={result.decimals}
                              />
                            ) : (
                              v
                            ),
                          ),
                          ...(e.signedAmount
                            ? amounts([
                                e.signedAmount.signedMinor,
                                e.signedAmount.magnitude,
                              ])
                            : []),
                        ])}
                      />
                    </details>
                  ),
                })),
                {
                  key: 'memberIds',
                  name: copy.members,
                  count: result.memberIds.length,
                  node: (
                    <details data-evidence-section="memberIds">
                      <summary>
                        {copy.members} ({result.memberIds.length})
                      </summary>
                      <RecordTable
                        label={copy.members}
                        headers={copy.memberHeaders}
                        rows={result.memberIds.map((id) => {
                          const original = JSON.parse(id) as [
                            string,
                            number,
                            string,
                            number,
                            number,
                          ];
                          return [
                            copy.roles[original[1]],
                            original[4],
                            <RecordFields
                              key="id"
                              values={identityFields(id)}
                            />,
                          ];
                        })}
                        wrap={[2]}
                      />
                    </details>
                  ),
                },
                {
                  key: 'missing',
                  name: copy.missing,
                  count: result.missing.length,
                  node: (
                    <details data-evidence-section="missing">
                      <summary>
                        {copy.missing} ({result.missing.length})
                      </summary>
                      <RecordTable
                        label={copy.missing}
                        headers={[copy.missing]}
                        rows={result.missing.map((k) => [
                          copy.roles[
                            PG_ROLES.indexOf(k as (typeof PG_ROLES)[number])
                          ],
                        ])}
                      />
                    </details>
                  ),
                },
                {
                  key: 'issues',
                  name: copy.issues,
                  count: result.issues.length,
                  node: (
                    <details data-evidence-section="issues">
                      <summary>
                        {copy.issues} ({result.issues.length})
                      </summary>
                      <RecordTable
                        label={copy.issues}
                        headers={copy.issueHeaders}
                        rows={result.issues.map((e) => [
                          (copy.issueReasons as Record<string, string>)[
                            e.code
                          ] ?? e.code,
                          copy.roles[e.source],
                          e.row || copy.aggregate,
                          e.key,
                        ])}
                      />
                    </details>
                  ),
                },
                {
                  key: 'inventory',
                  name: copy.inventory,
                  count: result.inventory.length,
                  node: (
                    <details data-evidence-section="inventory">
                      <summary>
                        {copy.inventory} ({result.inventory.length})
                      </summary>
                      <RecordTable
                        label={copy.inventory}
                        headers={copy.inventoryHeaders}
                        rows={result.inventory.map((e) => [
                          copy.roles[e.source],
                          e.row,
                          e.kind,
                          e.errors.join(' | '),
                          <RecordFields
                            key="values"
                            values={files[e.source]!.sheets[0].rows[e.row - 1]}
                          />,
                        ])}
                        wrap={[4]}
                      />
                    </details>
                  ),
                },
                {
                  key: 'events',
                  name: copy.history,
                  count: result.events.length,
                  node: (
                    <details data-evidence-section="events">
                      <summary>
                        {copy.history} ({result.events.length})
                      </summary>
                      <RecordTable
                        label={copy.history}
                        headers={copy.eventHeaders}
                        rows={result.events.map((e) => [
                          copy[e.type],
                          e.batchId,
                          e.at,
                          e.reference,
                          e.note,
                          <RecordFields
                            key="members"
                            values={e.memberIds.map((id) =>
                              memberPlace(id, copy.roles),
                            )}
                          />,
                        ])}
                        wrap={[5]}
                      />
                    </details>
                  ),
                },
              ]}
            />
          </section>
        )}
        <PaymentGatewayBatchesPanel />
      </section>
    </div>
  );
}
