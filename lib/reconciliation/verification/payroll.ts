import { PAYROLL_FIELDS, PAYROLL_SCOPE_HEADERS } from '../payroll.ts';
import type { PayrollInput, PayrollResult } from '../payroll.ts';
import {
  PLR_LABELS,
  PLR_COLUMNS,
  PLR_CURRENCIES,
  PLR_KINDS,
  PLR_TOTALS,
  type PlrEmployee,
  type PlrLine,
  type PlrResult,
  type PlrSums,
} from '../payroll-long-register.ts';
import { check, guard } from './gate.ts';
import { book, column, minor } from './source-book.ts';
import { identical, distinct, sameFields } from './evidence.ts';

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

// The tokenizer is shared. Establish the section boundaries, employee tuples,
// component amounts and footings from its physical CSV records, independently
// of the engine's grouped rows. A failed run cannot release any employee.
const totals = ['earnings', 'deductions', 'employer', 'net'] as const;
const zero = () => ({ earnings: 0n, deductions: 0n, employer: 0n, net: 0n });
function registerRows(r: PlrResult, rows: string[][], decimals: number) {
  const owners = new Map<number, PlrEmployee>();
  const claims = new Map<number, PlrLine>();
  const seen = new Map<string, boolean>();
  distinct(r.employees, (e) => e.key);
  for (const e of r.employees) {
    check(e.key === e.employee + '|' + e.dims && e.rows.length > 0);
    for (const row of e.rows) {
      check(!owners.has(row));
      owners.set(row, e);
    }
    for (const line of e.lines ?? []) claims.set(line.row, line);
  }
  const amount = (value: string) => {
    check(/^[0-9٠-٩۰-۹]+(?:[.٫][0-9٠-٩۰-۹]+)?$/.test(value));
    return BigInt(minor(value, decimals));
  };
  const foot = (
    sum: ReturnType<typeof zero>,
    printed: PlrSums | null,
    recorded: PlrSums | null,
    lines: string[][],
  ) => {
    check(!!printed && !!recorded && lines.length === 4);
    const cells = new Map(lines.map((c) => [c[0], c[1]]));
    check(lines.every((c) => c.length === 2));
    for (const [i, k] of totals.entries()) {
      const v = cells.get(PLR_TOTALS[i]);
      check(
        !!v &&
          amount(v) === sum[k] &&
          recorded[k] === String(sum[k]) &&
          printed[k] === recorded[k],
      );
    }
  };
  const sections = distinct(r.sections, (s) => s.row);
  const sectionIds = new Set<string>(),
    excluded: string[] = [];
  const run = zero();
  let printed: string[][] | undefined;
  // Only ordinary U+0020 spaces and trailing empty cells are padding.
  const trim = (v: string) => v.replace(/^ +| +$/g, '');
  const at = (i: number) => {
    const values = rows[i].map(trim);
    while (values.length && !values.at(-1)) values.pop();
    return values;
  };
  for (let i = 0; i < rows.length;) {
    const row = i + 1,
      open = at(i++);
    if (!open.length) continue;
    const [mark, id] = open;
    const isRun = mark === 'Run totals';
    check((mark === 'Section' || isRun) && open.length === 2);
    const body: number[] = [];
    let closed = false;
    while (i < rows.length) {
      const cells = rows[i++];
      const first = trim(cells[0]);
      if (!first && !cells.some((v) => trim(v))) continue;
      if (first === 'End section' || first === 'End run totals') {
        const c = at(i - 1);
        closed =
          first === (isRun ? 'End run totals' : 'End section') &&
          c[1] === id &&
          c.length === 2;
        break;
      }
      check(first !== 'Section' && first !== 'Run totals');
      body.push(i);
    }
    check(closed);
    if (isRun) {
      check(!printed && id === r.scope['Payroll run']);
      printed = body.map((n) => at(n - 1));
      continue;
    }
    const section = sections.get(row);
    check(section?.id === rows[row - 1][1] && body.length >= PLR_LABELS.length);
    sections.delete(row);
    const labels = new Map<string, string>();
    for (const n of body.slice(0, PLR_LABELS.length)) {
      const c = at(n - 1);
      check(c.length === 2);
      labels.set(c[0], c[1]);
    }
    check(PLR_LABELS.every((k) => labels.has(k)));
    if (PLR_LABELS.some((k) => labels.get(k) !== r.scope[k])) {
      check(section.state === 'excluded');
      excluded.push(id);
      continue;
    }
    check(
      section.state === 'read' &&
        !sectionIds.has(id) &&
        body.length > PLR_LABELS.length,
    );
    sectionIds.add(id);
    const header = at(body[PLR_LABELS.length] - 1);
    check(
      header.length === PLR_COLUMNS.length &&
        PLR_COLUMNS.every((k) => header.includes(k)),
    );
    const sectionSum = zero(),
      footer: string[][] = [];
    let claimed = false;
    for (const n of body.slice(PLR_LABELS.length + 1)) {
      const c = at(n - 1);
      if (PLR_TOTALS.some((k) => k === c[0])) {
        footer.push(c);
        continue;
      }
      const get = (key: string) => c[header.indexOf(key)];
      const e = owners.get(n);
      check(
        !!e &&
          e.employee === get('Employee ID') &&
          e.dims === get('Employee dimensions'),
      );
      owners.delete(n);
      const kind = PLR_KINDS.findIndex((k) => k === get('Kind'));
      check(kind >= 0);
      const k = totals[kind],
        value = amount(get('Amount'));
      run[k] += value;
      sectionSum[k] += value;
      const lineId = get('Line ID'),
        held = e.status === 'held';
      check(!seen.has(lineId) || (held && seen.get(lineId) === true));
      seen.set(lineId, held);
      if (held) continue;
      claimed = true;
      const line = claims.get(n);
      check(
        !footer.length &&
          c.length === header.length &&
          !!line &&
          e.payee === get('Payee account') &&
          line.id === lineId &&
          line.component === get('Component') &&
          line.kind === get('Kind') &&
          line.amount === String(value),
      );
    }
    if (claimed) {
      check(!section.codes.length);
      foot(sectionSum, section.printed, section.sums, footer);
    }
  }
  check(!sections.size && !owners.size && !r.unplaced.length && !!printed);
  identical(excluded.sort(), r.excludedSections);
  foot(run, r.printedRunTotals, r.totals, printed);
}

export function verifyLongRegister(
  hash: string,
  r: PlrResult,
  records: string[][] | null,
  scope: PlrResult['scope'],
) {
  return guard(r, () => {
    check(hash === r.file.sha256);
    sameFields(r.scope, scope);
    if (r.refused) {
      check(!records && !r.employees.length && !r.sections.length && !r.totals);
      return;
    }
    check(
      !!records &&
        r.decimals !== null &&
        r.decimals === PLR_CURRENCIES[scope.Currency],
    );
    if (!r.run.length) registerRows(r, records, r.decimals);
    // A held run has no releasable lines. Keep the pre-existing row reuse
    // check even there. For other runs registerRows already consumed each row.
    const heldRows = r.run.length ? new Set<number>() : null;
    for (const e of r.employees) {
      if (heldRows)
        for (const n of e.rows) {
          check(!heldRows.has(n));
          heldRows.add(n);
        }
      if (e.status === 'held') {
        check(
          !e.lines &&
            e.net === null &&
            e.earnings === null &&
            e.deductions === null &&
            e.employer === null,
        );
        continue;
      }
      check(!r.run.length && !!e.lines);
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
