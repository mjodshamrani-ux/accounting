import { randomBytes } from 'node:crypto';
import {
  QCI_REPORT_RELEASES_V1, supportsQciReportRelease, QCI_EXAMPLE_STATES, QCI_FORMATS, QCI_PHASES, QCI_SUBFAMILIES, QCI_WORKSPACES,
} from '../../lib/qci/schema.ts';
import { answerWithin, atLeast, canGroup, command, nextSteps, record, requireValue, retention, risk } from './policy.mjs';

export const token = (size = 16) => randomBytes(size).toString('base64url');
const auditColumns = 'status,owner,classification,severity,confidence,impact,testRef,fixCommit,verificationRef,fixedVersion';
function audit(db, issue, day, action) {
  db.prepare(`INSERT INTO admin_audit(issue,source,day,action,${auditColumns})
              SELECT id,id,?,?,${auditColumns} FROM issues WHERE id=?`).run(day, action, issue);
}
function create(db, report, manual = 0) {
  const id = token();
  const [severity, impact] = risk(report);
  db.prepare(`INSERT INTO issues(id,manual,status,classification,severity,impact,owner,confidence)
              VALUES(?,?,'new','unknown',?,?,'unassigned','reported')`).run(id, manual, severity, impact);
  return id;
}

function reopen(db, id, day, action) {
  // Keep the last release visible until triage. The new cycle must supply its own proofs.
  db.prepare(`UPDATE issues SET status='reopened', recurrences=recurrences+1, revision=revision+1,
              confidence='reported',severity=min(severity,'P1') WHERE id=?`).run(id);
  audit(db, id, day, action);
}

export function group(db, report, day) {
  if (!canGroup(report)) return create(db, report);
  // No user-derived fingerprint or cross-purpose join. A manual split or merge
  // removes the affected groups from automatic attribution.
  const matches = db.prepare(`SELECT DISTINCT i.id,i.status,i.fixedVersion FROM reports r
    JOIN issues i ON r.issue=i.id WHERE i.manual=0 AND
    r.workspace=? AND r.subfamily=? AND r.phase=? AND r.code=? AND r.category_code=?
    AND r.operation=? AND r.status=? AND r.contract_version=? AND r.example_state=?
    AND r.result_kind IS ? LIMIT 2`)
    .all(report.workspace, report.subfamily, report.phase, report.code, report.category_code,
      report.operation, report.status, report.contract_version, report.example_state,
      report.result_kind ?? null);
  if (matches.length !== 1) return create(db, report);
  const issue = matches[0];
  if (['monitoring', 'closed'].includes(issue.status)) {
    if (!atLeast(report.app_version, issue.fixedVersion)) return create(db, report, 1);
    reopen(db, issue.id, day, 'recurrence');
  } else {
    db.prepare(`UPDATE issues SET revision=revision+1,
      severity=CASE WHEN impact='availability' AND owner='unassigned' THEN min(severity,'P1') ELSE severity END
      WHERE id=?`).run(issue.id);
  }
  return issue.id;
}

function current(db, id, revision) {
  const issue = db.prepare('SELECT * FROM issues WHERE id=?').get(id);
  requireValue(issue, 'missing');
  requireValue(issue.revision === revision, 'conflict');
  return issue;
}

function advance(db, issue, input, day) {
  const { id, status } = input;
  requireValue(nextSteps[issue.status].includes(status), 'conflict');
  if (status === 'reopened') return reopen(db, id, day, 'advance');
  if (status === 'reproduction') requireValue(issue.owner === 'founder', 'conflict');
  if (status === 'root_cause') requireValue(issue.classification !== 'unknown', 'conflict');
  if (status === 'monitoring') {
    requireValue(QCI_REPORT_RELEASES_V1.some(release => release.app === input.fixedVersion), 'conflict');
    const affected = db.prepare('SELECT DISTINCT app_version FROM reports WHERE issue=?').all(id);
    requireValue(affected.length && affected.every(row =>
      atLeast(input.fixedVersion, row.app_version)), 'conflict');
  }
  if (status === 'triage') {
    db.prepare(`UPDATE issues SET status='triage',testRef=NULL,fixCommit=NULL,verificationRef=NULL,
                fixedVersion=NULL,confidence='reported' WHERE id=?`).run(id);
  }
  // These are founder attestations, never inferred CI outcomes or release actions.
  db.prepare(`UPDATE issues SET revision=revision+1,status=?,
              testRef=coalesce(?,testRef),fixCommit=coalesce(?,fixCommit),
              verificationRef=coalesce(?,verificationRef),fixedVersion=coalesce(?,fixedVersion),
              confidence=CASE ? WHEN 'root_cause' THEN 'reproduced'
                                WHEN 'ready' THEN 'verified' ELSE confidence END WHERE id=?`)
    .run(status, input.testRef ?? null, input.fixCommit ?? null,
      input.verificationRef ?? null, input.fixedVersion ?? null, status, id);
  if (status === 'closed') {
    // A capability must remain usable for deletion until the report itself
    // expires. Reopening or regrouping never extends a first closure deadline.
    db.prepare(`INSERT INTO ledger.erasures(erasure,dueDay,forgetDay)
                SELECT erasure,min(?,createdDay+?),createdDay+? FROM reports WHERE issue=?
                ON CONFLICT(erasure) DO NOTHING`)
      .run(day + retention.afterClosure, retention.report, retention.report, id);
  }
  audit(db, id, day, 'advance');
}

function reassign(db, issue, input, day) {
  const { id, action } = input;
  let destination;
  if (action === 'merge') {
    const target = current(db, input.targetId, input.targetRevision);
    requireValue(target.status !== 'closed', 'conflict');
    const provenance = db.prepare('SELECT DISTINCT example_state FROM reports WHERE issue IN (?,?) LIMIT 2')
      .all(id, target.id);
    requireValue(provenance.length === 1, 'conflict');
    destination = target.id;
    audit(db, id, day, action);
    db.prepare('UPDATE admin_audit SET issue=? WHERE issue=?').run(destination, id);
    db.prepare(`INSERT INTO moves(ref,source,destination,action,day)
      SELECT ref,issue,?,'merge',? FROM reports WHERE issue=?`).run(destination, day, id);
    db.prepare('UPDATE reports SET issue=? WHERE issue=?').run(destination, id);
    db.prepare('DELETE FROM issues WHERE id=?').run(id);
    db.prepare(`UPDATE issues SET recurrences=recurrences+?,severity=min(severity,?),
      impact=CASE WHEN 'financial' IN (impact,?) THEN 'financial'
                  WHEN 'availability' IN (impact,?) THEN 'availability' ELSE 'usability' END
      WHERE id=?`).run(issue.recurrences, issue.severity, issue.impact, issue.impact, destination);
  } else {
    const report = db.prepare('SELECT * FROM reports WHERE ref=? AND issue=?').get(input.reportId, id);
    requireValue(report && db.prepare('SELECT 1 FROM reports WHERE issue=? AND ref<>?').get(id, input.reportId), 'conflict');
    const newId = create(db, report, 1);
    db.prepare(`INSERT INTO moves(ref,source,destination,action,day) VALUES(?,?,?,'split',?)`)
      .run(input.reportId, id, newId, day);
    db.prepare('UPDATE reports SET issue=? WHERE ref=?').run(newId, input.reportId);
    audit(db, newId, day, action);
    destination = id;
  }
  // Changing the subject of an investigation invalidates its current proof chain.
  db.prepare(`UPDATE issues SET revision=revision+1,manual=1,status='triage',confidence='reported',
    testRef=NULL,fixCommit=NULL,verificationRef=NULL,fixedVersion=NULL WHERE id=?`).run(destination);
  audit(db, destination, day, action);
}

export function update(db, data, day) {
  const input = command(data);
  const { id, action, revision, classification, severity, owner } = input;
  const issue = current(db, id, revision);
  requireValue(issue.status !== 'closed' || action === 'advance', 'conflict');
  if (action === 'advance') advance(db, issue, input, day);
  else if (action === 'classify') {
    if (!['new', 'triage', 'clarification', 'reopened'].includes(issue.status)) {
      requireValue(owner === 'founder', 'conflict');
      if (issue.status !== 'reproduction') requireValue(classification === issue.classification, 'conflict');
    }
    db.prepare(`UPDATE issues SET revision=revision+1,classification=?,severity=?,owner=? WHERE id=?`)
      .run(classification, severity, owner, id);
    audit(db, id, day, action);
  } else reassign(db, issue, input, day);
  return { ok: true };
}

const filters = {
  workspace: QCI_WORKSPACES, phase: QCI_PHASES, subfamily: QCI_SUBFAMILIES,
  format: QCI_FORMATS, example_state: QCI_EXAMPLE_STATES,
  app_version: QCI_REPORT_RELEASES_V1.map(release => release.app),
  engine_version: [...QCI_REPORT_RELEASES_V1.map(release => release.engine), 'unknown'],
};
const iso = day => new Date(day * 86400000).toISOString().slice(0, 10);
// Keep the global counters and their drill-downs on the same predicates.
// A recurrence count here is a count of issues, never a sum of events.
const scopes = {
  openP0: "severity='P0' AND status<>'closed'",
  newIssues: "status='new'",
  recurring: 'recurrences>0',
  // Nobody has answered since the first report, or since the issue came back.
  overdue: `(status='new' AND classification='unknown' AND
      (SELECT min(createdDay) FROM reports WHERE issue=issues.id)<=:waited)
    OR (status='reopened' AND
      (SELECT max(day) FROM admin_audit WHERE issue=issues.id AND status='reopened')<=:waited)`,
};
const scoped = (name, day) => scopes[name].replaceAll(':waited', String(day - answerWithin));
export function summary(db, day) {
  return db.prepare(`SELECT
    count(*) FILTER (WHERE ${scopes.openP0}) AS openP0,
    count(*) FILTER (WHERE ${scopes.newIssues}) AS newIssues,
    count(*) FILTER (WHERE ${scopes.recurring}) AS recurring,
    count(*) FILTER (WHERE ${scoped('overdue', day)}) AS overdue,
    (SELECT count(*) FROM reports WHERE createdDay=?) AS today
    FROM issues`).get(day);
}

const middle = days => {
  const sorted = days.toSorted((a, b) => a - b);
  const half = sorted.length >> 1;
  return !sorted.length ? null
    : sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};
// What became of the reports still kept. Days are whole UTC days: no time of
// day is stored. A closed report leaves after 30 days, so this is a recent
// picture and never a history. An issue counts as an error only once the
// founder has named its cause; a repeated allegation is not a proof.
export function outcomes(db) {
  const rows = db.prepare(`SELECT i.classification,
    (SELECT min(createdDay) FROM reports WHERE issue=i.id) AS first,
    (SELECT min(day) FROM admin_audit WHERE issue=i.id AND action IN ('advance','classify')) AS answered,
    (SELECT min(day) FROM admin_audit WHERE issue=i.id AND action='advance' AND status='monitoring') AS fixed
    FROM issues i`).all();
  const since = key => rows.flatMap(row =>
    row[key] !== null && row[key] >= row.first ? [row[key] - row.first] : []);
  const answers = since('answered');
  const fixes = since('fixed');
  const decided = rows.filter(row => !['unknown', 'duplicate'].includes(row.classification));
  return {
    answered: answers.length, answerDays: middle(answers),
    fixed: fixes.length, fixDays: middle(fixes),
    decided: decided.length,
    errors: decided.filter(row => ['reader', 'engine', 'ux', 'privacy'].includes(row.classification)).length,
  };
}
export function list(db, data, day) {
  const { days = 30, offset = 0, scope, ...selection } = record(data);
  requireValue([7, 30, 90].includes(days) && Number.isSafeInteger(offset) && offset >= 0 && offset <= 1000000);
  const terms = ['createdDay >= ?'];
  const params = [day - days + 1];
  if (scope === 'today') {
    terms.push('createdDay=?');
    params.push(day);
  } else if (scope !== undefined) {
    requireValue(typeof scope === 'string' && Object.hasOwn(scopes, scope));
    terms.push(`issue IN (SELECT id FROM issues WHERE ${scoped(scope, day)})`);
  }
  for (const [key, value] of Object.entries(selection)) {
    requireValue(Object.hasOwn(filters, key) && typeof value === 'string');
    const domain = filters[key];
    requireValue(domain.includes(value));
    terms.push(key + '=?'); // only literal identifiers present in filters
    params.push(value);
  }
  if (selection.app_version && selection.engine_version) {
    requireValue(supportsQciReportRelease(selection.app_version, selection.engine_version));
  }
  const where = terms.join(' AND ');
  // Select a representative *matching* report. Counts, dates and private refs
  // use the same filters. The mutation revision covers the entire issue.
  const rows = db.prepare(`WITH filtered AS (
    SELECT issue,count(*) AS count,min(createdDay) AS firstDay,max(createdDay) AS lastDay,
           max(rowid) AS latest FROM reports WHERE ${where} GROUP BY issue
  ) SELECT i.*,f.count,f.firstDay,f.lastDay,r.workspace,r.subfamily,r.phase,r.operation,r.code,
           r.category_code,r.result_kind,r.contract_version,r.app_version,r.engine_version,r.format,r.example_state,
           r.v,r.purpose,r.status AS report_status,r.size_bucket,r.row_bucket,r.duration_bucket
    FROM filtered f JOIN issues i ON i.id=f.issue JOIN reports r ON r.rowid=f.latest
    ORDER BY i.status='closed', i.severity, i.status='reopened' DESC, i.impact='financial' DESC,
             i.confidence='verified' DESC, i.confidence='reproduced' DESC, f.count DESC, f.lastDay DESC, i.id
    LIMIT 50 OFFSET ?`).all(...params, offset);
  const refs = db.prepare(`SELECT ref,createdDay AS day,workspace,category_code,app_version,format,subfamily
    FROM reports WHERE issue=? AND ${where} ORDER BY rowid DESC LIMIT 50`);
  const history = db.prepare(`SELECT source, day, action, ${auditColumns} FROM admin_audit
    WHERE issue=? ORDER BY rowid DESC LIMIT 10`);
  return rows.map(row => {
    const members = refs.all(row.id, ...params).map(member => ({ ...member, day: iso(member.day) }));
    return {
      ...row, firstDay: iso(row.firstDay), lastDay: iso(row.lastDay),
      next: [...nextSteps[row.status]],
      members, reportIds: members.map(item => item.ref),
      history: history.all(row.id).map(item => ({ ...item, day: iso(item.day) })),
    };
  });
}
