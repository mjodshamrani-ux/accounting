import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { validateQciDiagnosticReport } from '../../lib/qci/schema.ts';
import { fields } from './schema.mjs';
import { group, list, outcomes, summary, token, update } from './issues.mjs';
import { isId, requireValue, retention } from './policy.mjs';

const DAY = 86400000;
const columns = [...fields, 'result_kind'];
const digest = (...parts) => createHash('sha256').update(parts.join('\0')).digest();

function maintain(db, day, now, restore) {
  const { latestDay } = db.prepare('SELECT latestDay FROM ledger.identity WHERE singleton=1').get();
  requireValue(day >= latestDay);
  db.prepare('DELETE FROM ledger.nonces WHERE expires<=?').run(now);
  if (!restore && latestDay === day) return;
  // Apply the authoritative ledger before serving *any* operation on a restored
  // snapshot. Deletes cascade to follow-up, moves and empty issues + their audit.
  db.prepare('DELETE FROM reports WHERE createdDay<=?').run(day - retention.report);
  db.prepare(`DELETE FROM reports WHERE erasure IN (
    SELECT erasure FROM ledger.erasures WHERE dueDay<=?
  )`).run(day);
  db.prepare('DELETE FROM admin_audit WHERE day<=?').run(day - retention.audit);
  db.prepare('DELETE FROM moves WHERE day<=?').run(day - retention.audit);
  // Once creation expiry would remove the row from *every* possible snapshot,
  // even a pre-closure one, the ledger no longer needs its random erasure key.
  db.prepare('DELETE FROM ledger.erasures WHERE forgetDay<=?').run(day);
  db.prepare('DELETE FROM ledger.budget WHERE day<?').run(day);
  db.prepare('UPDATE ledger.identity SET latestDay=? WHERE singleton=1').run(day);
}

// A retry is an acknowledgement only. A receipt verifier cannot be used as
// a tracking secret. Expired keys cannot recreate deleted reports after GC.
function submit(db, report, key, verifier, day, now, limit) {
  const result = validateQciDiagnosticReport(report);
  requireValue(result.ok && typeof key === 'string' && typeof verifier === 'string' &&
    /^[0-9a-f]{64}$/.test(verifier));
  const match = /^v2\.(0|[1-9]\d{0,7})\.[0-9a-f]{32}$/.exec(key);
  requireValue(match);
  const issued = Number(match[1]);
  requireValue(issued <= day && day <= issued + 1, 'conflict');
  const data = result.value;
  const id = digest('receipt-v2', key).subarray(0, 16).toString('base64url');
  const lookup = digest('lookup', id);
  const proof = Buffer.from(verifier, 'hex');
  const replay = db.prepare(`INSERT INTO ledger.nonces(digest,expires) VALUES(?,?)
                             ON CONFLICT(digest) DO NOTHING`).run(digest('request', key), now + DAY);
  if (!replay.changes) {
    const existing = db.prepare(`SELECT f.digest,r.* FROM followup_secrets f
      JOIN reports r ON f.ref=r.ref WHERE f.lookup=?`).get(lookup);
    requireValue(existing && timingSafeEqual(proof, existing.digest) &&
      columns.every(field => (data[field] ?? null) === existing[field]), 'conflict');
    return { created: false };
  }
  // A fresh admission must belong to today's UTC window. A committed one
  // can be acknowledged across midnight for 24h without extending retention.
  requireValue(issued === day, 'conflict');
  const charge = db.prepare(`INSERT INTO ledger.budget(day,used) VALUES(?,1)
                             ON CONFLICT(day) DO UPDATE SET used=used+1 WHERE used<?`).run(day, limit);
  requireValue(charge.changes === 1, 'limited');
  const issue = group(db, data, day);
  const ref = token();
  db.prepare(`INSERT INTO reports(ref,erasure,issue,createdDay,v,purpose,consent,${columns.join(',')})
              VALUES(?,?,?,?,1,'report','report-v1',${columns.map(() => '?').join(',')})`)
    .run(ref, randomBytes(32), issue, day, ...columns.map(field => data[field] ?? null));
  db.prepare('INSERT INTO followup_secrets(lookup,digest,ref) VALUES(?,?,?)')
    .run(lookup, proof, ref);
  return { created: true };
}

function authorize(db, id, secret) {
  if (!isId(id) || typeof secret !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(secret)) return null;
  const row = db.prepare(`SELECT f.digest,r.ref,i.status FROM followup_secrets f
    JOIN reports r ON f.ref=r.ref JOIN issues i ON i.id=r.issue WHERE f.lookup=?`).get(digest('lookup', id));
  const ok = timingSafeEqual(digest('followup', id, secret), row?.digest ?? Buffer.alloc(32));
  return ok && row ? row : null;
}

// Every rule lives here. An engine supplies prepared statements, one atomic
// synchronous transaction and a close operation, never its own policy.
export function storeOn(db, atomic, { now = Date.now, dailyLimit = 500 } = {}) {
  requireValue(typeof now === 'function' &&
    Number.isSafeInteger(dailyLimit) && dailyLimit > 0 && dailyLimit <= 1000);
  function execute(work, restore = false) {
    return atomic(db, () => {
      const instant = now();
      requireValue(Number.isSafeInteger(instant) && instant >= 0 && instant < 8640000000000000 - DAY);
      const day = Math.floor(instant / DAY);
      maintain(db, day, instant, restore);
      return work(day, instant);
    });
  }
  function budget(day) {
    const used = db.prepare('SELECT used FROM ledger.budget WHERE day=?').get(day)?.used ?? 0;
    const level = [100, 80, 50, 0].find(step => used * 100 >= dailyLimit * step);
    return { used, limit: dailyLimit, level };
  }
  const purge = () => execute(() => {}, true);
  try {
    purge();
  } catch (error) {
    db.close();
    throw error;
  }
  return Object.freeze({
    submit: (report, key, verifier) => execute((day, time) => submit(db, report, key, verifier, day, time, dailyLimit)),
    track: (id, secret) => execute(() => {
      const row = authorize(db, id, secret);
      return row ? { status: row.status } : null;
    }),
    remove: (id, secret) => execute(day => {
      const row = authorize(db, id, secret);
      if (!row) return false;
      db.prepare(`INSERT INTO ledger.erasures(erasure,dueDay,forgetDay)
        SELECT erasure,?,createdDay+? FROM reports WHERE ref=?
        ON CONFLICT(erasure) DO UPDATE SET dueDay=min(dueDay,excluded.dueDay)`)
        .run(day, retention.report, row.ref);
      db.prepare('DELETE FROM reports WHERE ref=?').run(row.ref);
      return true;
    }),
    list: (filters = {}) => execute(day => list(db, filters, day)),
    urgent: () => execute(() => Boolean(db.prepare(
      "SELECT 1 FROM issues WHERE severity='P0' AND status<>'closed' LIMIT 1",
    ).get())),
    update: command => execute(day => update(db, command, day)),
    budget: () => execute(budget),
    dashboard: (filters = {}) => execute(day => {
      const issues = list(db, filters, day);
      const totals = summary(db, day);
      return {
        issues, summary: totals, outcomes: outcomes(db), urgent: totals.openP0 > 0, budget: budget(day),
      };
    }),
    purge,
    close: () => db.close(),
  });
}
