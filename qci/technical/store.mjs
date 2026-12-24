import { createHash } from 'node:crypto';
import { validateQciAttemptEvent } from '../../lib/qci/schema.ts';
import { requireValue } from '../store/policy.mjs';
import { minCell, summarizeDay } from './metrics.mjs';
import { syntheticAttempts } from './seed.mjs';

const DAY = 86_400_000;
const retentionDays = 14;
const invariant = [
  'v', 'purpose', 'contract_version', 'workspace', 'app_version', 'engine_version',
  'operation', 'subfamily', 'example_state',
];

// One process, one synchronous owner. At most 14 daily bins of 1,000 starts,
// one terminal each. No report database, shared key, disk spill or raw nonce.
export function createTechnicalStore({ now = Date.now, seed = false, dailyLimit = 500 } = {}) {
  requireValue(typeof now === 'function' && typeof seed === 'boolean' &&
    Number.isSafeInteger(dailyLimit) && dailyLimit > 0 && dailyLimit <= 1000);
  const days = new Map();
  const byNonce = new Map();
  let closed = false;
  let last = -1;
  let today;
  const published = new Map();

  function maintain() {
    requireValue(!closed);
    const instant = now();
    requireValue(Number.isSafeInteger(instant) && instant >= 0 && instant >= last &&
      instant < 8_640_000_000_000_000);
    last = instant;
    const day = Math.floor(instant / DAY);
    if (today === day) return;
    today = day;
    for (const [date, bin] of days) {
      if (date <= day - retentionDays) {
        for (const key of bin.keys()) byNonce.delete(key);
        days.delete(date);
      }
    }
    for (const date of published.keys()) {
      if (date <= day - retentionDays) published.delete(date);
    }
    // Day-of-receipt partitions close only when every possible terminal
    // window has expired. Seal once, even if the previous partition ages out.
    for (const [date, bin] of days) {
      if (date <= day - 2 && !published.has(date)) {
        published.set(date, summarizeDay(date, bin.values(), published.get(date - 1)?.signals));
      }
    }
    days.set(day, new Map());
  }
  maintain();
  if (seed) {
    const { previous, current } = syntheticAttempts();
    const first = summarizeDay(today - 3, previous, null, true);
    published.set(today - 3, first);
    published.set(today - 2, summarizeDay(today - 2, current, first.signals, true));
  }

  function ingest(value) {
    const checked = validateQciAttemptEvent(value);
    requireValue(checked.ok);
    const { attempt_nonce, ...event } = checked.value;
    const key = createHash('sha256').update('technical-v1\0').update(attempt_nonce).digest('hex');
    maintain();
    const existing = byNonce.get(key);
    if (existing) {
      const prior = existing[event.kind];
      if (prior) {
        requireValue(Object.keys(event).every(field => prior[field] === event[field]), 'conflict');
        return { created: false };
      }
      // Only accepted starts can anchor a denominator. A terminal may refine
      // phase and coarse buckets but cannot move a start to another operation.
      requireValue(event.kind === 'terminal' && last < existing.until &&
        invariant.every(field => event[field] === existing.started[field]), 'conflict');
      existing.terminal = event;
      existing.until = null;
    } else {
      requireValue(event.kind === 'started', 'conflict');
      const bin = days.get(today);
      requireValue(bin.size < dailyLimit, 'limited');
      const entry = { started: event, terminal: null, until: last + DAY };
      bin.set(key, entry);
      byNonce.set(key, entry);
    }
    return { created: true };
  }

  function snapshot() {
    maintain();
    // Only detached aggregate views cross the founder boundary, never events,
    // nonces, timestamps or the internal set of repeated failure signatures.
    const cohorts = structuredClone([...published.values()].reverse().flatMap(view => view.cohorts));
    // Even a full-quota signal would reveal a hidden complement when
    // compared with the released counts. Share the configured cap only.
    return {
      v: 1, minCell, retentionDays, incompleteHours: 24,
      budget: { limit: dailyLimit }, cohorts,
    };
  }
  return Object.freeze({
    ingest, snapshot, purge: maintain,
    close() {
      closed = true;
      published.clear();
      days.clear();
      byNonce.clear();
    },
  });
}
