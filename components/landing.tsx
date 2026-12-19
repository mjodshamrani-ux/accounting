import { useEffect, useRef, type RefObject } from 'react';
import { ChevronDown } from 'lucide-react';
import { DisplayHeading } from '@/components/brand';
import { DocumentScene } from '@/components/document-scene';
import { FeatureArt } from '@/components/feature-art';
import { useI18n } from '@/lib/i18n/context';
import { navigateToReconciliationDirectory } from '@/components/reconciliation-directory';
import type { ReconciliationDomain } from '@/lib/i18n/reconciliation-directory';
import '@/app/landing-details.css';

/** Sections stay readable when motion or intersection observation is unavailable. */
function useLandingReveal(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const container = root.current;
    if (!container || !('IntersectionObserver' in window)) return;
    const motionPreference = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    );
    const elements = Array.from(container.querySelectorAll('[data-reveal]'));
    let observer: IntersectionObserver | undefined;

    const revealAll = () => {
      observer?.disconnect();
      elements.forEach((element) => element.classList.add('is-revealed'));
    };
    const start = () => {
      if (motionPreference.matches) {
        revealAll();
        return;
      }
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-revealed');
              observer?.unobserve(entry.target);
            }
          });
        },
        { threshold: 0, rootMargin: '0px 0px -24px 0px' },
      );
      elements.forEach((element) => {
        // Visible content never flashes away while the observer initializes.
        const bounds = element.getBoundingClientRect();
        if (bounds.top < window.innerHeight && bounds.bottom > 0) {
          element.classList.add('is-revealed');
        } else if (!element.classList.contains('is-revealed')) {
          element.classList.add('tarasuf-reveal-pending');
          observer?.observe(element);
        }
      });
    };
    start();
    const onMotionChange = () => {
      if (motionPreference.matches) revealAll();
    };
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Element) {
        let target: Element | null = event.target;
        while (target && container.contains(target)) {
          if (target.matches('[data-reveal]'))
            target.classList.add('is-revealed');
          target = target.parentElement;
        }
      }
    };
    const onHashChange = () => {
      let anchor: Element | null = null;
      try {
        anchor = document.getElementById(
          decodeURIComponent(window.location.hash.slice(1)),
        );
      } catch {
        return;
      }
      if (!anchor || !container.contains(anchor)) return;
      let target: Element | null = anchor;
      while (target && container.contains(target)) {
        if (target.matches('[data-reveal]'))
          target.classList.add('is-revealed');
        target = target.parentElement;
      }
      anchor
        .querySelectorAll('[data-reveal]')
        .forEach((element) => element.classList.add('is-revealed'));
    };
    onHashChange();
    motionPreference.addEventListener('change', onMotionChange);
    container.addEventListener('focusin', onFocus);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      observer?.disconnect();
      // Leave unobserved content readable without marking it as already seen.
      // StrictMode can then observe offscreen elements on its next setup.
      elements.forEach((element) =>
        element.classList.remove('tarasuf-reveal-pending'),
      );
      motionPreference.removeEventListener('change', onMotionChange);
      container.removeEventListener('focusin', onFocus);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [root]);
}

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

function LandingBenefits() {
  const { t } = useI18n();
  const b = t.landing.benefits;
  const root = useRef<HTMLDivElement>(null);
  useLandingReveal(root);
  const features = [
    ['local', 'privacy'],
    ['evidence', 'evidence'],
    ['flow', 'workflow'],
    ['assistant', 'assistant'],
  ] as const;
  return (
    <div ref={root}>
      <section className="tarasuf-benefits" aria-labelledby="benefits-title">
        <h2 id="benefits-title" data-reveal>
          {b.title}
        </h2>
        <div className="tarasuf-benefits-strip">
          {features.map(([key, art]) => (
            <article
              className={`tarasuf-benefit tarasuf-benefit-${key}`}
              key={key}
              data-reveal
            >
              <h3>{b[key].label}</h3>
              <div className="tarasuf-feature-stage">
                <FeatureArt kind={art} />
              </div>
            </article>
          ))}
        </div>
      </section>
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
      <LandingBenefits />
      <details id="how-it-works" ref={guide} className="guide-panel">
        <summary className="tarasuf-benefits-heading">
          <h2 id="process-title" className="tarasuf-section-kicker">
            <DisplayHeading id="process" />
          </h2>
          <ChevronDown size={20} aria-hidden="true" />
        </summary>
        <ol className="tarasuf-process-track">
          {process.steps.map(({ number, text }) => (
            <li key={number}>{text}</li>
          ))}
        </ol>
        {(['evidence', 'assistant'] as const).map((kind) => (
          <details
            key={kind}
            className={`guide-answer tarasuf-benefit-${kind}`}
          >
            <summary>
              {benefits[kind].title}
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <p>{benefits[kind].text}</p>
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
          <p>{benefits.local.text}</p>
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
