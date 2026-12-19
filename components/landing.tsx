import { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { DisplayHeading } from '@/components/brand';
import { DocumentScene } from '@/components/document-scene';
import { FeatureArt } from '@/components/feature-art';
import { useI18n } from '@/lib/i18n/context';
import { navigateToReconciliationDirectory } from '@/components/reconciliation-directory';
import type { ReconciliationDomain } from '@/lib/i18n/reconciliation-directory';
import '@/app/landing-details.css';

export function LandingIntro({
  primaryHeading = true,
  domain = 'supplier',
  typeTitles = {},
}: {
  primaryHeading?: boolean;
  /** The chosen type, whose roles the two papers wear (UX-7). */
  domain?: ReconciliationDomain;
  typeTitles?: Partial<Record<ReconciliationDomain, string>>;
}) {
  const { t } = useI18n();
  const l = t.landing;
  const Heading = primaryHeading ? 'h1' : 'h2';
  return (
    <div className="landing-intro" id="top">
      <div className="hero-inner">
        <div className="hero-copy">
          <Heading className="hero-title">
            <DisplayHeading id="heroLine1" />
            <DisplayHeading id="heroLine2" />
          </Heading>
          <div className="hero-actions">
            <a
              href="#reconciliation-types"
              className="primary-link"
              onClick={navigateToReconciliationDirectory}
            >
              {l.start}
            </a>
            <a href="#how-it-works" className="quiet-link">
              {t.app.shell.navHow}
            </a>
          </div>
        </div>
        <DocumentScene domain={domain} titles={typeTitles} />
      </div>
    </div>
  );
}

export function LandingDetails() {
  const { t } = useI18n();
  const { process, benefits, limits } = t.landing;
  const guide = useRef<HTMLDetailsElement>(null);
  const privacy = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function revealDestination() {
      const { hash } = window.location;
      const panel =
        hash === '#how-it-works'
          ? guide.current
          : hash === '#privacy' || hash === '#privacy-details'
            ? privacy.current
            : null;
      if (!panel) return false;
      panel.open = true;
      panel.querySelector('summary')?.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
      return true;
    }

    // The same link must still work after the reader closes its disclosure.
    // Browsers skip hashchange when the fragment has not changed.
    function revisit(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return;
      const link = event.target.closest('a[href^="#"]');
      if (
        link instanceof HTMLAnchorElement &&
        link.href === window.location.href &&
        revealDestination()
      )
        event.preventDefault();
    }

    revealDestination();
    window.addEventListener('hashchange', revealDestination);
    document.addEventListener('click', revisit);
    return () => {
      window.removeEventListener('hashchange', revealDestination);
      document.removeEventListener('click', revisit);
    };
  }, []);

  return (
    <div className="tarasuf-benefits-wrap tarasuf-landing-details">
      <details id="how-it-works" ref={guide} className="guide-panel">
        <summary className="tarasuf-benefits-heading">
          <h2 id="process-title" className="tarasuf-section-kicker">
            <DisplayHeading id="process" />
          </h2>
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <div className="guide-illustrated">
          <ol className="tarasuf-process-track">
            {process.steps.map(({ number, text }) => (
              <li key={number}>{text}</li>
            ))}
          </ol>
          <FeatureArt kind="workflow" />
        </div>
        {(['evidence', 'assistant'] as const).map((kind) => (
          <details
            key={kind}
            className={`guide-answer tarasuf-benefit-${kind}`}
          >
            <summary>
              {benefits[kind].title}
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <div className="guide-illustrated">
              <p>{benefits[kind].text}</p>
              <FeatureArt kind={kind} />
            </div>
          </details>
        ))}
      </details>
      <section id="privacy" aria-labelledby="privacy-formal-title">
        <details id="privacy-details" ref={privacy} className="guide-panel">
          <summary className="tarasuf-privacy-formal-heading">
            <h2 id="privacy-formal-title">
              <DisplayHeading id="privacy" />
            </h2>
            <ChevronDown size={20} aria-hidden="true" />
          </summary>
          <div className="guide-illustrated">
            <p>{benefits.local.text}</p>
            <FeatureArt kind="privacy" />
          </div>
          {/* Keep open answers in place when the reader switches languages. */}
          {limits.items.map(({ question, answer }, index) => (
            <details className="guide-answer" key={index}>
              <summary>
                {question}
                <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </details>
      </section>
    </div>
  );
}
