import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/context';
import {
  qciCopyAndOpen,
  qciOpenReporting,
  qciReportCopy,
  qciResultKindNotice,
  qciResultKinds,
} from '@/lib/i18n/qci-report';
import {
  classifyQciVisibleResult,
  qciLifecycle,
  serializeQciDiagnosticReport,
  type QciEngineVersion,
  type QciErrorCode,
  type QciExampleState,
  type QciOperation,
  type QciPhase,
  type QciReportCategory,
  type QciResultKind,
  type QciStatus,
  type QciSubfamily,
  type QciWorkspace,
} from '@/lib/qci/index';
import './qci-diagnostic-report.css';

// Approval requires a reviewed source change. Never take a destination from
// report data, browser storage, URL parameters or runtime configuration.
const approvedReportOrigin: string | null = 'https://reports.tarasuf.app';

export type QciDiagnosticReportProps = {
  workspace: QciWorkspace;
  variant: 'error' | 'result';
  /** In the evidence drawer: the same report, opened from one row. No row data enters it. */
  placement?: 'row';
  operation?: QciOperation;
  phase?: QciPhase;
  subfamily?: QciSubfamily;
  status?: QciStatus;
  code?: QciErrorCode;
  engineVersion?: QciEngineVersion;
  resultStatus?: string;
  exampleState?: QciExampleState;
  /** The kind of the result objected to: one fixed word, nothing of its rows. */
  resultKind?: QciResultKind;
};

type SelectableReason =
  | 'wrong_match'
  | 'missed_match'
  | 'balance_issue'
  | 'file_read_issue'
  | 'column_mapping_issue'
  | 'save_export_issue'
  | 'slow_or_timeout'
  | 'other';

/** What a doubt about each kind of result is most often about. It is only the
 * first choice shown: the accountant picks the reason. */
const likelyReason: Record<QciResultKind, SelectableReason> = {
  engine_match: 'wrong_match',
  accountant_match: 'wrong_match',
  accepted_difference: 'balance_issue',
  amount_difference: 'balance_issue',
  needs_review: 'missed_match',
  no_counterpart: 'missed_match',
  rejected: 'missed_match',
};

type FeedbackState = 'idle' | 'copied' | 'downloaded' | 'copy_failed';

export function QciDiagnosticReport({
  workspace,
  variant,
  placement,
  operation,
  phase,
  subfamily,
  status,
  code,
  engineVersion,
  resultStatus,
  exampleState,
  resultKind,
}: QciDiagnosticReportProps) {
  const { lang } = useI18n();
  const copy = qciReportCopy[lang];
  const titleId = useId();
  const reasonGroupName = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>('idle');
  const firstReason: QciReportCategory =
    variant === 'error'
      ? 'error_report'
      : resultKind
        ? likelyReason[resultKind]
        : 'wrong_match';
  const [reason, setReason] = useState<QciReportCategory>(firstReason);
  const [, setStoreTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    const unsubscribe = qciLifecycle.subscribe(() =>
      setStoreTick((tick) => tick + 1),
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Inside the evidence drawer, Escape closes this panel before the drawer.
        if (placement) {
          event.preventDefault();
          event.stopPropagation();
        }
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, placement]);

  const built = (() => {
    if (!open) return null;
    try {
      const visible =
        variant === 'result' && resultStatus !== undefined
          ? classifyQciVisibleResult(resultStatus)
          : null;
      const report = qciLifecycle.buildReportForWorkspace({
        workspace,
        category_code: reason,
        result_kind: resultKind,
        reportContext: variant,
        operation,
        phase,
        subfamily: variant === 'result' ? (subfamily ?? 'default') : subfamily,
        status: visible ? visible.status : status,
        code: visible ? visible.code : code,
        engine_version: engineVersion,
        example_state: exampleState,
      });
      return {
        workspace: report.workspace,
        serialized: serializeQciDiagnosticReport(report),
      };
    } catch {
      return null;
    }
  })();
  const serialized = built?.serialized ?? '';
  const safeDownloadWorkspace = built?.workspace ?? 'app';

  const handleOpen = () => {
    setFeedback('idle');
    setReason(firstReason);
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleCopy = async () => {
    if (!serialized) return;
    try {
      if (
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        await navigator.clipboard.writeText(serialized);
        setFeedback('copied');
        if (approvedReportOrigin) {
          const target = new URL(approvedReportOrigin);
          if (
            target.protocol === 'https:' &&
            target.origin === approvedReportOrigin &&
            target.origin !== window.location.origin
          ) {
            window.open(target.origin, '_blank', 'noopener,noreferrer');
          }
        }
        return;
      }
      setFeedback('copy_failed');
    } catch {
      setFeedback('copy_failed');
    }
  };

  const handleDownload = () => {
    if (!serialized) return;
    try {
      const blob = new Blob([serialized], {
        type: 'application/json;charset=utf-8',
      });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        link.download = `tarasuf-diagnostic-${safeDownloadWorkspace}.json`;
        document.body.appendChild(link);
        link.click();
        setFeedback('downloaded');
      } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      // The preview remains usable when local downloads are unavailable.
      setFeedback('idle');
    }
  };

  const reasonOptions: ReadonlyArray<{
    id: SelectableReason;
    label: string;
  }> =
    variant === 'result'
      ? [
          { id: 'wrong_match', label: copy.wrongMatch },
          { id: 'missed_match', label: copy.missedMatch },
          { id: 'balance_issue', label: copy.balanceIssue },
          { id: 'file_read_issue', label: copy.reasonFileRead },
          { id: 'column_mapping_issue', label: copy.reasonColumnMapping },
          { id: 'save_export_issue', label: copy.reasonSaveExport },
          { id: 'slow_or_timeout', label: copy.reasonSlowOrTimeout },
          { id: 'other', label: copy.reasonOther },
        ]
      : [
          { id: 'file_read_issue', label: copy.reasonFileRead },
          { id: 'column_mapping_issue', label: copy.reasonColumnMapping },
          { id: 'save_export_issue', label: copy.reasonSaveExport },
          { id: 'slow_or_timeout', label: copy.reasonSlowOrTimeout },
          { id: 'other', label: copy.reasonOther },
        ];

  const feedbackText =
    feedback === 'copied'
      ? copy.copied
      : feedback === 'downloaded'
        ? copy.downloaded
        : feedback === 'copy_failed'
          ? copy.copyFailed
          : null;

  return (
    <div
      className="qci-report"
      data-qci-report={workspace}
      data-qci-variant={placement ?? variant}
    >
      <div className="qci-report__bar">
        {variant === 'result' && !placement && (
          <span className="qci-report__prompt">{copy.resultPrompt}</span>
        )}
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          size="sm"
          className="qci-report__trigger"
          data-qci-report-trigger
          aria-expanded={open}
          onClick={() => (open ? handleClose() : handleOpen())}
        >
          {variant === 'error' ? copy.errorReport : copy.reportAction}
        </Button>
      </div>
      {open && (
        <dialog
          open
          className="qci-report__dialog"
          aria-labelledby={titleId}
          data-qci-report-dialog
        >
          <div className="qci-report__header">
            <h4 className="qci-report__title" id={titleId}>
              {copy.dialogTitle}
            </h4>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-qci-close
              onClick={handleClose}
            >
              {copy.close}
            </Button>
          </div>
          <fieldset className="qci-report__reasons">
            <legend className="sr-only">{copy.dialogTitle}</legend>
            {reasonOptions.map((option) => (
              <label key={option.id} className="qci-report__reason">
                <input
                  type="radio"
                  name={reasonGroupName}
                  value={option.id}
                  checked={reason === option.id}
                  onChange={() => {
                    setReason(option.id);
                    setFeedback('idle');
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
          <p className="qci-report__preview-label">{copy.preview}</p>
          <p className="qci-report__privacy">{copy.privacyNotice}</p>
          {resultKind && (
            <p className="qci-report__privacy" data-qci-result-kind>
              {qciResultKindNotice[lang](qciResultKinds[lang][resultKind])}
            </p>
          )}
          <details className="qci-report__details">
            <summary>{copy.allDetails}</summary>
            <pre
              className="qci-report__json"
              dir="ltr"
              data-qci-report-json
            >
              {serialized}
            </pre>
          </details>
          <div className="qci-report__actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-qci-copy
              data-copied={feedback === 'copied' ? 'true' : 'false'}
              onClick={() => void handleCopy()}
            >
              {approvedReportOrigin ? qciCopyAndOpen[lang] : copy.copy}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-qci-download
              data-downloaded={feedback === 'downloaded' ? 'true' : 'false'}
              onClick={handleDownload}
            >
              {copy.download}
            </Button>
          </div>
          {feedbackText && (
            <output
              className="qci-report__status"
              aria-live="polite"
              data-qci-feedback={feedback}
            >
              {feedbackText}
            </output>
          )}
          {/* A browser may block the page that copying opens, so the way there
              stays on screen. It carries nothing but the address. */}
          {approvedReportOrigin && feedbackText && (
            <a
              className="qci-report__open"
              href={approvedReportOrigin}
              target="_blank"
              rel="noopener noreferrer"
              data-qci-open
            >
              {qciOpenReporting[lang]}
            </a>
          )}
        </dialog>
      )}
    </div>
  );
}
