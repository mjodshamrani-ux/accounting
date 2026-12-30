import { ReportCompatibility } from '@/components/report-compatibility';
import { reconciliationDirectoryCopy } from '@/lib/i18n/reconciliation-directory';
import { ReconciliationDirectory } from '@/components/reconciliation-directory';
import {
  ReconciliationNavigationProvider,
  WorkspaceIdentityProvider,
  type WorkspaceActivity,
} from '@/components/reconciliation-navigation';
import type { ReconciliationDomain } from '@/lib/i18n/reconciliation-directory';
import './reconciliation-shell.css';
// The stylesheets the workspaces bring, imported here in the order the page
// met them when it imported the workspaces itself (UX-9(c)). The page keeps
// one stylesheet in its earlier order, so no rule meets another in a new
// order; tests/workspace-styles.test.ts requires each one to stay here.
import '@/components/alignment-strip.css';
import '@/components/result-index.css';
import '@/components/workspace-chrome.css';
import '@/components/review-section.css';
import '@/components/scope-card.css';
import '@/components/workspace-record.css';
import '@/components/reconciliation-sheet-print.css';
import '@/components/bank-adjustment-workspace.css';
import '@/components/bank-workspace.css';
import '@/components/clearing-workspace.css';
import '@/components/ar-workspace.css';
// The evidence drawer (UX-10) came after them, and comes last, so that the
// mark on the row it opened wins over the record table's own cell rules.
import '@/components/evidence-drawer.css';
import { payrollCopy } from '@/lib/i18n/payroll';
import { assetCopy } from '@/lib/i18n/fixed-assets';
import { stockCopy } from '@/lib/i18n/inventory-register';
import { gatewayCopy } from '@/lib/i18n/payment-gateway';
import { intercompanyCopy } from '@/lib/i18n/intercompany';
import {
  createAllocationWorkflowHandoff,
  type AllocationWorkflowHandoff,
} from '@/lib/reconciliation/allocation-workflow-handoff';
import { allocationWorkflowHandoffCopy } from '@/lib/i18n/allocation-workflow-handoff';
import { headerLabels } from '@/lib/reconciliation/header-view';
import {
  SheetPrint,
  useSheetPrint,
} from '@/components/reconciliation-sheet-print';
import { sheetPrintCopy } from '@/lib/i18n/sheet-print';
import type {
  restoreSession,
  SessionState,
} from '@/lib/reconciliation/session';
import { VisualReader } from '@/components/visual-reader';
import {
  visualAccountingMapping,
  VISUAL_SOURCE_INVALID,
} from '@/lib/reconciliation/visual-accounting-source';
import { BrandMark, BrandWordmark, DisplayHeading } from '@/components/brand';
import { LandingIntro, LandingDetails } from '@/components/landing';
import { SourceUpload } from '@/components/source-upload';
import { MultilineSourceReview } from '@/components/multiline-source-review';
import { SourceStructureReview } from '@/components/source-structure-review';
import { InvoiceOverlapReview } from '@/components/invoice-overlap-review';
import {
  SupplierInvoiceOverlapReview,
  type SupplierMainReviewInput,
} from '@/lib/reconciliation/supplier-overlap-review';
// Their code comes later (MoreReviews); their styles keep their place.
import '@/components/running-balance-review.css';
import { APP_VERSION } from '@/lib/brand';
import { TransactionReview } from '@/components/transaction-review';
import { useDecisionFocus } from '@/components/decision-platform';
import { PdfReview } from '@/components/pdf-review';
import type { AuditEvent } from '@/lib/reconciliation/types';
import { AccountingAssistant } from '@/components/accounting-assistant';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ForwardArrow } from '@/components/direction';
import { workspaceCopy } from '@/lib/i18n/workspace';
import { useI18n } from '@/lib/i18n/context';
import { hiddenSheetLabel } from '@/lib/i18n/sheet-list';
import { sheetChoices } from '@/lib/reconciliation/sheet-visibility';
import type { Messages } from '@/lib/i18n/messages';
import {
  engineText,
  errorText,
  fail,
  uiText,
  type UiText,
} from '@/lib/i18n/text';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  ChevronDown,
  ShieldCheck,
  FlaskConical,
  Check,
  Download,
  LoaderCircle,
  RotateCcw,
  Search,
  X,
  FileCheck2,
  Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  RecordFields,
  RecordFrame,
  RecordPager,
  RecordRows,
} from '@/components/record-table';
import { StatusBadge } from '@/components/status-badge';
import { supplierCaseTone } from '@/lib/status-tone';
import {
  differenceLevel,
  differencePercent,
} from '@/lib/reconciliation/difference-level';
import { DifferenceLevels, EarlierRows } from '@/components/difference-levels';
import { SettlementCard } from '@/components/settlement';
import { settlementOf } from '@/lib/reconciliation/settlement';
import {
  acceptedDifferences,
  leftOpenRows as leftOpenIn,
} from '@/lib/reconciliation/accepted-difference';
import {
  objectedRows,
  objectedWith,
  resultKind,
  unsavedDecisions,
} from '@/lib/reconciliation/objection';
import { lockedName, lockedWith } from '@/lib/session-lock';
import { sessionLockCopy } from '@/lib/i18n/session-lock';
import {
  readSessionFile,
  SessionSave,
  UnlockSession,
} from '@/components/session-lock';
import { AcceptedDifferences } from '@/components/accepted-differences';
import { pageOfRow, recordPage } from '@/lib/record-page';
import { EvidenceDrawer, ThreadSources } from '@/components/evidence-drawer';
import { useEvidenceThread } from '@/hooks/use-evidence-thread';
import { supplierThread } from '@/lib/evidence-thread';
import { evidenceThreadCopy } from '@/lib/i18n/evidence-thread';
import { workerTask, prepareWorker } from '@/lib/reconciliation/client';
import { deferredWorkspace } from '@/components/deferred-workspace';
import type { ProcessingProgress } from '@/lib/reconciliation/processing-progress';
import {
  readingStatus,
  sourceReadingIssues,
} from '@/lib/reconciliation/reading-issues';
import { ImportAssistant } from '@/components/import-assistant';
import { ImportDiagnosticError } from '@/lib/reconciliation/import-diagnostics';
import type { ImportDiagnosis } from '@/lib/reconciliation/import-diagnostics';
import {
  defaultMapping,
  MAX_FILE_BYTES,
  MAX_PDF_PAGES,
} from '@/lib/reconciliation/types';
import {
  readMappingTemplate,
  recognisedTemplate,
  sameColumns,
  templateOf,
  templatePatch,
  migrateMappingTemplates,
  clearSavedTemplates,
  TEMPLATES_CLEARED,
  type MappingTemplate,
} from '@/lib/reconciliation/mapping-template';
import { formatChoice } from '@/lib/reconciliation/input-readiness';
import type {
  SourceFile,
  Mapping,
  Scope,
  Comparison,
  SourceResult,
  Decision,
} from '@/lib/reconciliation/types';
import { inferMapping, money } from '@/lib/reconciliation/core';
import { suggestFormats } from '@/lib/reconciliation/format-inference';
import { currencyPrecision } from '@/lib/reconciliation/currency-precision';
import { inferStatementDirection } from '@/lib/reconciliation/statement-direction';
import { usesDebitCredit } from '@/lib/reconciliation/amount-marks';
import { DocumentCodes } from '@/components/document-codes';
import { ConfirmedReadings } from '@/components/confirmed-readings';
import type { FormatSuggestions } from '@/lib/reconciliation/format-inference';
import {
  inferScopeSuggestions,
  latestSourceDate,
} from '@/lib/reconciliation/scope-inference';
import type { ScopeSuggestionField } from '@/lib/reconciliation/scope-inference';
import {
  getMappedImportIssues,
  selectImportMapping,
  readSheetMapping,
} from '@/lib/reconciliation/import-selection';
import { demoFiles, demoMappings, demoScope } from '@/lib/reconciliation/demo';
import { AlignmentStrip } from '@/components/alignment-strip';
import { QciDiagnosticReport } from '@/components/qci-diagnostic-report';
import { recordQciPreReadRejection } from '@/lib/qci/index';
import { ResultIndex, useResultParts } from '@/components/result-index';
import { ResultOutputs } from '@/components/result-outputs';
import { supplierStrip } from '@/lib/alignment-strip';
// Fetched as soon as the page has opened, long before the step that shows them.
// A load that fails says so there; the comparison itself does not need them.
const loadMoreReviews = () => import('@/components/more-reviews');
const MoreReviews = lazy(() =>
  loadMoreReviews().catch(() => ({ default: MoreReviewsUnavailable })),
);
// Without it the file card asks as it did before.
const loadWitnessOffer = () => import('@/components/witness-offer');
const WitnessOffer = lazy(() =>
  loadWitnessOffer().catch(() => ({ default: () => null })),
);
// Without it each pair is still taken by itself, in the list below.
const loadLearnedNumbering = () => import('@/components/learned-numbering');
const LearnedNumberingPanel = lazy(() =>
  loadLearnedNumbering().catch(() => ({ default: () => null })),
);
function MoreReviewsUnavailable() {
  const { t } = useI18n();
  return <p role="alert">{t.app.shell.workspaceLoadFailed}</p>;
}
// UX-9(c): each workspace's code loads the first time its type is chosen and
// the workspace then stays mounted, hidden while another type is shown, so its
// work is kept (components/deferred-workspace.tsx).
const PayrollWorkspace = deferredWorkspace(
  () =>
    import('@/components/payroll-workspace').then((m) => m.PayrollWorkspace),
  'payroll',
);
const AssetWorkspace = deferredWorkspace(
  () =>
    import('@/components/fixed-assets-workspace').then((m) => m.AssetWorkspace),
  'assets',
);
const StockWorkspace = deferredWorkspace(
  () =>
    import('@/components/inventory-register-workspace').then(
      (m) => m.StockWorkspace,
    ),
  'stock',
);
const GatewayWorkspace = deferredWorkspace(
  () =>
    import('@/components/payment-gateway-workspace').then(
      (m) => m.GatewayWorkspace,
    ),
  'gateway',
);
const IntercompanyWorkspace = deferredWorkspace(
  () =>
    import('@/components/intercompany-workspace').then(
      (m) => m.IntercompanyWorkspace,
    ),
  'intercompany',
);
const FinancialWorkspace = deferredWorkspace(
  () =>
    import('@/components/tb-financial-workspace').then(
      (m) => m.FinancialWorkspace,
    ),
  'tb-financial',
);
const BankWorkspace = deferredWorkspace(
  () => import('@/components/bank-workspace').then((m) => m.BankWorkspace),
  'bank',
);
const AllocationWorkspace = deferredWorkspace(
  () =>
    import('@/components/allocation-workspace').then(
      (m) => m.AllocationWorkspace,
    ),
  'allocation',
);
const GlTbWorkspace = deferredWorkspace(
  () => import('@/components/gl-tb-workspace').then((m) => m.GlTbWorkspace),
  'gl-tb',
);
const ArWorkspace = deferredWorkspace(
  () => import('@/components/ar-workspace').then((m) => m.ArWorkspace),
  'ar',
);
const ClearingWorkspace = deferredWorkspace(
  () =>
    import('@/components/clearing-workspace').then((m) => m.ClearingWorkspace),
  'clearing',
);
// These existing workspaces supply their own native main landmark. Keep the
// shared content element stable; changing its tag on navigation would remount
// the accounting work stored beneath it.
const nativeMainDomains = new Set<ReconciliationDomain>([
  'clearing',
  'ar',
  'gl-tb',
  'allocation',
  'bank',
]);

const initialScope: Scope = {
  supplier: '',
  entity: '',
  account: '',
  currency: '',
  decimals: 2,
  cutoff: '',
  dateWindow: 2,
  confirmed: false,
  coverageConfirmed: false,
};
const scopeFields: ScopeSuggestionField[] = [
  'supplier',
  'entity',
  'account',
  'currency',
  'cutoff',
];
const numberLabels = { dot: '1,234.56', comma: '1.234,56' };
type FormatChoices = { dateFormat: boolean; numberFormat: boolean };
const freshFormatChoices = (): [FormatChoices, FormatChoices] => [
  { dateFormat: false, numberFormat: false },
  { dateFormat: false, numberFormat: false },
];

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </div>
  );
}
function Choice({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (s: string) => void;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <Select
        disabled={disabled}
        value={value}
        onValueChange={(v) => v !== null && onChange(String(v))}
        items={options.map(([value, label]) => ({ value, label }))}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
function Tick({
  checked,
  onChange,
  children,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="checkline">
      <Checkbox
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      />
      <span>{children}</span>
    </label>
  );
}
function getTemplate(side: number): MappingTemplate | null {
  try {
    migrateMappingTemplates(localStorage);
    return readMappingTemplate(
      localStorage.getItem(`mizan.mapping.${side}.v1`),
    );
  } catch {
    return null;
  }
}
function ReadingIssueList({
  entries,
}: {
  entries: {
    source: SourceResult;
    file: SourceFile;
    side: 'supplier' | 'ledger';
  }[];
}) {
  const { t, engineText } = useI18n();
  const r = t.app.readingIssues;
  const [page, setPage] = useState(0);
  const issues = useMemo(
    () =>
      entries.flatMap(({ source, file, side }) =>
        sourceReadingIssues(source, file, side),
      ),
    [entries],
  );
  const issueBinding = JSON.stringify(issues);
  const [pageBinding, setPageBinding] = useState(issueBinding);
  if (pageBinding !== issueBinding) {
    setPageBinding(issueBinding);
    setPage(0);
  }
  if (!issues.length) return null;
  // Ten issues a page, as this list has always shown: each one is several
  // lines tall (UX-3).
  return (
    <details className="panel stack">
      <summary>{r.show(issues.length)}</summary>
      <RecordRows
        label={r.table}
        headers={[r.source, r.location, r.reason, r.original]}
        rows={issues}
        size={10}
        frame={{ 'data-reading-issues': '' }}
        page={page}
        onPage={setPage}
        cells={(issue) => [
          <>
            {t.app.sides[issue.side === 'supplier' ? 0 : 1]}
            <br />
            <bdi>{issue.file}</bdi>
            <br />
            <bdi>{issue.sheet}</bdi>
          </>,
          <>
            {issue.kind === 'source'
              ? r.sourceWide
              : issue.kind === 'balance'
                ? r.balance
                : r.row(issue.row!)}
            {issue.page !== null && (
              <>
                <br />
                {r.page(issue.page)}
              </>
            )}
          </>,
          engineText(issue.reason),
          issue.values.length ? (
            <RecordFields key="original" values={issue.values} />
          ) : (
            r.noOriginal
          ),
        ]}
      />
    </details>
  );
}

// The sheet on paper (UX-6(d)), composed on the page by the function the
// worker writes the workbook's first sheet with, from the result, sources
// and review the export sends.
const composeSupplierSheet = async (
  {
    result,
    files,
    review,
  }: {
    result: Comparison;
    files: [SourceFile, SourceFile];
    review: {
      checked: boolean;
      name: string;
      notes: string;
      events: AuditEvent[];
    };
  },
  language: 'ar' | 'en',
) =>
  (await import('@/lib/reconciliation/supplier-sheet')).supplierSheet(
    result,
    files,
    review,
    language,
  );

// The cases a results tab lists, each by its first member, as the search
// narrows them: the list itself, and where a transaction stands in it after a
// decision taken in its review.
function caseRows(result: Comparison | null, tab: string, query: string) {
  if (!result) return [];
  const visibleCases = result.cases.filter((c) =>
    tab === 'matches'
      ? c.status === 'Matched'
      : tab === 'ambiguities'
        ? c.status === 'Needs Review' || c.status === 'Rejected'
        : c.status === 'Unmatched',
  );
  const q = query.trim().toLowerCase();
  return visibleCases
    .filter(
      (c) =>
        !q ||
        [
          c.caseId,
          ...c.supplierMembers.flatMap((t) => [
            t.reference,
            t.documentReference,
            t.description,
            String(t.row),
          ]),
          ...c.ledgerMembers.flatMap((t) => [
            t.reference,
            t.documentReference,
            t.description,
            String(t.row),
          ]),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
    )
    .map((c) => c.supplierMembers[0] ?? c.ledgerMembers[0]);
}

export default function App() {
  const [domain, setDomain] = useState<
    | 'supplier'
    | 'clearing'
    | 'ar'
    | 'gl-tb'
    | 'allocation'
    | 'bank'
    | 'tb-financial'
    | 'intercompany'
    | 'gateway'
    | 'stock'
    | 'assets'
    | 'payroll'
  >('supplier');
  const { t, dir, say, lang } = useI18n();
  const [workspaceActivity, setWorkspaceActivity] = useState<
    Partial<Record<ReconciliationDomain, WorkspaceActivity>>
  >({});
  // The types chosen so far: their workspaces are mounted (UX-9(c)).
  const [openedDomains, setOpenedDomains] = useState<
    ReadonlySet<ReconciliationDomain>
  >(() => new Set());
  const [workspaceDrafts, setWorkspaceDrafts] = useState<
    Partial<Record<ReconciliationDomain, boolean>>
  >({});
  const reportActivity = useCallback(
    (id: ReconciliationDomain, activity: WorkspaceActivity) => {
      setWorkspaceActivity((previous) =>
        previous[id]?.busy === activity.busy &&
        previous[id]?.hasWork === activity.hasWork
          ? previous
          : { ...previous, [id]: activity },
      );
    },
    [],
  );

  const [allocationHandoff, setAllocationHandoff] =
    useState<AllocationWorkflowHandoff | null>(null);
  const allocationHandoffSerial = useRef(0);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [files, setFiles] = useState<[SourceFile | null, SourceFile | null]>([
    null,
    null,
  ]);
  const [mappings, setMappings] = useState<[Mapping, Mapping]>([
    defaultMapping(),
    defaultMapping(),
  ]);
  const [scope, setScope] = useState<Scope>(initialScope);
  const allocationHandoffReady = useMemo(() => {
    if (!files[0] || !files[1]) return false;
    try {
      createAllocationWorkflowHandoff(
        [files[0], files[1]],
        scope,
        'eligibility-check',
      );
      return true;
    } catch {
      return false;
    }
  }, [files, scope]);
  const [scopeEdited, setScopeEdited] = useState<
    Partial<Record<ScopeSuggestionField | 'decimals', boolean>>
  >({});
  const [formatChoices, setFormatChoices] = useState(freshFormatChoices);
  const [directionEdited, setDirectionEdited] = useState<[boolean, boolean]>([
    false,
    false,
  ]);
  const [pdfDrafts, setPdfDrafts] = useState<[boolean, boolean]>([
    false,
    false,
  ]);
  const directionProofs = useMemo(
    () =>
      files.map((file, i) =>
        file && !file.visual
          ? inferStatementDirection(file, mappings[i], scope.decimals)
          : undefined,
      ),
    [files, mappings, scope.decimals],
  );
  const [directionInference, setDirectionInference] = useState({
    directionProofs,
    directionEdited,
  });
  if (
    directionInference.directionProofs !== directionProofs ||
    directionInference.directionEdited !== directionEdited
  ) {
    setDirectionInference({ directionProofs, directionEdited });
    setMappings((previous) => {
      let changed = false;
      const next = previous.map((mapping, i) => {
        const proof = directionProofs[i];
        if (!proof && mapping.directionEvidence) {
          changed = true;
          return { ...mapping, directionEvidence: undefined };
        }
        if (
          proof &&
          !directionEdited[i] &&
          (mapping.multiplier !== proof.multiplier ||
            JSON.stringify(mapping.directionEvidence) !== JSON.stringify(proof))
        ) {
          changed = true;
          return {
            ...mapping,
            multiplier: proof.multiplier,
            directionEvidence: proof,
          };
        }
        return mapping;
      }) as [Mapping, Mapping];
      return changed ? next : previous;
    });
  }
  const [balanceMode, setBalanceMode] = useState(false);
  const scopeSuggestions = useMemo(
    () => inferScopeSuggestions(files, mappings),
    [files, mappings],
  );
  const formatSuggestions = useMemo(
    () =>
      files.map((file, i) =>
        file ? suggestFormats(file, mappings[i], scope.decimals) : null,
      ),
    [files, mappings, scope.decimals],
  );
  const latestDate = useMemo(
    () => latestSourceDate(files, mappings),
    [files, mappings],
  );
  const [scopeInference, setScopeInference] = useState({
    scopeSuggestions,
    latestDate,
    balanceMode,
    scopeEdited,
  });
  if (
    scopeInference.scopeSuggestions !== scopeSuggestions ||
    scopeInference.latestDate !== latestDate ||
    scopeInference.balanceMode !== balanceMode ||
    scopeInference.scopeEdited !== scopeEdited
  ) {
    setScopeInference({
      scopeSuggestions,
      latestDate,
      balanceMode,
      scopeEdited,
    });
    setScope((previous) => {
      const next = { ...previous };
      for (const field of scopeFields) {
        if (!scopeEdited[field])
          next[field] = scopeSuggestions.values[field] ?? initialScope[field];
      }
      // Rows after the cut-off are excluded, so defaulting to the latest date in
      // the sources excludes nothing and still lets the accountant narrow it.
      if (!scopeEdited.cutoff && !next.cutoff && !balanceMode)
        next.cutoff = latestDate;
      const changed = scopeFields.some(
        (field) => previous[field] !== next[field],
      );
      return changed
        ? { ...next, confirmed: false, coverageConfirmed: false }
        : previous;
    });
  }
  const [formatInference, setFormatInference] = useState({
    formatSuggestions,
    formatChoices,
    currency: scope.currency,
  });
  if (
    formatInference.formatSuggestions !== formatSuggestions ||
    formatInference.formatChoices !== formatChoices ||
    formatInference.currency !== scope.currency
  ) {
    setFormatInference({
      formatSuggestions,
      formatChoices,
      currency: scope.currency,
    });
    setMappings((previous) => {
      let changed = false;
      const next = previous.map((mapping, i) => {
        const updated = { ...mapping };
        for (const field of ['dateFormat', 'numberFormat'] as const) {
          if (field === 'numberFormat' && !scope.currency) continue;
          const value = formatSuggestions[i]?.patch[field];
          if (value && !formatChoices[i][field] && value !== mapping[field]) {
            Object.assign(updated, { [field]: value });
            changed = true;
          }
        }
        return updated;
      }) as [Mapping, Mapping];
      return changed ? next : previous;
    });
  }
  const precisionMissing =
    !!scope.currency &&
    currencyPrecision(scope.currency) === undefined &&
    !scopeEdited.decimals;
  const precision = currencyPrecision(scope.currency);
  if (
    precision !== undefined &&
    !scopeEdited.decimals &&
    scope.decimals !== precision
  ) {
    setScope((previous) => ({
      ...previous,
      decimals: precision,
      confirmed: false,
      coverageConfirmed: false,
    }));
  }
  const scopeAutofillPending = scopeFields.some((field) => {
    if (scopeEdited[field]) return false;
    let expected = scopeSuggestions.values[field] ?? initialScope[field];
    if (field === 'cutoff' && !expected && !balanceMode) expected = latestDate;
    return scope[field] !== expected;
  });
  const preparationPending =
    scopeAutofillPending ||
    directionProofs.some(
      (proof, i) =>
        proof &&
        !directionEdited[i] &&
        proof.multiplier !== mappings[i].multiplier,
    ) ||
    (!scopeEdited.decimals &&
      currencyPrecision(scope.currency) !== undefined &&
      currencyPrecision(scope.currency) !== scope.decimals) ||
    formatSuggestions.some(
      (suggestion, i) =>
        suggestion &&
        (['dateFormat', 'numberFormat'] as const).some(
          (field) =>
            !formatChoices[i][field] &&
            suggestion.patch[field] !== undefined &&
            suggestion.patch[field] !== mappings[i][field],
        ),
    );
  const unresolvedDirection = files.some(
    (file, i) =>
      file &&
      usesDebitCredit(file, mappings[i]) &&
      !directionProofs[i] &&
      !directionEdited[i],
  );
  const unresolvedFormats = formatSuggestions.some(
    (suggestion, i) =>
      suggestion &&
      (['dateFormat', 'numberFormat'] as const).some(
        (field) =>
          suggestion[field].status === 'ambiguous' && !formatChoices[i][field],
      ),
  );
  const invalidFormats = formatSuggestions.some(
    (suggestion) =>
      suggestion &&
      [suggestion.numberFormat, suggestion.dateFormat].some(
        (assessment) => assessment.status === 'invalid',
      ),
  );
  const unresolvedScope = scopeFields.filter(
    (field) =>
      scopeSuggestions.fields[field].status === 'conflict' &&
      !scopeEdited[field],
  );

  const [scopeOpen, setScopeOpen] = useState(false);
  const scopeNeedsInput = !scope.cutoff || !scope.currency || precisionMissing;
  const scopeConflict = unresolvedScope.length > 0;
  const pdfReviewPending = files.some(
    (file, i) => file?.pdf && mappings[i].pdfReviewed !== true,
  );
  // A disabled action must always be able to say what it is waiting for.
  const columnsMissing = mappings.some(
    (m, i) =>
      files[i] &&
      (m.date < 0 ||
        (m.mode === 'signed' ? m.amount < 0 : m.debit < 0 || m.credit < 0)),
  );
  // What is blocking, not how it reads: the message follows the language.
  const blockedBy: keyof Messages['app']['blocked'] | null = !files.every(
    Boolean,
  )
    ? 'addFiles'
    : pdfDrafts.some(Boolean)
      ? 'pdfDraft'
      : mappings.some((m) => m.sheet < 0)
        ? 'sheet'
        : columnsMissing
          ? 'columns'
          : !scope.cutoff
            ? 'cutoff'
            : !scope.currency
              ? 'currency'
              : precisionMissing
                ? 'precision'
                : unresolvedScope.length
                  ? 'conflicts'
                  : invalidFormats
                    ? 'invalidFormats'
                    : unresolvedDirection
                      ? 'direction'
                      : unresolvedFormats
                        ? 'formats'
                        : pdfReviewPending
                          ? 'pdfReview'
                          : balanceMode &&
                              (!scope.coverageConfirmed ||
                                !scope.supplier.trim() ||
                                !scope.entity.trim() ||
                                !scope.account.trim())
                            ? 'balances'
                            : preparationPending
                              ? 'preparing'
                              : null;
  const blocked = blockedBy ? t.app.blocked[blockedBy] : '';
  const [step, setStep] = useState(0);
  const workflowHeading = useRef<HTMLHeadingElement>(null);
  const domainPanels = useRef<HTMLDivElement>(null);
  const previousDomain = useRef(domain);
  const domainReturnFocus = useRef<HTMLElement | null>(null);
  const previousStep = useRef(step);
  const showLanding =
    domain === 'supplier' && step === 0 && !files.some(Boolean);
  const previousLanding = useRef(showLanding);
  const privacyHeading = useRef<HTMLHeadingElement>(null);
  const privacyReturnFocus = useRef<HTMLElement | null>(null);
  // Open the panel when the confirmation step still needs a value, then leave it
  // to the accountant: it must not snap shut as the last field is filled.
  const [scopePanelTrigger, setScopePanelTrigger] = useState({
    step,
    scopeNeedsInput,
    scopeConflict,
    preparationPending,
  });
  if (
    scopePanelTrigger.step !== step ||
    scopePanelTrigger.scopeNeedsInput !== scopeNeedsInput ||
    scopePanelTrigger.scopeConflict !== scopeConflict ||
    scopePanelTrigger.preparationPending !== preparationPending
  ) {
    setScopePanelTrigger({
      step,
      scopeNeedsInput,
      scopeConflict,
      preparationPending,
    });
    if (step === 1 && !preparationPending && (scopeNeedsInput || scopeConflict))
      setScopeOpen(true);
  }
  const [demo, setDemo] = useState(false);
  // Messages are kept as what to say, so they follow a change of language.
  const [busy, setBusy] = useState<UiText | null>(null);
  const [processingProgress, setProcessingProgress] =
    useState<ProcessingProgress | null>(null);
  const [error, setError] = useState<UiText | null>(null);
  const [visualCandidate, setVisualCandidate] = useState<File | null>(null);
  const [visualRevision, setVisualRevision] = useState(0);
  const [importDiagnosis, setImportDiagnosis] =
    useState<ImportDiagnosis | null>(null);
  const [notice, setNotice] = useState<UiText | null>(null);
  const [validated, setValidated] = useState<
    [SourceResult, SourceResult] | null
  >(null);
  const [result, setResult] = useState<Comparison | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [mainReviewGeneration, setMainReviewGeneration] = useState(0);
  const [mainOverlapReview, setMainOverlapReview] = useState(
    () => new SupplierInvoiceOverlapReview(),
  );
  const [mainExtractionRevision, setMainExtractionRevision] = useState(
    'native-overlap-reading-v1',
  );
  const [mainOverlapOpen, setMainOverlapOpen] = useState(false);
  const mainReviewContext = useMemo(
    () => ({ generation: mainReviewGeneration, decisions, rejected }),
    [mainReviewGeneration, decisions, rejected],
  );
  const [review, setReview] = useState<SessionState['review']>({
    checked: false,
    name: '',
    notes: '',
  });
  const [tab, setTab] = useState('exceptions');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState('');
  // A decision taken in a transaction's review, or closing the review,
  // returns the focus to that transaction in the list, on its page, or to
  // the list when the decision moved it out of the tab shown (UX-3).
  const settleCase = useDecisionFocus();
  const caseRow = useId(),
    caseList = useId();
  // The supplier result has no heading of its own above the strip: the
  // index takes the reader back to the strip itself (UX-4).
  // The case list is drawn in the review step alone.
  const resultParts = useResultParts(
    step === 2
      ? ['summary', 'figures', 'cases', 'outputs']
      : ['summary', 'figures', 'outputs'],
    { cases: caseList },
  );
  const decidedCase = useRef('');
  const [privacy, setPrivacy] = useState(false);
  const [savedEvents, setSavedEvents] = useState<readonly AuditEvent[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const job = useRef<{ id: number; controller: AbortController } | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    try {
      migrateMappingTemplates(localStorage);
    } catch {
      /* Storage may be unavailable; templates remain optional. */
    }
    void prepareWorker()
      .then(() => setEngineReady(true))
      .catch(() => setError(uiText((m) => m.app.errors.engineLoad)));
    for (const load of [
      loadMoreReviews,
      loadWitnessOffer,
      loadLearnedNumbering,
    ])
      void load().catch(() => undefined);
    return () => job.current?.controller.abort();
  }, []);
  useEffect(() => {
    if (
      !files.some(Boolean) &&
      !Object.values(workspaceActivity).some((activity) => activity?.hasWork) &&
      !Object.values(workspaceDrafts).some(Boolean)
    )
      return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [files, workspaceActivity, workspaceDrafts]);
  useEffect(() => {
    if (
      previousStep.current === step &&
      previousLanding.current === showLanding
    )
      return;
    previousStep.current = step;
    previousLanding.current = showLanding;
    if (domain === 'supplier') {
      workflowHeading.current?.scrollIntoView({ block: 'start' });
      workflowHeading.current?.focus({ preventScroll: true });
    }
  }, [step, showLanding, domain]);
  // A workspace whose code is still loading has no heading yet; the focus
  // goes to it when it appears, unless another type was chosen meanwhile.
  const pendingDomainFocus = useRef<ReconciliationDomain | null>(null);
  const domainHeading = (id: ReconciliationDomain) =>
    domainPanels.current
      ?.querySelector(`[data-domain-panel="${id}"]`)
      ?.querySelector<HTMLElement>('h1, h2');
  useEffect(() => {
    if (previousDomain.current === domain) return;
    previousDomain.current = domain;
    pendingDomainFocus.current = null;
    const target =
      domain === 'supplier' ? workflowHeading.current : domainHeading(domain);
    if (!target) {
      pendingDomainFocus.current = domain;
      // Until its code arrives the panel says so in one line; the page goes
      // there at once, as it went to the workspace before UX-9(c).
      domainPanels.current
        ?.querySelector(`[data-domain-panel="${domain}"]`)
        ?.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
    target?.scrollIntoView({ behavior: 'instant', block: 'start' });
    target?.focus({ preventScroll: true });
  }, [domain]);
  const workspaceLoaded = (id: ReconciliationDomain) => {
    if (pendingDomainFocus.current !== id) return;
    pendingDomainFocus.current = null;
    const target = domainHeading(id);
    target?.scrollIntoView({ behavior: 'instant', block: 'start' });
    target?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (privacy) {
      privacyHeading.current?.scrollIntoView({ block: 'start' });
      privacyHeading.current?.focus({ preventScroll: true });
    } else if (privacyReturnFocus.current?.isConnected) {
      privacyReturnFocus.current.focus();
      privacyReturnFocus.current = null;
    }
  }, [privacy]);
  function togglePrivacy() {
    if (!privacy && document.activeElement instanceof HTMLElement)
      privacyReturnFocus.current = document.activeElement;
    setPrivacy(!privacy);
  }
  function invalidate() {
    mainOverlapReview.invalidatePending();
    setMainOverlapReview(new SupplierInvoiceOverlapReview());
    setMainReviewGeneration(0);
    setMainExtractionRevision('native-overlap-reading-v1');
    setMainOverlapOpen(false);
    setImportDiagnosis(null);
    setAuditEvents([]);
    setResult(null);
    setValidated(null);
    setDecisions([]);
    setRejected([]);
    setReview({ checked: false, name: '', notes: '' });
    setError(null);
    setSelected('');
    setPage(0);
  }
  function mainOverlapInput(
    signal?: AbortSignal,
    nextScope = scope,
    nextDecisions = decisions,
    nextRejected = rejected,
    generation = mainReviewGeneration,
  ): SupplierMainReviewInput {
    if (!files[0] || !files[1]) fail((m) => m.app.errors.filesMissing);
    return {
      currentSourceFiles: [files[0], files[1]],
      mappings,
      scope: nextScope,
      revision: mainExtractionRevision,
      signal,
      main: { generation, decisions: nextDecisions, rejected: nextRejected },
    };
  }
  function applyMainOverlapResult(next: Comparison) {
    job.current?.controller.abort();
    job.current = null;
    setBusy(null);
    setProcessingProgress(null);
    // The overlap review's own scope fields, acknowledged by the reviewer,
    // become the main scope here; each one it changed is the user's choice,
    // as if typed in the scope form, so the autofill does not wait forever
    // to put back a value nobody asked for.
    const changed = scopeFields.filter(
      (field) => next.scope[field] !== scope[field],
    );
    if (changed.length)
      setScopeEdited((previous) => {
        const edited = { ...previous };
        for (const field of changed) edited[field] = true;
        return edited;
      });
    setScope(next.scope);
    setValidated([next.supplier, next.ledger]);
    setResult(next);
    setReview((previous) => ({ ...previous, checked: false }));
    setStep(2);
    setSelected('');
    setPage(0);
  }
  function updateScope(p: Partial<Scope>) {
    setScopeEdited((previous) => {
      const next = { ...previous };
      for (const field of scopeFields) if (field in p) next[field] = true;
      if ('currency' in p) next.decimals = false;
      if ('decimals' in p) next.decimals = true;
      return next;
    });
    if ('currency' in p || 'decimals' in p)
      setFormatChoices(freshFormatChoices());
    invalidate();
    setScope((s) => ({
      ...s,
      ...p,
      ...('confirmed' in p || 'coverageConfirmed' in p
        ? {}
        : { confirmed: false, coverageConfirmed: false }),
    }));
  }
  function updateMapping(i: number, p: Partial<Mapping>) {
    const readingChanged = [
      'sheet',
      'header',
      'date',
      'reference',
      'description',
      'amount',
      'debit',
      'credit',
      'currencyColumn',
      'mode',
      'numberFormat',
      'dateFormat',
      'reportType',
      // These change which values reach the interpretation even though the file
      // and its columns do not, so a format already chosen must be asked again.
      'excluded',
      'opening',
      'closing',
    ].some((key) => Object.hasOwn(p, key));
    if (readingChanged) {
      setDirectionEdited(
        (previous) =>
          previous.map((value, index) => (index === i ? false : value)) as [
            boolean,
            boolean,
          ],
      );
      // A choice belongs to the reading it was made under. Changing the reading
      // drops it here as well as in formatChoices, so no later path can use it.
      p = {
        ...p,
        directionEvidence: undefined,
        ...(Object.hasOwn(p, 'formatChoice')
          ? {}
          : { formatChoice: undefined }),
        // So does an answer about its rows. A row left out keeps the others'.
        ...(Object.keys(p).every((key) =>
          ['excluded', 'opening', 'closing', 'confirmed'].includes(key),
        )
          ? {}
          : { confirmed: undefined }),
      };
    } else if ('multiplier' in p) {
      setDirectionEdited(
        (previous) =>
          previous.map((value, index) => (index === i ? true : value)) as [
            boolean,
            boolean,
          ],
      );
      p = { ...p, directionEvidence: undefined };
    }
    if (readingChanged)
      setFormatChoices(
        (previous) =>
          previous.map((choice, j) =>
            j === i ? { dateFormat: false, numberFormat: false } : choice,
          ) as [FormatChoices, FormatChoices],
      );
    invalidate();
    setScope((s) => ({ ...s, confirmed: false, coverageConfirmed: false }));
    setMappings(
      (ms) =>
        ms.map((m, j) => (j === i ? { ...m, ...p } : m)) as [Mapping, Mapping],
    );
  }
  function updateFormat(
    i: number,
    field: 'dateFormat' | 'numberFormat',
    value: string,
  ) {
    if (!value) return;
    const retained = formatChoices[i];
    const file = files[i];
    const assessment = formatSuggestions[i]?.[field];
    // Record the choice with the document and reading it answers, so the worker,
    // a restored session and the export all see the same evidence this card did.
    const chosen =
      file && assessment
        ? {
            ...mappings[i].formatChoice,
            [field]: formatChoice(
              file,
              { ...mappings[i], [field]: value },
              field,
              value,
              assessment.candidates,
              scope.decimals,
            ),
          }
        : undefined;
    updateMapping(i, {
      [field]: value,
      ...(chosen ? { formatChoice: chosen } : {}),
    });
    setFormatChoices(
      (previous) =>
        previous.map((choice, j) =>
          j === i ? { ...retained, [field]: true } : choice,
        ) as [FormatChoices, FormatChoices],
    );
  }
  async function task(
    label: UiText,
    fn: (signal: AbortSignal, alive: () => boolean) => Promise<void>,
  ) {
    job.current?.controller.abort();
    mainOverlapReview.invalidatePending();
    const id = ++seq.current,
      controller = new AbortController();
    job.current = { id, controller };
    setBusy(label);
    setProcessingProgress(null);
    setImportDiagnosis(null);
    setError(null);
    setNotice(null);
    const alive = () => job.current?.id === id && !controller.signal.aborted;
    try {
      await fn(controller.signal, alive);
    } catch (e) {
      if (alive()) {
        setImportDiagnosis(
          e instanceof ImportDiagnosticError ? e.diagnosis : null,
        );
        setError(errorText(e, (m) => m.app.errors.operationFailed));
      }
    } finally {
      if (job.current?.id === id) {
        setBusy(null);
        setProcessingProgress(null);
        job.current = null;
      }
    }
  }
  function cancel() {
    job.current?.controller.abort();
    job.current = null;
    setBusy(null);
    setProcessingProgress(null);
    setNotice(uiText((m) => m.app.notices.cancelled));
  }
  function navigateDomain(next: typeof domain) {
    if (
      next === domain ||
      busy ||
      workspaceActivity[domain]?.busy ||
      !engineReady
    )
      return;
    if (domain === 'supplier' && next !== 'supplier') {
      const origin = document.activeElement;
      domainReturnFocus.current =
        origin instanceof HTMLElement &&
        origin.closest('[data-domain-navigation]')
          ? origin
          : null;
    }
    job.current?.controller.abort();
    job.current = null;
    setBusy(null);
    setProcessingProgress(null);
    mainOverlapReview.invalidatePending();
    setMainOverlapOpen(false);
    setOpenedDomains((opened) =>
      next === 'supplier' || opened.has(next)
        ? opened
        : new Set([...opened, next]),
    );
    setDomain(next);
  }
  function openFreshAllocation() {
    if (!allocationHandoffReady || !files[0] || !files[1]) return;
    setAllocationHandoff(
      createAllocationWorkflowHandoff(
        [files[0], files[1]],
        scope,
        `supplier-handoff-${++allocationHandoffSerial.current}`,
      ),
    );
    navigateDomain('allocation');
  }
  function loadDemo() {
    if (busy) return;
    setVisualCandidate(null);
    setVisualRevision((v) => v + 1);
    invalidate();
    setDemo(true);
    setDirectionEdited([true, true]);
    setScopeEdited({
      supplier: true,
      entity: true,
      account: true,
      currency: true,
      cutoff: true,
    });
    setFormatChoices(freshFormatChoices());
    setBalanceMode(false);
    setFiles(structuredClone(demoFiles));
    setMappings(structuredClone(demoMappings));
    setScope({ ...demoScope });
    setStep(1);
    // The example says it is a sample once, in the banner above the steps,
    // with what to check before comparing (UX-5); no second notice.
    setNotice(null);
  }
  async function loadFile(file: File | undefined, i: number) {
    if (!file || busy || !engineReady) return;
    setVisualCandidate(null);
    setVisualRevision((v) => v + 1);
    await task(
      uiText((m) => m.app.tasks.read),
      async (signal, alive) => {
        if (file.size > MAX_FILE_BYTES) {
          recordQciPreReadRejection({
            workspace: 'supplier',
            file,
            maxBytes: MAX_FILE_BYTES,
          });
          fail((m) => m.app.errors.fileTooLarge);
        }
        const buffer = await file.arrayBuffer();
        if (!alive()) return;
        let parsed: SourceFile;
        try {
          parsed = await workerTask<SourceFile>(
            'read',
            {
              name: file.name,
              buffer,
              autoPdfColumns: true,
              setLargeSheetsAside: true,
            },
            signal,
            (progress) => {
              if (alive()) setProcessingProgress(progress);
            },
          );
        } catch (failure) {
          if (alive() && failure instanceof ImportDiagnosticError)
            setVisualCandidate(file);
          throw failure;
        }
        if (!alive()) return;
        if (
          parsed.visual &&
          parsed.visual.context.side !== (i === 0 ? 'supplier' : 'ledger')
        )
          throw new Error(VISUAL_SOURCE_INVALID);
        const other = files[1 - i]?.visual?.context;
        if (
          parsed.visual &&
          other &&
          [
            'supplier',
            'entity',
            'account',
            'currency',
            'decimals',
            'cutoff',
          ].some(
            (k) =>
              parsed.visual!.context[k as keyof typeof other] !==
              other[k as keyof typeof other],
          )
        )
          throw new Error(VISUAL_SOURCE_INVALID);
        const selection = parsed.visual
          ? { mapping: visualAccountingMapping(parsed), notice: '' }
          : selectImportMapping(parsed, i === 0 ? 'supplier' : 'ledger');
        setDirectionEdited(
          (previous) =>
            previous.map((value, index) =>
              index === i ? !!parsed.visual : value,
            ) as [boolean, boolean],
        );
        setPdfDrafts(
          (previous) =>
            previous.map((v, j) => (j === i ? false : v)) as [boolean, boolean],
        );
        invalidate();
        setDemo(false);
        setFormatChoices(
          (previous) =>
            previous.map((choice, j) =>
              j === i
                ? { dateFormat: !!parsed.visual, numberFormat: !!parsed.visual }
                : choice,
            ) as [FormatChoices, FormatChoices],
        );
        setFiles(
          (fs) =>
            fs.map((f, j) => (j === i ? parsed : f)) as [
              SourceFile | null,
              SourceFile | null,
            ],
        );
        setMappings(
          (ms) =>
            ms.map((m, j) =>
              j === i ? { ...selection.mapping, pdfReviewed: false } : m,
            ) as [Mapping, Mapping],
        );
        if (parsed.visual) {
          const c = parsed.visual.context;
          setScopeEdited({
            supplier: true,
            entity: true,
            account: true,
            currency: true,
            cutoff: true,
            decimals: true,
          });
          setBalanceMode(false);
          setScope((s) => ({
            ...s,
            supplier: c.supplier,
            entity: c.entity,
            account: c.account,
            currency: c.currency,
            decimals: c.decimals,
            cutoff: c.cutoff,
            confirmed: false,
            coverageConfirmed: false,
          }));
        } else
          setScope((s) => ({
            ...s,
            confirmed: false,
            coverageConfirmed: false,
          }));
        setNotice(selection.notice ? engineText(selection.notice) : null);
      },
    );
  }
  async function configurePdf(i: number, cuts: number[]) {
    const file = files[i];
    if (!file?.pdf || !file.original || busy) return;
    await task(
      uiText((m) => m.app.tasks.rereadPdf),
      async (signal, alive) => {
        const parsed = await workerTask<SourceFile>(
          'read',
          { name: file.name, buffer: file.original, pdfCuts: cuts },
          signal,
          (progress) => {
            if (alive()) setProcessingProgress(progress);
          },
        );
        if (!alive()) return;
        invalidate();
        setDirectionEdited(
          (previous) =>
            previous.map((value, index) => (index === i ? false : value)) as [
              boolean,
              boolean,
            ],
        );
        setFormatChoices(
          (previous) =>
            previous.map((choice, j) =>
              j === i ? { dateFormat: false, numberFormat: false } : choice,
            ) as [FormatChoices, FormatChoices],
        );
        setFiles(
          (fs) =>
            fs.map((f, j) => (j === i ? parsed : f)) as [
              SourceFile | null,
              SourceFile | null,
            ],
        );
        setMappings(
          (ms) =>
            ms.map((m, j) =>
              j === i ? { ...inferMapping(parsed), pdfReviewed: false } : m,
            ) as [Mapping, Mapping],
        );
        setScope((s) => ({ ...s, confirmed: false, coverageConfirmed: false }));
      },
    );
  }
  function returnToCase(id: string, list: ReturnType<typeof caseRows>) {
    const at = list.findIndex((tx) => tx.id === id);
    setPage(at < 0 ? 0 : Math.floor(at / 30));
    settleCase(at < 0 ? caseList : `${caseRow}-${at}`);
  }
  async function reconcile(
    nextDecisions = decisions,
    nextRejected = rejected,
    ...acts: Omit<AuditEvent, 'time'>[]
  ) {
    const decided = decidedCase.current;
    decidedCase.current = '';
    await task(
      uiText((m) => m.app.tasks.reconcile),
      async (signal, alive) => {
        // Enforce every preparation prerequisite at the executable entry point,
        // including PDF drafts and an unchosen split-column sign convention.
        if (blockedBy) fail((m) => m.app.blocked[blockedBy]);
        if (!files[0] || !files[1]) fail((m) => m.app.errors.filesMissing);
        if (preparationPending) fail((m) => m.app.errors.preparing);
        if (precisionMissing) fail((m) => m.app.errors.precision);
        if (unresolvedFormats) fail((m) => m.app.errors.formats);
        if (unresolvedScope.length) fail((m) => m.app.errors.conflicts);
        // Pressing compare is the confirmation itself: it is an explicit act on the
        // settings shown above, and any later edit clears it again through
        // updateScope/updateMapping. No separate attestation box repeats it.
        const confirmed: Scope = { ...scope, confirmed: true };
        const payload = {
          files,
          mappings,
          scope: confirmed,
          decisions: nextDecisions,
          rejected: nextRejected,
        };
        const contextChanged =
          JSON.stringify([nextDecisions, nextRejected]) !==
          JSON.stringify([decisions, rejected]);
        const nextGeneration = mainReviewGeneration + (contextChanged ? 1 : 0);
        mainOverlapReview.invalidatePending();
        const overlapState = mainOverlapReview.state;
        const owned =
          overlapState.activeReceiptIds.length > 0
            ? await mainOverlapReview.comparison(
                mainOverlapInput(
                  signal,
                  confirmed,
                  nextDecisions,
                  nextRejected,
                  nextGeneration,
                ),
              )
            : null;
        const computed = owned
          ? { a: owned.supplier, b: owned.ledger, result: owned }
          : await workerTask<{
              a: SourceResult;
              b: SourceResult;
              result: Comparison | null;
            }>('reconcile', payload, signal);
        if (
          !alive() ||
          mainOverlapReview.state.generation !== overlapState.generation
        )
          return;
        setValidated([computed.a, computed.b]);
        if (!computed.result) {
          setStep(1);
          fail((m) => m.app.errors.rowsNeedCorrection);
        }
        const r = computed.result;
        if (!alive()) return;
        setScope(confirmed);
        setResult(r);
        setAuditEvents((events) => [
          ...events,
          ...(acts.length
            ? acts
            : [
                {
                  action: 'compare' as const,
                  ids: [],
                  note: `تأكيد الإعدادات وتشغيل المقارنة: حتى ${confirmed.cutoff}، ${confirmed.currency}، فرق الأيام المسموح ${confirmed.dateWindow}`,
                },
              ]
          ).map((act) => ({ time: new Date().toISOString(), ...act })),
        ]);
        setDecisions(nextDecisions);
        setRejected(nextRejected);
        setMainReviewGeneration(nextGeneration);
        setReview((v) => ({ ...v, checked: false }));
        setStep(2);
        setSelected('');
        if (decided) returnToCase(decided, caseRows(r, tab, query));
        else {
          setPage(0);
          // A first look at an empty list hides the pairs that wait beside it.
          if (
            tab === 'exceptions' &&
            !caseRows(r, tab, '').length &&
            r.caseCounts.needsReviewCases
          )
            setTab('ambiguities');
        }
      },
    );
  }
  async function storeSession(password?: string) {
    if (!files[0] || !files[1] || !result) return;
    await task(
      uiText((m) => m.app.tasks.saveSession),
      async (signal, alive) => {
        const session =
          mainOverlapReview.state.receipts.length ||
          mainOverlapReview.archivedReviewDraft
            ? await mainOverlapReview.saveSession(mainOverlapInput(signal), {
                review,
                events: auditEvents,
              })
            : await workerTask<ArrayBuffer>(
                'save-session',
                {
                  files,
                  mappings,
                  scope,
                  decisions,
                  rejected,
                  events: auditEvents,
                  review,
                },
                signal,
              );
        if (!alive()) return;
        const buffer = await lockedWith(session, password);
        if (!alive()) return;
        const url = URL.createObjectURL(
          new Blob([buffer], { type: 'application/json' }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = lockedName(
          `tarasuf-${scope.cutoff}.session.json`,
          password,
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        setSavedEvents(auditEvents);
        setNotice(
          uiText((m) =>
            password === undefined
              ? m.app.notices.sessionSaved
              : m.app.notices.sessionLocked,
          ),
        );
      },
    );
  }
  async function loadSession(file?: File) {
    if (!file || busy || files.some(Boolean)) return;
    const chosen = await readSessionFile(file);
    if (!chosen) return;
    setVisualCandidate(null);
    setVisualRevision((v) => v + 1);
    await task(
      uiText((m) => m.app.tasks.restoreSession),
      async (signal, alive) => {
        if (chosen.byteLength > 30 * 1024 * 1024)
          fail((m) => m.app.errors.sessionTooLarge);
        const saved = await workerTask<
          Awaited<ReturnType<typeof restoreSession>>
        >('restore-session', { buffer: chosen }, signal);
        if (!alive()) return;
        const restoredOverlap = new SupplierInvoiceOverlapReview();
        if (saved.overlapArchive) {
          await restoredOverlap.reimportSession(
            {
              currentSourceFiles: saved.files,
              mappings: saved.mappings,
              scope: saved.scope,
              revision: saved.overlapArchive.revision,
              signal,
              main: {
                generation: 0,
                decisions: saved.decisions,
                rejected: saved.rejected,
              },
            },
            saved.overlapArchive.session,
          );
          if (!alive()) return;
        }
        invalidate();
        setMainOverlapReview(restoredOverlap);
        setMainExtractionRevision(
          saved.overlapArchive?.revision ?? 'native-overlap-reading-v1',
        );
        setDirectionEdited([true, true]);
        setPdfDrafts([false, false]);
        setFiles(saved.files);
        setMappings(saved.mappings);
        setScopeEdited({
          supplier: true,
          entity: true,
          account: true,
          currency: true,
          cutoff: true,
          decimals: true,
        });
        setFormatChoices([
          { dateFormat: true, numberFormat: true },
          { dateFormat: true, numberFormat: true },
        ]);
        setBalanceMode(saved.scope.coverageConfirmed);
        setScope(saved.scope);
        setDecisions(saved.decisions);
        setRejected(saved.rejected);
        setResult(saved.result);
        setAuditEvents(saved.events);
        setSavedEvents(saved.events);
        setReview(
          saved.overlapArchive
            ? { ...saved.review, checked: false }
            : saved.review,
        );
        setDemo(false);
        setStep(2);
        setNotice(uiText((m) => m.app.notices.sessionRestored));
      },
    );
  }
  // The export writes the sheet unless an accepted overlap group stands:
  // then its own review writes the workbook, with no sheet, so none is
  // printed. The supplier panel stays in the page while hidden, so the
  // table is given only while it is the workspace shown.
  const overlapExport = !!result?.matches.some(
    (match) => match.reviewedAggregate,
  );
  const printed = useMemo(
    () =>
      domain === 'supplier' && result && !overlapExport && files[0] && files[1]
        ? {
            result,
            files: [files[0], files[1]] as [SourceFile, SourceFile],
            review: { ...review, events: auditEvents },
          }
        : null,
    [domain, result, overlapExport, files, review, auditEvents],
  );
  const paper = useSheetPrint(
    printed,
    dir === 'rtl' ? 'ar' : 'en',
    composeSupplierSheet,
  );
  async function download() {
    if (!result) return;
    await task(
      uiText((m) => m.app.tasks.export),
      async (signal, alive) => {
        const buffer = result.matches.some((match) => match.reviewedAggregate)
          ? await mainOverlapReview.exportWorkbook(mainOverlapInput(signal), {
              ...review,
              events: auditEvents,
            })
          : await workerTask<ArrayBuffer>(
              'export',
              {
                result,
                files,
                review: { ...review, events: auditEvents },
                // The sheet first, in the interface's language (UX-6).
                lang: dir === 'rtl' ? 'ar' : 'en',
              },
              signal,
            );
        if (!alive()) return;
        const url = URL.createObjectURL(
          new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = `tarasuf-workpaper-${scope.cutoff}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        setNotice(uiText((m) => m.app.notices.workpaperReady));
      },
    );
  }
  const reading = readingStatus(result ? [result.supplier, result.ledger] : []);
  const skippedRows = reading.unreadRows;
  // Every diagnostic stays in the export. On screen, drop the balance notes when
  // balances were never requested: repeating them three times was noise.
  // One source on both sides: the comparison is only a diagnostic.
  const sameSource = (result?.diagnostics ?? []).filter(
    (d) => d.code === 'SAME_SOURCE_BOTH_SIDES',
  );
  const onScreenDiagnostics = (result?.diagnostics ?? []).filter(
    (d) =>
      !d.transactionIds.length &&
      d.code !== 'SKIPPED_ROWS' &&
      d.code !== 'SAME_SOURCE_BOTH_SIDES' &&
      !['BALANCE_ARITHMETIC_VERIFIED', 'PERIOD_DETECTED'].includes(d.code) &&
      (!['BALANCE_UNVERIFIED', 'PERIOD_COVERAGE_UNCONFIRMED'].includes(
        d.code,
      ) ||
        result!.scope.coverageConfirmed),
  );
  const matchedBySupplier = useMemo(
    () => new Map(result?.matches.map((m) => [m.supplierId, m]) ?? []),
    [result],
  );
  const leftOpenRows = useMemo(() => leftOpenIn(auditEvents), [auditEvents]);
  const objected = useMemo(() => objectedRows(auditEvents), [auditEvents]);
  const settlement = useMemo(
    () =>
      result &&
      settlementOf(result, { events: auditEvents, carried: review.carried }),
    [result, auditEvents, review.carried],
  );
  const unsaved = useMemo(
    () => unsavedDecisions(auditEvents, savedEvents),
    [auditEvents, savedEvents],
  );
  const selectedCase = result?.cases.find((c) =>
    c.sourceTrace.some(({ sourceRowId }) => sourceRowId === selected),
  );
  const rows = useMemo(
    () => caseRows(result, tab, query),
    [result, tab, query],
  );
  // The case list is named after the tab it shows, and pages through the
  // record kit thirty cases at a time, as it always has (UX-3).
  const listName = `${t.app.results.workspace} · ${
      tab === 'matches'
        ? t.app.results.tabMatched
        : tab === 'ambiguities'
          ? t.app.results.tabReview(result?.caseCounts.needsReviewCases ?? 0)
          : t.app.results.tabUnmatched
    }`,
    listShown = recordPage(rows.length, page, 30);
  // Each row of the results opens every row the engine traced for its case
  // (UX-10). A row is named by its place among the result's transactions,
  // which does not move when the page does; the way back returns to its page
  // in the list shown. Another tab or search is another list, so it closes,
  // as leaving the review step does.
  const threadList = useMemo(
    () => ({ result, tab, query }),
    [result, tab, query],
  );
  const thread = useEvidenceThread(
      domain === 'supplier' && step === 2,
      threadList,
    ),
    threadWords = evidenceThreadCopy[lang],
    threadIndex = useMemo(
      () =>
        new Map(
          (result
            ? [...result.supplier.transactions, ...result.ledger.transactions]
            : []
          ).map((tx, at) => [tx.id, { tx, at }]),
        ),
      [result],
    ),
    threadOpen =
      result && thread.open?.table === 'transactions'
        ? [...threadIndex.values()].find((v) => v.at === thread.open?.at)?.tx
        : undefined,
    threadCase =
      threadOpen &&
      result?.cases.find((c) =>
        c.sourceTrace.some((trace) => trace.sourceRowId === threadOpen.id),
      );
  const startSyntheticDemo = useEffectEvent(() => {
    if (files.some(Boolean) || busy)
      throw new Error('Cannot replace an active session');
    loadDemo();
  });
  // The optional agent interface only opens the synthetic example; it never exposes user files or results.
  useEffect(() => {
    type MC = {
      registerTool: (tool: unknown, options: unknown) => void | Promise<void>;
    };
    const context = (document as Document & { modelContext?: MC }).modelContext;
    if (!context) return;
    const lifecycle = new AbortController();
    Promise.resolve(
      context.registerTool(
        {
          name: 'start_synthetic_reconciliation',
          description:
            'Start the synthetic demo only when no user files are present. Returns no accounting data.',
          inputSchema: {
            type: 'object',
            properties: {},
            additionalProperties: false,
          },
          annotations: { readOnlyHint: false, untrustedContentHint: false },
          execute: (input: unknown) => {
            if (
              !input ||
              typeof input !== 'object' ||
              Array.isArray(input) ||
              Object.keys(input).length
            )
              throw new Error('Expected empty object');
            startSyntheticDemo();
            return { status: 'synthetic-demo-opened' };
          },
        },
        { signal: lifecycle.signal },
      ),
    ).catch(() => {});
    return () => lifecycle.abort();
  }, []);
  function reset() {
    setError(null);
    setImportDiagnosis(null);
    setVisualCandidate(null);
    setVisualRevision((v) => v + 1);
    setResetOpen(false);
    cancel();
    invalidate();
    setFiles([null, null]);
    setDirectionEdited([false, false]);
    setPdfDrafts([false, false]);
    setMappings([defaultMapping(), defaultMapping()]);
    setScopeEdited({});
    setFormatChoices(freshFormatChoices());
    setBalanceMode(false);
    setScope(initialScope);
    setDemo(false);
    setStep(0);
    setNotice(null);
    setWorkspaceDrafts((previous) => ({ ...previous, supplier: false }));
  }
  const directoryEntries: { id: ReconciliationDomain; title: string }[] = [
    {
      id: 'supplier',
      title:
        reconciliationDirectoryCopy[dir === 'rtl' ? 'ar' : 'en'].supplierTitle,
    },
    { id: 'clearing', title: t.clearing.entry },
    { id: 'ar', title: t.arDocuments.entry },
    { id: 'gl-tb', title: t.glTb.entry },
    { id: 'allocation', title: t.allocation.entry },
    { id: 'bank', title: t.bank.entry },
    {
      id: 'tb-financial',
      title: t.financial.trialBalanceAndFinancialPosition,
    },
    {
      id: 'intercompany',
      title: intercompanyCopy[dir === 'rtl' ? 'ar' : 'en'].title,
    },
    {
      id: 'gateway',
      title: gatewayCopy[dir === 'rtl' ? 'ar' : 'en'].title,
    },
    {
      id: 'stock',
      title: stockCopy[dir === 'rtl' ? 'ar' : 'en'].title,
    },
    {
      id: 'assets',
      title: assetCopy[dir === 'rtl' ? 'ar' : 'en'].title,
    },
    {
      id: 'payroll',
      title: payrollCopy[dir === 'rtl' ? 'ar' : 'en'].title,
    },
  ];
  return (
    <ReconciliationNavigationProvider value={{ domain, reportActivity }}>
      <div
        className={`app-shell reconciliation-shell has-landing${showLanding ? '' : ' in-session'}`}
        onChange={(event) => {
          const target = event.target;
          if (
            target instanceof HTMLElement &&
            target.closest(`[data-domain-panel="${domain}"]`) &&
            target.matches(
              'textarea, input:not([type="file"]), select:not([data-reconciliation-type-select])',
            )
          )
            setWorkspaceDrafts((previous) =>
              previous[domain] ? previous : { ...previous, [domain]: true },
            );
        }}
      >
        <a
          className="skip-link"
          href={
            domain === 'supplier' ? '#reconciliation' : '#reconciliation-types'
          }
        >
          {t.app.shell.skipLink}
        </a>
        <UnlockSession />
        <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
          <AlertDialogContent dir={dir}>
            <AlertDialogTitle>{t.app.shell.resetTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.app.shell.resetDescription}
            </AlertDialogDescription>
            <AlertDialogFooter>
              <AlertDialogCancel>{t.app.shell.resetCancel}</AlertDialogCancel>
              <AlertDialogAction onClick={reset}>
                {t.app.shell.resetConfirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <header className="topbar">
          <a className="brand" href="#top" aria-label={t.app.shell.brandHome}>
            <BrandMark />
            <BrandWordmark />
          </a>
          <div className="topbar-actions">
            <LanguageSwitcher />
            <button
              className="local-pill"
              title={t.app.shell.localPill}
              aria-label={t.app.shell.localPill}
              aria-expanded={privacy}
              aria-controls={privacy ? 'privacy-info' : undefined}
              onClick={togglePrivacy}
            >
              <ShieldCheck size={16} /> <span>{t.app.shell.localPill}</span>
            </button>
          </div>
        </header>
        <div
          data-reconciliation-content
          role={nativeMainDomains.has(domain) ? undefined : 'main'}
        >
          <LandingIntro
            primaryHeading={showLanding}
            domain={domain}
            typeTitles={Object.fromEntries(
              directoryEntries.map((entry) => [entry.id, entry.title]),
            )}
          />
          <ReportCompatibility />
          <ReconciliationDirectory
            activeDomain={domain}
            disabled={
              !!busy || !!workspaceActivity[domain]?.busy || !engineReady
            }
            waitingFor={
              busy || workspaceActivity[domain]?.busy ? 'work' : 'tools'
            }
            entries={directoryEntries}
            onSelect={(next) => {
              if (next === 'supplier' && domain === 'supplier') {
                workflowHeading.current?.scrollIntoView({
                  behavior: 'instant',
                  block: 'start',
                });
                workflowHeading.current?.focus({ preventScroll: true });
                return;
              }
              navigateDomain(next);
            }}
          />
          <div className="global-privacy-panel">
            {privacy && (
              <section
                className="surface pad stack"
                id="privacy-info"
                aria-labelledby="privacy-detail-title"
              >
                <div className="section-heading" style={{ padding: 0 }}>
                  <h2
                    ref={privacyHeading}
                    tabIndex={-1}
                    id="privacy-detail-title"
                  >
                    {t.app.shell.privacyTitle}
                  </h2>
                  <Button
                    aria-label={t.app.shell.privacyClose}
                    variant="ghost"
                    onClick={() => setPrivacy(false)}
                  >
                    <X />
                  </Button>
                </div>
                <p className="muted">{t.app.shell.privacyProcessing}</p>
                <p className="muted">{t.app.shell.privacyStorage}</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    try {
                      clearSavedTemplates(localStorage);
                      window.dispatchEvent(new Event(TEMPLATES_CLEARED));
                      setNotice(uiText((m) => m.app.notices.templatesCleared));
                    } catch {
                      setError(
                        uiText((m) => m.app.errors.templatesUnavailable),
                      );
                    }
                  }}
                >
                  {t.app.shell.clearTemplates}
                </Button>
              </section>
            )}
          </div>
          <div ref={domainPanels} hidden={domain === 'supplier'}>
            <div data-domain-panel="payroll" hidden={domain !== 'payroll'}>
              <WorkspaceIdentityProvider domain="payroll">
                {openedDomains.has('payroll') && (
                  <PayrollWorkspace
                    active={domain === 'payroll'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('payroll')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="assets" hidden={domain !== 'assets'}>
              <WorkspaceIdentityProvider domain="assets">
                {openedDomains.has('assets') && (
                  <AssetWorkspace
                    active={domain === 'assets'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('assets')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="stock" hidden={domain !== 'stock'}>
              <WorkspaceIdentityProvider domain="stock">
                {openedDomains.has('stock') && (
                  <StockWorkspace
                    active={domain === 'stock'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('stock')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="gateway" hidden={domain !== 'gateway'}>
              <WorkspaceIdentityProvider domain="gateway">
                {openedDomains.has('gateway') && (
                  <GatewayWorkspace
                    active={domain === 'gateway'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('gateway')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div
              data-domain-panel="intercompany"
              hidden={domain !== 'intercompany'}
            >
              <WorkspaceIdentityProvider domain="intercompany">
                {openedDomains.has('intercompany') && (
                  <IntercompanyWorkspace
                    active={domain === 'intercompany'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('intercompany')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div
              data-domain-panel="tb-financial"
              hidden={domain !== 'tb-financial'}
            >
              <WorkspaceIdentityProvider domain="tb-financial">
                {openedDomains.has('tb-financial') && (
                  <FinancialWorkspace
                    active={domain === 'tb-financial'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('tb-financial')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="bank" hidden={domain !== 'bank'}>
              <WorkspaceIdentityProvider domain="bank">
                {openedDomains.has('bank') && (
                  <BankWorkspace
                    active={domain === 'bank'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('bank')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div
              data-domain-panel="allocation"
              hidden={domain !== 'allocation'}
            >
              <WorkspaceIdentityProvider domain="allocation">
                {openedDomains.has('allocation') && (
                  <AllocationWorkspace
                    key={allocationHandoff?.revision ?? 'direct-allocation'}
                    handoff={allocationHandoff ?? undefined}
                    active={domain === 'allocation'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('allocation')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="gl-tb" hidden={domain !== 'gl-tb'}>
              <WorkspaceIdentityProvider domain="gl-tb">
                {openedDomains.has('gl-tb') && (
                  <GlTbWorkspace
                    active={domain === 'gl-tb'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('gl-tb')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="ar" hidden={domain !== 'ar'}>
              <WorkspaceIdentityProvider domain="ar">
                {openedDomains.has('ar') && (
                  <ArWorkspace
                    active={domain === 'ar'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('ar')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
            <div data-domain-panel="clearing" hidden={domain !== 'clearing'}>
              <WorkspaceIdentityProvider domain="clearing">
                {openedDomains.has('clearing') && (
                  <ClearingWorkspace
                    active={domain === 'clearing'}
                    onBack={() => navigateDomain('supplier')}
                    onReady={() => workspaceLoaded('clearing')}
                  />
                )}
              </WorkspaceIdentityProvider>
            </div>
          </div>

          <div hidden={domain !== 'supplier'} data-domain-panel="supplier">
            <div
              className={step === 0 ? 'workspace file-entry' : 'workspace'}
              id="reconciliation"
            >
              <div className="page-heading">
                <div>
                  {showLanding ? (
                    <h2
                      className="workflow-title"
                      ref={workflowHeading}
                      tabIndex={-1}
                    >
                      <DisplayHeading id="upload" />
                    </h2>
                  ) : (
                    <h1
                      className="workflow-title"
                      ref={workflowHeading}
                      tabIndex={-1}
                    >
                      <DisplayHeading
                        id={
                          step === 0
                            ? 'upload'
                            : step === 1
                              ? 'confirm'
                              : step === 2
                                ? 'review'
                                : 'export'
                        }
                      />
                    </h1>
                  )}
                  {step > 0 && (
                    <p>{t.app.shell.stepIntro[Math.min(step, 3)]}</p>
                  )}
                </div>
                <div className="stack">
                  {files.some(Boolean) && (
                    <Button
                      variant="ghost"
                      onClick={() => setResetOpen(true)}
                      disabled={!!busy}
                    >
                      <RotateCcw size={15} />
                      {t.app.shell.newReconciliation}
                    </Button>
                  )}
                </div>
              </div>
              {step > 0 && (
                <nav className="steps" aria-label={t.app.shell.stepsNav}>
                  <ol>
                    {t.app.shell.steps.map((label, index) => (
                      <li
                        key={index}
                        className={
                          index === step
                            ? 'active'
                            : index < step
                              ? 'complete'
                              : ''
                        }
                        aria-current={index === step ? 'step' : undefined}
                      >
                        <span className="step-number" aria-hidden="true">
                          {index < step ? <Check size={16} /> : index + 1}
                        </span>
                        <span className="step-label">
                          {label}
                          <span className="sr-only">
                            {index < step
                              ? t.app.shell.stepDone
                              : index === step
                                ? t.app.shell.stepCurrent
                                : t.app.shell.stepLater}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
              {demo && (
                <div className="notice">
                  <FlaskConical
                    size={17}
                    style={{ display: 'inline', marginInlineEnd: 8 }}
                  />
                  {t.app.shell.demoBanner}
                  {step === 1 && <> {t.app.shell.demoAdvice}</>}
                </div>
              )}
              {!engineReady && !!error && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    void prepareWorker()
                      .then(() => setEngineReady(true))
                      .catch(() =>
                        setError(uiText((m) => m.app.errors.engineRestart)),
                      );
                  }}
                >
                  {t.app.shell.restartEngine}
                </Button>
              )}
              {!engineReady &&
                !error && (
                  // Readiness is shown on each source card's own state line,
                  // which keeps its place; this line is announced, not drawn,
                  // so nothing below moves when the tool is ready (UX-3).
                  <output className="notice loading startup-readiness">
                    <LoaderCircle className="spin" size={17} />
                    {t.app.shell.engineLoading}
                  </output>
                )}
              {error && (
                <div className="notice error" role="alert">
                  <div>
                    <p>{say(error)}</p>
                    {importDiagnosis && (
                      <p className="hint" style={{ marginTop: 8 }}>
                        {t.app.importStop.at(
                          importDiagnosis.page,
                          importDiagnosis.totalPages,
                        )}
                        {importDiagnosis.contentKind === 'mixed'
                          ? t.app.importStop.mixed
                          : importDiagnosis.contentKind === 'image-only'
                            ? t.app.importStop.imageOnly
                            : importDiagnosis.contentKind === 'native-text'
                              ? t.app.importStop.nativeText
                              : t.app.importStop.unknown}{' '}
                        {t.app.importStop.advice}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {error && (
                <QciDiagnosticReport
                  workspace="supplier"
                  variant="error"
                  exampleState={demo ? 'example' : 'real'}
                />
              )}
              {notice && (
                <output style={{ display: 'block' }} className="notice success">
                  {say(notice)}
                </output>
              )}
              {busy && (
                <output style={{ display: 'block' }} className="notice loading">
                  <LoaderCircle className="spin" size={20} />
                  {processingProgress
                    ? processingProgress.completed === 0
                      ? processingProgress.stage === 'pdf-read'
                        ? t.app.processing.preparingRead
                        : t.app.processing.preparingLayout
                      : processingProgress.stage === 'pdf-read'
                        ? t.app.processing.readingPage(
                            processingProgress.completed,
                            processingProgress.total,
                          )
                        : t.app.processing.layoutPage(
                            processingProgress.completed,
                            processingProgress.total,
                          )
                    : say(busy)}
                  <Button variant="ghost" onClick={cancel}>
                    {t.common.cancel}
                  </Button>
                </output>
              )}
              {step === 0 && (
                <>
                  <section className="surface upload-surface">
                    <div className="file-grid">
                      {t.app.sides.map((label, side) => (
                        <SourceUpload
                          key={side}
                          side={side}
                          label={label}
                          filename={files[side]?.name}
                          busy={!!busy}
                          ready={engineReady}
                          onFile={(file) => {
                            void loadFile(file, side);
                          }}
                          onError={(message) => {
                            setImportDiagnosis(null);
                            setError(message);
                          }}
                        />
                      ))}
                    </div>
                    <details
                      className="source-file-limits"
                      id="source-file-limits"
                    >
                      <summary>
                        <span>
                          <bdi>XLSX</bdi> · <bdi>CSV</bdi> · <bdi>TXT</bdi> ·{' '}
                          {t.app.upload.pdfBefore}
                          <bdi>PDF</bdi>
                          {t.app.upload.pdfAfter}
                        </span>{' '}
                        <ChevronDown size={16} aria-hidden="true" />
                      </summary>
                      <p>{t.app.upload.constraints}</p>
                      <p>
                        {t.app.upload.upTo}
                        <bdi>8 MB</bdi>
                        {t.app.upload.perFile}
                        <bdi>{MAX_PDF_PAGES}</bdi>
                        {t.app.upload.pagesPer}
                        <bdi>PDF</bdi>
                      </p>
                      <p>{t.app.upload.imageHint}</p>
                    </details>
                    {files.some(Boolean) && (
                      <div className="surface-footer">
                        <Button
                          disabled={!files.every(Boolean) || !!busy}
                          onClick={() => setStep(1)}
                        >
                          {t.app.upload.next}
                          <ForwardArrow size={17} />
                        </Button>
                      </div>
                    )}
                  </section>
                  <details
                    className="file-tools"
                    open={visualCandidate ? true : undefined}
                  >
                    <summary>
                      {t.app.upload.tools}{' '}
                      <ChevronDown size={16} aria-hidden="true" />
                    </summary>
                    <MultilineSourceReview />
                    <VisualReader
                      key={`${visualRevision}:${visualCandidate ? `${visualCandidate.name}:${visualCandidate.lastModified}` : 'visual'}`}
                      candidate={visualCandidate}
                      scope={scope}
                      onSource={loadFile}
                      active={domain === 'supplier'}
                    />
                  </details>
                  <div className="demo-strip">
                    <span
                      id="supplier-example-note"
                      data-workspace-example-note
                    >
                      {workspaceCopy[lang].exampleNote}
                    </span>
                    <Button
                      variant="outline"
                      onClick={loadDemo}
                      disabled={!!busy || !engineReady}
                      aria-describedby={
                        busy || !engineReady
                          ? 'source-state-0 supplier-example-note'
                          : 'supplier-example-note'
                      }
                    >
                      {t.app.upload.demoButton}
                    </Button>
                  </div>
                </>
              )}
              {step === 1 && (
                <fieldset
                  disabled={!!busy}
                  className="stack"
                  style={{ border: 0, padding: 0, minWidth: 0 }}
                >
                  <section className="surface pad stack">
                    <div className="summary-head">
                      <div>
                        <h2>{t.app.scope.heading}</h2>
                        <p className="summary-line">
                          {t.app.scope.until}{' '}
                          {scope.cutoff ? (
                            <strong>
                              <bdi dir="ltr">{scope.cutoff}</bdi>
                            </strong>
                          ) : (
                            <span className="gap">{t.app.scope.setDate}</span>
                          )}{' '}
                          ·{' '}
                          {scope.currency ? (
                            <strong>
                              <bdi dir="ltr">{scope.currency}</bdi>
                            </strong>
                          ) : (
                            <span className="gap">
                              {t.app.scope.setCurrency}
                            </span>
                          )}{' '}
                          {t.app.scope.dateWindow(scope.dateWindow)}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={() => setScopeOpen(!scopeOpen)}
                        aria-expanded={scopeOpen}
                        aria-label={t.app.scope.edit}
                      >
                        <Pencil size={14} />
                        {t.app.scope.editShort}
                      </Button>
                    </div>
                    {scopeNeedsInput && !scopeOpen && (
                      <p className="hint">
                        {!scope.cutoff && !scope.currency
                          ? t.app.scope.needBoth
                          : !scope.cutoff
                            ? t.app.scope.needCutoff
                            : !scope.currency
                              ? t.app.scope.needCurrency
                              : t.app.scope.needPrecision}
                      </p>
                    )}
                    {scopeConflict && !scopeOpen && (
                      <output
                        style={{ display: 'block' }}
                        className="hint warn"
                      >
                        {t.app.scope.conflict(
                          unresolvedScope.map(
                            (field) => t.app.scopeFields[field],
                          ),
                        )}
                      </output>
                    )}
                    {scopeOpen && (
                      <div className="panel stack">
                        {files.some((f) => f?.visual) && (
                          <p className="hint">{t.visualAccounting.locked}</p>
                        )}
                        <div className="form-grid">
                          <Field
                            label={t.app.scope.cutoffField}
                            hint={
                              scopeSuggestions.fields.cutoff.status ===
                              'suggested'
                                ? t.app.scope.cutoffFrom(
                                    scopeSuggestions.fields.cutoff.evidence[0]
                                      .side === 'supplier'
                                      ? 0
                                      : 1,
                                    scopeSuggestions.fields.cutoff.evidence[0]
                                      .row,
                                  )
                                : scope.cutoff && scope.cutoff === latestDate
                                  ? t.app.scope.cutoffLatest
                                  : t.app.scope.cutoffNote
                            }
                          >
                            <Input
                              disabled={files.some((f) => f?.visual)}
                              type="date"
                              aria-label={t.app.scope.cutoffLabel}
                              value={scope.cutoff}
                              onChange={(e) =>
                                updateScope({ cutoff: e.target.value })
                              }
                            />
                          </Field>
                          <Field
                            label={t.app.scope.currencyField}
                            hint={
                              scopeSuggestions.fields.currency.status ===
                              'suggested'
                                ? t.app.scope.currencyRead
                                : t.app.scope.currencyHint
                            }
                          >
                            <Input
                              disabled={files.some((f) => f?.visual)}
                              aria-label={t.app.scope.currencyLabel}
                              maxLength={3}
                              dir="ltr"
                              placeholder="SAR"
                              value={scope.currency}
                              onChange={(e) =>
                                updateScope({
                                  currency: e.target.value.toUpperCase(),
                                })
                              }
                            />
                          </Field>
                          <Choice
                            label={t.app.scope.decimals}
                            disabled={files.some((f) => f?.visual)}
                            value={
                              precisionMissing ? '' : String(scope.decimals)
                            }
                            onChange={(v) => {
                              if (v) updateScope({ decimals: Number(v) });
                            }}
                            options={[
                              ...(precisionMissing
                                ? ([['', t.app.scope.decimalsChoose]] as [
                                    string,
                                    string,
                                  ][])
                                : []),
                              ['0', t.app.scope.decimalsZero],
                              ['2', t.app.scope.decimalsTwo],
                              ['3', t.app.scope.decimalsThree],
                            ]}
                          />
                          <Choice
                            label={t.app.scope.dateWindowField}
                            value={String(scope.dateWindow)}
                            onChange={(v) =>
                              updateScope({ dateWindow: Number(v) })
                            }
                            options={Array.from(
                              { length: 8 },
                              (_, i) =>
                                [String(i), t.app.scope.days(i)] as [
                                  string,
                                  string,
                                ],
                            )}
                          />
                        </div>
                        {!files.some((f) => f?.visual) && (
                          <Tick
                            checked={balanceMode}
                            onChange={(value) => {
                              setBalanceMode(value);
                              updateScope({
                                coverageConfirmed: false,
                                confirmed: false,
                              });
                              if (!value) {
                                setMappings(
                                  (previous) =>
                                    previous.map((m) => ({
                                      ...m,
                                      opening: '',
                                      closing: '',
                                      periodStart: '',
                                    })) as [Mapping, Mapping],
                                );
                                setFormatChoices(freshFormatChoices());
                              }
                            }}
                          >
                            {t.app.scope.balanceMode}
                          </Tick>
                        )}
                        {(balanceMode ||
                          unresolvedScope.some((field) =>
                            ['supplier', 'entity', 'account'].includes(field),
                          )) && (
                          <div className="form-grid">
                            <Field label={t.app.scope.supplierField}>
                              <Input
                                disabled={files.some((f) => f?.visual)}
                                aria-label={t.app.scope.supplierLabel}
                                value={scope.supplier}
                                onChange={(e) =>
                                  updateScope({ supplier: e.target.value })
                                }
                              />
                            </Field>
                            <Field label={t.app.scope.entityField}>
                              <Input
                                disabled={files.some((f) => f?.visual)}
                                aria-label={t.app.scope.entityLabel}
                                value={scope.entity}
                                onChange={(e) =>
                                  updateScope({ entity: e.target.value })
                                }
                              />
                            </Field>
                            <Field label={t.app.scope.accountField}>
                              <Input
                                disabled={files.some((f) => f?.visual)}
                                aria-label={t.app.scope.accountLabel}
                                value={scope.account}
                                onChange={(e) =>
                                  updateScope({ account: e.target.value })
                                }
                              />
                            </Field>
                          </div>
                        )}
                        {scopeFields.some(
                          (field) =>
                            scopeSuggestions.fields[field].evidence.length,
                        ) && (
                          <details>
                            <summary>{t.app.scope.sources}</summary>
                            <div className="stack" style={{ marginTop: 12 }}>
                              {scopeFields.map(
                                (field) =>
                                  scopeSuggestions.fields[field].evidence
                                    .length > 0 && (
                                    <div key={field}>
                                      <strong>
                                        {t.app.scopeFields[field]}
                                        {scopeSuggestions.fields[field]
                                          .status === 'conflict'
                                          ? t.app.scope.conflictMark
                                          : ''}
                                      </strong>
                                      {scopeSuggestions.fields[
                                        field
                                      ].evidence.map((item, i) => (
                                        <p className="muted" key={i}>
                                          <bdi>{item.value}</bdi>
                                          {' —'}{' '}
                                          {
                                            t.app.sides[
                                              item.side === 'supplier' ? 0 : 1
                                            ]
                                          }
                                          {t.app.scope.evidenceSeparator}
                                          <bdi>{item.sheet}</bdi>
                                          {t.app.scope.evidenceRow}
                                          {item.row}
                                        </p>
                                      ))}
                                    </div>
                                  ),
                              )}
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                  </section>
                  {files.map(
                    (file, i) =>
                      file && (
                        <SourceConfiguration
                          key={i}
                          file={file}
                          mapping={mappings[i]}
                          proposalScopeKey={JSON.stringify(scope)}
                          side={i}
                          onChange={(p) => updateMapping(i, p)}
                          validation={validated?.[i]}
                          onNotice={setNotice}
                          onError={setError}
                          onPdfApply={(cuts) => void configurePdf(i, cuts)}
                          formats={formatSuggestions[i] ?? undefined}
                          formatChoices={formatChoices[i]}
                          onFormatChange={(field, value) =>
                            updateFormat(i, field, value)
                          }
                          balanceMode={balanceMode}
                          decimals={scope.decimals}
                          directionConfirmed={
                            directionEdited[i] || !!directionProofs[i]
                          }
                          onPdfDraftChange={(pending) => {
                            mainOverlapReview.invalidatePending();
                            setPdfDrafts((previous) =>
                              previous[i] === pending
                                ? previous
                                : (previous.map((v, j) =>
                                    j === i ? pending : v,
                                  ) as [boolean, boolean]),
                            );
                          }}
                        />
                      ),
                  )}
                  {/* UX-5 (audit B5): the optional reviews of the two sources,
                      and the separate allocation path, under one heading that
                      says none is needed to compare. */}
                  <section
                    className="stack supplier-more-reviews"
                    aria-labelledby="supplier-more-reviews-title"
                    data-supplier-more-reviews
                  >
                    <div>
                      <h2 id="supplier-more-reviews-title">
                        {t.app.compare.moreReviews}
                      </h2>
                      <p className="hint">{t.app.compare.moreReviewsIntro}</p>
                    </div>
                    <SourceStructureReview
                      files={files}
                      mappings={mappings}
                      scope={scope}
                    />
                    <InvoiceOverlapReview
                      files={files}
                      mappings={mappings}
                      scope={scope}
                      extractionRevision={mainExtractionRevision}
                      open={mainOverlapOpen}
                      onOpenChange={setMainOverlapOpen}
                      mainReview={{
                        coordinator: mainOverlapReview,
                        context: mainReviewContext,
                        onResult: applyMainOverlapResult,
                        blockedReason:
                          blocked || (busy ? t.app.blocked.preparing : ''),
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      data-testid="allocation-workflow-handoff"
                      className="h-auto whitespace-normal text-start"
                      disabled={!!busy || !allocationHandoffReady}
                      aria-describedby={
                        !allocationHandoffReady && files.every(Boolean)
                          ? 'allocation-handoff-source-required'
                          : undefined
                      }
                      onClick={openFreshAllocation}
                    >
                      {
                        allocationWorkflowHandoffCopy(
                          dir === 'rtl' ? 'ar' : 'en',
                        ).open
                      }
                    </Button>
                    {!allocationHandoffReady && files.every(Boolean) && (
                      <p
                        id="allocation-handoff-source-required"
                        className="hint"
                      >
                        {
                          allocationWorkflowHandoffCopy(
                            dir === 'rtl' ? 'ar' : 'en',
                          ).requiresSources
                        }
                      </p>
                    )}
                    <Suspense fallback={null}>
                      <MoreReviews
                        files={files}
                        mappings={mappings}
                        scope={scope}
                        extractionRevision={mainExtractionRevision}
                      />
                    </Suspense>
                  </section>
                  <section className="surface pad stack">
                    {pdfReviewPending && (
                      <p className="hint warn">{t.app.compare.pdfPending}</p>
                    )}
                    {balanceMode && (
                      <Tick
                        checked={scope.coverageConfirmed}
                        onChange={(v) => updateScope({ coverageConfirmed: v })}
                      >
                        {t.app.compare.coverage}
                      </Tick>
                    )}
                    <div className="actions">
                      <Button
                        onClick={() => void reconcile()}
                        disabled={!!blocked}
                      >
                        {t.app.compare.run}
                        <ForwardArrow size={16} />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          invalidate();
                          setStep(0);
                        }}
                      >
                        {t.app.compare.backToFiles}
                      </Button>
                    </div>
                    <p className="hint">
                      {blocked || t.app.compare.attestation}
                    </p>
                  </section>
                </fieldset>
              )}
              {step === 0 && !files.some(Boolean) && (
                <div className="restore-session">
                  <label
                    className="file-button"
                    title={t.app.upload.resumeNote}
                  >
                    {t.app.upload.resume}
                    <input
                      type="file"
                      aria-label={t.app.upload.resumeLabel}
                      accept=".json"
                      disabled={!!busy || !engineReady}
                      onChange={(e) => {
                        void loadSession(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              )}
              {result && step >= 2 && (
                <>
                  <AlignmentStrip
                    anchor={resultParts.anchor('summary')}
                    strip={supplierStrip(result, settlement ?? undefined)}
                    sides={[t.app.sides[0], t.app.sides[1]]}
                    decimals={scope.decimals}
                  />
                  <QciDiagnosticReport
                    workspace="supplier"
                    variant="result"
                    phase="review"
                    resultStatus={sameSource.length ? 'source-error' : 'ready'}
                    exampleState={demo ? 'example' : 'real'}
                  />
                  <ResultIndex map={resultParts} />
                  {settlement && (
                    <SettlementCard
                      key={`${mainReviewGeneration}:${review.carried ?? 0}`}
                      settlement={settlement}
                      decimals={scope.decimals}
                      currency={scope.currency}
                      busy={!!busy}
                      onOpen={(id, open, note) => {
                        setAuditEvents((events) => [
                          ...events,
                          {
                            time: new Date().toISOString(),
                            action: open ? 'leave-open' : 'withdraw-open',
                            ids: [id],
                            note,
                          },
                        ]);
                        setReview((r) => ({ ...r, checked: false }));
                      }}
                      onCarried={(carried) =>
                        setReview((r) => ({ ...r, carried, checked: false }))
                      }
                    />
                  )}
                  <div
                    {...resultParts.anchor('figures')}
                    className="metric-grid"
                  >
                    <Metric
                      label={t.app.results.autoMatches}
                      value={String(
                        result.matches.filter((m) => m.kind === 'auto').length,
                      )}
                      hint={t.app.results.autoMatchesHint}
                    />
                    <Metric
                      label={t.app.results.manualMatches}
                      value={String(
                        result.matches.filter((m) => m.kind === 'manual')
                          .length,
                      )}
                      hint={t.app.results.manualMatchesHint}
                    />
                    <Metric
                      label={t.app.results.unmatchedCases}
                      value={String(result.caseCounts.unmatchedCases)}
                      hint={t.app.results.unmatchedRows(
                        result.caseCounts.unmatchedSourceRows,
                      )}
                    />
                    {/* The balance difference is the strip's gap, and where
                        the engine compared no balances the strip says so
                        (UX-4); it is not repeated here. */}
                    {!(result.scope.coverageConfirmed || result.bridge) && (
                      // With balances not requested, the number that matters is how
                      // much of the source never made it into the comparison.
                      <Metric
                        label={t.app.results.skippedRows}
                        value={String(skippedRows)}
                        hint={
                          reading.partial
                            ? t.app.readingIssues.partialHint
                            : t.app.results.noSkippedRows
                        }
                      />
                    )}
                  </div>
                  <AcceptedDifferences
                    totals={acceptedDifferences(result.cases)}
                    scope={result.scope}
                  />
                  {!!sameSource.length && (
                    <div className="notice error" role="alert">
                      {sameSource.map((d, i) => (
                        <p key={i}>{say(engineText(d.message))}</p>
                      ))}
                    </div>
                  )}
                  {reading.partial && (
                    <output style={{ display: 'block' }} className="notice">
                      <strong>{t.app.readingIssues.partial}</strong>
                      <p>
                        {t.app.readingIssues.counts(
                          reading.processedRows,
                          reading.unreadRows,
                        )}
                      </p>
                      {reading.balanceIssues > 0 && (
                        <p>
                          {t.app.readingIssues.balanceCount(
                            reading.balanceIssues,
                          )}
                        </p>
                      )}
                      {reading.sourceIssues > 0 && (
                        <p>
                          {t.app.readingIssues.sourceCount(
                            reading.sourceIssues,
                          )}
                        </p>
                      )}
                      <p>{t.app.readingIssues.partialHint}</p>
                      {result.diagnostics
                        .filter((d) => d.code === 'SKIPPED_ROWS')
                        .map((d, i) => (
                          <p key={i}>{say(engineText(d.message))}</p>
                        ))}
                      <p>{t.app.results.skippedAdvice}</p>
                    </output>
                  )}
                  {reading.partial && files[0] && files[1] && (
                    <ReadingIssueList
                      entries={[
                        {
                          source: result.supplier,
                          file: files[0],
                          side: 'supplier',
                        },
                        {
                          source: result.ledger,
                          file: files[1],
                          side: 'ledger',
                        },
                      ]}
                    />
                  )}
                  {result.scope.coverageConfirmed &&
                    !result.balanceComparable && (
                      <div className="notice">
                        {t.app.results.transactionsOnly}
                      </div>
                    )}
                  {!!onScreenDiagnostics.length && (
                    <output style={{ display: 'block' }} className="notice">
                      {onScreenDiagnostics.map((d, i) => (
                        <p key={i}>{say(engineText(d.message))}</p>
                      ))}
                    </output>
                  )}
                  {step === 2 && (
                    <>
                      <InvoiceOverlapReview
                        files={files}
                        mappings={mappings}
                        scope={scope}
                        extractionRevision={mainExtractionRevision}
                        open={mainOverlapOpen}
                        onOpenChange={setMainOverlapOpen}
                        mainReview={{
                          coordinator: mainOverlapReview,
                          context: mainReviewContext,
                          onResult: applyMainOverlapResult,
                          blockedReason:
                            blocked || (busy ? t.app.blocked.preparing : ''),
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        data-testid="allocation-workflow-handoff"
                        className="h-auto whitespace-normal text-start"
                        disabled={!!busy || !allocationHandoffReady}
                        aria-describedby={
                          !allocationHandoffReady && files.every(Boolean)
                            ? 'allocation-handoff-source-required'
                            : undefined
                        }
                        onClick={openFreshAllocation}
                      >
                        {
                          allocationWorkflowHandoffCopy(
                            dir === 'rtl' ? 'ar' : 'en',
                          ).open
                        }
                      </Button>
                      {!allocationHandoffReady && files.every(Boolean) && (
                        <p
                          id="allocation-handoff-source-required"
                          className="hint"
                        >
                          {
                            allocationWorkflowHandoffCopy(
                              dir === 'rtl' ? 'ar' : 'en',
                            ).requiresSources
                          }
                        </p>
                      )}
                      {unsaved > 0 && (
                        <output
                          className="notice"
                          style={{ display: 'block' }}
                          data-unsaved
                        >
                          <strong>
                            {sessionLockCopy[lang].unsaved(unsaved)}
                          </strong>{' '}
                          {sessionLockCopy[lang].unsavedNote}{' '}
                          <a
                            href={`#${resultParts.anchor('outputs').id}`}
                            style={{ textDecoration: 'underline' }}
                          >
                            {sessionLockCopy[lang].toSave}
                          </a>
                        </output>
                      )}
                      <section className="surface">
                        <div className="section-heading">
                          <div>
                            <h2
                              {...resultParts.anchor('cases')}
                              id={caseList}
                              tabIndex={-1}
                            >
                              {t.app.results.workspace}
                            </h2>
                            <p>{t.app.results.workspaceIntro}</p>
                          </div>
                          <Button
                            variant="outline"
                            disabled={!!busy}
                            onClick={() => {
                              invalidate();
                              setStep(1);
                            }}
                          >
                            {t.app.results.editSettings}
                          </Button>
                        </div>
                        <div className="pad" style={{ paddingTop: 0 }}>
                          <div
                            className="actions"
                            style={{ justifyContent: 'space-between' }}
                          >
                            <Tabs
                              value={tab}
                              onValueChange={(v) => {
                                setTab(String(v));
                                setPage(0);
                                setSelected('');
                              }}
                            >
                              <TabsList aria-label={t.app.results.filter}>
                                <TabsTrigger value="exceptions">
                                  {t.app.results.tabUnmatched}
                                </TabsTrigger>
                                <TabsTrigger value="matches">
                                  {t.app.results.tabMatched}
                                </TabsTrigger>
                                <TabsTrigger value="ambiguities">
                                  {t.app.results.tabReview(
                                    result.caseCounts.needsReviewCases,
                                  )}
                                </TabsTrigger>
                              </TabsList>
                            </Tabs>
                            <div className="actions">
                              <Search size={16} />
                              <Input
                                style={{ width: 190 }}
                                aria-label={t.app.results.search}
                                placeholder={t.app.results.searchPlaceholder}
                                value={query}
                                onChange={(e) => {
                                  setQuery(e.target.value);
                                  setPage(0);
                                }}
                              />
                            </div>
                          </div>
                        </div>
                        {tab === 'ambiguities' && (
                          <DifferenceLevels result={result} />
                        )}
                        {tab === 'ambiguities' && (
                          <Suspense>
                            <LearnedNumberingPanel
                              result={result}
                              busy={!!busy}
                              onAccept={(taken) =>
                                // One line of the record names a hundred pairs at
                                // most, so that it can always be read and printed.
                                void reconcile(
                                  [...decisions, ...taken],
                                  rejected,
                                  ...Array.from(
                                    { length: Math.ceil(taken.length / 100) },
                                    (_, i) => ({
                                      action: 'link' as const,
                                      ids: taken
                                        .slice(i * 100, i * 100 + 100)
                                        .flatMap((d) => [
                                          d.supplierId,
                                          d.ledgerId,
                                        ]),
                                      note: taken[0].note,
                                    }),
                                  ),
                                )
                              }
                            />
                          </Suspense>
                        )}
                        {tab === 'exceptions' && (
                          <EarlierRows result={result} />
                        )}
                        <RecordFrame name={listName} className="results-frame">
                          <table
                            data-slot="table"
                            className="w-full caption-bottom text-sm"
                            aria-label={listName}
                          >
                            <TableHeader>
                              <TableRow>
                                <TableHead>{threadWords.way}</TableHead>
                                {t.app.results.columns.map((h, i) => (
                                  <TableHead key={i}>{h}</TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {rows
                                .slice(listShown.from, listShown.to)
                                .map((tx, i) => {
                                  const activeCase = result.cases.find((c) =>
                                    c.sourceTrace.some(
                                      (trace) => trace.sourceRowId === tx.id,
                                    ),
                                  )!;
                                  const match =
                                    tx.side === 'supplier'
                                      ? matchedBySupplier.get(tx.id)
                                      : undefined;
                                  const status = match
                                    ? match.kind === 'auto'
                                      ? 'auto'
                                      : match.accepted
                                        ? 'acceptedDifference'
                                        : 'manual'
                                    : activeCase.classification ===
                                        'AMOUNT_VARIANCE'
                                      ? (`${differenceLevel(activeCase.supplierTotal, activeCase.ledgerTotal)}Difference` as const)
                                      : activeCase.classification ===
                                          'PAYMENT_CANDIDATE'
                                        ? 'paymentCandidate'
                                        : activeCase.status === 'Rejected'
                                          ? 'rejected'
                                          : activeCase.status === 'Needs Review'
                                            ? 'needsReview'
                                            : activeCase.otherBegins
                                              ? 'beforeOther'
                                              : 'unmatched';
                                  const at = threadIndex.get(tx.id)?.at ?? -1;
                                  return (
                                    <TableRow
                                      key={tx.id}
                                      {...thread.mark('transactions', at)}
                                    >
                                      <TableCell>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          {...thread.way('transactions', at)}
                                          onClick={() =>
                                            thread.show('transactions', at)
                                          }
                                        >
                                          {threadWords.way}
                                          <span className="sr-only">
                                            {' · '}
                                            {t.app.sideShort[tx.side]} ·{' '}
                                            {tx.row}
                                          </span>
                                        </Button>
                                      </TableCell>
                                      <TableCell>
                                        {t.app.sideShort[tx.side]} · {tx.row}
                                      </TableCell>
                                      <TableCell className="mono">
                                        {tx.date}
                                      </TableCell>
                                      <TableCell>
                                        <bdi>
                                          {tx.reference ||
                                            t.app.results.noReference}
                                        </bdi>
                                        <div className="muted">
                                          {tx.description.slice(0, 55)}
                                        </div>
                                      </TableCell>
                                      <TableCell className="mono">
                                        {money(
                                          activeCase.supplierMembers.length
                                            ? activeCase.supplierTotal
                                            : activeCase.ledgerTotal,
                                          scope.decimals,
                                        )}
                                        <div className="muted">
                                          {activeCase.supplierMembers.length}:
                                          {activeCase.ledgerMembers.length}
                                          {t.app.results.caseMembers}
                                        </div>
                                        {!!activeCase.variance &&
                                          !!activeCase.supplierMembers.length &&
                                          !!activeCase.ledgerMembers.length && (
                                            <div data-case-difference>
                                              {
                                                t.transactionReview.difference
                                                  .amount
                                              }{' '}
                                              <bdi>
                                                {money(
                                                  Math.abs(activeCase.variance),
                                                  scope.decimals,
                                                )}
                                              </bdi>
                                              {activeCase.classification ===
                                                'AMOUNT_VARIANCE' && (
                                                <bdi data-difference-percent>
                                                  {' '}
                                                  (
                                                  {differencePercent(
                                                    activeCase.supplierTotal,
                                                    activeCase.ledgerTotal,
                                                  )}
                                                  )
                                                </bdi>
                                              )}
                                              {activeCase.returns && (
                                                <div data-after-returns>
                                                  {t.app.results.afterReturns(
                                                    money(
                                                      Math.abs(
                                                        activeCase.returns
                                                          .supplierTotal -
                                                          activeCase.returns
                                                            .ledgerTotal,
                                                      ),
                                                      scope.decimals,
                                                    ),
                                                    differencePercent(
                                                      activeCase.returns
                                                        .supplierTotal,
                                                      activeCase.returns
                                                        .ledgerTotal,
                                                    ),
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          )}
                                      </TableCell>
                                      <TableCell>
                                        <StatusBadge
                                          tone={supplierCaseTone[status]}
                                          status={status}
                                        >
                                          {t.app.results.status[status]}
                                        </StatusBadge>
                                      </TableCell>
                                      <TableCell>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          id={`${caseRow}-${listShown.from + i}`}
                                          disabled={!!busy}
                                          onClick={() => setSelected(tx.id)}
                                        >
                                          {t.app.results.caseDetails}
                                        </Button>
                                        {auditEvents.some(
                                          (e) =>
                                            e.action === 'review' &&
                                            e.ids.includes(tx.id),
                                        ) && (
                                          <small>
                                            {t.app.results.reviewedStillOpen}
                                          </small>
                                        )}
                                        {status !== 'acceptedDifference' &&
                                          leftOpenRows.has(tx.id) && (
                                            <small>
                                              {t.app.results.leftOpen}
                                            </small>
                                          )}
                                        {objected.has(tx.id) && (
                                          <small data-objected>
                                            {t.app.results.objected}
                                          </small>
                                        )}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                            </TableBody>
                          </table>
                        </RecordFrame>
                        {!rows.length && (
                          <div className="empty">{t.app.results.empty}</div>
                        )}
                        <div className="surface-footer">
                          <span>{t.app.results.cases(rows.length)}</span>
                          <RecordPager
                            label={listName}
                            length={rows.length}
                            page={page}
                            onPage={setPage}
                            size={30}
                          />
                        </div>
                      </section>
                      {threadOpen && threadCase && (
                        <EvidenceDrawer
                          report={
                            <QciDiagnosticReport
                              workspace="supplier"
                              variant="result"
                              placement="row"
                              phase="review"
                              resultStatus={
                                sameSource.length ? 'source-error' : 'ready'
                              }
                              exampleState={demo ? 'example' : 'real'}
                            />
                          }
                          id={thread.id}
                          headingRef={thread.heading}
                          heading={`${threadWords.heading} · ${t.app.sideShort[threadOpen.side]} · ${threadOpen.row}`}
                          back={threadWords.back}
                          onBack={() => {
                            const shown = rows.findIndex(
                              (tx) => tx.id === threadOpen.id,
                            );
                            if (shown >= 0) setPage(pageOfRow(shown, 30));
                            thread.back();
                          }}
                          amount={
                            <span className="tarasuf-figures">
                              <span className="tarasuf-figure">
                                {t.app.results.columns[3]}{' '}
                                <bdi className="mono" data-thread-amount>
                                  {money(
                                    threadCase.supplierMembers.length
                                      ? threadCase.supplierTotal
                                      : threadCase.ledgerTotal,
                                    scope.decimals,
                                  )}
                                </bdi>
                              </span>
                            </span>
                          }
                        >
                          <ThreadSources
                            thread={supplierThread(
                              result,
                              files,
                              threadOpen.id,
                            )}
                            role={(s) =>
                              t.app.sideShort[s.role as 'supplier' | 'ledger']
                            }
                          />
                        </EvidenceDrawer>
                      )}
                      {selected && (
                        <TransactionReview
                          key={selected}
                          result={result}
                          id={selected}
                          busy={!!busy}
                          reviewed={auditEvents.some(
                            (e) =>
                              e.action === 'review' && e.ids.includes(selected),
                          )}
                          leftOpen={leftOpenRows.has(selected)}
                          objected={objected.has(selected)}
                          report={
                            selectedCase && (
                              <QciDiagnosticReport
                                workspace="supplier"
                                variant="result"
                                placement="row"
                                phase="review"
                                resultStatus={
                                  sameSource.length ? 'source-error' : 'ready'
                                }
                                exampleState={demo ? 'example' : 'real'}
                                resultKind={resultKind(selectedCase)}
                              />
                            )
                          }
                          onObject={(ids, note) => {
                            setAuditEvents((events) => [
                              ...events,
                              {
                                time: new Date().toISOString(),
                                action: 'object',
                                ids,
                                note,
                              },
                            ]);
                            setReview((r) => ({ ...r, checked: false }));
                          }}
                          onWithdrawObjection={(note) => {
                            setAuditEvents((events) => [
                              ...events,
                              {
                                time: new Date().toISOString(),
                                action: 'withdraw-objection',
                                ids: objectedWith(events, selected),
                                note,
                              },
                            ]);
                            setReview((r) => ({ ...r, checked: false }));
                          }}
                          onClose={() => {
                            returnToCase(selected, rows);
                            setSelected('');
                          }}
                          onLeave={(ids, note) => {
                            setAuditEvents((events) => [
                              ...events,
                              {
                                time: new Date().toISOString(),
                                action: 'leave-open',
                                ids,
                                note,
                              },
                            ]);
                            setReview((r) => ({ ...r, checked: false }));
                            returnToCase(selected, rows);
                            setSelected('');
                          }}
                          onLink={(d) => {
                            decidedCase.current = selected;
                            void reconcile([...decisions, d], rejected, {
                              action: d.accepted ? 'accept-difference' : 'link',
                              ids: [d.supplierId, d.ledgerId],
                              note: d.note,
                            });
                          }}
                          onUnlink={(a, b, note) => {
                            const match = result.matches.find(
                              (m) => m.supplierId === a && m.ledgerId === b,
                            );
                            if (match?.reviewedAggregate) {
                              setSelected('');
                              setMainOverlapOpen(true);
                              return;
                            }
                            const ids = match
                              ? [
                                  ...(match.supplierIds ?? [a]),
                                  ...(match.ledgerIds ?? [b]),
                                ]
                              : [a, b];
                            decidedCase.current = selected;
                            // Withdrawing an acceptance only opens the pair
                            // again; it does not say the two rows differ.
                            void reconcile(
                              decisions.filter((d) => d.supplierId !== a),
                              match?.accepted
                                ? rejected
                                : [...rejected, `${a}|${b}`],
                              {
                                action: match?.accepted
                                  ? 'withdraw-difference'
                                  : 'unlink',
                                ids,
                                note,
                              },
                            );
                          }}
                          onGroupReview={() => {
                            setSelected('');
                            setMainOverlapOpen(true);
                          }}
                          onReview={(id, note) => {
                            setAuditEvents((events) => [
                              ...events,
                              {
                                time: new Date().toISOString(),
                                action: 'review',
                                ids: [id],
                                note,
                              },
                            ]);
                            setReview((r) => ({ ...r, checked: false }));
                            setNotice(
                              uiText((m) => m.app.notices.reviewRecorded),
                            );
                          }}
                        />
                      )}
                      <div
                        className="actions"
                        style={{ justifyContent: 'flex-end', marginTop: 20 }}
                      >
                        <Button disabled={!!busy} onClick={() => setStep(3)}>
                          {t.app.results.prepareWorkpaper}
                          <ForwardArrow size={16} />
                        </Button>
                      </div>
                    </>
                  )}
                  {step === 3 && (
                    <div className="stack">
                      {result.scope.coverageConfirmed || result.bridge ? (
                        <section className="surface pad stack">
                          <div
                            className="section-heading"
                            style={{ padding: 0 }}
                          >
                            <h2>{t.app.finish.balancesHeading}</h2>
                            <FileCheck2 size={23} />
                          </div>
                          <div className="balance-lines">
                            <div>
                              <span>{t.app.finish.supplierBalance}</span>
                              <bdi>
                                {result.supplier.closing === null
                                  ? t.app.finish.notAvailable
                                  : money(
                                      result.supplier.closing,
                                      scope.decimals,
                                    )}
                              </bdi>
                            </div>
                            <div>
                              <span>{t.app.finish.ledgerBalance}</span>
                              <bdi>
                                {result.ledger.closing === null
                                  ? t.app.finish.notAvailable
                                  : money(
                                      result.ledger.closing,
                                      scope.decimals,
                                    )}
                              </bdi>
                            </div>
                            <div>
                              <span>{t.app.finish.balanceCheck}</span>
                              <span>
                                {result.bridge
                                  ? result.balanceComparable
                                    ? t.app.finish.consistentConfirmed
                                    : t.app.finish.consistentUnconfirmed
                                  : t.app.finish.notProven}
                              </span>
                            </div>
                            {result.bridge && (
                              <>
                                <hr className="divider" />
                                <div>
                                  <span>{t.app.finish.openingAdjustment}</span>
                                  <bdi>
                                    {money(
                                      result.bridge.openingAdjustment,
                                      scope.decimals,
                                    )}
                                  </bdi>
                                </div>
                                <div>
                                  <span>{t.app.finish.itemAdjustment}</span>
                                  <bdi>
                                    {money(
                                      result.bridge.itemAdjustment,
                                      scope.decimals,
                                    )}
                                  </bdi>
                                </div>
                                <div>
                                  <span>{t.app.finish.adjusted}</span>
                                  <bdi>
                                    {money(
                                      result.bridge.adjusted,
                                      scope.decimals,
                                    )}
                                  </bdi>
                                </div>
                                <div>
                                  <span>{t.app.finish.residual}</span>
                                  <bdi>
                                    {money(
                                      result.bridge.residual,
                                      scope.decimals,
                                    )}
                                  </bdi>
                                </div>
                              </>
                            )}
                          </div>
                          <div className="notice">
                            {t.app.finish.bridgeLead}{' '}
                            {result.supplierOnly.length +
                              result.ledgerOnly.length}{' '}
                            {t.app.finish.bridgeTrail}
                          </div>
                        </section>
                      ) : (
                        <p className="hint">{t.app.finish.noBalances}</p>
                      )}
                      <section className="surface pad stack">
                        <h2>{t.app.finish.notesHeading}</h2>
                        <Field label={t.app.finish.reviewerField}>
                          <Input
                            aria-label={t.app.finish.reviewerLabel}
                            value={review.name}
                            onChange={(e) =>
                              setReview((r) => ({
                                ...r,
                                name: e.target.value,
                                checked: false,
                              }))
                            }
                          />
                        </Field>
                        <Field label={t.app.finish.notesField}>
                          <Textarea
                            aria-label={t.app.finish.notesLabel}
                            value={review.notes}
                            maxLength={3000}
                            onChange={(e) =>
                              setReview((r) => ({
                                ...r,
                                notes: e.target.value,
                                checked: false,
                              }))
                            }
                          />
                        </Field>
                        <Tick
                          checked={review.checked}
                          onChange={(v) => {
                            if (v && !review.name.trim()) {
                              setError(
                                uiText((m) => m.app.errors.reviewerRequired),
                              );
                              return;
                            }
                            setReview((r) => ({ ...r, checked: v }));
                          }}
                        >
                          {t.app.finish.attestation}
                        </Tick>
                        <p className="muted">{t.app.finish.contents}</p>
                        <div className="actions">
                          <Button
                            onClick={() => void download()}
                            disabled={!!busy}
                          >
                            <Download size={17} />
                            {reading.partial
                              ? t.app.finish.downloadPartial
                              : review.checked
                                ? t.app.finish.download
                                : t.app.finish.downloadDraft}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => void paper.print()}
                            disabled={!!busy || overlapExport}
                            aria-describedby={
                              overlapExport ? 'supplier-print-held' : undefined
                            }
                          >
                            {sheetPrintCopy[dir === 'rtl' ? 'ar' : 'en'].print}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => setStep(2)}
                            disabled={!!busy}
                          >
                            {t.app.finish.backToReview}
                          </Button>
                        </div>
                        {overlapExport && (
                          <p className="muted" id="supplier-print-held">
                            {
                              sheetPrintCopy[dir === 'rtl' ? 'ar' : 'en']
                                .heldOverlap
                            }
                          </p>
                        )}
                      </section>
                    </div>
                  )}
                  <ResultOutputs anchor={resultParts.anchor('outputs')}>
                    <SessionSave
                      label={t.app.results.saveSession}
                      disabled={!!busy}
                      onSave={(password) => void storeSession(password)}
                    />
                    <span className="muted">
                      {t.app.results.sessionWarning}
                    </span>
                  </ResultOutputs>
                  <AccountingAssistant
                    result={result}
                    selectedId={selected || undefined}
                  />
                </>
              )}
              {/* Drawn only while the page prints, wherever the step. */}
              <SheetPrint sheet={paper.sheet} />
              {!showLanding && (
                <footer className="footnote">{t.app.shell.footnote}</footer>
              )}
            </div>
          </div>
          <LandingDetails />
        </div>
        <footer className="site-footer">
          <a
            className="brand footer-brand"
            href="#top"
            aria-label={t.brand.name}
          >
            <BrandMark />
            <BrandWordmark />
          </a>
          <bdi>{APP_VERSION}</bdi>
          <a className="footer-privacy-link" href="#privacy-details">
            {t.app.shell.footerPrivacy}
          </a>
        </footer>
      </div>
    </ReconciliationNavigationProvider>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}
function SourceConfiguration({
  file,
  mapping,
  proposalScopeKey,
  side,
  onChange,
  validation,
  onNotice,
  onError,
  onPdfApply,
  onPdfDraftChange,
  formats,
  formatChoices,
  onFormatChange,
  balanceMode,
  directionConfirmed,
  decimals,
}: {
  file: SourceFile;
  mapping: Mapping;
  proposalScopeKey: string;
  side: number;
  onChange: (p: Partial<Mapping>) => void;
  validation?: SourceResult;
  onNotice: (message: UiText) => void;
  onError: (message: UiText) => void;
  onPdfApply: (cuts: number[]) => void;
  onPdfDraftChange: (pending: boolean) => void;
  formats?: FormatSuggestions;
  formatChoices: FormatChoices;
  onFormatChange: (field: 'dateFormat' | 'numberFormat', value: string) => void;
  balanceMode: boolean;
  directionConfirmed: boolean;
  decimals: number;
}) {
  const { t, say, lang } = useI18n();
  const c = t.app.source;
  const sheet = file.sheets[mapping.sheet];
  const header = sheet ? headerLabels(sheet, mapping.header) : [];
  const columns: [string, string][] = [
    ['-1', c.unset],
    ...header.map(
      (h, i) =>
        [String(i), `${i + 1} · ${h || c.untitled}`] as [string, string],
    ),
  ];
  const [open, setOpen] = useState(false);
  const [excludeRow, setExcludeRow] = useState('');
  const [excludeReason, setExcludeReason] = useState('');
  const initialSelection = useMemo(
    () => selectImportMapping(file, side === 0 ? 'supplier' : 'ledger'),
    [file, side],
  );
  const readSheet = useCallback(
    (index: number, header?: number) =>
      readSheetMapping(file, side === 0 ? 'supplier' : 'ledger', index, header),
    [file, side],
  );
  const [template, setTemplate] = useState(() => getTemplate(side));
  useEffect(() => {
    const cleared = () => setTemplate(null);
    window.addEventListener(TEMPLATES_CLEARED, cleared);
    return () => window.removeEventListener(TEMPLATES_CLEARED, cleared);
  }, []);
  const known = useMemo(
    () => (file.visual ? null : recognisedTemplate(file, template)),
    [file, template],
  );
  // Columns the accountant set, not the ones this file gives by itself.
  const ownColumns = useMemo(
    () =>
      !file.visual &&
      !!sheet &&
      !sameColumns(
        mapping,
        initialSelection.mapping.sheet === mapping.sheet
          ? initialSelection.mapping
          : readSheet(mapping.sheet),
      ),
    [file, sheet, mapping, initialSelection, readSheet],
  );
  function keepTemplate() {
    try {
      const kept = templateOf(file, mapping);
      localStorage.setItem(`mizan.mapping.${side}.v1`, JSON.stringify(kept));
      setTemplate(kept);
      onNotice(uiText((m) => m.app.notices.templateSaved));
    } catch {
      onError(uiText((m) => m.app.errors.templateSave));
    }
  }
  function applyTemplate(patch: Partial<Mapping>) {
    onChange(patch);
    onNotice(uiText((m) => m.app.notices.templateRestored));
  }
  const largeSheets = file.sheets.filter(
    (s) => s.unread && (sheet || s.unread.hidden),
  );
  const largeSheetsNote = largeSheets.length > 0 && (
    <output style={{ display: 'block' }} className="hint warn">
      {c.largeSheets(largeSheets.map((s) => s.name).join(' · '))}
    </output>
  );
  // The first line under the saved heading, so a changed meaning is seen.
  const knownLine =
    known &&
    file.sheets[known.sheet!].rows
      .slice(known.header! + 1)
      .find((row) => row[known.date!]?.trim());
  const knownReport = known && !(sheet && sameColumns(known, mapping)) && (
    <div className="panel stack" data-known-report>
      <p className="hint">{c.knownReport}</p>
      <p className="summary-line">
        {(
          [
            ['date', c.date],
            ['reference', c.reference],
            ...(known.mode === 'split'
              ? [
                  ['debit', c.debit],
                  ['credit', c.credit],
                ]
              : [['amount', c.amount]]),
          ] as [keyof Mapping, string][]
        )
          .filter(([key]) => (known[key] as number) >= 0)
          .map(([key, label], i) => (
            <span key={key}>
              {i > 0 && ' · '}
              {label}{' '}
              <strong>
                {headerLabels(file.sheets[known.sheet!], known.header!)[
                  known[key] as number
                ] || c.column((known[key] as number) + 1)}
              </strong>
              {knownLine?.[known[key] as number]?.trim() && (
                <> ({knownLine[known[key] as number].trim().slice(0, 40)})</>
              )}
            </span>
          ))}
      </p>
      <div className="actions">
        <Button
          variant="outline"
          size="sm"
          onClick={() => applyTemplate(known)}
        >
          {c.useKnownReport}
        </Button>
      </div>
    </div>
  );
  const importIssues = useMemo(
    () => getMappedImportIssues(file, mapping),
    [file, mapping],
  );
  // An ambiguity stays on screen after it is resolved, showing the recorded
  // choice, so the reading the comparison used is never hidden.
  const ambiguous = (['dateFormat', 'numberFormat'] as const).filter(
    (field) => formats?.[field].status === 'ambiguous',
  );
  // Show just the missing essentials; detailed configuration remains optional.
  const missingColumns =
    mapping.date < 0 ||
    (mapping.mode === 'signed'
      ? mapping.amount < 0
      : mapping.debit < 0 || mapping.credit < 0);

  function col(
    key:
      | 'date'
      | 'reference'
      | 'description'
      | 'amount'
      | 'debit'
      | 'credit'
      | 'currencyColumn',
    label: string,
  ) {
    return (
      <Choice
        label={label}
        value={String(mapping[key])}
        options={columns}
        onChange={(v) => onChange({ [key]: Number(v) })}
      />
    );
  }
  if (file.visual) {
    return (
      <section className="surface pad stack visual-accounting-bound">
        <h2>{t.app.sides[side]}</h2>
        <p className="summary-line">
          <bdi>{file.name}</bdi>
        </p>
        <strong>{t.visualAccounting.loaded}</strong>
        <p className="hint">{t.visualAccounting.locked}</p>
        <p className="hint">{t.visualAccounting.limits}</p>
        {importIssues.length > 0 && (
          <output style={{ display: 'block' }} className="hint warn">
            <strong>{c.readingNotes(importIssues.length)}</strong>
            {importIssues.slice(0, 5).map((issue, index) => (
              <p key={index}>
                {c.issueAt(issue.row, issue.column)}
                {issue.messages
                  .map((message) => say(engineText(message)))
                  .join(t.common.listSeparator)}
              </p>
            ))}
          </output>
        )}
        <details>
          <summary>{t.visualAccounting.details}</summary>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {header.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.rows.slice(1).map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>
                        <bdi>{cell}</bdi>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    );
  }
  if (!sheet) {
    return (
      <section className="surface pad stack">
        <div className="summary-head">
          <div>
            <h2>{t.app.sides[side]}</h2>
            <p className="summary-line">
              <bdi>{file.name}</bdi>
            </p>
          </div>
        </div>
        <output style={{ display: 'block' }} className="hint warn">
          {say(engineText(initialSelection.notice))}
        </output>
        {largeSheetsNote}
        {knownReport}
        <Choice
          label={c.sheetField}
          value="-1"
          options={[
            ['-1', c.sheetChoose],
            ...sheetChoices(file.sheets, hiddenSheetLabel[lang]),
          ]}
          onChange={(v) => {
            if (Number(v) >= 0) onChange(readSheet(Number(v)));
          }}
        />
      </section>
    );
  }
  const debitCredit = usesDebitCredit(file, mapping);
  // "التاريخ date" reads well; "التاريخ التاريخ" does not. When a column's own
  // heading already is the label, name it once.
  const columnName = (index: number) =>
    index >= 0 ? header[index] || c.column(index + 1) : c.unset;
  const named = (label: string, index: number) => {
    const name = columnName(index);
    return name.trim() === label ? (
      <strong>{label}</strong>
    ) : (
      <>
        {label} <strong>{name}</strong>
      </>
    );
  };
  return (
    <section className="surface pad stack">
      <div className="summary-head">
        <div>
          <h2>{t.app.sides[side]}</h2>
          <p className="summary-line">
            <bdi>{file.name}</bdi>
            {file.sheets.length > 1 && (
              <>
                {' · '}
                <bdi>{sheet.name}</bdi>
              </>
            )}
            {' · '}
            {named(c.date, mapping.date)}
            {' · '}
            {mapping.mode === 'signed' ? (
              <>{named(c.amount, mapping.amount)}</>
            ) : (
              <>
                {named(c.debit, mapping.debit)} /{' '}
                {named(c.credit, mapping.credit)}
              </>
            )}
            {mapping.reference >= 0 && (
              <>
                {' · '}
                {named(c.reference, mapping.reference)}
              </>
            )}
          </p>
          {(!debitCredit || directionConfirmed) && (
            <p className="hint">
              {c.sentence(
                !debitCredit
                  ? mapping.multiplier === 1
                    ? c.positiveIncreases
                    : c.negativeIncreases
                  : mapping.multiplier === 1
                    ? c.debitIncreases
                    : c.creditIncreases,
              )}{' '}
              <button
                type="button"
                className="inline-link"
                onClick={() =>
                  onChange({ multiplier: (mapping.multiplier * -1) as 1 | -1 })
                }
              >
                {c.flipDirection}
              </button>
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={c.edit(side)}
        >
          <Pencil size={14} />
          {t.app.scope.editShort}
        </Button>
      </div>
      {debitCredit && !mapping.directionEvidence && (
        <Choice
          label={c.directionField}
          value={directionConfirmed ? String(mapping.multiplier) : ''}
          options={[
            ['', c.directionChoose],
            ['1', c.directionDebit],
            ['-1', c.directionCredit],
          ]}
          onChange={(value) => {
            if (value) onChange({ multiplier: Number(value) as 1 | -1 });
          }}
        />
      )}
      {largeSheetsNote}
      {!open && knownReport}
      <Suspense>
        <WitnessOffer
          file={file}
          mapping={mapping}
          decimals={decimals}
          formatInDoubt={
            ambiguous.includes('numberFormat') && !formatChoices.numberFormat
          }
          onChange={onChange}
          onFormat={(value) => onFormatChange('numberFormat', value)}
        />
      </Suspense>
      <DocumentCodes file={file} mapping={mapping} onChange={onChange} />
      <ConfirmedReadings
        file={file}
        mapping={mapping}
        decimals={decimals}
        onChange={onChange}
      />
      {mapping.reference < 0 && <p className="hint">{c.noReferenceColumn}</p>}
      {(missingColumns || mapping.reference < 0) && (
        <ImportAssistant
          key={JSON.stringify([
            proposalScopeKey,
            file.sha256,
            file.name,
            file.pdf,
            mapping,
          ])}
          file={file}
          mapping={mapping}
          onApply={onChange}
        />
      )}
      {initialSelection.kind === 'workpaper' && (
        <output style={{ display: 'block' }} className="hint">
          {say(engineText(initialSelection.notice))}
        </output>
      )}
      {file.pdf && (
        <PdfReview
          file={file}
          header={mapping.header}
          reviewed={mapping.pdfReviewed === true}
          onReviewedChange={(v) => onChange({ pdfReviewed: v })}
          onApply={onPdfApply}
          onDraftChange={onPdfDraftChange}
        />
      )}
      {ambiguous.map((field) => (
        <div className="panel stack" key={field}>
          <p className={formatChoices[field] ? 'hint' : 'hint warn'}>
            {formatChoices[field] ? c.chosenFormat : ''}
            {say(engineText(formats![field].reason))}
          </p>
          <Choice
            label={
              field === 'dateFormat'
                ? c.dateFormatIn(side)
                : c.numberFormatIn(side)
            }
            value={formatChoices[field] ? mapping[field] : ''}
            onChange={(value) => onFormatChange(field, value)}
            options={[
              ['', c.interpretationChoose],
              ...formats![field].candidates.map(
                (value) =>
                  [
                    value,
                    field === 'dateFormat'
                      ? t.app.dateFormats[value as Mapping['dateFormat']]
                      : numberLabels[value as Mapping['numberFormat']],
                  ] as [string, string],
              ),
            ]}
          />
        </div>
      ))}
      {(['dateFormat', 'numberFormat'] as const)
        .filter((field) => formats?.[field].status === 'invalid')
        .map((field) => (
          <output
            style={{ display: 'block' }}
            className="hint warn"
            key={field}
          >
            {say(engineText(formats![field].reason))}
          </output>
        ))}
      {!!validation?.errors.length && (
        <div className="panel stack">
          <output style={{ display: 'block' }} className="hint warn">
            {t.app.readingIssues.partial}
          </output>
          <ReadingIssueList
            entries={[
              {
                source: validation,
                file,
                side: side === 0 ? 'supplier' : 'ledger',
              },
            ]}
          />
        </div>
      )}
      {missingColumns && !open && (
        <div className="panel stack">
          <p className="hint warn">{c.missingColumns}</p>
          <div className="form-grid">
            {mapping.date < 0 && col('date', c.dateColumn)}
            {mapping.mode === 'signed' ? (
              mapping.amount < 0 && col('amount', c.amountColumn)
            ) : (
              <>
                {mapping.debit < 0 && col('debit', c.debitColumn)}
                {mapping.credit < 0 && col('credit', c.creditColumn)}
              </>
            )}
          </div>
        </div>
      )}
      {open && (
        <div className="panel stack">
          {mapping.directionEvidence && (
            <p className="hint">
              {say(engineText(mapping.directionEvidence.reason))}
            </p>
          )}
          {missingColumns && <p className="hint warn">{c.missingHint}</p>}
          <div className="form-grid">
            {file.sheets.length > 1 && (
              <Choice
                label={c.sheet}
                value={String(mapping.sheet)}
                options={sheetChoices(file.sheets, hiddenSheetLabel[lang])}
                onChange={(v) => onChange(readSheet(Number(v)))}
              />
            )}
            <Field label={c.headerRow}>
              <Input
                type="number"
                min={1}
                max={sheet.rows.length}
                aria-label={c.headerRowLabel(side)}
                value={mapping.header + 1}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && n >= 1 && n <= sheet.rows.length)
                    onChange(readSheet(mapping.sheet, n - 1));
                }}
              />
            </Field>
            <Choice
              label={c.amountMode}
              value={mapping.mode}
              options={[
                ['signed', c.signed],
                ['split', c.split],
              ]}
              onChange={(v) => onChange({ mode: v as Mapping['mode'] })}
            />
            {col('date', c.dateColumn)}
            {col('reference', c.referenceColumn)}
            {mapping.mode === 'signed' ? (
              col('amount', c.amountColumn)
            ) : (
              <>
                {col('debit', c.debitColumn)}
                {col('credit', c.creditColumn)}
              </>
            )}
            {col('description', c.descriptionColumn)}
            {col('currencyColumn', c.currencyColumn)}
          </div>
          <details>
            <summary>{c.preview}</summary>
            <div className="preview">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{c.previewRow}</TableHead>
                    {header.map((h, i) => (
                      <TableHead key={i}>
                        {i + 1} · {h || c.untitled}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sheet.rows
                    .slice(mapping.header + 1, mapping.header + 7)
                    .map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{mapping.header + i + 2}</TableCell>
                        {r.map((v, j) => (
                          <TableCell key={j}>
                            <bdi>{v.slice(0, 80)}</bdi>
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </details>
          <details>
            <summary>{c.readingSettings}</summary>
            <div className="form-grid" style={{ marginTop: 12 }}>
              <Choice
                label={c.reportType}
                value={mapping.reportType}
                options={[
                  ['transactions', c.transactions],
                  ['open-items', c.openItems],
                ]}
                onChange={(v) =>
                  onChange({ reportType: v as Mapping['reportType'] })
                }
              />
              <Choice
                label={c.direction}
                value={String(mapping.multiplier)}
                options={
                  !debitCredit
                    ? [
                        ['1', c.positiveIncreases],
                        ['-1', c.negativeIncreases],
                      ]
                    : [
                        ['1', c.debitIncreases],
                        ['-1', c.creditIncreases],
                      ]
                }
                onChange={(v) => onChange({ multiplier: Number(v) as 1 | -1 })}
              />
              <Choice
                label={c.numberFormat}
                value={mapping.numberFormat}
                options={[
                  ['dot', c.decimalPoint],
                  ['comma', c.decimalComma],
                ]}
                onChange={(v) => onFormatChange('numberFormat', v)}
              />
              <Choice
                label={c.dateFormat}
                value={mapping.dateFormat}
                options={[
                  ['ymd', t.app.dateFormats.ymd],
                  ['dmy', t.app.dateFormats.dmy],
                  ['mdy', t.app.dateFormats.mdy],
                ]}
                onChange={(v) => onFormatChange('dateFormat', v)}
              />
            </div>
            <div className="actions" style={{ marginTop: 14 }}>
              <Button variant="ghost" size="sm" onClick={keepTemplate}>
                {c.saveTemplate}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const saved = getTemplate(side);
                  // One saved with its heading fits that heading alone.
                  const patch = saved?.heading
                    ? recognisedTemplate(file, saved)
                    : saved && templatePatch(saved);
                  if (
                    !patch ||
                    !file.sheets[patch.sheet!] ||
                    patch.header! >= file.sheets[patch.sheet!].rows.length
                  ) {
                    onError(uiText((m) => m.app.errors.noTemplate));
                    return;
                  }
                  applyTemplate(patch);
                }}
              >
                {c.restoreTemplate}
              </Button>
            </div>
          </details>
          <details open={importIssues.length > 0}>
            <summary>
              {c.exclude}
              {importIssues.length > 0
                ? c.readingNotes(importIssues.length)
                : ''}
            </summary>
            <div className="stack" style={{ marginTop: 12 }}>
              {importIssues.slice(0, 5).map((issue, index) => (
                <p
                  className="muted"
                  key={`${issue.row}:${issue.column ?? 0}:${index}`}
                >
                  {c.issueAt(issue.row, issue.column)}
                  {issue.messages
                    .map((message) => say(engineText(message)))
                    .join(t.common.listSeparator)}
                </p>
              ))}
              {validation && (
                <p className="muted">
                  {c.counts(
                    validation.transactions.length,
                    validation.excluded.length,
                    validation.errors.length,
                  )}
                </p>
              )}
              <div className="form-grid">
                <Field label={c.rowNumber}>
                  <Input
                    type="number"
                    min={mapping.header + 2}
                    max={sheet.rows.length}
                    aria-label={c.rowNumberLabel(side)}
                    value={excludeRow}
                    onChange={(e) => setExcludeRow(e.target.value)}
                  />
                </Field>
                <Field label={c.reason}>
                  <Input
                    aria-label={c.reasonLabel(side)}
                    value={excludeReason}
                    onChange={(e) => setExcludeReason(e.target.value)}
                    maxLength={200}
                  />
                </Field>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const n = Number(excludeRow);
                  if (
                    !Number.isInteger(n) ||
                    n <= mapping.header + 1 ||
                    n > sheet.rows.length ||
                    !excludeReason.trim()
                  ) {
                    onError(uiText((m) => m.app.errors.excludeInvalid));
                    return;
                  }
                  onChange({
                    excluded: {
                      ...mapping.excluded,
                      [String(n)]: excludeReason.trim(),
                    },
                  });
                  setExcludeRow('');
                  setExcludeReason('');
                }}
              >
                {c.excludeRow}
              </Button>
              {Object.entries(mapping.excluded).map(([row, reason]) => (
                <div className="actions" key={row}>
                  <span className="muted">
                    {c.row(Number(row))}
                    {reason}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const e = { ...mapping.excluded };
                      delete e[row];
                      onChange({ excluded: e });
                    }}
                  >
                    {c.reinclude}
                  </Button>
                </div>
              ))}
            </div>
          </details>
          {balanceMode && (
            <div className="stack">
              <strong>{c.balances}</strong>
              <div className="form-grid">
                {mapping.reportType === 'transactions' && (
                  <>
                    <Field label={c.periodStart}>
                      <Input
                        type="date"
                        aria-label={c.periodStartLabel(side)}
                        value={mapping.periodStart}
                        onChange={(e) =>
                          onChange({ periodStart: e.target.value })
                        }
                      />
                    </Field>
                    <Field label={c.opening}>
                      <Input
                        dir="ltr"
                        aria-label={c.openingLabel(side)}
                        value={mapping.opening}
                        onChange={(e) => onChange({ opening: e.target.value })}
                      />
                    </Field>
                  </>
                )}
                <Field label={c.closing}>
                  <Input
                    dir="ltr"
                    aria-label={c.closingLabel(side)}
                    value={mapping.closing}
                    onChange={(e) => onChange({ closing: e.target.value })}
                  />
                </Field>
              </div>
              <p className="hint">{c.manualBalances}</p>
            </div>
          )}
        </div>
      )}
      {/* Below the fields: an offer that appears must not move the next one. */}
      {open && knownReport}
      {ownColumns &&
        !missingColumns &&
        !(known && sameColumns(known, mapping)) && (
          <div className="panel stack" data-keep-report>
            <p className="hint">{c.keepReport}</p>
            <div className="actions">
              <Button variant="outline" size="sm" onClick={keepTemplate}>
                {c.keepReportAction}
              </Button>
            </div>
          </div>
        )}
    </section>
  );
}
