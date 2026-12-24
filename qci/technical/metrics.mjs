import { QCI_DURATION_BUCKETS } from '../../lib/qci/schema.ts';
import { atLeast } from '../store/policy.mjs';

// Release a disjoint partition of finalized UTC days. No query parameters, live
// denominators, rolling sums or overlapping subtotals from which to subtract.
export const minCell = 10;
const technical = new Set(['worker_fault', 'timeout', 'validation_failed', 'internal_fault']);
const dimensions = [
  'workspace', 'operation', 'subfamily', 'format', 'size_bucket', 'row_bucket', 'contract_version',
];
function increment(counts, key) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

// Avoid publishing the insertion order of observations, including nested
// outcome and bucket dictionaries. Keys consist only of closed tokens.
const lexical = (a, b) => a < b ? -1 : a === b ? 0 : 1;
function orderedEntries(map) {
  return [...map.keys()].sort(lexical).map(key => [key, map.get(key)]);
}

function latestFirst(a, b) {
  if (a.app_version === b.app_version) return a.engine_version.localeCompare(b.engine_version, 'en');
  return atLeast(a.app_version, b.app_version) ? -1 : 1;
}

function summarize({ app_version, engine_version, rows }) {
  const release = {
    app_version, engine_version, attempts: rows.length,
    statuses: null, durations: null, phases: null, failures: null,
    durationN: null, p50: null, p95: null, repeated: [],
  };
  const cells = new Map();
  const statuses = new Map();
  const durations = new Map();
  const phases = new Map();
  const failures = new Map();
  const signatures = new Set();
  for (const row of rows) {
    const { status, duration_bucket, phase, code } = row;
    const failure = technical.has(status);
    increment(cells, JSON.stringify([status, duration_bucket, phase, failure ? code : null]));
    increment(statuses, status);
    increment(durations, duration_bucket);
    increment(phases, phase);
    if (failure) {
      increment(failures, code);
      if (phase !== 'unknown' && code !== 'UNKNOWN') signatures.add(JSON.stringify([code, phase]));
    }
  }
  // If even a joint cell is small, omit all its margins, quantiles and
  // recurrence signals, rather than leaving an inferable complement.
  if ([...cells.values()].some(n => n < minCell)) return { release, signatures: new Set() };
  const durationN = rows.length - (durations.get('unknown') ?? 0);
  function percentile(p) {
    if (!durationN) return null;
    let rank = Math.ceil(p * durationN / 100);
    for (const bucket of QCI_DURATION_BUCKETS) {
      if (bucket === 'unknown') continue;
      rank -= durations.get(bucket) ?? 0;
      if (rank <= 0) return bucket;
    }
    return null;
  }
  return {
    release: {
      ...release, durationN, p50: percentile(50), p95: percentile(95),
      statuses: Object.fromEntries(orderedEntries(statuses)), durations: Object.fromEntries(orderedEntries(durations)),
      phases: Object.fromEntries(orderedEntries(phases)), failures: Object.fromEntries(orderedEntries(failures)),
    },
    signatures,
  };
}

export function summarizeDay(day, attempts, prior, synthetic = false) {
  const date = new Date(day * 86_400_000).toISOString().slice(0, 10);
  const groups = new Map();
  for (const { started, terminal } of attempts) {
    // Assign denominators on admission. Using terminal format/size/rows here
    // would silently move successful attempts out of an uncertain start group,
    // leaving missing or unsuccessful attempts in a misleading stratum.
    const row = terminal ?? { ...started, status: 'incomplete' };
    const source = synthetic ? 'synthetic' : started.example_state;
    const stratum = Object.fromEntries(dimensions.map(key => [key, started[key]]));
    const key = JSON.stringify([source, stratum]);
    if (!groups.has(key)) groups.set(key, { source, day: date, ...stratum, versions: new Map() });
    const { versions } = groups.get(key);
    const { app_version, engine_version } = started;
    const release = JSON.stringify([app_version, engine_version]);
    if (!versions.has(release)) versions.set(release, { app_version, engine_version, rows: [] });
    versions.get(release).rows.push(row);
  }

  const cohorts = [];
  const signals = new Set();
  for (const [key, { versions, ...cohort }] of orderedEntries(groups)) {
    const releases = [];
    const observed = new Map();
    const recurring = new Set();
    for (const version of versions.values()) {
      if (version.rows.length < minCell) continue;
      const { release, signatures } = summarize(version);
      releases.push(release);
      // Same known stratum, failure code and phase across distinct application
      // releases. This signal alone cannot establish a regression or a repair.
      if (Object.values(cohort).includes('unknown') || release.engine_version === 'unknown') continue;
      const repeated = new Set();
      for (const signature of signatures) {
        const [code] = JSON.parse(signature);
        const previousApp = observed.get(signature);
        if (previousApp && previousApp !== release.app_version) recurring.add(code);
        observed.set(signature, release.app_version);
        const signal = JSON.stringify([key, release.app_version, release.engine_version, signature]);
        signals.add(signal);
        if (prior?.has(signal)) repeated.add(code);
      }
      release.repeated = [...repeated].sort(lexical);
    }
    if (releases.length) {
      cohorts.push({ ...cohort, releases: releases.sort(latestFirst), recurring: [...recurring].sort(lexical) });
    }
  }
  return { cohorts, signals: new Set([...signals].sort(lexical)) };
}
