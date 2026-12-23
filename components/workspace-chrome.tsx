import {
  Children,
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type ReactNode,
} from 'react';
import {
  ArrowLeft,
  FileSpreadsheet,
  GitCompareArrows,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { BrandMark, BrandWordmark } from './brand';
import { LanguageSwitcher } from './language-switcher';
import { UploadIllustration } from './source-upload';
import { Button } from './ui/button';
import { useI18n } from '@/lib/i18n/context';
import { acceptFormats } from '@/lib/i18n/type-stage';
import { prepareTableCopy } from '@/lib/i18n/prepare-table';
import { workspaceCopy } from '@/lib/i18n/workspace';
import {
  useReconciliationNavigation,
  useWorkspaceIdentity,
} from './reconciliation-navigation';
import './workspace-chrome.css';

export function WorkspaceHeader({
  onBack,
  backLabel,
  disabled = false,
  hasWork = false,
  children,
}: {
  onBack: () => void;
  backLabel: string;
  disabled?: boolean;
  hasWork?: boolean;
  children?: ReactNode;
}) {
  const navigation = useReconciliationNavigation();
  const domain = useWorkspaceIdentity();
  const reportActivity = navigation?.reportActivity;
  const work = useRef(hasWork);
  useEffect(() => {
    work.current = hasWork;
    if (domain) reportActivity?.(domain, { busy: disabled, hasWork });
  }, [domain, reportActivity, disabled, hasWork]);
  useEffect(
    () => () => {
      if (domain)
        reportActivity?.(domain, { busy: false, hasWork: work.current });
    },
    [domain, reportActivity],
  );
  return (
    <header
      className={`workspace-header${navigation ? ' workspace-header--embedded' : ''}`}
    >
      {!navigation && (
        <div className="brand workspace-header__brand">
          <BrandMark />
          <BrandWordmark />
        </div>
      )}
      <div className="workspace-header__actions">
        {!navigation && <LanguageSwitcher />}
        {!navigation && (
          <Button variant="outline" disabled={disabled} onClick={onBack}>
            <ArrowLeft className="workspace-back-icon" aria-hidden="true" />
            {backLabel}
          </Button>
        )}
        {children}
      </div>
    </header>
  );
}

/** Keep source order in the accounting input while grouping its rendered cards. */
export function WorkspaceSources({
  children,
  primaryIndices = [0, 1],
  primaryReady = false,
}: {
  children: ReactNode;
  primaryIndices?: number[];
  primaryReady?: boolean;
}) {
  const { lang } = useI18n();
  const copy = workspaceCopy[lang];
  const sources = Children.toArray(children);
  const primary = primaryIndices.filter((index) => index < sources.length);
  const supporting = sources.filter((_, index) => !primary.includes(index));
  const [open, setOpen] = useState(primaryReady);
  const previousReady = useRef(primaryReady);
  useEffect(() => {
    if (primaryReady && !previousReady.current) setOpen(true);
    previousReady.current = primaryReady;
  }, [primaryReady]);
  return (
    <div className="workspace-source-groups" data-workspace-sources>
      <div className="workspace-sources workspace-primary-sources">
        {primary.map((index) => sources[index])}
      </div>
      {supporting.length > 0 && (
        <details
          className="workspace-supporting-sources"
          data-workspace-supporting
          data-workspace-required-sources
          open={open}
          onToggle={(event) => setOpen(event.currentTarget.open)}
        >
          <summary>
            <span>{copy.supporting}</span>
            <span className="workspace-required-label">{copy.required}</span>
          </summary>
          <div className="workspace-supporting-content">
            <p>{copy.supportingHint}</p>
            <div className="workspace-sources">{supporting}</div>
          </div>
        </details>
      )}
    </div>
  );
}

export function WorkspaceAdvanced({
  children,
  summary,
  hook,
}: {
  children: ReactNode;
  summary?: ReactNode;
  /** Data hooks a check reads, on the disclosure itself. */
  hook?: Record<`data-${string}`, string>;
}) {
  const { lang } = useI18n();
  return (
    <details className="workspace-advanced" data-workspace-advanced {...hook}>
      <summary>{summary ?? workspaceCopy[lang].advanced}</summary>
      <div className="workspace-advanced__content">{children}</div>
    </details>
  );
}

/**
 * The ways to start that need none of the reader's own files: the
 * workspace's synthetic example and a session saved on this device (UX-5).
 * Shown under the intro, not folded into advanced options: returning to
 * saved work is not an advanced option. The controls inside are the
 * workspace's own, the native file input among them.
 */
export function WorkspaceStart({
  children,
  examples = true,
}: {
  children: ReactNode;
  /** Whether an example is offered in the row now; the note that examples
   * use fictional data is shown with them, not with a saved session alone. */
  examples?: boolean;
}) {
  const { lang } = useI18n();
  const note = useId();
  return (
    <fieldset className="workspace-start" data-workspace-start>
      <legend className="sr-only">{workspaceCopy[lang].start}</legend>
      <ExampleNote.Provider value={examples ? note : undefined}>
        {children}
      </ExampleNote.Provider>
      {examples && (
        <p
          id={note}
          className="workspace-start__note"
          data-workspace-example-note
        >
          {workspaceCopy[lang].exampleNote}
        </p>
      )}
    </fieldset>
  );
}

/** The id of the start row's note on example data, for its examples only. */
const ExampleNote = createContext<string | undefined>(undefined);

/**
 * A workspace's example in its start row: the workspace's own button,
 * described by the row's note that examples use fictional data. The saved
 * session beside it is not described by that note.
 */
export function WorkspaceExampleButton(props: ComponentProps<typeof Button>) {
  const note = useContext(ExampleNote);
  const described =
    [props['aria-describedby'], note].filter(Boolean).join(' ') || undefined;
  return (
    <Button
      variant="outline"
      {...props}
      aria-describedby={described}
      data-workspace-example
    />
  );
}

/**
 * Which sources an example loaded, so its result can say that its data is
 * fictional. Only the example action marks sources; the mark holds while
 * the workspace's sources are those same files, each known by its
 * fingerprint, in the same places. A replaced, removed or added file, or a
 * restored session with other files, ends it; nothing is inferred from a
 * file's name or values, and nothing is saved with the session.
 */
export function useExampleSources(sources: readonly Fingerprinted[]) {
  const [marked, setMarked] = useState<string | null>(null);
  const current = sourcesKey(sources);
  return {
    active: marked !== null && current === marked,
    mark: (loaded: readonly Fingerprinted[]) => setMarked(sourcesKey(loaded)),
  };
}

/** A source as the example mark knows it: by its fingerprint only. */
type Fingerprinted = { sha256?: string } | null | undefined;

/** The sources in their places by fingerprint; none when any file has no
 * fingerprint or no file is there. */
function sourcesKey(sources: readonly Fingerprinted[]) {
  if (!sources.some(Boolean)) return null;
  const parts: string[] = [];
  for (const source of sources) {
    if (!source) {
      parts.push('');
      continue;
    }
    if (typeof source.sha256 !== 'string' || !source.sha256) return null;
    parts.push(source.sha256);
  }
  return parts.join('|');
}

/** Said under a result whose sources an example loaded (see above). */
export function WorkspaceExampleResult({ shown }: { shown: boolean }) {
  const { lang } = useI18n();
  if (!shown) return null;
  return (
    <p className="workspace-example-result" data-workspace-example-result>
      {workspaceCopy[lang].exampleResult}
    </p>
  );
}

/**
 * A review section's supporting detail: what the section reads and how it
 * checks, under its short introduction and in the workspace's secondary
 * text. It stays shown, not folded: some of it says when a check stops or
 * what is never linked, and a reader must not have to open anything to
 * learn that. The section's limitation follows it, shown as before.
 */
export function WorkspaceSupportingDetail({
  paragraphs,
}: {
  paragraphs: readonly string[];
}) {
  if (!paragraphs.length) return null;
  return (
    <div className="workspace-supporting-detail" data-section-detail>
      {paragraphs.map((text, index) => (
        <p key={index}>{text}</p>
      ))}
    </div>
  );
}

/**
 * A workspace's title and its intro of two lines at a phone's width (UX-5);
 * what else the reader may want first, `detail`, opens the scope details
 * with the workspace's own limits.
 */
export function WorkspaceIntro({
  title,
  intro,
  detail,
  children,
}: {
  title: string;
  intro: string;
  detail?: string;
  children?: ReactNode;
}) {
  const { lang, dir } = useI18n();
  return (
    <section className="workspace-intro">
      <div className="workspace-intro__heading">
        <span className="workspace-intro__emblem" aria-hidden="true">
          <GitCompareArrows strokeWidth={1.5} />
        </span>
        <h1 tabIndex={-1} lang={lang} dir={dir}>
          {title}
        </h1>
        <p>{intro}</p>
      </div>
      {(detail || children) && (
        <details className="workspace-intro__context">
          <summary>{workspaceCopy[lang].scopeDetails}</summary>
          <div className="workspace-intro__context-content">
            {detail && <p className="workspace-intro__detail">{detail}</p>}
            {children}
          </div>
        </details>
      )}
    </section>
  );
}

export function WorkspaceSourceHeading({ children }: { children: ReactNode }) {
  return (
    <span className="workspace-source-heading">
      <span>{children}</span>
    </span>
  );
}

// Loads on first use: most files arrive on the template. A failed load says
// so here and leaves the workspace and its files as they are.
const TablePreparer = lazy(() =>
  import('./table-preparer').catch(() => ({ default: PreparerUnavailable })),
);
function PreparerUnavailable() {
  const { t } = useI18n();
  return <p role="alert">{t.app.shell.workspaceLoadFailed}</p>;
}

export function WorkspaceFileInput({
  template,
  ...props
}: ComponentProps<'input'> & {
  'aria-label': string;
  /** The columns this slot reads. With them, a report in any other layout can
   * be prepared first and then enters through this same input's handler. */
  template?: readonly string[];
}) {
  const { lang } = useI18n();
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  // The type stage writes a role's formats with the same function (UX-7).
  const formats = props.accept ? acceptFormats(props.accept) : undefined;
  const input = (
    <span
      className="workspace-file-input"
      data-source-document-upload
      data-drag-active={dragging ? 'true' : 'false'}
      onDragEnter={(event) => {
        if (
          !Array.from(event.dataTransfer.types).includes('Files') ||
          event.currentTarget.querySelector('input')?.matches(':disabled')
        )
          return;
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDrop={() => {
        // Native file input performs selection; decoration never dispatches a
        // synthetic change or bypasses the workspace's existing file reader.
        dragDepth.current = 0;
        setDragging(false);
      }}
    >
      <span className="workspace-file-input__content" aria-hidden="true">
        <span className="source-card__art workspace-file-input__art">
          <UploadIllustration />
        </span>
        <span className="workspace-file-input__choose">
          <Upload size={16} />
          <span>{workspaceCopy[lang].chooseFile}</span>
        </span>
        <span className="workspace-file-input__formats" dir="ltr">
          {formats}
        </span>
      </span>
      <input {...props} type="file" />
    </span>
  );
  if (!template) return input;
  return (
    <>
      {input}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="workspace-file-prepare"
        disabled={props.disabled}
        data-prepare-table
        aria-label={`${prepareTableCopy[lang].open} · ${props['aria-label']}`}
        onClick={(event) => {
          // The slot's label surrounds both controls and would open its input.
          event.preventDefault();
          setPreparing(true);
        }}
      >
        {prepareTableCopy[lang].open}
      </Button>
      {preparing && (
        <Suspense fallback={null}>
          <TablePreparer
            headers={template}
            label={props['aria-label']}
            onClose={() => setPreparing(false)}
            onUse={(file) => {
              setPreparing(false);
              props.onChange?.({
                target: { files: [file], value: '' },
              } as unknown as ChangeEvent<HTMLInputElement>);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

export function WorkspaceGroupTitle({ kind }: { kind: 'sources' | 'scope' }) {
  const { lang } = useI18n();
  const Icon = kind === 'sources' ? FileSpreadsheet : SlidersHorizontal;
  const title = workspaceCopy[lang][kind];
  return (
    <h2 className="workspace-group-title">
      <span className="workspace-group-title__icon">
        <Icon aria-hidden="true" />
      </span>
      {title}
      <span className="workspace-group-title__rule" aria-hidden="true" />
    </h2>
  );
}
