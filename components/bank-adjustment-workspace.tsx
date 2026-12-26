import {
  WorkspaceSourceHeading,
  WorkspaceGroupTitle,
  WorkspaceFileInput,
  WorkspaceSources,
  WorkspaceStart,
  WorkspaceExampleButton,
  WorkspaceExampleResult,
  useExampleSources,
} from './workspace-chrome';
import { DomainEvidenceAssistant } from '@/components/domain-evidence-assistant';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useResultFocus } from '@/components/result-focus';
import { ClosedReason, useDecisionFocus } from '@/components/decision-platform';
import { decisionNeed } from '@/lib/decision-platform';
import { decisionPlatformCopy } from '@/lib/i18n/decision-platform';
import { pageOfRow } from '@/lib/record-page';
import { RecordFields, RecordRows } from '@/components/record-table';
import './bank-adjustment-workspace.css';
import { openedSession, SessionSave } from '@/components/session-lock';
import { gaveUp, lockedName, lockedWith } from '@/lib/session-lock';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import { bankAdjustmentCopy } from '@/lib/i18n/bank-adjustment';
import {
  prepareWorker,
  runWorkerOperation,
  workerTaskFor,
} from '@/lib/reconciliation/client';
import { MAX_FILE_BYTES, type SourceFile } from '@/lib/reconciliation/types';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import { money } from '@/lib/reconciliation/core';
import { type BankInput, type BankResult } from '@/lib/reconciliation/bank';
import {
  BANK_BALANCE_VERSION,
  BANK_BALANCE_ROLES,
  bankBalanceOpeningDate,
  type BankBalanceInput,
  BANK_BALANCE_HEADERS,
} from '@/lib/reconciliation/bank-balance';
import {
  ADJUSTMENT_SESSION_LIMIT,
  ADJUSTMENT_VERSION,
  ADJUSTMENT_ROLES,
  type BankAdjustmentInput,
  type BankAdjustmentResult,
  type AdjustmentEvent,
  ADJUSTMENT_HEADERS,
} from '@/lib/reconciliation/bank-adjustment';

import {
  bankDemoReadings,
  bankDemoScope,
} from '@/lib/reconciliation/bank-demo';
import { adjustmentDemoSources } from '@/lib/reconciliation/bank-adjustment-demo';

const TEMPLATES = [
  BANK_BALANCE_HEADERS,
  BANK_BALANCE_HEADERS,
  ...ADJUSTMENT_HEADERS,
];
const workerTask = workerTaskFor({
  workspace: 'bank',
  subfamily: 'bank-adjustment',
});
const bankKey = (b: BankInput | null) =>
  b
    ? JSON.stringify([
        b.files.map((f) => f.sha256),
        b.readings,
        b.scope,
        b.events,
      ])
    : '';
const freshReadings = () => [
  ...BANK_BALANCE_ROLES.map((role) => ({
    role,
    sheet: 0,
    family: BANK_BALANCE_VERSION,
    perspective: 'company-cash',
    confirmed: false,
  })),
  ...ADJUSTMENT_ROLES.map((role) => ({
    role,
    sheet: 0,
    family: ADJUSTMENT_VERSION,
    perspective: 'company-cash',
    confirmed: false,
  })),
];
function download(data: ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function BankAdjustmentWorkspace({
  bank,
  disabled,
  onBusy,
  onWorkChange,
  onRestoreBank,
}: {
  bank: BankInput | null;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onWorkChange?: (hasWork: boolean) => void;
  onRestoreBank: (v: { state: BankInput; result: BankResult }) => void;
}) {
  const { lang } = useI18n(),
    t = bankAdjustmentCopy[lang];
  const [files, setFiles] = useState<(SourceFile | null)[]>([
      null,
      null,
      null,
      null,
    ]),
    [readings, setReadings] = useState(freshReadings),
    [coverage, setCoverage] = useState(false),
    [complete, setComplete] = useState(false),
    [coverageRef, setCoverageRef] = useState(''),
    [coverageNote, setCoverageNote] = useState(''),
    [events, setEvents] = useState<AdjustmentEvent[]>([]),
    [result, setResult] = useState<BankAdjustmentResult | null>(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false),
    [reference, setReference] = useState(''),
    [note, setNote] = useState(''),
    [selected, setSelected] = useState<
      { field: string; column: number; text: string }[] | null
    >(null),
    [cyclePage, setCyclePage] = useState(0);
  const controller = useRef<AbortController | null>(null),
    serial = useRef(0),
    lastBank = useRef(bankKey(bank)),
    key = bankKey(bank),
    locked = disabled || busy;
  const hasWork = files.some(Boolean);
  useEffect(() => {
    onWorkChange?.(hasWork);
  }, [hasWork, onWorkChange]);
  function invalidate() {
    setResult(null);
    setEvents([]);
    setSelected(null);
    setFailed(false);
  }
  useEffect(() => {
    if (lastBank.current !== key) {
      lastBank.current = key;
      setResult(null);
      setEvents([]);
      setComplete(false);
      setCoverage(false);
      setSelected(null);
    }
  }, [key]);
  useEffect(
    () => () => {
      serial.current++;
      controller.current?.abort();
      onBusy(false);
    },
    [onBusy],
  );
  function input(): BankAdjustmentInput {
    if (!bank) throw Error('Bank movements required');
    return {
      balance: {
        bank,
        files: files.slice(0, 2) as BankBalanceInput['files'],
        readings: readings.slice(0, 2) as BankBalanceInput['readings'],
        coverage: {
          basis: 'movement-date',
          boundary: 'end-of-day',
          openingAsOf: bankBalanceOpeningDate(bank.scope.start),
          closingAsOf: bank.scope.end,
          confirmed: coverage,
        },
      },
      files: files.slice(2) as BankAdjustmentInput['files'],
      readings: readings.slice(2) as BankAdjustmentInput['readings'],
      completeness: {
        confirmed: complete,
        reference: coverageRef.trim(),
        note: coverageNote.trim(),
      },
      events,
    };
  }
  function install(v: {
    state: BankAdjustmentInput;
    result: BankAdjustmentResult;
  }) {
    lastBank.current = bankKey(v.state.balance.bank);
    setFiles([...v.state.balance.files, ...v.state.files]);
    setReadings([...v.state.balance.readings, ...v.state.readings]);
    setCoverage(v.state.balance.coverage.confirmed);
    setComplete(v.state.completeness.confirmed);
    setCoverageRef(v.state.completeness.reference);
    setCoverageNote(v.state.completeness.note);
    setEvents(v.state.events);
    setResult(v.result);
    setSelected(null);
    onRestoreBank({
      state: v.state.balance.bank,
      result: v.result.balance.bank,
    });
  }
  // A run, an example or a restored session takes the reader to the result;
  // a decision inside the result does not (UX-2).
  const { heading: resultHeading, reveal } = useResultFocus();
  const shown: typeof install = (v) => {
    install(v);
    reveal();
  };
  // What an example loaded, so its result says its data is fictional: the
  // bank movements the result rests on count with the balance and item
  // files, so real movements under the example's balances end the mark.
  const example = useExampleSources([
    ...(bank?.files ?? [null, null]),
    ...files,
  ]);
  const showExample: typeof shown = (v) => {
    shown(v);
    example.mark([
      ...v.state.balance.bank.files,
      ...v.state.balance.files,
      ...v.state.files,
    ]);
  };
  async function perform(work: (signal: AbortSignal) => Promise<void>) {
    const id = ++serial.current,
      control = new AbortController();
    controller.current?.abort();
    controller.current = control;
    setBusy(true);
    onBusy(true);
    setFailed(false);
    try {
      await prepareWorker();
      if (!control.signal.aborted) await work(control.signal);
    } catch (error) {
      if (
        id === serial.current &&
        !control.signal.aborted &&
        !gaveUp(error)
      ) setFailed(true);
    } finally {
      if (id === serial.current) {
        setBusy(false);
        onBusy(false);
        controller.current = null;
      }
    }
  }
  async function upload(index: number, blob: File) {
    if (blob.size > MAX_FILE_BYTES || !/\.(csv|xlsx)$/i.test(blob.name)) {
      recordQciPreReadRejection({
        workspace: 'bank',
        subfamily: 'bank-adjustment',
        file: blob,
        maxBytes: MAX_FILE_BYTES,
      });
      setFailed(true);
      return;
    }
    await perform(async (signal) => {
      const source = await workerTask<SourceFile>(
        'read',
        { name: blob.name, buffer: await blob.arrayBuffer() },
        signal,
      );
      if (signal.aborted) return;
      setFiles((previous) =>
        previous.map((f, i) => (i === index ? source : f)),
      );
      setReadings((previous) =>
        previous.map((r, i) =>
          i === index ? { ...r, sheet: 0, confirmed: false } : r,
        ),
      );
      setComplete(false);
      invalidate();
    });
  }
  // The decision platform (UX-3): the sentence under the two fields says
  // which decisions are open and why the others are closed; after a decision
  // the focus returns to the lifecycle it changed, on the page that shows
  // it, not to the page.
  const hint = useId(),
    compareWhy = useId(),
    cycleRow = useId(),
    settle = useDecisionFocus();
  const cycleAt = (at: number) => `${cycleRow}-${at}`;
  async function decide(type: AdjustmentEvent['type'], itemIds: string[]) {
    if (!result) return;
    const event: AdjustmentEvent = {
      id: crypto.randomUUID(),
      type,
      context: result.context,
      at: new Date().toISOString(),
      reference: reference.trim(),
      note: note.trim(),
      itemIds,
    };
    await perform(async (signal) => {
      const v = await workerTask<{
        state: BankAdjustmentInput;
        result: BankAdjustmentResult;
      }>(
        'bank-adjustment-reconcile',
        { ...input(), events: [...events, event] },
        signal,
      );
      if (signal.aborted) return;
      install(v);
      const at = v.result.lifecycles.findIndex((l) =>
        l.itemIds.includes(itemIds[0]),
      );
      if (at < 0) return;
      setCyclePage(pageOfRow(at));
      settle(cycleAt(at));
    });
  }
  // Each evidence table pages on its own through the record kit (UX-3), so
  // turning one table's pages leaves the others where the reader left them.
  function table<T>(
    title: string,
    headers: readonly string[],
    rows: readonly T[],
    cells: (r: T, at: number) => ReactNode[],
    testid?: string,
    decided?: {
      page: number;
      onPage: (page: number) => void;
      target: (r: T, at: number) => string;
    },
    wrap?: readonly number[],
  ) {
    return (
      <section>
        <h3>{title}</h3>
        <RecordRows
          label={title}
          headers={headers}
          rows={rows}
          cells={cells}
          frame={{ 'data-testid': testid }}
          wrap={wrap}
          {...decided}
        />
      </section>
    );
  }
  const fmt = (n: number | null) =>
      n === null ? t.missing : money(n, result?.balance.decimals ?? 2),
    itemsById = new Map(result?.items.map((i) => [i.id, i.reference])),
    proofsById = new Map(result?.proofs.map((i) => [i.id, i.reference])),
    canDecide =
      !!result &&
      !['source-error', 'missing'].includes(result.status) &&
      !!reference.trim() &&
      !!note.trim(),
    // The same conditions, in the reader's words: a source error or a
    // missing balance closes every decision; then the two fields.
    words = decisionPlatformCopy[lang],
    need = decisionNeed({
      reference,
      reason: note,
      review: 'needs-review',
      acceptBlock: null,
    }),
    hintKey =
      result && ['source-error', 'missing'].includes(result.status)
        ? 'blocked'
        : (need ?? 'each'),
    // What the reconciliation still waits for, the first missing.
    step = !bank
      ? t.steps.bank
      : files.some((f) => !f)
        ? t.steps.files
        : readings.some((r) => !r.confirmed)
          ? t.steps.readings
          : !coverage
            ? t.steps.coverage
            : !complete
              ? t.steps.complete
              : !coverageRef.trim()
                ? t.written(t.coverageRef)
                : !coverageNote.trim()
                  ? t.written(t.coverageNote)
                  : '';
  return (
    <section
      className="gl-tb-workspace bank-balance-section"
      aria-busy={busy}
      data-testid="bank-balance-workspace"
    >
      <h2>{t.title}</h2>
      <p>{t.intro}</p>
      <p>{t.claim}</p>
      <fieldset disabled={locked}>
        <WorkspaceStart>
          <div className="gl-tb-actions workspace-toolbar">
            <WorkspaceExampleButton
              onClick={() =>
                perform((signal) =>
                  runWorkerOperation(
                    {
                      workspace: 'bank',
                      operation: 'compare',
                      phase: 'compare',
                      subfamily: 'bank-adjustment',
                      example_state: 'example',
                    },
                    async (workerTask) => {
                      const f: SourceFile[] = [];
                      for (const [i, text] of adjustmentDemoSources.entries())
                        f.push(
                          await workerTask(
                            'read',
                            {
                              name: `synthetic-balance-${i}.csv`,
                              buffer: new TextEncoder().encode(text).buffer,
                            },
                            signal,
                          ),
                        );
                      const state: BankAdjustmentInput = {
                        balance: {
                          bank: {
                            files: [f[0], f[1]],
                            readings: bankDemoReadings,
                            scope: bankDemoScope,
                            events: [],
                          },
                          files: [f[2], f[3]],
                          readings: BANK_BALANCE_ROLES.map((role) => ({
                            role,
                            sheet: 0,
                            family: BANK_BALANCE_VERSION,
                            perspective: 'company-cash',
                            confirmed: true,
                          })) as BankBalanceInput['readings'],
                          coverage: {
                            basis: 'movement-date',
                            boundary: 'end-of-day',
                            openingAsOf: '2026-08-31',
                            closingAsOf: '2026-09-30',
                            confirmed: true,
                          },
                        },
                        files: [f[4], f[5]],
                        readings: ADJUSTMENT_ROLES.map((role) => ({
                          role,
                          sheet: 0,
                          family: ADJUSTMENT_VERSION,
                          perspective: 'company-cash',
                          confirmed: true,
                        })) as BankAdjustmentInput['readings'],
                        completeness: {
                          confirmed: true,
                          reference: 'SYNTHETIC coverage',
                          note: 'Supplied original synthetic endpoint inventory reviewed; no field validation',
                        },
                        events: [],
                      };
                      const v = await workerTask<{
                        state: BankAdjustmentInput;
                        result: BankAdjustmentResult;
                      }>('bank-adjustment-reconcile', state, signal);
                      if (!signal.aborted) showExample(v);
                    },
                  ),
                )
              }
            >
              {t.demo}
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
                  void perform(async (signal) => {
                    const v = await workerTask<{
                      state: BankAdjustmentInput;
                      result: BankAdjustmentResult;
                    }>(
                      'bank-adjustment-restore',
                      {
                        buffer: await openedSession(
                          blob,
                          ADJUSTMENT_SESSION_LIMIT,
                          'BANK_ADJUSTMENT_SESSION',
                        ),
                      },
                      signal,
                    );
                    if (!signal.aborted) shown(v);
                  });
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
          {files.map((file, index) => (
            <section
              className="workspace-source"
              key={index}
              data-testid={`balance-source-${index}`}
            >
              <h3>
                <WorkspaceSourceHeading>
                  {t.sources[index]}
                </WorkspaceSourceHeading>
              </h3>
              <label>
                {t.sources[index]}
                <WorkspaceFileInput
                  type="file"
                  aria-label={t.sources[index]}
                  template={TEMPLATES[index]}
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    const blob = e.target.files?.[0];
                    e.target.value = '';
                    if (blob) void upload(index, blob);
                  }}
                />
              </label>
              {file && (
                <>
                  <p>{file.name}</p>
                  <label>
                    {t.sheet}
                    <select
                      aria-label={`${t.sources[index]} ${t.sheet}`}
                      value={readings[index].sheet}
                      onChange={(e) => {
                        setReadings((previous) =>
                          previous.map((r, i) =>
                            i === index
                              ? {
                                  ...r,
                                  sheet: Number(e.target.value),
                                  confirmed: false,
                                }
                              : r,
                          ),
                        );
                        setComplete(false);
                        invalidate();
                      }}
                    >
                      {sheetChoices(file.sheets, hiddenSheetLabel[lang]).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={readings[index].confirmed}
                      aria-label={`${t.sources[index]} ${t.review}`}
                      onChange={(e) => {
                        setReadings((previous) =>
                          previous.map((r, i) =>
                            i === index
                              ? { ...r, confirmed: e.target.checked }
                              : r,
                          ),
                        );
                        setComplete(false);
                        invalidate();
                      }}
                    />
                    {t.review}
                  </label>
                </>
              )}
            </section>
          ))}
        </WorkspaceSources>
        {bank && (
          <p>
            {bank.scope.account} · {bank.scope.currency} ·{' '}
            {bankBalanceOpeningDate(bank.scope.start)} → {bank.scope.end}
          </p>
        )}
        <label>
          <input
            type="checkbox"
            checked={coverage}
            onChange={(e) => {
              setCoverage(e.target.checked);
              invalidate();
            }}
          />
          {t.coverage}
        </label>
        <label>
          <input
            type="checkbox"
            checked={complete}
            onChange={(e) => {
              setComplete(e.target.checked);
              invalidate();
            }}
          />
          {t.complete}
        </label>
        <label>
          {t.coverageRef}
          <input
            aria-label={t.coverageRef}
            value={coverageRef}
            onChange={(e) => {
              setCoverageRef(e.target.value);
              invalidate();
            }}
          />
        </label>
        <label>
          {t.coverageNote}
          <textarea
            aria-label={t.coverageNote}
            value={coverageNote}
            onChange={(e) => {
              setCoverageNote(e.target.value);
              invalidate();
            }}
          />
        </label>
        <Button
          aria-describedby={compareWhy}
          disabled={
            !bank ||
            files.some((f) => !f) ||
            readings.some((r) => !r.confirmed) ||
            !coverage ||
            !complete ||
            !coverageRef.trim() ||
            !coverageNote.trim()
          }
          onClick={() =>
            perform(async (signal) => {
              const v = await workerTask<{
                state: BankAdjustmentInput;
                result: BankAdjustmentResult;
              }>('bank-adjustment-reconcile', input(), signal);
              if (!signal.aborted) shown(v);
            })
          }
        >
          {t.compare}
        </Button>
        <ClosedReason
          id={compareWhy}
          closed={!!step}
          waits="step"
          label={t.compare}
          step={step}
        />
      </fieldset>
      {busy && (
        <>
          <output>{t.busy}</output>
          <Button
            onClick={() => {
              serial.current++;
              controller.current?.abort();
              controller.current = null;
              setBusy(false);
              onBusy(false);
            }}
          >
            {t.cancel}
          </Button>
        </>
      )}
      {failed && (
        <>
          <p role="alert">{t.failed}</p>
          <QciDiagnosticReport
            workspace="bank"
            subfamily="bank-adjustment"
            variant="error"
            exampleState={example.active ? 'example' : 'real'}
          />
        </>
      )}
      {result && (
        <>
          <h3
            data-testid="bank-balance-result"
            ref={resultHeading}
            tabIndex={-1}
            data-result-heading="result"
          >
            {t.status[result.status]}
          </h3>
          <WorkspaceExampleResult shown={example.active} />
          <QciDiagnosticReport
            workspace="bank"
            subfamily="bank-adjustment"
            variant="result"
            phase="review"
            resultStatus={result.status}
            exampleState={example.active ? 'example' : 'real'}
          />
          <DomainEvidenceAssistant
            result={result}
            snapshot={() => ({
              domain: 'bank-adjustment',
              input: input(),
              result,
            })}
            busy={locked}
          />
          <p>
            {t.pending}: {result.unresolved.length}
          </p>
          <fieldset disabled={locked}>
            <div className="gl-tb-actions">
              <SessionSave
                label={t.save}
                disabled={busy}
                onSave={(password) =>
                  void perform(async (signal) => {
                    const data = await lockedWith(
                      await workerTask<ArrayBuffer>(
                        'bank-adjustment-save',
                        input(),
                        signal,
                      ),
                      password,
                    );
                    if (!signal.aborted)
                      download(
                        data,
                        lockedName(
                          'tarasuf-bank-reconciliation-session.json',
                          password,
                        ),
                        'application/json',
                      );
                  })
                }
              />
              <Button
                onClick={() =>
                  perform(async (signal) => {
                    const data = await workerTask<ArrayBuffer>(
                      'bank-adjustment-export',
                      { state: input(), result },
                      signal,
                    );
                    if (!signal.aborted)
                      download(
                        data,
                        'tarasuf-bank-reconciliation.xlsx',
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                      );
                  })
                }
              >
                {t.export}
              </Button>
            </div>
            {table(
              t.endpoints,
              t.endpointHead,
              result.endpoints,
              (e) => [
                t.point[e.point],
                ...[
                  e.rawBank,
                  e.rawCash,
                  e.bankAdjustment,
                  e.cashAdjustment,
                  e.adjustedBank,
                  e.adjustedCash,
                  e.difference,
                ].map(fmt),
              ],
              'bank-balance-endpoints',
            )}
            {table(
              t.raw,
              t.rawHead,
              result.balance.components,
              (c) => [
                t.sides[c.side],
                fmt(c.opening),
                fmt(c.movement),
                fmt(c.closing),
                fmt(c.residual),
              ],
              'bank-balance-raw',
            )}
            {table(t.balances, t.balanceHead, result.balance.records, (r) => [
              t.sides[r.side],
              r.reference,
              t.point[r.kind],
              r.asOf,
              fmt(r.amount),
              <Button key="cells" onClick={() => setSelected(r.cells)}>
                {t.evidence}
              </Button>,
            ])}
            {table(
              t.missingBalances,
              t.missingHead,
              result.balance.missing,
              (m) => [t.sides[m.side], t.point[m.kind]],
              'bank-balance-missing',
            )}
            {table(
              t.balanceInventory,
              t.inventoryHead,
              result.balance.inventory,
              (i) => [
                t.sources[i.side],
                i.row,
                t.inventoryKind[i.kind],
                i.error
                  ? (t.balanceReason[
                      i.error.replace(
                        /^BALANCE_/,
                        '',
                      ) as keyof typeof t.balanceReason
                    ] ?? t.other)
                  : '',
                <RecordFields key="values" values={i.values} />,
              ],
              'bank-balance-inventory',
              undefined,
              [4],
            )}
            <label>
              {t.reference}
              <input
                aria-label={t.reference}
                aria-describedby={hint}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </label>
            <label>
              {t.note}
              <textarea
                aria-label={t.note}
                aria-describedby={hint}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <p id={hint} className="decision-hint" data-decision-hint={hintKey}>
              {hintKey === 'blocked'
                ? t.blocked
                : hintKey === 'both'
                  ? words.both(t.reference, t.note)
                  : hintKey === 'reference'
                    ? words.reference(t.reference)
                    : hintKey === 'reason'
                      ? words.reason(t.note)
                      : words.each}
            </p>
            {table(
              t.cycles,
              t.cycleHead,
              result.lifecycles,
              (l, at) => [
                l.reference,
                t.cycleStatus[l.status],
                l.itemIds.map((id) => itemsById.get(id)).join(' · '),
                l.proofIds.map((id) => proofsById.get(id)).join(' · '),
                <div key="actions" className="gl-tb-actions">
                  <Button
                    data-decision-action="accept"
                    data-decision-target={cycleAt(at)}
                    aria-describedby={hint}
                    disabled={!canDecide || l.status !== 'needs-review'}
                    onClick={() => decide('accept', l.itemIds)}
                    aria-label={`${t.accept} ${l.reference}`}
                  >
                    {t.accept}
                  </Button>
                  <Button
                    variant="outline"
                    data-decision-action="reject"
                    data-decision-target={cycleAt(at)}
                    aria-describedby={hint}
                    disabled={!canDecide || l.status !== 'needs-review'}
                    onClick={() => decide('reject', l.itemIds)}
                    aria-label={`${t.reject} ${l.reference}`}
                  >
                    {t.reject}
                  </Button>
                  <Button
                    variant="outline"
                    data-decision-action="undo"
                    data-decision-target={cycleAt(at)}
                    aria-describedby={hint}
                    disabled={
                      !canDecide || !['accepted', 'rejected'].includes(l.status)
                    }
                    onClick={() => decide('undo', l.itemIds)}
                    aria-label={`${t.undo} ${l.reference}`}
                  >
                    {t.undo}
                  </Button>
                </div>,
              ],
              'bank-balance-lifecycles',
              {
                page: cyclePage,
                onPage: setCyclePage,
                target: (_, at) => cycleAt(at),
              },
            )}
            {table(
              t.items,
              t.itemHead,
              result.items,
              (i) => [
                i.reference,
                t.point[i.point],
                t.sides[i.side],
                i.proofReference,
                fmt(i.amount),
                i.explanation,
                <Button key="cells" onClick={() => setSelected(i.cells)}>
                  {t.evidence}
                </Button>,
              ],
              'bank-balance-items',
            )}
            {table(
              t.proofs,
              t.proofHead,
              result.proofs,
              (p) => [
                p.reference,
                p.lifecycle,
                t.kind[p.kind],
                t.sides[p.side],
                p.recordReference,
                p.movementDate,
                p.valueDate,
                p.document,
                fmt(p.amount),
                <Button key="cells" onClick={() => setSelected(p.cells)}>
                  {t.evidence}
                </Button>,
              ],
              'bank-balance-proofs',
            )}
            {table(
              t.inventory,
              t.inventoryHead,
              result.inventory,
              (i) => [
                t.sources[i.source + 2],
                i.row,
                t.inventoryKind[i.kind],
                i.error
                  ? (t.reason[
                      i.error.replace(
                        /^ADJUSTMENT_/,
                        '',
                      ) as keyof typeof t.reason
                    ] ?? t.other)
                  : '',
                <RecordFields key="values" values={i.values} />,
              ],
              'bank-balance-inventory',
              undefined,
              [4],
            )}
            {table(
              t.history,
              t.historyHead,
              result.events,
              (e) => [
                e.type === 'accept'
                  ? t.accept
                  : e.type === 'reject'
                    ? t.reject
                    : t.undo,
                e.at,
                e.reference,
                e.note,
                e.itemIds.map((id) => itemsById.get(id)).join(' · '),
              ],
              'bank-balance-events',
            )}
            {selected &&
              table(
                t.cells,
                t.cellHead,
                selected,
                (c) => [c.field, c.column, c.text],
                'bank-balance-cells',
              )}
          </fieldset>
        </>
      )}
    </section>
  );
}
