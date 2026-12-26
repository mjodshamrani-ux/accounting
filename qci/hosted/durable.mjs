import { randomBytes } from 'node:crypto';
import { QCI_REPORT_RELEASES_V1 } from '../../lib/qci/schema.ts';
import { storeOn } from '../store/core.mjs';
import { requireValue } from '../store/policy.mjs';
import {
  hasResultKind, ledgerTables, mainTables, registerReleases, releaseTables, resultKindColumn,
} from '../store/schema.mjs';

const bind = value => value instanceof Uint8Array
  ? value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) : value;
const read = row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, value instanceof ArrayBuffer ? Buffer.from(value) : value]));

// The same statements on a single embedded database. The erasure ledger is a
// set of prefixed tables here, so it commits with the reports it governs.
// Nothing in this code asks the provider for a point-in-time restore. Whoever
// ever does must reapply later deletions first, since the ledger rolls back too.
export function openDurable(storage, options) {
  const { sql } = storage;
  const all = (text, params) =>
    sql.exec(text.replace(/\bledger\./g, 'ledger_'), ...params.map(bind)).toArray().map(read);
  const db = {
    prepare: text => ({
      all: (...params) => all(text, params),
      get: (...params) => all(text, params)[0],
      run(...params) {
        all(text, params);
        return { changes: sql.exec('SELECT changes() AS n').one().n };
      },
    }),
    close() {},
  };
  const atomic = (_, work) => storage.transactionSync(work);
  const releases = JSON.stringify(QCI_REPORT_RELEASES_V1);
  atomic(db, () => {
    const tables = db.prepare(`SELECT count(*) AS n FROM sqlite_schema WHERE type='table'
      AND name IN ('store_identity','ledger_identity','reports','report_releases_v1')`).get().n;
    requireValue(tables === 0 || tables === 4);
    if (tables === 0) {
      sql.exec(mainTables + ledgerTables('ledger_', 'ledger_') + releaseTables);
      const epoch = randomBytes(32);
      db.prepare('INSERT INTO store_identity VALUES(1,?)').run(epoch);
      db.prepare('INSERT INTO ledger.identity VALUES(1,?,0)').run(epoch);
    }
    if (!hasResultKind(db)) sql.exec(resultKindColumn);
    // Registering scans every retained report, so repeat it only for a new list.
    if (storage.kv.get('releases') !== releases) {
      registerReleases(db);
      storage.kv.put('releases', releases);
    }
  });
  return storeOn(db, atomic, options);
}
