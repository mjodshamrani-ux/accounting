import { createHash } from 'node:crypto';
import { buildQciDiagnosticReport } from '../../../lib/qci/schema.ts';
import { syntheticReceipt, seed } from '../../ui/seed.mjs';

const DAY = 86_400_000;
const START = Date.UTC(2026, 11, 12, 15);

// One fixed story told to a store with a hand-moved clock. Random identifiers
// are replaced by their order of appearance, so two engines must agree on all.
export function scenario(open) {
  let time = START;
  const store = open(() => time, 40);
  const names = new Map();
  const log = [];
  const plain = value => JSON.parse(JSON.stringify(value), (key, item) => {
    if (key === 'fixCommit' && item) return 'commit';
    if (typeof item !== 'string' || !/^[\w-]{22}$/.test(item)) return item;
    if (!names.has(item)) names.set(item, 'id' + names.size);
    return names.get(item);
  });
  const step = (name, work) => {
    let value;
    try { value = plain(work() ?? null); } catch (error) { value = 'refused ' + (error.code ?? error.constructor.name); }
    log.push([name, value]);
    return value;
  };
  let serial = 0;
  const receipt = () => syntheticReceipt(time, 'v2.' + Math.floor(time / DAY) + '.' +
    createHash('sha256').update('scenario' + serial++).digest('hex').slice(0, 32));
  const report = buildQciDiagnosticReport({
    workspace: 'bank', phase: 'read', operation: 'read', subfamily: 'bank-sheet',
    category_code: 'file_read_issue', status: 'internal_fault', code: 'READ_FAILED',
    format: 'xlsx', example_state: 'real',
  });
  const send = (fields = {}, mine = receipt()) => {
    step('submit', () => store.submit({ ...report, ...fields }, mine.key, mine.verifier));
    return mine;
  };
  const issues = (filters = { days: 90 }) => store.list(filters);
  const change = (mutation, issue = issues()[0]) =>
    step('update ' + (mutation.status ?? mutation.action), () => store.update({ id: issue.id, revision: issue.revision, ...mutation }));
  // Equal issues are ordered by their random identifier. Order them by content.
  const blank = value => JSON.stringify(value).replace(/"[\w-]{22}"/g, '""').replace(/"[0-9a-f]{40}"/g, '""');
  const settled = list => list.toSorted((a, b) => (blank(a) < blank(b) ? -1 : 1));
  const look = () => step('dashboard', () => {
    const view = store.dashboard({ days: 90 });
    return { ...view, issues: settled(view.issues) };
  });
  const advance = (status, proof = {}) => ({ action: 'advance', status, ...proof });

  const first = send();
  step('replay', () => store.submit(report, first.key, first.verifier));
  step('other verifier', () => store.submit(report, first.key, '0'.repeat(64)));
  step('other content', () => store.submit({ ...report, format: 'csv' }, first.key, first.verifier));
  step('planted field', () => { const mine = receipt(); return store.submit({ ...report, amount: 5 }, mine.key, mine.verifier); });
  step('unsupported release', () => { const mine = receipt(); return store.submit({ ...report, app_version: '9.9.9' }, mine.key, mine.verifier); });
  const second = send();
  step('track', () => store.track(first.id, first.secret));
  step('swapped secret', () => store.track(first.id, second.secret));
  step('swapped delete', () => store.remove(first.id, second.secret));
  look();
  change(advance('reproduction'));
  change(advance('triage'));
  change({ action: 'classify', classification: 'reader', severity: 'P1', owner: 'founder' });
  step('stale', () => { const { id, revision } = issues()[0]; return store.update({ id, revision: revision - 1, ...advance('reproduction') }); });
  for (const next of [advance('reproduction'), advance('root_cause'), advance('fix', { fixCommit: 'a'.repeat(40) }),
    advance('reference_test', { testRef: 'T-14' }), advance('fix', { fixCommit: 'a'.repeat(40) }),
    advance('verification', { verificationRef: 'CI-21' }), advance('ready'),
    advance('monitoring', { fixedVersion: '9.9.9' }), advance('monitoring', { fixedVersion: report.app_version }),
    advance('closed')]) change(next);
  look();
  time += 3 * DAY;
  send();
  look();
  const wrong = send({ category_code: 'wrong_match', code: 'NONE', status: 'completed', operation: 'compare', phase: 'review' });
  time += DAY;
  send({ category_code: 'wrong_match', code: 'NONE', status: 'completed', operation: 'compare', phase: 'review' });
  look();
  const [a, b] = issues({ days: 90, scope: 'openP0' });
  change({ action: 'merge', targetId: b.id, targetRevision: b.revision }, a);
  const merged = issues({ days: 90, scope: 'openP0' })[0];
  change({ action: 'split', reportId: merged.reportIds[0] }, merged);
  look();
  step('delete', () => store.remove(wrong.id, wrong.secret));
  step('delete again', () => store.remove(wrong.id, wrong.secret));
  step('deleted receipt', () => store.submit(report, wrong.key, wrong.verifier));
  look();
  time += 26 * DAY;
  step('closed expired', () => store.track(first.id, first.secret));
  look();
  for (let i = 0; i < 42; i++) send({ category_code: 'other', code: 'NONE', status: 'completed' });
  step('budget', () => store.budget());
  step('page', () => settled(store.list({ days: 7, offset: 30 })));
  time += DAY;
  send();
  time -= 2 * DAY;
  step('clock moved back', () => store.budget());
  time += 91 * DAY;
  step('purge', () => store.purge());
  look();
  seed(store, () => time);
  look();
  return log;
}
