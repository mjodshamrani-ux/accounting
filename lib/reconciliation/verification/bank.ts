import type { BankInput, BankRecord, BankResult } from '../bank.ts';
import type { BankBalanceInput, BankBalanceResult } from '../bank-balance.ts';
import type {
  BankAdjustmentInput,
  BankAdjustmentResult,
} from '../bank-adjustment.ts';
import { sameFields, identical, distinct, field } from './evidence.ts';
import { check, guard } from './gate.ts';
import { minor } from './source-book.ts';
import { currencyPrecision } from '../currency-precision.ts';

// Check the claimed participants only. No matching, candidate generation,
// or use of the engine's eligibility and reason as evidence for one another.
function ordinary(bank: BankRecord[], cash: BankRecord[]) {
  const first = bank[0];
  const policy = first.policy;
  check(
    bank.length === 1 &&
      cash.length > 0 &&
      cash.length <= 100 &&
      cash.every((t) => t.policy === policy),
  );
  if (policy === 'individual') {
    check(
      cash.length === 1 &&
        cash[0].role === first.role &&
        (first.role === 'principal' || first.role === 'periodic-fee') &&
        cash[0].direction === first.direction,
    );
    return;
  }
  check(policy === 'incoming-net' || policy === 'outgoing-inclusive');
  const direction = policy === 'incoming-net' ? 'inflow' : 'outflow';
  check(first.role === 'settlement' && first.direction === direction);
  const principals = new Set(
    cash.filter((t) => t.role === 'principal').map((t) => t.reference),
  );
  check(principals.size > 0);
  for (const t of cash)
    check(
      t.role === 'principal'
        ? t.direction === direction
        : (t.role === 'fee' || t.role === 'fee-tax') &&
            t.direction === 'outflow' &&
            principals.has(t.parent),
    );
}

export function verifyBank(s: BankInput, r: BankResult) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    check(
      r.decimals === currencyPrecision(s.scope.currency) &&
        JSON.stringify(s.events) === JSON.stringify(r.events),
    );
    const pending = distinct(r.records, (t) => t.id);
    let errors = false;
    let n = 0,
      count = 0;
    s.files.forEach((f, side) => {
      const sheet = f.sheets[s.readings[side].sheet];
      const read = field(sheet.rows);
      sameFields(s.readings[side], r.readings[side]);
      check(
        s.scope.confirmed &&
          s.readings[side].confirmed &&
          r.sources[side].hash === f.sha256,
      );
      sheet.rows.forEach((raw, i) => {
        const entry = r.inventory[n++],
          row = i + 1;
        check(entry?.row === row && entry.side === side);
        identical(entry.values, raw);
        if (entry.kind === 'error') {
          errors = true;
          return;
        }
        if (entry.kind !== 'movement') {
          check(
            i === 0
              ? entry.kind === 'header'
              : entry.kind === 'blank' && !raw.some((x) => x.trim()),
          );
          return;
        }
        check(
          i > 0 &&
            entry.id ===
              side + ':' + f.sha256 + ':' + s.readings[side].sheet + ':' + row,
        );
        const t = pending.get(entry.id);
        check(!!t && t.side === side && t.row === row);
        const cell = (key: string) => (read(row, key) ?? '').trim();
        check(
          cell('Entity') === s.scope.entity &&
            cell('Ledger') === s.scope.ledger &&
            cell('Bank account') === s.scope.account &&
            cell('Currency') === s.scope.currency &&
            cell('Period start') === s.scope.start &&
            cell('Period end') === s.scope.end &&
            t.movementDate >= s.scope.start &&
            t.movementDate <= s.scope.end &&
            t.status === cell('Status') &&
            t.status === (side ? 'posted' : 'booked') &&
            t.reference === cell('Record ID') &&
            t.settlement === cell('Settlement ID') &&
            t.parent === cell('Parent payment ID') &&
            t.reverses === cell('Reverses record ID') &&
            t.movementDate === cell('Movement date') &&
            t.valueDate === cell('Value date') &&
            t.policy === cell('Policy') &&
            t.role === cell('Role'),
        );
        const inflow = t.direction === 'inflow';
        check(
          !!t.withdrawalDeposit ===
            (s.readings[side].family === 'bank-withdrawal-deposit-1'),
        );
        if (!t.withdrawalDeposit) check(t.direction === cell('Cash direction'));
        else {
          const inactive = read(row, inflow ? 'Withdrawal' : 'Deposit') ?? '';
          check(!inactive || minor(inactive.trim(), r.decimals) === 0);
        }
        const actual = minor(
          cell(
            t.withdrawalDeposit
              ? inflow
                ? 'Deposit'
                : 'Withdrawal'
              : 'Amount',
          ),
          r.decimals,
        );
        check(
          t.amount === actual &&
            actual > 0 &&
            t.signed === (inflow ? actual : -actual),
        );
        for (const c of t.traces) check((raw[c.column - 1] ?? '') === c.text);
        count++;
      });
    });
    check(
      n === r.inventory.length &&
        count === pending.size &&
        errors === (r.status === 'source-error'),
    );
    const reverse = r.records.some((t) => t.reverses);
    const originals = reverse
      ? distinct(r.records, (t) => t.side + ':' + t.reference)
      : null;
    const sizes = new Map<string, number>();
    if (reverse)
      for (const t of r.records)
        sizes.set(t.settlement, (sizes.get(t.settlement) ?? 0) + 1);
    const decisions = new Map<string, (typeof s.events)[number]>();
    for (const e of s.events)
      for (const id of [...e.cashIds, ...e.bankIds]) decisions.set(id, e);
    const keys = new Set<string>();
    for (const c of r.cases) {
      if (c.kind === 'reference') {
        check(!!c.key && !keys.has(c.key));
        keys.add(c.key);
      }
      const bank: BankRecord[] = [],
        cash: BankRecord[] = [];
      function total(ids: string[], side: number) {
        let sum = 0n;
        for (const id of ids) {
          const t = pending.get(id);
          check(!!t && t.side === side);
          check(
            c.kind === 'reference' ? t.settlement === c.key : !t.settlement,
          );
          (side ? cash : bank).push(t);
          pending.delete(id);
          sum += BigInt(t.signed);
        }
        return sum;
      }
      const a = total(c.bankIds, 0),
        b = total(c.cashIds, 1);
      check(
        a === BigInt(c.bankMinor) &&
          b === BigInt(c.cashMinor) &&
          a - b === BigInt(c.deltaMinor),
      );
      if (c.status === 'matched-evidence' || c.status === 'matched-manual') {
        check(
          c.eligible &&
            !errors &&
            a === b &&
            bank.length === 1 &&
            cash.length > 0 &&
            cash.length <= 100,
        );
        const first = bank[0],
          members = [...bank, ...cash];
        check(
          c.policy === first.policy &&
            (c.kind === 'reference' ||
              (c.kind === 'human' && c.policy === 'individual')),
        );
        if (c.policy === 'reversal') {
          // A reversal must cover precisely one complete original settlement.
          const before = members.map((t) => {
            const origin = originals?.get(t.side + ':' + t.reverses);
            check(
              t.policy === 'reversal' &&
                t.role === 'reversal' &&
                !!origin &&
                origin.amount === t.amount &&
                origin.direction !== t.direction &&
                origin.movementDate <= t.movementDate &&
                origin.valueDate <= t.valueDate,
            );
            return origin;
          });
          const key = before[0].settlement;
          check(
            !!key &&
              before.every((t) => t.settlement === key) &&
              before.length === sizes.get(key) &&
              new Set(before).size === before.length,
          );
          ordinary([before[0]], before.slice(1));
        } else ordinary(bank, cash);
        const aligned = members.every(
          (t) =>
            t.movementDate === first.movementDate &&
            t.valueDate === first.valueDate &&
            t.valueDate >= s.scope.start &&
            t.valueDate <= s.scope.end,
        );
        check(c.timingReview === !aligned);
        if (c.status === 'matched-evidence')
          check(
            c.kind === 'reference' &&
              aligned &&
              c.reason === 'explicit-identity' &&
              members.every((t) => !decisions.has(t.id)),
          );
        else {
          const e = decisions.get(first.id);
          check(
            c.reason === 'human-review' &&
              e?.type === 'accept' &&
              e.context === r.context &&
              e.bankIds.length === bank.length &&
              e.cashIds.length === cash.length &&
              members.every((t) => decisions.get(t.id) === e),
          );
        }
      }
    }
    check(pending.size === 0);
    if (r.status === 'movements-consistent')
      check(
        r.cases.length > 0 &&
          r.cases.every(
            (c) =>
              c.status === 'matched-manual' || c.status === 'matched-evidence',
          ),
      );
  });
}
export function verifyBalances(s: BankBalanceInput, r: BankBalanceResult) {
  verifyBank(s.bank, r.bank);
  return guard(r, () => {
    sameFields(s.coverage, r.coverage);
    check(r.components.length === 2);
    r.components.forEach((c, side) => {
      const records = r.records.filter((t) => t.side === side);
      const movements = r.bank.records.filter((t) => t.side === side);
      const read = field(s.files[side].sheets[s.readings[side].sheet].rows);
      check(c.side === side);
      identical(
        c.movementIds,
        movements.map((t) => t.id),
      );
      for (const k of ['opening', 'closing'] as const) {
        const rs = records.filter((t) => t.kind === k);
        identical(
          k === 'opening' ? c.openingIds : c.closingIds,
          rs.map((t) => t.id),
        );
        if (c[k] !== null)
          check(
            rs.length === 1 &&
              c[k] === rs[0].amount &&
              c[k] === minor(read(rs[0].row, 'Amount').trim(), r.decimals),
          );
      }
      if (c.movement !== null)
        check(
          BigInt(c.movement) ===
            movements.reduce((n, t) => n + BigInt(t.signed), 0n),
        );
      check(
        c.residual ===
          (c.movement === null || c.opening === null || c.closing === null
            ? null
            : c.opening + c.movement - c.closing),
      );
      if (r.status === 'balances-consistent') check(c.residual === 0);
    });
  });
}
export function verifyAdjustments(
  s: BankAdjustmentInput,
  r: BankAdjustmentResult,
) {
  verifyBalances(s.balance, r.balance);
  return guard(r, () => {
    check(
      JSON.stringify(s.events) === JSON.stringify(r.events) &&
        r.endpoints.length === 2,
    );
    const accepted = new Set<string>(),
      decision = new Map<string, string>();
    for (const e of s.events)
      for (const id of e.itemIds) decision.set(id, e.type);
    for (const life of r.lifecycles) {
      for (const id of life.itemIds) {
        const type = decision.get(id);
        check(
          (life.status === 'accepted') === (type === 'accept') &&
            (life.status === 'rejected') === (type === 'reject'),
        );
        if (type === 'accept') {
          check(!accepted.has(id));
          accepted.add(id);
        }
      }
    }
    for (const [i, e] of r.endpoints.entries()) {
      check(e.point === (i ? 'closing' : 'opening'));
      for (const side of [0, 1]) {
        const raw = r.balance.components[side][e.point];
        check(raw === (side ? e.rawCash : e.rawBank));
        const items = r.items.filter(
          (t) => t.side === side && t.point === e.point && accepted.has(t.id),
        );
        identical(
          side ? e.cashItemIds : e.bankItemIds,
          items.map((t) => t.id),
        );
        const adjustment = side ? e.cashAdjustment : e.bankAdjustment;
        if (adjustment !== null)
          check(
            BigInt(adjustment) ===
              items.reduce((sum, t) => sum + BigInt(t.amount), 0n),
          );
        check(
          (side ? e.adjustedCash : e.adjustedBank) ===
            (raw === null || adjustment === null ? null : raw + adjustment),
        );
      }
      check(
        e.difference ===
          (e.adjustedCash === null || e.adjustedBank === null
            ? null
            : e.adjustedBank - e.adjustedCash),
      );
      if (r.status === 'reconciled-with-evidence')
        check(e.difference === 0 && !r.unresolved.length);
    }
  });
}
