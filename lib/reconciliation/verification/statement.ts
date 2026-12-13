import type { BankStatementReading } from '../bank-statement-native.ts';
import type { StatementScope } from '../bank-statement-request.ts';
import type { StatementMatchResult } from '../bank-statement-match.ts';
import { check, guard } from './gate.ts';
import { distinct, identical } from './evidence.ts';

// Only the initial match, before any withheld or manually reviewed pairs.
export function verifyStatement(
  reading: BankStatementReading,
  scope: StatementScope,
  r: StatementMatchResult,
) {
  return guard(r, () => {
    const lines = reading.lines.filter((t) => t.kind === 'movement');
    check(lines.length === r.movements.length);
    let running = reading.opening;
    for (const [i, line] of lines.entries()) {
      const m = r.movements[i];
      check(
        m.page === line.page &&
          m.reference === (line.reference ?? '') &&
          m.date === line.date &&
          m.amount === (line.withdrawal || line.deposit) &&
          m.direction === (line.withdrawal ? 'out' : 'in') &&
          m.balance === line.balance,
      );
      identical(m.items, line.items);
      if (!r.held && running !== null)
        check(
          running + (line.deposit ?? 0) - (line.withdrawal ?? 0) === m.balance,
        );
      running = m.balance;
    }
    if (r.held) {
      check(!r.auto.length);
      return;
    }
    check(
      r.statement.completeness !== 'unproven' &&
        !!r.statement.period &&
        (reading.status === 'verified' ||
          (scope.confirmedClosing !== null &&
            scope.confirmedClosing === running)),
    );
    const a = distinct(r.movements, (t) => t.id),
      b = distinct(r.cashbook, (t) => t.id);
    const counts = new Map<string, number>();
    for (const t of [...a.values(), ...b.values()]) {
      const key = t.reference.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const m of r.auto) {
      const x = a.get(m.statement),
        y = b.get(m.cashbook);
      check(
        !!x &&
          !!y &&
          !!m.reference &&
          counts.get(m.reference) === 2 &&
          m.reference === x.reference.trim() &&
          m.reference === y.reference.trim() &&
          x.amount === y.amount &&
          x.direction === y.direction &&
          Math.abs(Date.parse(x.date) - Date.parse(y.date)) <=
            r.policy.dateWindowDays * 86400000,
      );
      a.delete(x.id);
      b.delete(y.id);
    }
    for (const g of r.review) {
      for (const id of g.statement) check(a.delete(id));
      for (const id of g.cashbook) check(b.delete(id));
    }
    for (const id of r.statementOnly) check(a.delete(id));
    for (const id of r.cashbookOnly) check(b.delete(id));
    check(!a.size && !b.size);
  });
}
