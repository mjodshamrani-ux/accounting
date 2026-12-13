import { PAYROLL_FIELDS, PAYROLL_SCOPE_HEADERS } from '../payroll.ts';
import type { PayrollInput, PayrollResult } from '../payroll.ts';
import type { PlrResult } from '../payroll-long-register.ts';
import { check, guard } from './gate.ts';
import { book, column, minor } from './source-book.ts';
import { identical, distinct } from './evidence.ts';

const measure = {
  'gross-expense': 'gross',
  'employee-deduction-payable': 'deductions',
  'employer-expense': 'employer',
  'employer-payable': 'employer',
  'net-payable': 'net',
  'net-clearing': 'net',
  'bank-cash': 'net',
} as const;
export function verifyPayroll(s: PayrollInput, r: PayrollResult) {
  return guard(r, () => {
    book(s, r, PAYROLL_FIELDS, PAYROLL_SCOPE_HEADERS);
    if (r.issues.length) return;
    const [staff, maps, policies, ledger, bank] = r.records;
    const cells = s.files.map((_, i) => column(s, i));
    const source = (i: number, row: number, name: string) =>
      minor(cells[i](row, name), r.decimals);
    const people = distinct(staff, (t) => t.row);
    const totals = { gross: 0n, net: 0n, employer: 0n, deductions: 0n };
    for (const t of staff) {
      check(
        t.employee === cells[0](t.row, 'Employee ID') &&
          t.dimensions === cells[0](t.row, 'Employee dimensions') &&
          t.payrollReference === cells[0](t.row, 'Payroll reference') &&
          t.gross === source(0, t.row, 'Gross') &&
          t.deductions === source(0, t.row, 'Deductions') &&
          t.net === source(0, t.row, 'Net') &&
          t.employer === source(0, t.row, 'Employer contribution') &&
          t.gross - t.deductions === t.net,
      );
      for (const k of Object.keys(totals) as (keyof typeof totals)[])
        totals[k] += BigInt(t[k]);
    }
    for (const [i, set] of [maps, policies].entries())
      for (const t of set) {
        const read = cells[i + 1];
        check(
          t.employee === read(t.row, 'Employee ID') &&
            t.dimensions === read(t.row, 'Employee dimensions') &&
            t.component === read(t.row, 'Component') &&
            t.account === read(t.row, 'GL account') &&
            t.glDimensions === read(t.row, 'GL dimensions') &&
            t.id === read(t.row, i ? 'Evidence ID' : 'Mapping ID'),
        );
      }
    const assignments = distinct(maps, (m) =>
      JSON.stringify([m.employee, m.dimensions, m.component]),
    );
    const gl = distinct(ledger, (g) => g.row);
    const seen = new Set<string>();
    const accounts = new Map<string, bigint>();
    for (const c of r.comparisons) {
      const g = gl.get(c.glRow);
      check(
        !!g &&
          c.component === g.component &&
          c.account === g.account &&
          c.dimensions === g.glDimensions &&
          g.debit === source(3, g.row, 'Debit') &&
          g.credit === source(3, g.row, 'Credit'),
      );
      gl.delete(g.row);
      const debit = [
        'gross-expense',
        'employer-expense',
        'net-clearing',
      ].includes(g.component);
      const net = debit ? g.debit - g.credit : g.credit - g.debit;
      accounts.set(
        c.component,
        (accounts.get(c.component) ?? 0n) + BigInt(net),
      );
      let value = 0n;
      for (const row of c.registerRows) {
        const t = people.get(row);
        check(!!t);
        const key = JSON.stringify([t.employee, t.dimensions, c.component]);
        const m = assignments.get(key);
        check(
          m?.account === g.account &&
            m.glDimensions === g.glDimensions &&
            !seen.has(key),
        );
        seen.add(key);
        value += BigInt(t[measure[c.component]]);
      }
      check(
        c.gl === net &&
          c.register === Number(value) &&
          c.difference === c.register - net,
      );
    }
    check(!gl.size && !!r.totals);
    for (const k of Object.keys(totals) as (keyof typeof totals)[])
      check(BigInt(r.totals.register[k]) === totals[k]);
    for (const key of Object.keys(measure) as (keyof typeof measure)[])
      check(BigInt(r.totals.gl[key]) === (accounts.get(key) ?? 0n));
    let payout = 0n;
    for (const t of bank) {
      check(
        t.amount === source(4, t.row, 'Amount') &&
          t.payoutReference ===
            cells[4](t.row, 'Transaction payout reference') &&
          t.valueDate === cells[4](t.row, 'Value date') &&
          t.direction === 'outflow',
      );
      payout += BigInt(t.amount);
    }
    const b = r.bankComparison;
    identical(
      bank.map((t) => t.row),
      b.bankRows,
    );
    check(
      b.bank === Number(payout) &&
        b.bank === r.totals.bank &&
        b.register === Number(totals.net) &&
        b.difference === Number(totals.net - payout),
    );
    if (r.financial === 'ready')
      check(
        !r.missing.length &&
          seen.size === 7 * staff.length &&
          b.difference === 0 &&
          r.comparisons.every((c) => c.difference === 0),
      );
  });
}

export function verifyLongRegister(hash: string, r: PlrResult) {
  return guard(r, () => {
    check(hash === r.file.sha256);
    const used = new Set<number>();
    for (const e of r.employees) {
      for (const n of e.rows) {
        check(!used.has(n));
        used.add(n);
      }
      if (e.status === 'held') {
        check(!e.lines && e.net === null);
        continue;
      }
      check(!!e.lines);
      const remaining = new Set(e.rows);
      const amounts = { earning: 0n, deduction: 0n, net: 0n, employer: 0n };
      let count = 0;
      for (const t of e.lines) {
        check(remaining.delete(t.row));
        amounts[t.kind] += BigInt(t.amount);
        if (t.kind === 'net') count++;
      }
      check(
        !remaining.size &&
          count <= 1 &&
          e.earnings === String(amounts.earning) &&
          e.deductions === String(amounts.deduction) &&
          e.employer === String(amounts.employer) &&
          e.net === (count ? String(amounts.net) : null),
      );
      check(
        e.status ===
          (!count
            ? 'missing'
            : amounts.net === amounts.earning - amounts.deduction
              ? 'consistent'
              : 'inconsistent'),
      );
    }
  });
}
