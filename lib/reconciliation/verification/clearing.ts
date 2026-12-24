import type { ClearingInput, ClearingResult } from '../clearing.ts';
import type {
  ClearingGroupsInput,
  ClearingGroupsResult,
} from '../clearing-groups.ts';
import { summaryLabel } from '../row-labels.ts';
import { check, guard } from './gate.ts';
import { distinct, identical, sameFields } from './evidence.ts';
import { digits, minor } from './source-book.ts';
import { currencyPrecision } from '../currency-precision.ts';

export function verifyClearing<S extends ClearingResult | ClearingGroupsResult>(
  s: ClearingInput | ClearingGroupsInput,
  r: S,
) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    sameFields(s.reading, r.reading);
    const m = s.reading,
      sheet = s.file.sheets[m.sheet],
      rows = sheet.rows;
    const header = rows[m.header];
    const role = [
      'clearingreference',
      'clearingdocument',
      'مرجعالمقاصة',
      'رقمالمقاصة',
    ].includes(header[m.reference].toLowerCase().replace(/\s/g, ''));
    const owners = new Map<string, number>();
    check(
      s.scope.confirmed &&
        s.file.sha256 === r.sourceHash &&
        currencyPrecision(s.scope.currency) === r.decimals,
    );
    const movements = 'rows' in r ? r.rows : r.movements;
    const ids = distinct(movements, (t) => t.id);
    const claimed = new Set<number>([1]);
    let total = 0n;
    for (const t of movements) {
      const cell = (i: number) => (rows[t.row - 1][i] ?? '').trim();
      check(
        !claimed.has(t.row) &&
          t.id === [s.file.sha256, m.sheet, t.row].join(':') &&
          t.reference === cell(m.reference) &&
          !!t.posting &&
          t.posting === cell(m.posting) &&
          t.description ===
            (m.description < 0 ? '' : (rows[t.row - 1][m.description] ?? '')) &&
          cell(m.account) === s.scope.account &&
          cell(m.currency) === s.scope.currency &&
          digits(cell(m.date)) === t.date &&
          t.date >= s.scope.start &&
          t.date <= s.scope.end,
      );
      const amount = (n: number) => minor(cell(n), r.decimals);
      if (m.mode === 'signed') check(t.amount === amount(m.amount));
      else {
        const dr = amount(m.debit),
          cr = amount(m.credit);
        check(dr >= 0 && cr >= 0 && (!dr || !cr) && t.amount === dr - cr);
      }
      claimed.add(t.row);
      total += BigInt(t.amount);
    }
    check(total === BigInt(r.total));
    function take(id: string) {
      const t = ids.get(id);
      check(!!t);
      ids.delete(id);
      return t;
    }
    function balanced(parts: typeof movements, net: number, cleared: boolean) {
      check(
        parts.length > 0 &&
          parts.reduce((n, t) => n + BigInt(t.amount), 0n) === BigInt(net),
      );
      // Even a review-only residual belongs to its whole reference.
      // A manual decision may combine buckets, never split one.
      for (const t of parts)
        if (t.reference) {
          const owner = owners.get(t.reference);
          check(owner === undefined || owner === parts[0].row);
          owners.set(t.reference, parts[0].row);
        }
      if (cleared)
        check(
          parts.length <= 100 &&
            net === 0 &&
            parts.some((t) => t.amount > 0) &&
            parts.some((t) => t.amount < 0),
        );
    }
    if ('cases' in r) {
      check(
        'events' in s && m.header === 0 && r.inventory.length === rows.length,
      );
      const errors = r.inventory.some((i) => i.kind === 'error');
      distinct(movements, (t) => t.posting);
      r.inventory.forEach((v, i) => {
        check(v.row === i + 1);
        identical(rows[i], v.values);
        if (!i) check(v.kind === 'header');
        else if (claimed.has(i + 1)) check(v.kind === 'movement');
        else if (v.kind === 'blank') check(!v.values.some((t) => t.trim()));
        else check(v.kind === 'error' && !!v.error);
      });
      const decisions = new Map<string, (typeof s.events)[number]>();
      for (const e of s.events) for (const id of e.ids) decisions.set(id, e);
      for (const c of r.cases) {
        const parts = c.ids.map(take);
        balanced(parts, c.net, c.status === 'cleared');
        if (c.status === 'cleared') {
          check(!errors);
          if (c.basis === 'human-decision') {
            const e = decisions.get(c.ids[0]);
            check(
              e?.action === 'clear' &&
                e.context === r.context &&
                c.ids.every((id) => decisions.get(id) === e),
            );
            identical(e.ids, c.ids);
          } else
            check(
              role &&
                c.basis === 'explicit-reference' &&
                !!c.reference &&
                parts.every(
                  (t) => t.reference === c.reference && !decisions.has(t.id),
                ),
            );
        }
      }
    } else {
      check(r.role === role);
      const linked = new Set<string>();
      const width = header.findLastIndex((t) => !!t.trim()) + 1;
      const labels = (a: string[]) =>
        JSON.stringify(
          a
            .slice(0, width)
            .map((t) => t.trim())
            .sort(),
        );
      const headings = labels(header);
      for (const e of r.faulty) {
        check(!claimed.has(e.row));
        claimed.add(e.row);
        identical(rows[e.row - 1], e.values);
        // Derive connectivity from physical cells even when reported keys are lost.
        for (const raw of e.values) if (raw.trim()) linked.add(raw.trim());
        if (e.isolated) {
          const ref = (e.values[m.reference] ?? '').trim();
          const address = e.row + ':' + (m.reference + 1);
          check(
            role &&
              !!ref &&
              ref.length <= 200 &&
              !/[\p{Cc}\p{Cf}]|^[=+@-]|^#(?:REF!|VALUE!|N\/A|DIV\/0!)/iu.test(
                ref,
              ) &&
              !summaryLabel.test(ref.split(/[:：]/u)[0].trim()) &&
              !sheet.hiddenRows.includes(e.row) &&
              !sheet.rowIssues?.[e.row]?.length &&
              !sheet.formulaRows.includes(e.row) &&
              !e.values.some(
                (_, i) => sheet.formulaCells?.[e.row + ':' + (i + 1)],
              ) &&
              !sheet.cellIssues?.[address]?.length &&
              !sheet.referenceIssues?.[address]?.length &&
              !e.values.slice(width).some((t) => t.trim()) &&
              labels(e.values) !== headings,
          );
        }
      }
      const unsafe = r.faulty.some((e) => !e.isolated);
      for (const i of r.blank) {
        check(!claimed.has(i) && !rows[i - 1].some((t) => t.trim()));
        claimed.add(i);
      }
      check(claimed.size === rows.length);
      for (const g of r.groups) {
        const parts = g.members.map((m) => {
          const t = take(m.id);
          check(
            t.row === m.row &&
              t.amount === m.amount &&
              t.reference === m.reference &&
              t.posting === m.posting,
          );
          return t;
        });
        balanced(parts, g.net, g.status === 'cleared');
        if (g.status === 'cleared') {
          // Reused posting numbers alone do not establish a duplicate in this family.
          distinct(parts, (t) =>
            JSON.stringify([t.posting, t.date, t.amount, t.description]),
          );
          check(
            role &&
              !g.duplicates.length &&
              !unsafe &&
              !g.connected.length &&
              !g.reasons.length &&
              !!g.reference &&
              !linked.has(g.reference) &&
              parts.every(
                (t) => t.reference === g.reference && !linked.has(t.posting),
              ),
          );
        }
      }
    }
    check(!ids.size);
  });
}
