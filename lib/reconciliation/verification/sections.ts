// Assertion-specific controls for the separate read-only families. A held
// section stays held, and is never required to furnish another section's proof.
import { ledgerSources, assetSources } from './section-sources.ts';
import type { GlsInput, GlsResult } from '../gl-tb-sections.ts';
import { assertHierarchy } from './hierarchy.ts';
import type { FinHState } from '../tb-financial-hierarchy-io.ts';
import type { FinHResult } from '../tb-financial-hierarchy.ts';
import {
  imbDate,
  type ImbResult,
  type ImbSide,
} from '../inventory-movement-bridge.ts';
import type {
  AssetSectionsResult,
  AssetSectionsInput,
} from '../fixed-assets-sections.ts';
import { IC_SCOPE_FIELDS, IC_SCOPE_HEADERS } from '../intercompany.ts';
import { currencyPrecision } from '../currency-precision.ts';
import { minor } from './source-book.ts';
import type {
  IntercompanyBatchInput,
  IntercompanyBatchPlace,
  IntercompanyBatchResult,
} from '../intercompany-batch.ts';
import { assess, check, guard } from './gate.ts';
import { distinct, identical, field, sameFields } from './evidence.ts';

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

export function verifySections(r: GlsResult, s: GlsInput) {
  return guard(r, () => {
    ledgerSources(s, r);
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

export function verifyHierarchy(r: FinHResult, state: FinHState) {
  return guard(r, () => assertHierarchy(r, state));
}

type MovementSource = {
  register: string[][] | null;
  gl: string[][] | null;
  fields: ImbResult['scope'];
};

function movementTable(records: string[][]) {
  const strip = (v = '') => v.replace(/^ +| +$/g, '');
  const header = records.findIndex((cells) => cells.some((v) => strip(v)));
  check(header >= 0);
  const head = records[header].map((v) => strip(v)),
    index = new Map(head.map((h, i) => [h, i]));
  const rows = new Set<number>(),
    repeated = new Set<number>();
  for (let i = header + 1; i < records.length; i++) {
    const cells = records[i];
    if (!cells.some((v) => strip(v))) continue;
    if (
      head.every((v, j) => strip(cells[j]) === v) &&
      !cells.slice(head.length).some((v) => strip(v))
    )
      repeated.add(i + 1);
    else rows.add(i + 1);
  }
  return {
    rows,
    repeated,
    get: (row: number, key: string) => strip(records[row - 1][index.get(key)!]),
  };
}

export function verifyMovements(r: ImbResult, s: MovementSource) {
  return guard(r, () => {
    sameFields(r.scope, s.fields);
    if (!s.register) {
      check(
        !!r.refused && !r.positions.length && !r.accounts.length && !r.totals,
      );
      return;
    }
    check(
      !r.refused &&
        r.decimals !== null &&
        r.decimals === currencyPrecision(s.fields.Currency),
    );
    const reg = movementTable(s.register),
      gl = s.gl ? movementTable(s.gl) : null;
    check(!!gl === !r.run.includes('GL_FILE'));
    for (const x of r.repeatedHeaders)
      check((x.file === 'gl' ? gl : reg)?.repeated.delete(x.row));
    check(!reg.repeated.size && !gl?.repeated.size);
    for (const x of r.unplaced)
      check((x.file === 'gl' ? gl : reg)?.rows.delete(x.row));
    const start = s.fields['Period start'],
      end = s.fields['Period end'];
    const inside = (row: number) => {
      // Malformed dates cannot join a transfer on another position.
      const date = imbDate(reg.get(row, 'Posting date'));
      return date !== null && date >= start && date <= end;
    };
    for (const x of r.excluded)
      check(
        reg.rows.delete(x.row) &&
          reg.get(x.row, 'Movement ID') === x.id &&
          !inside(x.row),
      );
    const positive = new Set([
      'receipt',
      'return-in',
      'adjustment-in',
      'transfer-in',
    ]);
    const accounts = distinct(r.accounts, (a) => a.account);
    const sums = new Map<string, Record<keyof ImbSide, bigint>>();
    const transfers = new Map<string, string[]>();
    for (const row of reg.rows) {
      if (
        !inside(row) ||
        !['transfer-in', 'transfer-out'].includes(reg.get(row, 'Kind'))
      )
        continue;
      const id = reg.get(row, 'Transfer ID');
      const pair = transfers.get(id) ?? [];
      pair.push(reg.get(row, 'GL account'));
      transfers.set(id, pair);
    }
    for (const p of r.positions) {
      check(p.rows.length > 0 && p.key === p.item + '|' + p.dims);
      for (const i of p.rows) {
        check(
          reg.rows.delete(i) &&
            reg.get(i, 'Item ID') === p.item &&
            reg.get(i, 'Item dimensions') === p.dims,
        );
        if (p.status !== 'consistent')
          check(
            accounts.get(reg.get(i, 'GL account'))?.status !== 'consistent',
          );
      }
      if (p.status !== 'consistent') continue;
      check(
        !p.codes.length &&
          !r.run.includes('LINE_UNREADABLE') &&
          !!p.unit &&
          !!p.account &&
          accounts.has(p.account) &&
          !!p.opening &&
          !!p.closing &&
          !!p.computed &&
          !!p.lines &&
          !!p.flows,
      );
      const totals = sums.get(p.account) ?? {
        opening: 0n,
        debit: 0n,
        credit: 0n,
        closing: 0n,
      };
      sums.set(p.account, totals);
      const rows = new Set(p.rows),
        flows = new Map<string, [bigint, bigint]>();
      let q = 0n,
        v = 0n,
        opening = 0,
        closing = 0;
      for (const line of p.lines) {
        const get = (k: string) => reg.get(line.row, k);
        check(
          rows.delete(line.row) &&
            get('Movement ID') === line.id &&
            get('Kind') === line.kind &&
            get('Unit') === p.unit &&
            get('GL account') === p.account &&
            inside(line.row) &&
            String(minor(get('Quantity'), 3)) === line.quantity &&
            String(minor(get('Value'), r.decimals)) === line.value,
        );
        const quantity = BigInt(line.quantity),
          value = BigInt(line.value);
        if (line.kind === 'opening' || line.kind === 'closing') {
          check(
            p[line.kind]?.value === line.value &&
              p[line.kind]?.quantity === line.quantity,
          );
          totals[line.kind] += value;
          if (line.kind === 'closing') {
            closing++;
            continue;
          }
          opening++;
        } else {
          const flow = flows.get(line.kind) ?? [0n, 0n];
          flows.set(line.kind, [flow[0] + quantity, flow[1] + value]);
          // Transfers internal to a single account are absent from GL turnover.
          const pair =
            line.kind === 'transfer-out' || line.kind === 'transfer-in'
              ? transfers.get(get('Transfer ID'))
              : undefined;
          if (!pair || pair.some((account) => account !== p.account))
            totals[positive.has(line.kind) ? 'debit' : 'credit'] += value;
        }
        const sign =
          line.kind === 'opening' || positive.has(line.kind) ? 1n : -1n;
        q += sign * quantity;
        v += sign * value;
      }
      for (const [kind, flow] of Object.entries(p.flows)) {
        const pair = flows.get(kind) ?? [0n, 0n];
        check(
          flow.quantity === String(pair[0]) && flow.value === String(pair[1]),
        );
        flows.delete(kind);
      }
      check(
        !flows.size &&
          !rows.size &&
          opening === 1 &&
          closing === 1 &&
          p.computed.quantity === String(q) &&
          p.computed.value === String(v) &&
          p.closing.quantity === String(q) &&
          p.closing.value === String(v),
      );
    }
    for (const a of r.accounts) {
      for (const i of a.rows)
        check(gl?.rows.delete(i) && gl.get(i, 'GL account') === a.account);
      if (a.status !== 'consistent') continue;
      const sum = sums.get(a.account);
      check(
        !r.run.length &&
          !a.codes.length &&
          a.rows.length === 1 &&
          !!sum &&
          !!gl &&
          !!a.gl &&
          !!a.register &&
          !!a.difference,
      );
      for (const k of ['opening', 'debit', 'credit', 'closing'] as const)
        check(
          a.gl[k] ===
            String(
              minor(
                gl.get(a.rows[0], k[0].toUpperCase() + k.slice(1)),
                r.decimals,
              ),
            ) &&
            a.gl[k] === a.register[k] &&
            a.register[k] === String(sum[k]) &&
            a.difference[k] === '0',
        );
    }
    check(!reg.rows.size && !gl?.rows.size);
  });
}

export function verifyAssetSections(
  r: AssetSectionsResult,
  s: AssetSectionsInput,
) {
  return guard(r, () => {
    assetSources(s, r);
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

// Ledger rows must be assigned once, including rows the engine could not
// place. Relationship evidence is a different source from the transactions.
function batchSources(s: IntercompanyBatchInput, r: IntercompanyBatchResult) {
  const batches = distinct(r.batches, (b) => b.id);
  const addresses = new Set<string>();
  const take = ({ source, row }: IntercompanyBatchPlace) => {
    check(s.readings[source]?.role === 'entity-ledger' && row > 1);
    const k = source + ':' + row;
    check(!addresses.has(k));
    addresses.add(k);
  };
  for (const row of r.unassigned) take(row);
  const declarations = new Set<number>(),
    members = new Set<number>();
  const fields = s.files.map((f) => field(f.sheets[0].rows));
  for (const b of r.batches) {
    for (const row of b.declarations) {
      check(
        s.readings[row.source]?.role === 'batch-declaration' &&
          !declarations.has(row.row) &&
          fields[row.source](row.row, 'Batch ID') === b.id,
      );
      declarations.add(row.row);
    }
    for (const side of ['A', 'B'] as const)
      for (const row of b.sides[side]) take(row);
    if (b.status !== 'ready') continue;
    check(
      !b.codes.length &&
        !b.findings.length &&
        !r.run.length &&
        b.declarations.length === 1 &&
        b.relations.length > 0 &&
        b.decimals === currencyPrecision(b.scope.currency),
    );
    const decl = b.declarations[0],
      get = fields[decl.source];
    for (const [i, k] of IC_SCOPE_FIELDS.entries())
      check(get(decl.row, IC_SCOPE_HEADERS[i]) === b.scope[k]);
    const scope = b.scope;
    for (const side of ['A', 'B'] as const) {
      check(
        b.entries[side].length > 0 &&
          b.sides[side].length === b.entries[side].length,
      );
      for (const [i, e] of b.entries[side].entries()) {
        const at = b.sides[side][i];
        check(at.source === e.source && at.row === e.row && e.side === side);
        const value = (k: string) => fields[e.source](e.row, k);
        check(
          value('Entity') === (side === 'A' ? scope.entityA : scope.entityB) &&
            value('Counterparty') ===
              (side === 'A' ? scope.entityB : scope.entityA) &&
            value('Ledger') ===
              (side === 'A' ? scope.ledgerA : scope.ledgerB) &&
            value('Account ID') ===
              (side === 'A' ? scope.accountA : scope.accountB) &&
            value('Complete dimensions') ===
              (side === 'A' ? scope.dimensionsA : scope.dimensionsB),
        );
        for (let j = 8; j < IC_SCOPE_FIELDS.length; j++)
          check(value(IC_SCOPE_HEADERS[j]) === scope[IC_SCOPE_FIELDS[j]]);
        check(
          value('Transaction ID') === e.transactionId &&
            value('Counterparty transaction ID') ===
              e.counterpartyTransactionId &&
            value('Posting date') === e.date &&
            e.date >= scope.start &&
            e.date <= scope.end &&
            e.debit === minor(value('Debit'), b.decimals) &&
            e.credit === minor(value('Credit'), b.decimals) &&
            e.debit >= 0 &&
            e.credit >= 0 &&
            (!e.debit || !e.credit),
        );
      }
    }
    for (const link of b.relations) {
      const ids = { A: [] as string[], B: [] as string[] };
      for (const at of link.places) {
        const value = (k: string) => fields[at.source](at.row, k),
          side = value('Side');
        check(
          s.readings[at.source]?.role === 'relation-members' &&
            !members.has(at.row) &&
            value('Batch ID') === b.id &&
            value('Relation ID') === link.relationId &&
            (side === 'A' || side === 'B') &&
            value('Valid from') <= scope.start &&
            value('Valid to') >= scope.end,
        );
        members.add(at.row);
        ids[side].push(value('Transaction ID'));
      }
      identical(ids.A, link.members.A);
      identical(ids.B, link.members.B);
    }
  }
  if (r.run.length) return;
  for (const [source, f] of s.files.entries()) {
    const rows = f.sheets[0].rows,
      role = s.readings[source].role;
    for (let i = 1; i < rows.length; i++) {
      if (!rows[i].some((v) => v.trim())) continue;
      if (role === 'batch-declaration') check(declarations.delete(i + 1));
      else if (role === 'entity-ledger')
        check(addresses.delete(source + ':' + (i + 1)));
      else if (
        batches.get(fields[source](i + 1, 'Batch ID'))?.status === 'ready'
      )
        check(members.delete(i + 1));
    }
  }
  check(!addresses.size && !declarations.size && !members.size);
}

export function verifyBatches(
  r: IntercompanyBatchResult,
  s: IntercompanyBatchInput,
) {
  return guard(r, () => {
    batchSources(s, r);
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
