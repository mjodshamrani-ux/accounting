import { useEffect, useId, useRef, type MouseEvent } from 'react';
import {
  ArrowLeftRight,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  CreditCard,
  GitCompareArrows,
  Landmark,
  NotebookTabs,
  Package,
  Info,
  Split,
  Truck,
  UsersRound,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import {
  reconciliationDirectoryCopy,
  type ReconciliationDomain,
} from '@/lib/i18n/reconciliation-directory';
import './reconciliation-directory.css';

let directoryAlignmentFrame: number | undefined;
let directoryAlignmentGeneration = 0;

export function navigateToReconciliationDirectory(
  event: MouseEvent<HTMLAnchorElement>,
) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.currentTarget.hasAttribute('download') ||
    (event.currentTarget.target &&
      event.currentTarget.target.toLowerCase() !== '_self')
  )
    return;
  const target = document.getElementById('reconciliation-types');
  if (!target) return;
  event.preventDefault();
  const generation = ++directoryAlignmentGeneration;
  if (directoryAlignmentFrame !== undefined)
    window.cancelAnimationFrame(directoryAlignmentFrame);
  const oldURL = window.location.href;
  const changed = window.location.hash !== '#reconciliation-types';
  if (changed)
    window.history.pushState(window.history.state, '', '#reconciliation-types');
  // Native fragment focus can override an ongoing smooth scroll on this tall
  // section. Align once after focus, cancelling the previous motion.
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start', behavior: 'instant' });
  if (changed)
    window.dispatchEvent(
      new HashChangeEvent('hashchange', {
        oldURL,
        newURL: window.location.href,
      }),
    );
  // Link-focus motion can reach the compositor after the synchronous alignment.
  // Give it two frames, then align once if this activation still owns focus.
  directoryAlignmentFrame = window.requestAnimationFrame(() => {
    if (generation !== directoryAlignmentGeneration) return;
    directoryAlignmentFrame = window.requestAnimationFrame(() => {
      if (generation !== directoryAlignmentGeneration) return;
      directoryAlignmentFrame = undefined;
      if (
        target.isConnected &&
        window.location.hash === '#reconciliation-types' &&
        document.activeElement === target
      )
        target.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  });
}

const groups = [
  {
    id: 'relationships',
    domains: ['supplier', 'ar', 'intercompany'],
  },
  {
    id: 'money',
    domains: ['bank', 'clearing', 'allocation', 'gateway'],
  },
  { id: 'books', domains: ['gl-tb', 'tb-financial'] },
  {
    id: 'operations',
    domains: ['stock', 'assets', 'payroll'],
  },
] as const;
const icons = {
  supplier: Truck,
  ar: UsersRound,
  intercompany: Building2,
  bank: Landmark,
  clearing: ArrowLeftRight,
  allocation: Split,
  gateway: CreditCard,
  'gl-tb': NotebookTabs,
  'tb-financial': GitCompareArrows,
  stock: Package,
  assets: Building2,
  payroll: BriefcaseBusiness,
};

export function ReconciliationDirectory({
  entries,
  disabled,
  waitingFor = 'tools',
  onSelect,
  activeDomain = 'supplier',
}: {
  entries: { id: ReconciliationDomain; title: string }[];
  disabled: boolean;
  /** Why it is closed: the tools are being prepared, or work is running. */
  waitingFor?: 'tools' | 'work';
  onSelect: (domain: ReconciliationDomain) => void;
  activeDomain?: ReconciliationDomain;
  compact?: boolean;
}) {
  const { lang, dir } = useI18n();
  const copy = reconciliationDirectoryCopy[lang];
  const waiting = waitingFor === 'work' ? copy.waitingWork : copy.waitingTools;
  const uid = useId();
  const current = entries.find((entry) => entry.id === activeDomain);
  const Icon = icons[activeDomain];
  const scope = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(event: Event) {
      if (scope.current?.open && !scope.current.contains(event.target as Node))
        scope.current.open = false;
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, []);
  return (
    <section
      id="reconciliation-types"
      className="reconciliation-directory is-compact"
      tabIndex={-1}
      aria-label={copy.title}
      data-domain-navigation
      dir={dir}
    >
      <div className="directory-select-control">
        <select
          id={`${uid}-select`}
          data-reconciliation-type-select
          aria-label={copy.title}
          aria-describedby={`${uid}-description`}
          value={activeDomain}
          disabled={disabled}
          onChange={(event) => {
            const selected = entries.find(
              (entry) => entry.id === event.target.value,
            );
            if (selected && selected.id !== activeDomain && !disabled)
              onSelect(selected.id);
          }}
        >
          {groups.map(({ id, domains }) => (
            <optgroup key={id} label={copy.groups[id][0]}>
              {domains.map((domain) => {
                const entry = entries.find(
                  (candidate) => candidate.id === domain,
                );
                return entry ? (
                  <option
                    key={domain}
                    value={domain}
                    data-domain-entry={domain}
                  >
                    {entry.title}
                  </option>
                ) : null;
              })}
            </optgroup>
          ))}
        </select>

        {/* A native select cannot wrap its value. The visual label can, and
            pointer events still go directly to the native control. */}
        <div className="directory-value">
          <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
          {disabled ? (
            <output>
              <span id={`${uid}-description`}>{waiting}</span>
            </output>
          ) : (
            <span aria-hidden="true">{current?.title}</span>
          )}
          <ChevronDown size={18} aria-hidden="true" />
        </div>
      </div>
      <details
        className="directory-selected-scope"
        key={activeDomain}
        ref={scope}
      >
        <summary
          aria-label={copy.limits}
          title={copy.limits}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && scope.current?.open) {
              event.preventDefault();
              scope.current.open = false;
            }
          }}
        >
          <Info size={19} aria-hidden="true" />
        </summary>
        <div>
          <strong>{current?.title}</strong>
          <span id={disabled ? undefined : `${uid}-description`}>
            {copy[activeDomain][0]}
          </span>
          <p>{copy[activeDomain][1]}</p>
          <p className="reconciliation-directory-boundary">{copy.boundary}</p>
        </div>
      </details>
    </section>
  );
}
