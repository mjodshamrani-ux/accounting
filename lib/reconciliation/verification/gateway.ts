import { PG_SCOPE_FIELDS, PG_SCOPE_HEADERS } from '../payment-gateway.ts';
import type { GatewayInput, GatewayResult } from '../payment-gateway.ts';
import type {
  GatewayBatchesInput,
  GatewayBatchesResult,
} from '../payment-gateway-batches.ts';
import { check, guard } from './gate.ts';
import { book, column, minor } from './source-book.ts';
import { identical, distinct, sameFields } from './evidence.ts';

export function verifyGateway(s: GatewayInput, r: GatewayResult) {
  return guard(r, () => {
    book(s, r, PG_SCOPE_FIELDS, PG_SCOPE_HEADERS);
    if (r.issues.length) return;
    const totals = [0n, 0n, 0n];
    r.records.forEach((records, source) => {
      const read = column(s, source);
      for (const t of records) {
        const cell = (name: string) => read(t.row, name);
        const v = t.values;
        if (source === 0) {
          const n = minor(
            cell(t.signedAmount ? 'Signed amount' : 'Amount'),
            r.decimals,
          );
          check(
            v[0] === cell('Transaction ID') &&
              v[1] === cell('Kind') &&
              (v[1] === 'sale' || v[1] === 'refund') &&
              v[2] === cell('Posting date') &&
              v[3] === Math.abs(n) &&
              String(v[2]) >= s.scope.start &&
              String(v[2]) <= s.scope.end,
          );
          if (t.signedAmount)
            check(
              t.signedAmount.signedMinor === n &&
                t.signedAmount.raw === cell('Signed amount') &&
                t.signedAmount.physicalRow === t.row &&
                (v[1] === 'sale' ? n >= 0 : n <= 0),
            );
          totals[v[1] === 'sale' ? 0 : 1] += BigInt(Math.abs(n));
        } else if (source === 1) {
          check(
            v[0] === cell('Evidence ID') &&
              v[1] === cell('Fee ID') &&
              v[4] === cell('Valid from') &&
              v[5] === cell('Valid to') &&
              cell('Valid from') <= s.scope.start &&
              cell('Valid to') >= s.scope.end &&
              v[2] === minor(cell('Amount'), r.decimals),
          );
          totals[2] += BigInt(v[2]);
        } else if (source === 2) {
          check(
            v[0] === cell('Settlement ID') &&
              v[1] === cell('Settlement date') &&
              cell('Settlement date') >= s.scope.start &&
              cell('Settlement date') <= s.scope.end &&
              v[6] === cell('Payout ID'),
          );
          ['Gross sales', 'Refunds', 'Fees', 'Net'].forEach((key, i) =>
            check(v[i + 2] === minor(cell(key), r.decimals)),
          );
        } else
          check(
            v[0] === cell('Payout ID') &&
              v[1] === cell('Value date') &&
              cell('Value date') >= s.scope.start &&
              cell('Value date') <= s.scope.end &&
              v[2] === minor(cell('Credit'), r.decimals),
          );
      }
    });
    totals.push(totals[0] - totals[1] - totals[2]);
    check(!!r.totals);
    identical(totals.map(Number), r.totals);
    const summary = r.records[2][0]?.values,
      bank = r.records[3][0]?.values;
    if (summary && bank) {
      check(summary[6] === bank[0] && !!r.residuals);
      identical(
        [
          ...totals.map((v, i) => Number(v) - Number(summary[2 + i])),
          Number(summary[5]) - Number(bank[2]),
        ],
        r.residuals,
      );
    }
    if (r.financial === 'ready')
      check(
        !r.missing.length && !!r.residuals && r.residuals.every((x) => x === 0),
      );
  });
}

// Check a partition of the posted lines once by payout and once by batch.
// Equal net deposits cannot be substituted for the named credit.
export function verifyBatches(s: GatewayBatchesInput, r: GatewayBatchesResult) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    if (r.refused) {
      check(!r.batches.length && !r.payouts.length);
      return;
    }
    const { transactions, fees, lines, settlements, credits } = r.records;
    const tx = distinct(transactions, (t) => t.row),
      charges = distinct(fees, (t) => t.row);
    const paid = distinct(lines, (t) => t.row),
      remitted = new Map(paid);
    const deposits = distinct(credits, (t) => t.payout),
      summaries = distinct(settlements, (t) => t.batch);
    const states = distinct(r.payouts, (p) => p.payout);
    for (const p of r.payouts) {
      const c = deposits.get(p.payout);
      let total = 0n;
      const batches = new Set<string>();
      for (const row of p.lines) {
        const x = paid.get(row);
        check(x?.payout === p.payout);
        paid.delete(row);
        total += BigInt(x.amount);
        batches.add(x.batch);
      }
      check(p.lines.length > 0 && BigInt(p.amount) === total);
      identical([...batches].sort(), [...p.batches].sort());
      if (c)
        check(
          p.credit?.row === c.row &&
            p.credit.amount === c.amount &&
            p.credit.valueDate === c.valueDate,
        );
      else check(p.credit === null);
      check(
        p.status ===
          (!c || c.amount !== p.amount
            ? 'review'
            : c.valueDate > s.scope.end
              ? 'in-transit'
              : 'consistent'),
      );
    }
    for (const b of r.batches) {
      const x = summaries.get(b.batch);
      check(
        x?.row === b.row &&
          x.gross === b.settlement.gross &&
          x.net === b.settlement.net &&
          x.refunds === b.settlement.refunds &&
          x.fees === b.settlement.fees,
      );
      summaries.delete(b.batch);
      for (const kind of ['sales', 'refunds', 'fees'] as const) {
        const records = kind === 'fees' ? charges : tx;
        let total = 0n;
        for (const row of b[kind]) {
          const t = records.get(row);
          check(
            t?.batch === b.batch &&
              (!('kind' in t) ||
                t.kind === (kind === 'sales' ? 'sale' : 'refund')),
          );
          total += BigInt(t.amount);
          records.delete(row);
        }
        check(total === BigInt(b.components[kind]));
      }
      if (b.status !== 'review')
        check(
          b.components.sales === x.gross &&
            b.components.refunds === x.refunds &&
            b.components.fees === x.fees &&
            x.net === x.gross - x.refunds - x.fees &&
            b.paid === x.net,
        );
    }
    const groups = distinct(r.batches, (b) => b.batch);
    const sums = new Map<string, bigint>(),
      refs = new Map<string, Set<string>>();
    for (const t of remitted.values()) {
      check(groups.has(t.batch));
      sums.set(t.batch, (sums.get(t.batch) ?? 0n) + BigInt(t.amount));
      if (!refs.has(t.batch)) refs.set(t.batch, new Set());
      refs.get(t.batch)!.add(t.payout);
    }
    for (const b of r.batches) {
      identical([...(refs.get(b.batch) ?? [])], b.payouts);
      check((sums.get(b.batch) ?? 0n) === BigInt(b.paid));
      if (b.status !== 'review')
        check(
          b.payouts.every((p) => states.get(p)?.status !== 'review') &&
            (b.status === 'in-transit') ===
              b.payouts.some((p) => states.get(p)?.status === 'in-transit'),
        );
    }
    check(!paid.size && !charges.size && !tx.size && !summaries.size);
  });
}
