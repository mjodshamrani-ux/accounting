import * as schema from '../../lib/qci/schema.ts';
import { classes, nextSteps, owners, priorities, requireValue } from './policy.mjs';

// These names and literals come exclusively from the checked-in v1 contract.
// New taxonomies must migrate existing CHECK constraints before accepting them.
const enums = {
  workspace: schema.QCI_WORKSPACES,
  operation: schema.QCI_OPERATIONS,
  phase: schema.QCI_PHASES,
  subfamily: schema.QCI_SUBFAMILIES,
  category_code: schema.QCI_REPORT_CATEGORIES,
  status: schema.QCI_STATUSES,
  code: schema.QCI_ERROR_CODES,
  format: schema.QCI_FORMATS,
  size_bucket: schema.QCI_SIZE_BUCKETS,
  row_bucket: schema.QCI_ROW_BUCKETS,
  duration_bucket: schema.QCI_DURATION_BUCKETS,
  example_state: schema.QCI_EXAMPLE_STATES,
};
export const fields = ['app_version', 'engine_version', 'contract_version', ...Object.keys(enums)];
function oneOf(field, values) {
  const quoted = values.map(value => " '" + value.replaceAll("'", "''") + "'").join(',');
  return field + ' TEXT NOT NULL CHECK(' + field + ' IN (' + quoted + '))';
}
const state = `
  ${oneOf('status', Object.keys(nextSteps))},
  ${oneOf('classification', classes)},
  ${oneOf('severity', priorities)},
  ${oneOf('owner', owners)},
  ${oneOf('confidence', ['reported', 'reproduced', 'verified'])},
  ${oneOf('impact', ['financial', 'availability', 'usability'])},
  testRef TEXT CHECK(length(testRef) BETWEEN 3 AND 8 AND testRef GLOB 'T-[1-9]*' AND substr(testRef,3) NOT GLOB '*[^0-9]*'),
  fixCommit TEXT CHECK(length(fixCommit)=40 AND fixCommit NOT GLOB '*[^0-9a-f]*'),
  verificationRef TEXT CHECK(length(verificationRef) BETWEEN 4 AND 18 AND verificationRef GLOB 'CI-[1-9]*' AND substr(verificationRef,4) NOT GLOB '*[^0-9]*'),
  fixedVersion TEXT CHECK(length(fixedVersion) BETWEEN 5 AND 20 AND fixedVersion NOT GLOB '*[^0-9.]*'),
  CHECK(status NOT IN ('reference_test','fix','verification','ready','monitoring','closed') OR testRef IS NOT NULL),
  CHECK(status NOT IN ('fix','verification','ready','monitoring','closed') OR fixCommit IS NOT NULL),
  CHECK(status NOT IN ('verification','ready','monitoring','closed') OR verificationRef IS NOT NULL),
  CHECK(status NOT IN ('monitoring','closed') OR fixedVersion IS NOT NULL)`;

export const mainTables = `
CREATE TABLE store_identity (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  epoch BLOB NOT NULL CHECK(length(epoch)=32)
) STRICT;
CREATE TABLE issues (
  id TEXT PRIMARY KEY CHECK(length(id)=22),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
  recurrences INTEGER NOT NULL DEFAULT 0 CHECK(recurrences>=0),
  manual INTEGER NOT NULL DEFAULT 0 CHECK(manual IN (0,1)),
  ${state}
) STRICT;
CREATE INDEX urgent_issues ON issues(severity) WHERE severity='P0' AND status<>'closed';
-- A report belongs to exactly one issue. Its private reference is unrelated
-- to the participant capability and is never accepted as a follow-up code.
CREATE TABLE reports (
  ref TEXT PRIMARY KEY CHECK(length(ref)=22),
  erasure BLOB NOT NULL UNIQUE CHECK(length(erasure)=32),
  issue TEXT NOT NULL REFERENCES issues(id),
  createdDay INTEGER NOT NULL CHECK(createdDay>=0),
  v INTEGER NOT NULL CHECK(v=1),
  purpose TEXT NOT NULL CHECK(purpose='report'),
  consent TEXT NOT NULL CHECK(consent='report-v1'),
  app_version TEXT NOT NULL CHECK(length(app_version) BETWEEN 5 AND 20 AND app_version NOT GLOB '*[^0-9.]*'),
  engine_version TEXT NOT NULL CHECK(engine_version='unknown' OR
    (length(engine_version) BETWEEN 5 AND 40 AND replace(engine_version,'-experimental','') NOT GLOB '*[^0-9.]*')),
  contract_version TEXT NOT NULL CHECK(contract_version='qci-v1'),
  ${Object.entries(enums).map(([name, values]) => oneOf(name, values)).join(',\n  ')}
) STRICT;
CREATE INDEX reports_day ON reports(createdDay);
CREATE INDEX reports_issue ON reports(issue,createdDay);
CREATE INDEX reports_group ON reports(workspace,subfamily,phase,code,category_code,operation,status,contract_version,example_state,issue);

CREATE TABLE followup_secrets (
  lookup BLOB PRIMARY KEY CHECK(length(lookup)=32),
  digest BLOB NOT NULL CHECK(length(digest)=32),
  ref TEXT NOT NULL UNIQUE REFERENCES reports(ref) ON DELETE CASCADE
) STRICT;
CREATE TABLE moves (
  ref TEXT NOT NULL REFERENCES reports(ref) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(length(source)=22),
  destination TEXT NOT NULL CHECK(length(destination)=22 AND destination<>source),
  ${oneOf('action', ['merge', 'split'])},
  day INTEGER NOT NULL CHECK(day>=0)
) STRICT;
CREATE INDEX moves_report ON moves(ref);
CREATE INDEX moves_day ON moves(day);
CREATE TABLE admin_audit (
  issue TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK(length(source)=22),
  day INTEGER NOT NULL CHECK(day>=0),
  ${oneOf('action', ['advance', 'classify', 'split', 'merge', 'recurrence'])},
  ${state}
) STRICT;
CREATE INDEX audit_issue ON admin_audit(issue);
CREATE INDEX audit_day ON admin_audit(day);
CREATE TRIGGER erase_report AFTER DELETE ON reports BEGIN
  DELETE FROM issues WHERE id=OLD.issue AND NOT EXISTS(SELECT 1 FROM reports WHERE issue=OLD.issue);
  UPDATE issues SET revision=revision+1 WHERE id=OLD.issue;
END;
`;

// The local store attaches the ledger as a second file, so an index names its
// table without the side. A single-database engine uses one table prefix instead.
export const ledgerTables = (side = 'ledger.', table = '') => `
-- Recovery state lives outside the restorable database. This attachment must
-- never be rolled back with a snapshot or replaced by a new empty ledger.
CREATE TABLE ${side}identity (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  epoch BLOB NOT NULL CHECK(length(epoch)=32),
  latestDay INTEGER NOT NULL CHECK(latestDay>=0)
) STRICT;
CREATE TABLE ${side}erasures (
  erasure BLOB PRIMARY KEY CHECK(length(erasure)=32),
  dueDay INTEGER NOT NULL CHECK(dueDay>=0),
  forgetDay INTEGER NOT NULL CHECK(forgetDay>=dueDay)
) STRICT;
CREATE INDEX ${side}erasures_due ON ${table}erasures(dueDay);
CREATE INDEX ${side}erasures_forget ON ${table}erasures(forgetDay);
CREATE TABLE ${side}nonces (
  digest BLOB PRIMARY KEY CHECK(length(digest)=32),
  expires INTEGER NOT NULL CHECK(expires>0)
) STRICT;
CREATE INDEX ${side}nonces_expires ON ${table}nonces(expires);
CREATE TABLE ${side}budget (
  day INTEGER PRIMARY KEY CHECK(day>=0),
  used INTEGER NOT NULL CHECK(used>0)
) STRICT;`;

export const releaseTables = `CREATE TABLE report_releases_v1 (
      app TEXT NOT NULL, engine TEXT NOT NULL, PRIMARY KEY(app,engine)
    ) STRICT;
    CREATE TRIGGER check_release_insert BEFORE INSERT ON reports
    WHEN NOT EXISTS (SELECT 1 FROM report_releases_v1
      WHERE app=NEW.app_version AND engine=NEW.engine_version)
    BEGIN SELECT RAISE(ABORT,'unsupported release'); END;
    CREATE TRIGGER check_release_update BEFORE UPDATE OF app_version,engine_version ON reports
    WHEN NOT EXISTS (SELECT 1 FROM report_releases_v1
      WHERE app=NEW.app_version AND engine=NEW.engine_version)
    BEGIN SELECT RAISE(ABORT,'unsupported release'); END;`;

// Added in main v3. A column that may be empty needs no copy of the table: the
// reports already kept have no kind, and an older service still writes beside it.
const kinds = schema.QCI_RESULT_KINDS.map(value => " '" + value + "'").join(',');
export const resultKindColumn = `ALTER TABLE reports ADD COLUMN result_kind TEXT
  CHECK(result_kind IS NULL OR (workspace='supplier' AND result_kind IN (${kinds})));`;
export const hasResultKind = db => db.prepare(
  "SELECT count(*) AS n FROM sqlite_schema WHERE type='table' AND name='reports' AND instr(sql,'result_kind')>0",
).get().n === 1;

export function registerReleases(db) {
  const register = db.prepare('INSERT OR IGNORE INTO report_releases_v1 VALUES(?,?)');
  for (const { app, engine } of schema.QCI_REPORT_RELEASES_V1) {
    register.run(app, engine);
    register.run(app, 'unknown');
  }
  for (const row of db.prepare('SELECT app,engine FROM report_releases_v1').all()) {
    requireValue(schema.supportsQciReportRelease(row.app, row.engine));
  }
  requireValue(!db.prepare(`SELECT 1 FROM reports r WHERE NOT EXISTS (
    SELECT 1 FROM report_releases_v1 WHERE app=r.app_version AND engine=r.engine_version
  ) LIMIT 1`).get());
  requireValue(db.prepare(`SELECT count(*) AS n FROM sqlite_schema WHERE type='trigger'
    AND name IN ('check_release_insert','check_release_update','erase_report')`).get().n === 3);
}
