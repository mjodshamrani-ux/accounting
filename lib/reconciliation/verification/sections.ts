// Assertion-specific controls for the separate read-only families. A held
// section stays held, and is never required to furnish another section's proof.
import type { GlsResult } from '../gl-tb-sections.ts';
import type { FinHResult } from '../tb-financial-hierarchy.ts';
import type { ImbResult } from '../inventory-movement-bridge.ts';
import type { AssetSectionsResult } from '../fixed-assets-sections.ts';
import type { IntercompanyBatchResult } from '../intercompany-batch.ts';
import { assess, check, guard } from './gate.ts';
import { distinct, identical } from './evidence.ts';

// This assertion concerns only a positive claim of six-column agreement.
// It cannot certify a held account, including a held account with equal nets.
export function sectionAgreement(a: GlsResult['accounts'][number]) {
  if (
    !['held', 'missing', 'inconsistent', 'difference', 'consistent'].includes(
      a.status,
    )
  )
    return 'unknown';
  return assess(a.status === 'consistent', () => {
    check(a.sections.length === 1 && a.rows.length === 1);
    check(
      !!a.gl && !!a.tb && a.gl.length === 6 && a.gl.every(Number.isSafeInteger),
    );
    identical(a.gl, a.tb);
    const [od, oc, dr, cr, cd, cc] = a.gl.map(BigInt);
    check(od + dr + cc === oc + cr + cd);
  });
}

export function verifySections(r: GlsResult) {
  return guard(r, () => {
    const keys = new Set<string>();
    for (const a of r.accounts) {
      const verdict = sectionAgreement(a);
      if (a.status !== 'consistent') {
        check(verdict === 'not_applicable');
        continue;
      }
      if (verdict === 'unknown') throw Error('QCI3_UNKNOWN');
      check(verdict === 'verified' && !keys.has(a.key));
      keys.add(a.key);
    }
  });
}

export function verifyHierarchy(r: FinHResult) {
  return guard(r, () => {
    if (r.status === 'blocked') {
      check(r.facts === null && r.ownership === null);
      return;
    }
    check(
      r.issues.length === 0 &&
        !!r.ownership &&
        r.tb?.debit !== null &&
        r.tb?.debit === r.tb?.credit &&
        r.equation?.calculated === 0 &&
        r.equation.reported === 0,
    );
    const nodes = distinct(
      r.nodes.filter((t) => t.kind === 'parent' || t.kind === 'leaf'),
      (t) => t.id,
    );
    const members = new Set<number>(),
      assigned = new Set<string>();
    for (const c of r.controls) {
      const parent = nodes.get(c.id);
      check(
        parent?.kind === 'parent' &&
          !assigned.has(c.id) &&
          c.difference === 0 &&
          c.supplied === c.childTotal,
      );
      assigned.add(c.id);
      let total = 0n;
      const children = new Set<string>();
      for (const id of c.children) {
        const child = nodes.get(id);
        check(
          !children.has(id) &&
            child?.parentId === c.id &&
            child.amount !== null &&
            r.ownership[id] === c.id,
        );
        children.add(id);
        total += BigInt(child.amount);
      }
      check(Number(total) === c.supplied && c.supplied === parent.amount);
    }
    for (const line of r.lines) {
      const node = nodes.get(line.id);
      check(
        node?.kind === 'leaf' &&
          !assigned.has(line.id) &&
          node.amount === line.reported &&
          line.difference === 0 &&
          line.calculated === line.reported,
      );
      assigned.add(line.id);
      let total = 0n;
      for (const m of line.members) {
        check(
          m.tbRow !== null && m.contribution !== null && !members.has(m.tbRow),
        );
        members.add(m.tbRow);
        total += BigInt(m.contribution);
      }
      check(Number(total) === line.reported);
    }
    check(assigned.size === nodes.size);
  });
}

export function verifyMovements(r: ImbResult) {
  return guard(r, () => {
    const positive = new Set([
      'receipt',
      'return-in',
      'adjustment-in',
      'transfer-in',
    ]);
    const used = new Set<number>();
    for (const p of r.positions) {
      if (p.status !== 'consistent') continue;
      check(
        !!p.unit && !!p.opening && !!p.closing && !!p.computed && !!p.lines,
      );
      let q = 0n,
        v = 0n,
        opening = 0,
        closing = 0;
      for (const line of p.lines) {
        check(!used.has(line.row));
        used.add(line.row);
        if (line.kind === 'closing' || line.kind === 'opening') {
          check(
            p[line.kind]?.value === line.value &&
              p[line.kind]?.quantity === line.quantity,
          );
          if (line.kind === 'closing') {
            closing++;
            continue;
          }
          opening++;
        }
        const sign =
          line.kind === 'opening' || positive.has(line.kind) ? 1n : -1n;
        q += sign * BigInt(line.quantity);
        v += sign * BigInt(line.value);
      }
      check(
        opening === 1 &&
          closing === 1 &&
          p.computed.quantity === String(q) &&
          p.computed.value === String(v) &&
          p.closing.quantity === String(q) &&
          p.closing.value === String(v),
      );
    }
    for (const a of r.accounts)
      if (a.status === 'consistent') {
        check(!!a.gl && !!a.register && !!a.difference);
        for (const k of ['opening', 'debit', 'credit', 'closing'] as const)
          check(a.gl[k] === a.register[k] && a.difference[k] === '0');
      }
  });
}

export function verifyAssetSections(r: AssetSectionsResult) {
  return guard(r, () => {
    const rows = new Set<number>();
    for (const t of r.assets)
      if (t.status === 'read') {
        for (const k of [
          'cost',
          'depreciation',
          'impairment',
          'carrying',
        ] as const) {
          const list = t.rows[k];
          check(
            list.length === 1 &&
              !rows.has(list[0]) &&
              Number.isSafeInteger(t.amounts[k]),
          );
          rows.add(list[0]);
        }
        const a = t.amounts;
        check(a.cost! - a.depreciation! - a.impairment! === a.carrying);
      }
    for (const a of r.accounts)
      if (a.status === 'consistent')
        check(a.gl !== null && a.gl === a.register && a.difference === 0);
  });
}

export function verifyBatches(r: IntercompanyBatchResult) {
  return guard(r, () => {
    const consumed = new Set<string>();
    for (const b of r.batches) {
      if (b.status !== 'ready') continue;
      const sides = {
        A: distinct(b.entries.A, (x) => x.transactionId),
        B: distinct(b.entries.B, (x) => x.transactionId),
      };
      for (const link of b.relations) {
        check(
          !!link.rows &&
            !!link.net &&
            link.status === 'ready' &&
            link.residual === 0,
        );
        let combined = 0n;
        for (const side of ['A', 'B'] as const) {
          let amount = 0n;
          const ids = link.members[side],
            rows = link.rows[side];
          check(ids.length > 0 && ids.length === rows.length);
          for (const [i, id] of ids.entries()) {
            const e = sides[side].get(id),
              address = rows[i].source + ':' + rows[i].row;
            check(
              !consumed.has(address) &&
                !!e &&
                e.row === rows[i].row &&
                e.source === rows[i].source &&
                e.net === e.debit - e.credit,
            );
            consumed.add(address);
            sides[side].delete(id);
            amount += BigInt(e.net);
          }
          check(amount === BigInt(link.net[side]));
          combined += amount;
        }
        check(combined === 0n);
      }
      check(!sides.A.size && !sides.B.size);
    }
  });
}
