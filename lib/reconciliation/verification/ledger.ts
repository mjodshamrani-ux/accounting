import type { GlTbInput, GlTbResult, GlRecord } from '../gl-tb.ts';
import type { FinancialInput, FinancialResult } from '../tb-financial.ts';
import { currencyPrecision } from '../currency-precision.ts';
import { check, guard } from './gate.ts';
import { digits, distinct, field, identical, sameFields } from './evidence.ts';

// Bind the full declared scope to physical columns, including policy and
// version fields. Equal metadata on both sides of a response is insufficient.
function bookScope(
  get: ReturnType<typeof field>,
  n: number,
  scope: GlTbInput['scope'] | FinancialInput['scope'],
) {
  check(
    get(n, 'Entity').trim() === scope.entity &&
      get(n, 'Ledger').trim() === scope.ledger &&
      get(n, 'Currency').trim() === scope.currency &&
      get(n, 'Currency basis').trim() === scope.currencyBasis &&
      get(n, 'Posting status').trim() === scope.postingStatus &&
      get(n, 'Posting layer').trim() === scope.postingLayer &&
      get(n, 'Period start').trim() === scope.start &&
      get(n, 'Period end').trim() === scope.end,
  );
}

const fields = [
  'openingDebit',
  'openingCredit',
  'periodDebit',
  'periodCredit',
  'closingDebit',
  'closingCredit',
] as const;
const gross = [
  'Opening debit',
  'Opening credit',
  'Period debit',
  'Period credit',
  'Closing debit',
  'Closing credit',
];
const normal = ['Debit', 'Credit'];
const pair = (r: GlRecord) =>
  r.kind === 'opening' ? 0 : r.kind === 'closing' ? 4 : 2;

function bind(s: GlTbInput | FinancialInput, r: GlTbResult | FinancialResult) {
  sameFields(s.scope, r.scope);
  check(
    s.scope.confirmed === true &&
      s.scope.start <= s.scope.end &&
      s.scope.postingStatus === 'posted' &&
      s.scope.currencyBasis === 'functional' &&
      r.decimals === currencyPrecision(s.scope.currency) &&
      r.sources.length === s.files.length &&
      r.readings.length === s.readings.length,
  );
  return s.files.map((file, i) => {
    sameFields(s.readings[i], r.readings[i]);
    const sheet = file.sheets[s.readings[i].sheet];
    const src = r.sources[i];
    check(
      src.hash === file.sha256 &&
        src.name === file.name &&
        src.sheet === sheet.name &&
        src.role === s.readings[i].role,
    );
    return sheet.rows;
  });
}

// Walk source order once. Bind each displayed contribution to the physical
// field it must come from, including zero-valued opening and closing cells.
export function verifyBalances(s: GlTbInput, r: GlTbResult) {
  return guard(r, () => {
    const sheets = bind(s, r);
    let inventory = 0,
      record = 0,
      component = 0;
    const missing: string[] = [];
    const difference = Array<number>(6).fill(0);
    const vertical = s.readings[1].family === 'GL_TB_VERTICAL_BALANCES_V1';
    for (const side of [0, 1] as const) {
      const rows = sheets[side],
        get = field(rows),
        table = side === 0 ? r.gl : r.tb;
      const labels = side === 1 && !vertical ? gross : normal;
      const seen = new Set<string>();
      let snapshot: string | undefined;
      const sums = Array<bigint>(6).fill(0n),
        counts = Array<number>(6).fill(0);
      const parts = r.components.slice(component, component + (table ? 6 : 0));
      component += parts.length;
      if (table) check(parts.length === 6);
      for (let n = 1; n <= rows.length; n++) {
        const item = r.inventory[inventory++],
          raw = rows[n - 1];
        check(item?.side === side && item.row === n);
        identical(raw, item.values);
        if (item.kind === 'error') {
          check(r.status === 'source-error' && !!item.error);
          continue;
        }
        if (n === 1) {
          check(item.kind === 'header');
          continue;
        }
        if (!raw.some((v) => v.trim())) {
          check(item.kind === 'blank');
          continue;
        }
        const row = r.rows[record++];
        const kind =
          side === 0
            ? get(n, 'Record kind').trim()
            : vertical
              ? get(n, 'Balance role').trim()
              : 'balance';
        const id = get(n, side ? 'Snapshot ID' : 'Record ID').trim();
        check(
          row?.kind === kind &&
            item.kind === kind &&
            row.record === id &&
            row.row === n &&
            row.side === side &&
            row.id ===
              [side, s.files[side].sha256, s.readings[side].sheet, n].join(':'),
        );
        check(!seen.has(vertical && side ? kind : id));
        seen.add(vertical && side ? kind : id);
        if (side === 1) {
          snapshot ??= id;
          check(id === snapshot);
        }
        bookScope(get, n, s.scope);
        check(
          get(n, 'Account').trim() === s.scope.account &&
            get(n, 'Complete dimensions').trim() === s.scope.dimensions,
        );
        if (side === 0)
          check(
            get(n, 'Posting date').trim() === row.date &&
              row.date >= s.scope.start &&
              row.date <= s.scope.end &&
              (kind !== 'opening' || row.date === s.scope.start) &&
              (kind !== 'closing' || row.date === s.scope.end),
          );
        check(
          row.trace.length === labels.length &&
            row.amounts.length === labels.length,
        );
        for (let j = 0; j < labels.length; j++) {
          const trace = row.trace[j],
            value = row.amounts[j],
            col = trace.column - 1;
          check(
            trace.field === labels[j] &&
              rows[0][col]?.trim() === trace.field &&
              trace.text === raw[col] &&
              trace.amount === value &&
              value >= 0,
          );
          digits(trace.text.trim(), r.decimals, value);
          const f = kind === 'balance' ? j : pair(row) + j;
          sums[f] += BigInt(value);
          if (table) {
            const cell = parts[f].cells[counts[f]];
            check(cell?.id === row.id && cell.column === trace.column);
          }
          counts[f]++;
        }
      }
      if (side && !vertical) {
        if (!counts[0]) missing.push('tb-balance');
      } else
        for (const [i, k] of ['opening', 'period', 'closing'].entries()) {
          if (!side && i === 1) continue;
          check(counts[i * 2] <= 1);
          if (!counts[i * 2]) missing.push((side ? 'tb-' : 'gl-') + k);
        }
      check(
        !!table === !missing.some((k) => k.startsWith(side ? 'tb-' : 'gl-')),
      );
      const bridge = side ? r.tbBridge : r.glBridge;
      if (!table) {
        check(bridge === null);
        continue;
      }
      for (const [i, field] of fields.entries()) {
        const c = parts[i];
        check(
          c.field === field &&
            c.side === side &&
            c.cells.length === counts[i] &&
            BigInt(c.amount) === sums[i] &&
            c.amount === table[field],
        );
        difference[i] += (side ? -1 : 1) * c.amount;
      }
      check(
        BigInt(bridge!) ===
          sums[4] + sums[1] + sums[3] - sums[0] - sums[2] - sums[5],
      );
    }
    check(
      inventory === r.inventory.length &&
        record === r.rows.length &&
        component === r.components.length,
    );
    identical(missing, r.missing);
    if (missing.length) check(r.differences === null);
    else
      for (const [i, k] of fields.entries())
        check(r.differences?.[k] === difference[i]);
    check(
      r.status ===
        (r.inventory.some((i) => i.kind === 'error')
          ? 'source-error'
          : missing.length
            ? 'missing'
            : r.glBridge !== 0 || r.tbBridge !== 0
              ? 'inconsistent'
              : difference.some((v) => v !== 0)
                ? 'difference'
                : 'consistent'),
    );
  });
}

export function verifyPosition(s: FinancialInput, r: FinancialResult) {
  return guard(r, () => {
    const sheets = bind(s, r);
    sameFields(s.completeness, r.completeness);
    check(
      s.scope.asOf === s.scope.end && s.scope.closingBasis === 'post-closing',
    );
    check(s.events.length === r.events.length);
    const records = [r.accounts, r.mappings, r.evidence, r.statements];
    let index = 0,
      cell = 0;
    const source = sheets.map((rows, i) => {
      const get = field(rows);
      let count = 0;
      for (const [j, values] of rows.entries()) {
        const item = r.inventory[index++];
        check(item?.source === i && item.row === j + 1);
        identical(values, item.values);
        for (const [k, text] of values.entries()) {
          const c = r.cells[cell++];
          check(
            c?.source === i &&
              c.row === j + 1 &&
              c.column === k + 1 &&
              c.text === text &&
              c.id === item.id,
          );
        }
        if (r.issues.length || !j || !values.some((v) => v.trim())) continue;
        const rec = records[i][count++];
        check(
          rec?.source === i &&
            rec.row === j + 1 &&
            rec.id === item.id &&
            item.kind === 'record',
        );
        bookScope(get, rec.row, s.scope);
        check(
          get(rec.row, 'As of') === s.scope.asOf &&
            get(rec.row, 'Chart version') === s.scope.chartVersion &&
            get(rec.row, 'Map version') === s.scope.mapVersion &&
            get(rec.row, 'Closing basis') === s.scope.closingBasis,
        );
      }
      if (!r.issues.length) check(records[i].length === count);
      return get;
    });
    check(index === r.inventory.length && cell === r.cells.length);
    if (r.issues.length || r.missing.length) {
      check(
        r.status === (r.issues.length ? 'source-error' : 'missing') &&
          !r.events.length &&
          !r.totals &&
          !r.grandTotals &&
          r.lines.every(
            (l) =>
              l.review === 'blocked' &&
              l.calculated === null &&
              l.difference === null,
          ),
      );
      return;
    }
    const accounts = distinct(r.accounts, (a) => a.id),
      mappings = distinct(r.mappings, (m) => m.id),
      evidence = distinct(r.evidence, (p) => p.id);
    const lines = distinct(r.lines, (l) => l.lineId);
    let dr = 0n,
      cr = 0n;
    const [tb, map, proof, statement] = source;
    check(lines.size > 0 && lines.size === r.statements.length);
    for (const row of r.statements) {
      const l = lines.get(row.lineId);
      check(
        l?.id === row.id &&
          l.row === row.row &&
          l.members.length > 0 &&
          l.label === row.label &&
          l.category === row.category &&
          statement(l.row, 'Line ID') === l.lineId &&
          statement(l.row, 'Line class') === l.category &&
          statement(l.row, 'Line label') === l.label &&
          l.reported === row.amount &&
          l.amount === l.reported,
      );
      digits(statement(l.row, 'Amount'), r.decimals, l.reported);
      let total = 0n;
      for (const member of l.members) {
        const a = accounts.get(member.accountRecord),
          m = mappings.get(member.mappingRecord),
          p = evidence.get(member.evidenceRecord);
        check(!!a && !!m && !!p);
        accounts.delete(a.id);
        mappings.delete(m.id);
        evidence.delete(p.id);
        check(
          a.account === member.account &&
            a.dimensions === member.dimensions &&
            a.category === l.category &&
            tb(a.row, 'Account ID') === a.account &&
            tb(a.row, 'Account label') === a.label &&
            tb(a.row, 'Complete dimensions') === a.dimensions &&
            tb(a.row, 'Account class') === a.category,
        );
        digits(tb(a.row, 'Debit'), r.decimals, a.debit);
        digits(tb(a.row, 'Credit'), r.decimals, a.credit);
        check(
          member.debit === a.debit &&
            member.credit === a.credit &&
            member.net === a.net &&
            a.net === a.debit - a.credit &&
            !(a.credit && a.debit),
        );
        dr += BigInt(a.debit);
        cr += BigInt(a.credit);
        check(
          m.mappingId === member.mappingId &&
            m.evidenceId === member.evidenceId &&
            p.evidenceId === m.evidenceId &&
            m.sign === p.sign &&
            map(m.row, 'Mapping ID') === m.mappingId &&
            map(m.row, 'Evidence ID') === m.evidenceId &&
            proof(p.row, 'Evidence ID') === p.evidenceId &&
            proof(p.row, 'Evidence reference') === p.reference &&
            proof(p.row, 'Line class') === p.category &&
            proof(p.row, 'Line label') === p.label &&
            proof(p.row, 'Account class') === p.accountClass &&
            p.accountClass === a.category &&
            p.category === l.category &&
            p.label === l.label &&
            proof(p.row, 'Valid from') === p.validFrom &&
            proof(p.row, 'Valid to') === p.validTo &&
            p.validFrom <= s.scope.start &&
            p.validTo >= s.scope.end,
        );
        for (const link of [m, p]) {
          const get = source[link.source];
          check(
            link.lineId === l.lineId &&
              link.account === a.account &&
              link.dimensions === a.dimensions &&
              get(link.row, 'Account ID') === a.account &&
              get(link.row, 'Complete dimensions') === a.dimensions &&
              get(link.row, 'Line ID') === l.lineId &&
              get(link.row, 'Sign') === m.sign,
          );
        }
        const asset =
          l.category === 'current-asset' || l.category === 'noncurrent-asset';
        check(
          p.sign === (asset ? 'debit-positive' : 'credit-positive') &&
            member.contribution === (asset ? a.net : -a.net),
        );
        total += BigInt(member.contribution!);
      }
      check(
        l.calculated === Number(total) &&
          l.difference === l.calculated - l.reported,
      );
    }
    check(
      accounts.size + mappings.size + evidence.size === 0 &&
        r.tb?.debit === Number(dr) &&
        r.tb.credit === Number(cr) &&
        r.tb.residual === Number(dr - cr),
    );
    for (const k of ['reported', 'calculated'] as const) {
      const totals = r.totals?.[k],
        grand = r.grandTotals?.[k];
      check(!!totals && !!grand);
      for (const name of [
        'current-asset',
        'noncurrent-asset',
        'current-liability',
        'noncurrent-liability',
        'equity',
      ] as const)
        check(
          BigInt(totals[name]) ===
            r.lines.reduce(
              (a, l) => (l.category === name ? a + BigInt(l[k]!) : a),
              0n,
            ),
        );
      check(
        grand.assets === totals['current-asset'] + totals['noncurrent-asset'] &&
          grand.liabilities ===
            totals['current-liability'] + totals['noncurrent-liability'] &&
          grand.equity === totals.equity &&
          grand.equation === grand.assets - grand.liabilities - grand.equity,
      );
    }
    const imbalance =
      dr !== cr ||
      r.grandTotals!.reported.equation !== 0 ||
      r.grandTotals!.calculated.equation !== 0;
    const gap = r.lines.some((l) => l.difference !== 0);
    const decisions = new Map<string, string>();
    for (const [i, e] of s.events.entries()) {
      const { mappingIds, ...meta } = r.events[i],
        { mappingIds: expected, ...original } = e;
      sameFields(meta, original);
      identical(mappingIds, expected);
      const l = lines.get(e.lineId),
        allowed = new Set(l?.members.map((m) => m.mappingId));
      check(
        !!l &&
          e.context === r.context &&
          mappingIds.length === l.members.length &&
          mappingIds.every((id) => allowed.delete(id)),
      );
      check((e.type === 'undo') === decisions.has(e.lineId));
      if (e.type === 'undo') decisions.delete(e.lineId);
      else {
        if (e.type === 'accept')
          check(!imbalance && !gap && s.completeness.confirmed);
        decisions.set(e.lineId, e.type === 'accept' ? 'accepted' : 'rejected');
      }
    }
    for (const line of lines.values())
      check(line.review === (decisions.get(line.lineId) ?? 'needs-review'));
    check(
      r.status ===
        (imbalance
          ? 'inconsistent'
          : gap
            ? 'difference'
            : r.lines.every((l) => l.review === 'accepted')
              ? 'consistent-with-evidence'
              : 'needs-review'),
    );
  });
}
