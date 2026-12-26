// Only server-owned labels. A participant cannot set priority, confidence or repair state.
export const nextSteps = Object.freeze({
  new: ['triage'],
  triage: ['clarification', 'reproduction'],
  clarification: ['triage'],
  reproduction: ['root_cause', 'triage'],
  root_cause: ['reference_test', 'triage'],
  reference_test: ['fix', 'triage'],
  fix: ['verification', 'triage'],
  verification: ['ready', 'triage'],
  ready: ['monitoring', 'triage'],
  monitoring: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['triage'],
});
export const classes = ['unknown', 'scope', 'reader', 'engine', 'harness', 'ux', 'privacy', 'unsupported', 'duplicate'];
export const priorities = ['P0', 'P1', 'P2', 'P3'];
export const owners = ['founder', 'unassigned'];
// All retention deadlines are UTC day boundaries, never rolling activity windows.
export const retention = Object.freeze({ report: 90, afterClosure: 30, audit: 90 });

// A report nobody has answered in this many days is shown as overdue.
export const answerWithin = 3;

export class StoreError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export function requireValue(ok, code = 'invalid') {
  if (!ok) throw new StoreError(code);
}

const identifier = /^[A-Za-z0-9_-]{22}$/;
export const isId = value => typeof value === 'string' && identifier.test(value);
const release = /^(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})\.(?:0|[1-9]\d{0,5})$/;
export function atLeast(version, minimum) {
  requireValue(release.test(version) && release.test(minimum));
  const a = version.split('.').map(Number);
  const b = minimum.split('.').map(Number);
  return (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0;
}

// A high-risk allegation jumps the queue, but never becomes a verified finding by volume.
export function risk(report) {
  if (['wrong_match', 'balance_issue'].includes(report.category_code) ||
      ['REQUEST_BINDING_INVALID', 'RESPONSE_VALIDATION_FAILED', 'LOCAL_INVARIANT_FAILED'].includes(report.code)) {
    return ['P0', 'financial'];
  }
  if (report.category_code === 'missed_match') return ['P1', 'financial'];
  if (['worker_fault', 'internal_fault', 'timeout'].includes(report.status)) return ['P2', 'availability'];
  return [report.category_code === 'other' ? 'P3' : 'P2', 'usability'];
}

export function canGroup(report) {
  return !['NONE', 'UNKNOWN', 'REQUEST_CANCELLED'].includes(report.code) &&
    ![report.phase, report.operation, report.subfamily, report.status].includes('unknown') &&
    report.category_code !== 'other';
}

// Strict records avoid inherited fields, getters, and command smuggling in the local API.
export function record(value) {
  requireValue(value && typeof value === 'object' &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)));
  const result = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    requireValue(typeof key === 'string' && descriptor?.enumerable &&
      Object.hasOwn(descriptor, 'value') && ['number', 'string'].includes(typeof descriptor.value));
    result[key] = descriptor.value;
  }
  return result;
}

const proof = {
  reference_test: ['testRef', /^T-[1-9]\d{0,5}$/],
  fix: ['fixCommit', /^[a-f0-9]{40}$/],
  verification: ['verificationRef', /^CI-[1-9]\d{0,14}$/],
  monitoring: ['fixedVersion', release],
};
export function command(value) {
  const input = record(value);
  const { id, revision, action, status } = input;
  const exact = (...fields) => {
    const all = ['id', 'revision', 'action', ...fields];
    requireValue(Object.keys(input).length === all.length && all.every(key => Object.hasOwn(input, key)));
  };
  const validRevision = rev => Number.isSafeInteger(rev) && rev >= 1;
  requireValue(isId(id) && validRevision(revision));
  switch (action) {
    case 'classify':
      exact('classification', 'severity', 'owner');
      requireValue(classes.includes(input.classification) && priorities.includes(input.severity) && owners.includes(input.owner));
      break;
    case 'advance': {
      requireValue(typeof status === 'string' && Object.hasOwn(nextSteps, status));
      const [field, test] = Object.hasOwn(proof, status) ? proof[status] : [];
      exact('status', ...(field ? [field] : []));
      if (field) requireValue(typeof input[field] === 'string' && test.test(input[field]));
      break;
    }
    case 'merge':
      exact('targetId', 'targetRevision');
      requireValue(isId(input.targetId) && input.targetId !== id && validRevision(input.targetRevision));
      break;
    case 'split':
      exact('reportId');
      requireValue(isId(input.reportId));
      break;
    default:
      throw new StoreError('invalid');
  }
  return input;
}
