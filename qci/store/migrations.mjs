import { randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, lstatSync, openSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { requireValue } from './policy.mjs';
import {
  hasResultKind, ledgerTables, mainTables, registerReleases, releaseTables, resultKindColumn,
} from './schema.mjs';

// Main v2 and v3 are backward-compatible with the existing, independently retained
// ledger v1. A recovered v1 primary must pass the concrete release matrix too.
function migrateReleases(db, version) {
  if (version === 1) db.exec(releaseTables);
  requireValue(hasResultKind(db) === (version === 3));
  if (version < 3) db.exec(resultKindColumn + 'PRAGMA main.user_version=3;');
  registerReleases(db);
}

function stat(file) {
  return lstatSync(file, { throwIfNoEntry: false });
}
function privateFiles(filename, ledger) {
  const dir = stat(dirname(filename));
  requireValue(isAbsolute(filename) && dir?.isDirectory() && dir.uid === process.getuid() && !(dir.mode & 0o077));
  const fresh = !stat(filename);
  requireValue(fresh === !stat(ledger));
  for (const file of [filename, ledger]) {
    if (fresh) closeSync(openSync(file, 'wx', 0o600));
    const info = stat(file);
    requireValue(info.isFile() && info.nlink === 1 && info.uid === process.getuid() && !(info.mode & 0o077));
  }
  return fresh;
}

export function atomic(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function connect(filename) {
  const memory = filename === ':memory:';
  const ledger = memory ? filename : filename + '.erasures';
  const fresh = memory || privateFiles(filename, ledger);
  const db = new DatabaseSync(filename, { timeout: 1500, enableForeignKeyConstraints: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON');
    db.prepare('ATTACH DATABASE ? AS ledger').run(ledger);
    for (const side of ['main', 'ledger']) {
      // Rollback journal + FULL on both files for SQLite's atomic multi-file commit.
      const mode = db.prepare('PRAGMA ' + side + '.journal_mode=' + (memory ? 'MEMORY' : 'DELETE')).get();
      requireValue(mode.journal_mode === (memory ? 'memory' : 'delete'));
      db.exec('PRAGMA ' + side + '.secure_delete=ON; PRAGMA ' + side + '.synchronous=FULL');
    }
    atomic(db, () => {
      const mainVersion = db.prepare('PRAGMA main.user_version').get().user_version;
      const sideVersion = db.prepare('PRAGMA ledger.user_version').get().user_version;
      if (fresh && mainVersion === 0 && sideVersion === 0) {
        db.exec(mainTables + ledgerTables() + 'PRAGMA main.user_version=1; PRAGMA ledger.user_version=1;');
        const epoch = randomBytes(32);
        db.prepare('INSERT INTO store_identity VALUES(1,?)').run(epoch);
        db.prepare('INSERT INTO ledger.identity VALUES(1,?,0)').run(epoch);
      } else {
        requireValue([1, 2, 3].includes(mainVersion) && sideVersion === 1);
      }
      const primary = db.prepare('SELECT epoch FROM store_identity WHERE singleton=1').get();
      const recovery = db.prepare('SELECT epoch FROM ledger.identity WHERE singleton=1').get();
      requireValue(primary && recovery && timingSafeEqual(primary.epoch, recovery.epoch));
      migrateReleases(db, fresh ? 1 : mainVersion);
      for (const side of ['main', 'ledger']) {
        requireValue(db.prepare('PRAGMA ' + side + '.quick_check').get().quick_check === 'ok');
        requireValue(!db.prepare('PRAGMA ' + side + '.foreign_key_check').get());
      }
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
