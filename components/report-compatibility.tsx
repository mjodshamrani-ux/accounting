import zohobooksMark from './report-marks/zoho-books.svg?inline';
import sapMark from './report-marks/sap.svg?inline';
import quickbooksMark from './report-marks/quickbooks.svg?inline';
import qoyodMark from './report-marks/qoyod.png?inline';
import oracleMark from './report-marks/oracle.svg?inline';
import odooMark from './report-marks/odoo.svg?inline';
import dynamicsMark from './report-marks/dynamics.svg?inline';
import daftraMark from './report-marks/daftra.svg?inline';
import { useEffect, useId, useRef, useState } from 'react';
import { Info, Pause, Play, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { reportCompatibilityCopy } from '@/lib/i18n/report-compatibility';
import './report-compatibility.css';

// Embedded images keep re-entering the landing page offline during file review.
// Only the report layouts exercised for #53. A vendor name here does not
// imply support for every product, export, or workspace from that vendor.
export function ReportCompatibility() {
  const { lang, dir } = useI18n();
  const copy = reportCompatibilityCopy[lang];
  const heading = useId();
  const details = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    const target = viewport.current;
    if (!target) return;
    let inView = typeof IntersectionObserver === 'undefined';
    const update = () => setVisible(inView && !document.hidden);
    const observer = inView
      ? undefined
      : new IntersectionObserver(([entry]) => {
          inView = entry.isIntersecting;
          update();
        });
    observer?.observe(target);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const reports = [
    {
      name: copy.odoo,
      product: 'Odoo 19',
      proof: 'journal',
      asset: odooMark,
      width: 120,
    },
    {
      name: copy.qoyod,
      product: copy.qoyod,
      proof: 'sheet',
      asset: qoyodMark,
      width: 122,
    },
    {
      name: copy.sap,
      product: 'SAP S/4HANA® Cloud',
      proof: 'explicit',
      asset: sapMark,
      width: 69,
    },
    {
      name: copy.daftra,
      product: copy.daftra,
      proof: 'split',
      asset: daftraMark,
      width: 102,
    },
    {
      name: copy.oracle,
      product: 'Oracle® Fusion Cloud Financials',
      proof: 'sequence',
      asset: oracleMark,
      width: 114,
    },
    {
      name: copy.zoho,
      product: 'Zoho Books',
      proof: 'balance',
      asset: zohobooksMark,
      width: 116,
    },
    {
      name: copy.microsoft,
      product: 'Microsoft Dynamics 365 Business Central',
      proof: 'source',
      asset: dynamicsMark,
      width: 34,
    },
    {
      name: copy.quickbooks,
      product: 'QuickBooks® Online',
      proof: 'number',
      asset: quickbooksMark,
      width: 158,
    },
  ] as const;
  const items = reports.map(({ name, proof, asset, width }) => (
    <li key={proof}>
      <picture>
        <img
          src={asset}
          alt={name}
          width={width}
          height={64}
          decoding="async"
        />
      </picture>
      {proof === 'source' && (
        <bdi aria-hidden="true" dir={dir}>
          {copy.dynamics}
        </bdi>
      )}
    </li>
  ));
  const MotionIcon = paused ? Play : Pause;
  const motionLabel = paused ? copy.resume : copy.pause;
  return (
    <section
      className="report-compatibility"
      dir={dir}
      aria-labelledby={heading}
    >
      <div className="report-compatibility__heading">
        <h2 id={heading}>{copy.title}</h2>
        <button
          type="button"
          className="report-compatibility__info"
          title={copy.info}
          aria-label={copy.info}
          aria-haspopup="dialog"
          onClick={() => {
            dialog.current?.showModal();
            dialog.current?.scrollTo(0, 0);
            setReading(true);
          }}
        >
          <Info size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="report-compatibility__row">
        <div ref={viewport} className="report-compatibility__viewport">
          <div
            className="report-compatibility__track"
            data-running={visible && !paused && !reading}
          >
            <ul>{items}</ul>
            <ul aria-hidden="true">{items}</ul>
          </div>
        </div>
        <button
          type="button"
          className="report-compatibility__pause"
          aria-label={motionLabel}
          title={motionLabel}
          onClick={() => setPaused((value) => !value)}
        >
          <MotionIcon size={15} aria-hidden="true" fill="currentColor" />
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={details}
        onClose={() => setReading(false)}
      >
        <div className="report-compatibility__heading">
          <h2 id={details}>{copy.info}</h2>
          <button
            type="button"
            aria-label={copy.close}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p>{copy.scope}</p>
        <h3>{copy.supplier}</h3>
        {reports.map(({ product, proof }) => (
          <div key={proof}>
            {proof === 'sheet' && <h3>{copy.clearing}</h3>}
            <p>
              <bdi>{product}</bdi> — {copy[proof]}
            </p>
          </div>
        ))}
        <p>{copy.notice}</p>
        <small>{copy.rights}</small>
      </dialog>
    </section>
  );
}
