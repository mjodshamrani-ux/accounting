import type {
  AllocationInput,
  AllocationResult,
  AllocationLink,
} from '../allocation.ts';
import type { AllocationAdviceReview } from '../allocation-advice.ts';
import { check, guard } from './gate.ts';
import { identical, field, sameFields, distinct } from './evidence.ts';
import { minor } from './source-book.ts';
import { currencyPrecision } from '../currency-precision.ts';

export function verifyAllocation(s: AllocationInput, r: AllocationResult) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    check(r.decimals === currencyPrecision(s.scope.currency));
    const items = distinct(r.items, (i) => i.id),
      proofs = distinct(r.proofs, (p) => p.id);
    let index = 0,
      errors = 0,
      itemCount = 0,
      proofCount = 0;
    s.files.forEach((file, side) => {
      const sheet = s.readings[side].sheet;
      const rows = file.sheets[sheet].rows,
        get = field(rows);
      check(r.sources[side].hash === file.sha256);
      const amount = (row: number, label: string) =>
        minor(get(row, label).trim(), r.decimals);
      rows.forEach((raw, i) => {
        const row = i + 1,
          item = r.inventory[index++];
        check(item?.row === row && item.side === side);
        identical(raw, item.values);
        if (item.kind === 'error') {
          errors++;
          return;
        }
        if (!i || !raw.some((t) => t.trim())) return;
        const id = [side, file.sha256, sheet, row].join(':');
        if (side === 2) {
          const p = proofs.get(id);
          check(
            !!p &&
              p.row === row &&
              p.reference === get(row, 'Advice line ID').trim() &&
              p.payment === get(row, 'Payment ID').trim() &&
              p.invoice === get(row, 'Invoice ID').trim() &&
              p.amount === amount(row, 'Allocation amount') &&
              p.text === raw[p.column - 1],
          );
          proofCount++;
        } else {
          const x = items.get(id);
          check(
            !!x &&
              x.side === side &&
              x.row === row &&
              x.date <= s.scope.cutoff &&
              x.reference ===
                get(row, side ? 'Invoice ID' : 'Payment ID').trim() &&
              x.available === amount(row, 'Available amount') &&
              x.original === amount(row, 'Original amount') &&
              x.available >= 0 &&
              x.available <= x.original,
          );
          itemCount++;
        }
      });
    });
    check(
      index === r.inventory.length &&
        itemCount === items.size &&
        proofCount === proofs.size &&
        r.status === (errors ? 'source-error' : 'ready'),
    );
    // Replay signed changes in event order. A later undo cannot make an earlier
    // overdraft valid. Spending on each side is checked before the next line.
    const open = new Map<string, AllocationLink[]>(),
      used = new Map<string, number>(),
      evidence = new Set<string>();
    function change(l: AllocationLink, sign: 1 | -1) {
      const p = items.get(l.paymentId),
        i = items.get(l.invoiceId);
      check(
        p?.side === 0 &&
          i?.side === 1 &&
          Number.isSafeInteger(l.amount) &&
          l.amount > 0,
      );
      if (l.basis.kind === 'remittance') {
        const proof = proofs.get(l.basis.proofId);
        check(
          !!proof &&
            proof.payment === p.reference &&
            proof.invoice === i.reference &&
            proof.amount === l.amount &&
            proof.reference === l.basis.reference &&
            evidence.has(proof.id) === (sign === -1),
        );
        if (sign === 1) evidence.add(proof.id);
        else evidence.delete(proof.id);
      }
      for (const x of [p, i]) {
        const n = (used.get(x.id) ?? 0) + sign * l.amount;
        check(n >= 0 && n <= x.available);
        used.set(x.id, n);
      }
    }
    check(JSON.stringify(s.events) === JSON.stringify(r.events));
    for (const e of s.events) {
      check(e.context === r.context);
      if (e.type === 'allocate') {
        check(!open.has(e.id));
        for (const link of e.links) change(link, 1);
        open.set(e.id, e.links);
      } else {
        const links = open.get(e.target);
        check(!!links);
        for (const link of links) change(link, -1);
        open.delete(e.target);
      }
    }
    identical([...open.keys()], r.activeDecisions);
    let j = 0;
    for (const [decision, links] of open)
      links.forEach((l, k) => {
        const out = r.links[j++];
        check(
          out?.decision === decision &&
            out.id === decision + ':' + k &&
            l.paymentId === out.paymentId &&
            l.invoiceId === out.invoiceId &&
            l.amount === out.amount,
        );
        sameFields(l.basis, out.basis);
      });
    check(j === r.links.length && r.balances.length === items.size);
    r.items.forEach((i, n) => {
      const b = r.balances[n];
      check(
        b.id === i.id &&
          b.original === i.original &&
          b.available === i.available &&
          b.allocated === (used.get(i.id) ?? 0) &&
          b.remaining === i.available - b.allocated,
      );
    });
  });
}

export function verifyAdvice(r: AllocationResult, v: AllocationAdviceReview) {
  return guard(v, () => {
    const spent = new Set(
      r.links
        .filter((l) => l.basis.kind === 'remittance')
        .map((l) => l.basis.proofId),
    );
    const advised = r.items.map((): number => 0);
    check(
      v.context === r.context &&
        v.lines.length === r.proofs.length &&
        v.items.length === r.items.length,
    );
    v.lines.forEach((line, n) => {
      const proof = r.proofs[n];
      check(
        line.id === proof.id &&
          line.amount === proof.amount &&
          line.payment === proof.payment &&
          line.invoice === proof.invoice &&
          (line.status === 'allocated') === spent.has(line.id),
      );
      line.items.forEach((i, side) => {
        check(
          r.items[i].side === side &&
            r.items[i].reference === (side ? proof.invoice : proof.payment),
        );
        if (!spent.has(line.id)) advised[i] += proof.amount;
      });
    });
    v.items.forEach((x, i) => {
      const b = r.balances[i];
      check(
        x.id === b.id &&
          x.allocated === b.allocated &&
          x.remaining === b.remaining &&
          x.advised === advised[i] &&
          x.excess === Math.max(0, advised[i] - x.remaining),
      );
    });
  });
}
