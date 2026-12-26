import { DomainEvidenceAssistant } from '@/components/domain-evidence-assistant';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useResultFocus } from '@/components/result-focus';
import { useDecisionFocus } from '@/components/decision-platform';
import { allocationNeed } from '@/lib/decision-platform';
import { decisionPlatformCopy } from '@/lib/i18n/decision-platform';
import type { AllocationWorkflowHandoff } from '@/lib/reconciliation/allocation-workflow-handoff';
import { allocationWorkflowHandoffCopy } from '@/lib/i18n/allocation-workflow-handoff';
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
  WorkspaceAdvanced,
  WorkspaceStart,
  WorkspaceExampleButton,
  WorkspaceExampleResult,
  useExampleSources,
} from './workspace-chrome';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import {
  prepareWorker,
  runWorkerOperation,
  workerTaskFor,
} from '@/lib/reconciliation/client';
import { parseMoney } from '@/lib/reconciliation/core';
import { Amount } from '@/components/amount';
import { AlignmentStrip } from '@/components/alignment-strip';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import { ResultIndex, useResultParts } from '@/components/result-index';
import { ResultOutputs } from '@/components/result-outputs';
import { allocationStrip } from '@/lib/alignment-strip';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import {
  ALLOCATION_SCOPE_FIELDS,
  ALLOCATION_SCOPE_HEADERS,
  type AllocationInput,
  type AllocationResult,
  type AllocationEvent,
  type AllocationLink,
  ALLOCATION_HEADERS,
} from '@/lib/reconciliation/allocation';
import {
  allocationDemo,
  allocationDemoScope,
  allocationDemoReadings,
} from '@/lib/reconciliation/allocation-demo';
import { AllocationAdvicePanel } from './allocation-advice-panel';
import { RecordPager, RecordRows } from './record-table';
import { recordPage } from '@/lib/record-page';
import { ScopeCard, Sentence } from '@/components/scope-card';
import { scopeCardCopy } from '@/lib/i18n/scope-card';
import { useDeclaredScope } from '@/hooks/use-declared-scope';
import type {
  DeclaredScopeRule,
  ScopeOrigin,
} from '@/lib/reconciliation/declared-scope';
import { SheetPrint, useSheetPrint } from '@/components/reconciliation-sheet-print';
import { sheetPrintCopy } from '@/lib/i18n/sheet-print';
import './workspace-record.css';

const workerTask = workerTaskFor({ workspace: 'allocation' });

type AllocationScopeField = (typeof ALLOCATION_SCOPE_FIELDS)[number];
// What the card may put in each field (UX-5(d)): the snapshot date takes
// only a date the engine reads, and the basis only the one it accepts;
// currency and basis start from their defaults while no file has the column.
const isoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const scopeRules: DeclaredScopeRule<AllocationScopeField>[] =
  ALLOCATION_SCOPE_FIELDS.map((field) =>
    field === 'currency'
      ? { field, fallback: allocationDemoScope.currency }
      : field === 'basis'
        ? {
            field,
            fallback: allocationDemoScope.basis,
            accepts: (v) => v === allocationDemoScope.basis,
            fixed: true,
          }
        : field === 'cutoff'
          ? { field, accepts: isoDate }
          : { field },
  );
const scopeColumns = ALLOCATION_SCOPE_FIELDS.map((field, i) => ({
  field,
  header: ALLOCATION_SCOPE_HEADERS[i],
}));
type HintField = keyof AllocationWorkflowHandoff['scopeHints'];
const hinted = (
  field: AllocationScopeField,
): field is HintField & AllocationScopeField =>
  field === 'entity' ||
  field === 'party' ||
  field === 'account' ||
  field === 'currency' ||
  field === 'cutoff';

// The sheet on paper (UX-6(d)), composed on the page by the function the
// worker writes the workbook's first sheet with, from the result the export
// sends (the allocation sheet reads the result alone).
const composeSheet = async (result: AllocationResult, language: 'ar' | 'en') =>
  (await import('@/lib/reconciliation/allocation-sheet')).allocationSheet(
    result,
    language,
  );

export function AllocationWorkspace({
  active,
  onBack,
  handoff,
}: {
  active: boolean;
  onBack: () => void;
  handoff?: AllocationWorkflowHandoff | null;
}) {
  const { t: catalogue, lang } = useI18n(),
    t = catalogue.allocation;
  const h = allocationWorkflowHandoffCopy(lang);
  // A fresh scope: a value carried from the supplier comparison the
  // accountant came from is context that no one confirmed here, so it is
  // marked as such and the files never write over it; any other field
  // starts from its default or as a question.
  const fresh = () => {
    const scope = { ...allocationDemoScope, confirmed: false };
    const origins = {} as Record<AllocationScopeField, ScopeOrigin>;
    for (const { field, fallback } of scopeRules) {
      const hint = hinted(field) ? handoff?.scopeHints[field] : undefined;
      if (hint) {
        scope[field] = hint;
        origins[field] = 'handoff';
      } else {
        scope[field] = fallback ?? '';
        origins[field] = fallback === undefined ? 'question' : 'default';
      }
    }
    return { scope, origins };
  };
  const sides = t.sides,
    labels = t.fields;
  const [files, setFiles] = useState<
      [SourceFile | null, SourceFile | null, SourceFile | null]
    >([null, null, null]),
    [readings, setReadings] = useState<AllocationInput['readings']>(
      allocationDemoReadings.map((r) => ({
        ...r,
        confirmed: false,
      })) as AllocationInput['readings'],
    ),
    [events, setEvents] = useState<AllocationEvent[]>([]),
    [result, setResult] = useState<AllocationResult | null>(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    [pages, setPages] = useState<Record<string, number>>({}),
    [selected, setSelected] = useState<string[]>([]),
    [reason, setReason] = useState(''),
    [reference, setReference] = useState(''),
    [basis, setBasis] = useState<'accountant-review' | 'external-confirmation'>(
      'accountant-review',
    ),
    [drafts, setDrafts] = useState([
      { paymentId: '', invoiceId: '', amount: '' },
    ]);
  const paper = useSheetPrint(result, lang, composeSheet);
  // The card's scope and where each value came from (UX-5(d)).
  const card = useDeclaredScope({
    initial: fresh,
    rules: scopeRules,
    columns: scopeColumns,
    files,
    sheets: readings.map((r) => r.sheet),
    labels: sides,
  });
  const { scope, origins, suggestions } = card;
  const runtime = useRef({
    active,
    mounted: false,
    serial: 0,
    controller: null as AbortController | null,
  });
  const [binding, setBinding] = useState({
    active,
    revision: handoff?.revision,
  });
  if (binding.active !== active || binding.revision !== handoff?.revision) {
    setBinding({ active, revision: handoff?.revision });
    setBusy(false);
    setFailed(false);
    if (binding.revision !== handoff?.revision) {
      setFiles([null, null, null]);
      setReadings(
        allocationDemoReadings.map((r) => ({
          ...r,
          confirmed: false,
        })) as AllocationInput['readings'],
      );
      card.reset();
      setEvents([]);
      setResult(null);
      setSelected([]);
      setReason('');
      setReference('');
      setBasis('accountant-review');
      setDrafts([{ paymentId: '', invoiceId: '', amount: '' }]);
      setPages({});
    }
  }
  useLayoutEffect(() => {
    const live = runtime.current;
    live.active = active;
    live.mounted = true;
    return () => {
      live.active = false;
      live.mounted = false;
      live.serial++;
      live.controller?.abort();
      live.controller = null;
    };
  }, [active, handoff?.revision]);
  const input = (): AllocationInput => ({
    files: files as AllocationInput['files'],
    readings,
    scope,
    events,
  });
  function cancelPending() {
    runtime.current.serial++;
    runtime.current.controller?.abort();
    runtime.current.controller = null;
    setBusy(false);
  }
  function invalidate() {
    cancelPending();
    setResult(null);
    setEvents([]);
    setSelected([]);
    setDrafts([{ paymentId: '', invoiceId: '', amount: '' }]);
    setReason('');
    setReference('');
    setBasis('accountant-review');
    setFailed(false);
    setPages({});
  }
  function editReview(edit: () => void) {
    cancelPending();
    setFailed(false);
    edit();
  }
  function install(v: { state: AllocationInput; result: AllocationResult }) {
    setFiles(v.state.files);
    setReadings(v.state.readings);
    card.install(
      v.state.scope,
      v.state.files,
      v.state.readings.map((r) => r.sheet),
    );
    setEvents(v.state.events);
    setResult(v.result);
    setSelected([]);
    setPages({});
  }
  // A run, an example or a restored session takes the reader to the result;
  // a decision inside the result does not (UX-2).
  const { heading: resultHeading, reveal } = useResultFocus();
  const resultParts = useResultParts([
    'summary',
    'figures',
    'decision',
    'allocations',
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
  const statusId = useId();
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
    ...ALLOCATION_SCOPE_FIELDS.map((k) =>
      suggestions[k].read.reduce((n, r) => n + r.rows, 0),
    ),
  );
  async function perform<T>(
    work: (signal: AbortSignal) => Promise<T>,
    publish: (value: T) => void,
  ) {
    if (!runtime.current.active || !runtime.current.mounted) return;
    runtime.current.controller?.abort();
    const id = ++runtime.current.serial,
      c = new AbortController();
    runtime.current.controller = c;
    const alive = () =>
      runtime.current.active &&
      runtime.current.mounted &&
      id === runtime.current.serial &&
      runtime.current.controller === c &&
      !c.signal.aborted;
    setBusy(true);
    setFailed(false);
    try {
      await prepareWorker();
      if (!alive()) return;
      const value = await work(c.signal);
      if (alive()) publish(value);
    } catch {
      if (alive()) setFailed(true);
    } finally {
      if (id === runtime.current.serial && runtime.current.controller === c) {
        runtime.current.controller = null;
        if (runtime.current.mounted && runtime.current.active) setBusy(false);
      }
    }
  }
  async function upload(side: 0 | 1 | 2, f: File) {
    cancelPending();
    if (!f.size || f.size > MAX_FILE_BYTES || !/\.(csv|xlsx)$/i.test(f.name)) {
      recordQciPreReadRejection({
        workspace: 'allocation',
        file: f,
        maxBytes: MAX_FILE_BYTES,
      });
      setFailed(true);
      return;
    }
    const next = structuredClone(files),
      rs = structuredClone(readings);
    invalidate();
    await perform(
      (signal) =>
        f
          .arrayBuffer()
          .then((buffer) =>
            workerTask<SourceFile>('read', { name: f.name, buffer }, signal),
          ),
      (source) => {
        next[side] = source;
        rs[side] = { ...allocationDemoReadings[side], confirmed: false };
        setFiles(next);
        setReadings(rs);
      },
    );
  }
  // The decision platform (UX-3): the sentence under the reason says what
  // each decision still waits for; after a decision the focus goes to the
  // dated decision it recorded, not to the page.
  const hint = useId(),
    linksWhy = useId(),
    eventEntry = useId(),
    settle = useDecisionFocus();
  async function decide(links: AllocationLink[], target?: string) {
    if (!result) return;
    const owned = structuredClone(input());
    const e: AllocationEvent = target
      ? {
          id: `U${owned.events.length + 1}`,
          type: 'undo',
          context: result.context,
          at: new Date().toISOString(),
          note: reason.trim(),
          target,
        }
      : {
          id: `D${owned.events.length + 1}`,
          type: 'allocate',
          context: result.context,
          at: new Date().toISOString(),
          note: reason.trim(),
          links: structuredClone(links),
        };
    owned.events.push(e);
    await perform(
      (signal) =>
        workerTask<{ state: AllocationInput; result: AllocationResult }>(
          'allocation-reconcile',
          owned,
          signal,
        ),
      (v) => {
        install(v);
        settle(`${eventEntry}-${e.id}`);
      },
    );
  }
  function readLedger() {
    const owned = structuredClone(input());
    return perform(
      (signal) =>
        workerTask<{ state: AllocationInput; result: AllocationResult }>(
          'allocation-reconcile',
          owned,
          signal,
        ),
      shown,
    );
  }
  function openDemo() {
    const requests = structuredClone(allocationDemo());
    const ownedReadings = structuredClone(allocationDemoReadings),
      ownedScope = structuredClone(allocationDemoScope);
    invalidate();
    return perform(
      (signal) =>
        runWorkerOperation(
          {
            workspace: 'allocation',
            operation: 'compare',
            phase: 'compare',
            subfamily: 'default',
            example_state: 'example',
          },
          async (workerTask) => {
            const nativeFiles: SourceFile[] = [];
            for (const request of requests)
              nativeFiles.push(await workerTask('read', request, signal));
            return workerTask<{
              state: AllocationInput;
              result: AllocationResult;
            }>(
              'allocation-reconcile',
              {
                files: nativeFiles,
                readings: ownedReadings,
                scope: ownedScope,
                events: [],
              },
              signal,
            );
          },
        ),
      showExample,
    );
  }
  async function restoreSession(f: File) {
    cancelPending();
    setBusy(true);
    const buffer = await readSessionFile(f);
    // Giving up keeps the review as it was.
    if (!buffer) return setBusy(false);
    invalidate();
    return perform(async (signal) => {
      if (buffer.byteLength > 48 * 1024 * 1024) throw Error('SESSION');
      return workerTask<{ state: AllocationInput; result: AllocationResult }>(
        'allocation-restore',
        { buffer },
        signal,
      );
    }, shown);
  }
  function saveSession(password?: string) {
    const owned = structuredClone(input());
    return perform(
      async (signal) =>
        lockedWith(
          await workerTask<ArrayBuffer>('allocation-save', owned, signal),
          password,
        ),
      (buffer) =>
        download(
          buffer,
          lockedName('tarasuf-allocation-session.json', password),
          'application/json',
        ),
    );
  }
  function exportWorkpaper() {
    if (!result) return;
    // The reconciliation sheet is written in the interface's language (UX-6).
    const owned = structuredClone({ state: input(), result, lang });
    return perform(
      (signal) => workerTask<ArrayBuffer>('allocation-export', owned, signal),
      (buffer) =>
        download(
          buffer,
          'tarasuf-allocation.xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
    );
  }
  function download(buffer: ArrayBuffer, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([buffer], { type })),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (!active) return null;
  const fmt = (v: number) => <Amount minor={v} decimals={result!.decimals} />,
    balances = new Map(result?.balances.map((b) => [b.id, b])),
    usedProofs = new Set(
      result?.links
        .filter((l) => l.basis.kind === 'remittance')
        .map((l) => l.basis.proofId),
    ),
    // What each decision waits for, as its button: the sentence under the
    // reason names it.
    need = allocationNeed({
      ready: result?.status === 'ready',
      reason,
      selected: selected.length,
      reference,
      linksComplete: drafts.every(
        (d) => d.paymentId && d.invoiceId && d.amount.trim(),
      ),
    }),
    words = decisionPlatformCopy[lang],
    // The ledger, the advice lines, the allocations and the source rows each
    // page on their own through the record kit (UX-3).
    turn = (name: string) => (to: number) =>
      setPages((p) => ({ ...p, [name]: to })),
    paged = <T,>(name: string, v: T[]) => {
      const { from, to } = recordPage(v.length, pages[name] ?? 0);
      return v.slice(from, to);
    },
    pager = (name: string, label: string, length: number) => (
      <RecordPager
        label={label}
        length={length}
        page={pages[name] ?? 0}
        onPage={turn(name)}
      />
    );
  return (
    <main
      className="app-shell gl-tb-workspace reconciliation-workspace"
      data-allocation-workspace
      aria-busy={busy}
    >
      <WorkspaceHeader
        disabled={busy}
        backLabel={t.backToSuppliers}
        onBack={() => {
          cancelPending();
          onBack();
        }}
        hasWork={files.some(Boolean)}
      >
        {busy && (
          <Button variant="outline" onClick={cancelPending}>
            {h.cancel}
          </Button>
        )}
      </WorkspaceHeader>
      <WorkspaceIntro
        title={t.paymentAllocation}
        intro={t.intro}
        detail={t.introDetail}
      >
        <p>{t.limits}</p>
      </WorkspaceIntro>
      {handoff && (
        <section
          className="panel stack"
          data-testid="allocation-workflow-handoff"
          aria-label={h.title}
        >
          <h2>{h.title}</h2>
          <p>{h.intro}</p>
          <p>{h.nextStep}</p>
          <ul style={{ paddingInlineStart: 20, overflowWrap: 'anywhere' }}>
            {handoff.sourceReferences.map((source, index) => (
              <li key={`${source.sha256}:${index}`}>
                <bdi>{source.name}</bdi> · <code>{source.sha256}</code>
              </li>
            ))}
          </ul>
          <p>{h.provenance}</p>
        </section>
      )}
      <fieldset disabled={busy}>
        <WorkspaceStart>
          <div className="gl-tb-actions workspace-toolbar">
            <WorkspaceExampleButton variant="outline" onClick={() => void openDemo()}>
              {t.openSyntheticAllocationExample}
            </WorkspaceExampleButton>
            <label>
              {t.restoreAllocationSession}
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void restoreSession(f);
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
          {([0, 1, 2] as const).map((side) => (
            <section
              className="workspace-source"
              key={side}
              data-testid={`allocation-source-${side}`}
            >
              <h2>
                <WorkspaceSourceHeading>{sides[side]}</WorkspaceSourceHeading>
              </h2>
              <label>
                {sides[side]}
                <WorkspaceFileInput
                  aria-label={sides[side]}
                  template={ALLOCATION_HEADERS[side]}
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void upload(side, f);
                  }}
                />
              </label>
              {files[side] && (
                <>
                  <h3>{files[side]!.name}</h3>
                  <label>
                    {sides[side]}: {t.sheet}
                    <select
                      value={readings[side].sheet}
                      onChange={(e) => {
                        const rs = [...readings] as typeof readings;
                        rs[side] = {
                          ...rs[side],
                          sheet: Number(e.target.value),
                          confirmed: false,
                        };
                        setReadings(rs);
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
                  <WorkspaceAdvanced>
                    <pre dir="ltr">
                      {files[side]!.sheets[readings[side].sheet]?.rows[0]?.join(
                        ' | ',
                      )}
                    </pre>
                  </WorkspaceAdvanced>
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
                scopeValue(scope.party),
                scopeValue(scope.account, true),
                scopeValue(scope.cutoff, true),
                scopeValue(scope.currency, true),
                rowsRead,
              )}
            />
          }
          rows={ALLOCATION_SCOPE_FIELDS.map((key, i) => ({
            key,
            label: labels[i],
            origin: origins[key],
            value: scope[key],
            fixed: key === 'basis',
            suggestion: suggestions[key],
            control: (describedBy) => (
              <input
                aria-label={labels[i]}
                aria-describedby={describedBy}
                type={key === 'cutoff' ? 'date' : 'text'}
                readOnly={key === 'basis'}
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
                checked={readings.every((r) => r.confirmed) && scope.confirmed}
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
                    scopeValue(scope.party),
                    scopeValue(scope.cutoff, true),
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
          onClick={() => void readLedger()}
        >
          {t.readValueLedger}
        </Button>
      </fieldset>
      {failed && (
        <>
          <p role="alert">{t.failure}</p>
          <QciDiagnosticReport
            workspace="allocation"
            variant="error"
            exampleState={example.active ? 'example' : 'real'}
          />
        </>
      )}
      {result && (
        <section data-testid="allocation-result">
          <h2
            {...resultParts.anchor('summary')}
            ref={resultHeading}
            tabIndex={-1}
            data-result-heading="result"
            aria-describedby={statusId}
          >
            {t.valueLedger}
          </h2>
          <WorkspaceExampleResult shown={example.active} />
          <AlignmentStrip
            strip={allocationStrip(result)}
            sides={[t.sides[0], t.sides[1]]}
            decimals={result.decimals}
            state={result.status === 'ready' ? t.ready : t.sourceError}
          />
          <QciDiagnosticReport
            workspace="allocation"
            variant="result"
            phase="review"
            resultStatus={result.status}
            exampleState={example.active ? 'example' : 'real'}
          />
          <ResultIndex map={resultParts} />
          <p id={statusId} data-testid="allocation-status">
            {result.status === 'ready' ? t.ready : t.sourceError}
          </p>
          <RecordRows
            label={t.valueLedger}
            headers={[
              t.side,
              t.ownReference,
              t.original,
              t.available,
              t.allocated,
              t.remaining,
              t.cellEvidence,
            ]}
            rows={result.items}
            rowHeader={1}
            page={pages.items ?? 0}
            onPage={turn('items')}
            anchor={resultParts.anchor('figures')}
            frame={{ 'data-testid': 'allocation-ledger' }}
            cells={(i) => {
              const b = balances.get(i.id)!;
              return [
                sides[i.side],
                i.reference,
                ...[b.original, b.available, b.allocated, b.remaining].map(fmt),
                <details key="cells">
                  <summary>
                    {result.sources[i.side].name} · {i.row}
                  </summary>
                  {i.traces.map((x) => (
                    <p key={x.field}>
                      {x.field}: {x.text} · {x.column}
                    </p>
                  ))}
                </details>,
              ];
            }}
          />
          <fieldset
            {...resultParts.anchor('decision')}
            disabled={busy || result.status !== 'ready'}
          >
            <label>
              {t.decisionOrUndoReason}
              <input
                value={reason}
                aria-describedby={hint}
                onChange={(e) => editReview(() => setReason(e.target.value))}
              />
            </label>
            <p
              id={hint}
              className="decision-hint"
              data-decision-hint={need.key}
              data-decision-wait={
                [need.advice && 'advice', need.human && 'human']
                  .filter(Boolean)
                  .join(' ') || undefined
              }
            >
              {need.key === 'blocked'
                ? words.allocation.blocked
                : need.key === 'reason'
                  ? words.reason(t.decisionOrUndoReason)
                  : need.key === 'ready'
                    ? words.allocation.ready
                    : [
                        need.advice && words.allocation.advice,
                        need.human &&
                          words.allocation.human(t.humanEvidenceReference),
                      ]
                        .filter(Boolean)
                        .join(' ')}
            </p>
            <h3>{t.adviceLinesForReview}</h3>
            {paged('proofs', result.proofs).map((p) => (
              <label key={p.id} data-testid="allocation-proof">
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  disabled={
                    usedProofs.has(p.id) ||
                    (!selected.includes(p.id) && selected.length >= 100)
                  }
                  onChange={(e) =>
                    editReview(() =>
                      setSelected(
                        e.target.checked
                          ? [...selected, p.id]
                          : selected.filter((id) => id !== p.id),
                      ),
                    )
                  }
                />
                {p.reference}: {p.payment} → {p.invoice}: {fmt(p.amount)}
                {usedProofs.has(p.id) ? t.used : ''}
              </label>
            ))}
            {pager('proofs', t.adviceLinesForReview, result.proofs.length)}
            <Button
              data-decision-action="accept"
              aria-describedby={hint}
              disabled={!selected.length || !reason.trim()}
              onClick={() =>
                decide(
                  selected.map((id) => {
                    const p = result.proofs.find((p) => p.id === id)!;
                    return {
                      paymentId: result.items.find(
                        (i) => i.side === 0 && i.reference === p.payment,
                      )!.id,
                      invoiceId: result.items.find(
                        (i) => i.side === 1 && i.reference === p.invoice,
                      )!.id,
                      amount: p.amount,
                      basis: {
                        kind: 'remittance',
                        reference: p.reference,
                        reason: reason.trim(),
                        proofId: p.id,
                      },
                    };
                  }),
                )
              }
            >
              {t.approveAdvice}
            </Button>
            <h3>{t.documentedHumanAllocation}</h3>
            <label>
              {t.decisionBasis}
              <select
                value={basis}
                onChange={(e) =>
                  editReview(() => setBasis(e.target.value as typeof basis))
                }
              >
                <option value="accountant-review">{t.accountantReview}</option>
                <option value="external-confirmation">
                  {t.externalConfirmation}
                </option>
              </select>
            </label>
            <label>
              {t.humanEvidenceReference}
              <input
                value={reference}
                onChange={(e) => editReview(() => setReference(e.target.value))}
              />
            </label>
            {drafts.map((d, index) => (
              <div
                className="gl-tb-grid"
                key={index}
                data-testid="allocation-draft"
              >
                {(['paymentId', 'invoiceId'] as const).map((key, side) => (
                  <label key={key}>
                    {sides[side]}
                    <select
                      aria-label={sides[side]}
                      value={d[key]}
                      onChange={(e) =>
                        editReview(() =>
                          setDrafts(
                            drafts.map((v, j) =>
                              j === index ? { ...v, [key]: e.target.value } : v,
                            ),
                          ),
                        )
                      }
                    >
                      <option value="">{t.choose}</option>
                      {result.items
                        .filter((i) => i.side === side)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.reference}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
                <label>
                  {t.allocationAmount}
                  <input
                    inputMode="decimal"
                    value={d.amount}
                    onChange={(e) =>
                      editReview(() =>
                        setDrafts(
                          drafts.map((v, j) =>
                            j === index ? { ...v, amount: e.target.value } : v,
                          ),
                        ),
                      )
                    }
                  />
                </label>
                {drafts.length > 1 && (
                  <Button
                    variant="outline"
                    aria-describedby={hint}
                    onClick={() =>
                      editReview(() =>
                        setDrafts(drafts.filter((_, j) => j !== index)),
                      )
                    }
                  >
                    {t.removeLink}
                  </Button>
                )}
              </div>
            ))}
            <Button
              variant="outline"
              aria-describedby={`${hint} ${linksWhy}`}
              disabled={drafts.length >= 100}
              onClick={() =>
                editReview(() =>
                  setDrafts([
                    ...drafts,
                    { paymentId: '', invoiceId: '', amount: '' },
                  ]),
                )
              }
            >
              {t.addAllocationLink}
            </Button>
            <p
              id={linksWhy}
              className="decision-hint"
              hidden={drafts.length < 100}
            >
              {words.allocation.links}
            </p>
            <Button
              data-decision-action="accept"
              aria-describedby={hint}
              disabled={
                !reason.trim() ||
                !reference.trim() ||
                drafts.some(
                  (d) => !d.paymentId || !d.invoiceId || !d.amount.trim(),
                )
              }
              onClick={() => {
                try {
                  const links = drafts.map((d) => {
                    if (!/^\d+(?:\.\d+)?$/.test(d.amount.trim()))
                      throw Error('AMOUNT');
                    const amount = parseMoney(
                      d.amount.trim(),
                      'dot',
                      result.decimals,
                    );
                    if (amount === undefined) throw Error('AMOUNT');
                    return {
                      paymentId: d.paymentId,
                      invoiceId: d.invoiceId,
                      amount,
                      basis: {
                        kind: basis,
                        reference: reference.trim(),
                        reason: reason.trim(),
                        proofId: '',
                      },
                    };
                  });
                  void decide(links);
                } catch {
                  setFailed(true);
                }
              }}
            >
              {t.approveHuman}
            </Button>
            <h3>{t.datedDecisions}</h3>
            {result.events.map((e) => (
              <div
                key={e.id}
                data-testid="allocation-event"
                id={`${eventEntry}-${e.id}`}
                tabIndex={-1}
                data-decision-item
              >
                <p>
                  {e.id} · {t.eventTypes[e.type]} · {e.at} · {e.note}
                  {e.type === 'undo' ? ` → ${e.target}` : ''}
                </p>
                {e.type === 'allocate' &&
                  result.activeDecisions.includes(e.id) && (
                    <Button
                      variant="outline"
                      data-decision-action="undo"
                      aria-describedby={hint}
                      disabled={!reason.trim()}
                      onClick={() => decide([], e.id)}
                    >
                      {t.undoDecision} {e.id}
                    </Button>
                  )}
              </div>
            ))}
          </fieldset>
          <h3 {...resultParts.anchor('allocations')}>{t.activeAllocations}</h3>
          {paged('links', result.links).map((l) => (
            <p key={l.id}>
              {result.items.find((i) => i.id === l.paymentId)!.reference} →{' '}
              {result.items.find((i) => i.id === l.invoiceId)!.reference}:{' '}
              {fmt(l.amount)} · {t.basisTypes[l.basis.kind]} ·{' '}
              {l.basis.reference} · {l.basis.reason}
            </p>
          ))}
          {pager('links', t.activeAllocations, result.links.length)}
          <ResultOutputs anchor={resultParts.anchor('outputs')}>
            <SessionSave
              label={t.saveAllocationSession}
              disabled={busy}
              onSave={(password) => void saveSession(password)}
            />
            <Button disabled={busy} onClick={() => void exportWorkpaper()}>
              {t.downloadAllocationWorkpaper}
            </Button>
            <Button disabled={busy} onClick={paper.print}>
              {sheetPrintCopy[lang].print}
            </Button>
          </ResultOutputs>
          <DomainEvidenceAssistant
            anchor={resultParts.anchor('explain')}
            result={result}
            snapshot={() => ({ domain: 'allocation', input: input(), result })}
            busy={busy}
          />
          <details {...resultParts.anchor('evidence')}>
            <summary>{t.inventoryOfEverySourceRow}</summary>
            {paged('inventory', result.inventory).map((i) => (
              <p key={`${i.side}:${i.row}`}>
                {sides[i.side]} · {i.row} · {i.kind} · {i.error ?? ''} ·{' '}
                {i.values.join(' | ')}
              </p>
            ))}
            {pager(
              'inventory',
              t.inventoryOfEverySourceRow,
              result.inventory.length,
            )}
          </details>
          <SheetPrint sheet={paper.sheet} />
        </section>
      )}
      {result && (
        <AllocationAdvicePanel
          key={JSON.stringify([result.context, events.map((e) => e.id)])}
          input={input}
          disabled={busy}
          run={(work) => perform(work, () => {})}
        />
      )}
    </main>
  );
}
