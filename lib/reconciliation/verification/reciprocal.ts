import type { IntercompanyInput, IntercompanyResult } from '../intercompany.ts';
import { check, guard } from './gate.ts';
import { distinct, field, identical, sameFields } from './evidence.ts';
import { minor } from './source-book.ts';
import { currencyPrecision } from '../currency-precision.ts';

export function verifyIntercompany(
  s: IntercompanyInput,
  r: IntercompanyResult,
) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    sameFields(s.completeness, r.completeness);
    check(s.scope.confirmed && s.files.length === 4 && r.sources.length === 4);
    check(
      r.decimals === currencyPrecision(s.scope.currency) &&
        JSON.stringify(s.events) === JSON.stringify(r.events),
    );
    let cursor = 0;
    const { scope } = s;
    const books = [r.left, r.right, r.relations, r.timing];
    s.files.forEach((f, source) => {
      sameFields(s.readings[source], r.readings[source]);
      check(f.sha256 === r.sources[source].hash);
      const lines = books[source],
        rows = f.sheets[0].rows,
        get = field(rows);
      let index = 0;
      rows.forEach((raw, i) => {
        const line = r.inventory[cursor++],
          row = i + 1;
        check(line?.source === source && line.row === row);
        identical(raw, line.values);
        // An erroneous source has no positive book claim. The other path
        // must account for every original record, including all-zero pairs.
        if (r.issues.length) return;
        if (!i || !raw.some((t) => t.trim())) {
          check(line.kind === (i ? 'blank' : 'header'));
          return;
        }
        const record = lines[index++];
        check(
          line.kind === 'record' &&
            record?.source === source &&
            record.row === row &&
            record.id === line.id &&
            line.id === JSON.stringify([r.version, source, f.sha256, 0, row]),
        );
        check(
          get(row, 'Currency') === scope.currency &&
            get(row, 'Currency basis') === scope.currencyBasis &&
            get(row, 'FX policy') === scope.fxPolicy &&
            get(row, 'Posting status') === scope.postingStatus &&
            get(row, 'Posting layer') === scope.postingLayer &&
            get(row, 'Period start') === scope.start &&
            get(row, 'Period end') === scope.end &&
            get(row, 'As of') === scope.asOf &&
            get(row, 'Policy version') === scope.policyVersion,
        );
        if (source < 2)
          check(
            get(row, 'Entity') === (source ? scope.entityB : scope.entityA) &&
              get(row, 'Counterparty') ===
                (source ? scope.entityA : scope.entityB) &&
              get(row, 'Ledger') === (source ? scope.ledgerB : scope.ledgerA) &&
              get(row, 'Account ID') ===
                (source ? scope.accountB : scope.accountA) &&
              get(row, 'Complete dimensions') ===
                (source ? scope.dimensionsB : scope.dimensionsA),
          );
        else
          check(
            get(row, 'Entity A') === scope.entityA &&
              get(row, 'Entity B') === scope.entityB &&
              get(row, 'Ledger A') === scope.ledgerA &&
              get(row, 'Ledger B') === scope.ledgerB &&
              get(row, 'Account A') === scope.accountA &&
              get(row, 'Account B') === scope.accountB &&
              get(row, 'Dimensions A') === scope.dimensionsA &&
              get(row, 'Dimensions B') === scope.dimensionsB,
          );
      });
      if (!r.issues.length) check(index === lines.length);
    });
    check(cursor === r.inventory.length);
    if (r.issues.length) {
      check(
        r.status === 'source-error' &&
          r.totals === null &&
          r.pairs.every(
            (p) => p.status === 'blocked' && p.review !== 'accepted',
          ),
      );
      return;
    }
    check(r.totals?.length === 2);
    const entries = distinct([...r.left, ...r.right], (t) => t.id);
    for (const [i, rows] of [r.left, r.right].entries()) {
      const get = field(s.files[i].sheets[0].rows);
      let dr = 0n,
        cr = 0n;
      for (const t of rows) {
        check(
          t.source === i &&
            t.transactionId === get(t.row, 'Transaction ID') &&
            t.counterpartyTransactionId ===
              get(t.row, 'Counterparty transaction ID') &&
            t.dimensions === get(t.row, 'Complete dimensions') &&
            t.account === get(t.row, 'Account ID') &&
            t.date === get(t.row, 'Posting date') &&
            t.date >= scope.start &&
            t.date <= scope.end &&
            t.debit >= 0 &&
            t.credit >= 0 &&
            (!t.debit || !t.credit) &&
            t.debit === minor(get(t.row, 'Debit'), r.decimals) &&
            t.credit === minor(get(t.row, 'Credit'), r.decimals) &&
            t.net === t.debit - t.credit,
        );
        dr += BigInt(t.debit);
        cr += BigInt(t.credit);
      }
      const t = r.totals[i];
      check(
        BigInt(t.net) === dr - cr &&
          BigInt(t.debit) === dr &&
          BigInt(t.credit) === cr,
      );
    }
    const last = new Map(s.events.map((e) => [e.relationId, e]));
    const pairs = distinct(r.pairs, (p) => p.relationId);
    check(pairs.size === r.relations.length);
    const read = field(s.files[2].sheets[0].rows);
    const ready =
      !r.missing.length &&
      !!r.pairs.length &&
      !!r.left.length &&
      !!r.right.length &&
      !r.timing.length &&
      s.completeness.confirmed &&
      r.pairs.every((p) => p.status === 'ready');
    if (!ready) check(!s.events.some((e) => e.type === 'accept'));
    for (const rel of r.relations) {
      const p = pairs.get(rel.relationId);
      check(!!p && p.relationRecord === rel.id);
      pairs.delete(rel.relationId);
      const n = rel.row;
      check(
        rel.relationId === read(n, 'Relation ID') &&
          rel.leftId === read(n, 'Left transaction ID') &&
          rel.rightId === read(n, 'Right transaction ID') &&
          rel.reference === read(n, 'Relationship reference') &&
          rel.accountA === read(n, 'Left account') &&
          rel.dimensionsA === read(n, 'Left dimensions') &&
          rel.accountB === read(n, 'Right account') &&
          rel.dimensionsB === read(n, 'Right dimensions') &&
          rel.dateA === read(n, 'Left posting date') &&
          rel.dateB === read(n, 'Right posting date') &&
          rel.validFrom === read(n, 'Valid from') &&
          rel.validTo === read(n, 'Valid to') &&
          rel.dateA >= rel.validFrom &&
          rel.dateB >= rel.validFrom &&
          rel.dateA <= rel.validTo &&
          rel.dateB <= rel.validTo,
      );
      check(p.members.length === Number(!!p.left) + Number(!!p.right));
      if (p.left)
        check(
          p.left.transactionId === rel.leftId &&
            p.left.account === rel.accountA &&
            p.left.dimensions === rel.dimensionsA &&
            p.left.date === rel.dateA,
        );
      if (p.right)
        check(
          p.right.transactionId === rel.rightId &&
            p.right.account === rel.accountB &&
            p.right.dimensions === rel.dimensionsB &&
            p.right.date === rel.dateB,
        );
      for (const m of p.members) {
        const t = entries.get(m.id);
        check(
          !!t &&
            m.dimensions === t.dimensions &&
            m.account === t.account &&
            m.transactionId === t.transactionId &&
            m.counterpartyTransactionId === t.counterpartyTransactionId &&
            m.debit === t.debit &&
            m.credit === t.credit &&
            m.net === t.net &&
            m.date === t.date &&
            m.row === t.row &&
            m.source === t.source &&
            (t.source === 0 ? p.left : p.right)?.id === t.id,
        );
        sameFields(t, (t.source === 0 ? p.left : p.right)!);
        entries.delete(m.id);
      }
      if (p.left && p.right) {
        check(
          !p.timing.length &&
            p.left.counterpartyTransactionId === p.right.transactionId &&
            p.right.counterpartyTransactionId === p.left.transactionId &&
            p.residual === p.left.net + p.right.net &&
            p.status === (p.residual === 0 ? 'ready' : 'difference'),
        );
      } else
        check(
          p.residual === null &&
            p.status ===
              (p.timing.length === 1 ? 'timing-evidence' : 'missing'),
        );
      const e = last.get(rel.relationId);
      check(
        p.review ===
          (e?.type === 'accept'
            ? 'accepted'
            : e?.type === 'reject'
              ? 'rejected'
              : 'needs-review'),
      );
      if (p.review === 'accepted') {
        check(
          ready &&
            e?.context === r.context &&
            e.memberIds.length === 2 &&
            p.members.every((m) => e.memberIds.includes(m.id)),
        );
      }
    }
    if (ready) check(!entries.size);
    check(
      (r.status === 'consistent-with-evidence') ===
        (ready && r.pairs.every((p) => p.review === 'accepted')),
    );
  });
}
