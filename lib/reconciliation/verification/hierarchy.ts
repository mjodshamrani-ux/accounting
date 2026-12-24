import {
  FINH_HEADERS,
  FINH_ROLES,
  type FinHResult,
} from '../tb-financial-hierarchy.ts';
import type { FinHState } from '../tb-financial-hierarchy-io.ts';
import {
  FIN_HIERARCHY_SCOPE_HEADERS as scopeKeys,
  FIN_HIERARCHY_CATEGORIES as categories,
  FIN_HIERARCHY_LIMITS as limits,
} from '../tb-financial-hierarchy-contract.ts';
import { check } from './gate.ts';
import { distinct, identical, sameFields } from './evidence.ts';
import { csvWitness } from './originals.ts';

function sources(r: FinHResult, state: FinHState) {
  check(
    state.scope.confirmed && state.files.length === 4 && r.sources.length === 4,
  );
  sameFields(r.scope, state.scope.fields);
  let cursor = 0;
  const tables = state.files.map(({ name, original, sha256 }, i) => {
    const s = r.sources[i];
    const header = s.header;
    const wanted = [...FINH_HEADERS[i], ...scopeKeys];
    check(
      s.readable &&
        s.role === FINH_ROLES[i] &&
        s.name === name &&
        s.sha256 === sha256 &&
        s.bytes === original.byteLength &&
        s.bytes <= limits.bytes &&
        s.records > 0 &&
        s.records <= limits.rows &&
        !!header &&
        header.length === wanted.length &&
        wanted.every((k) => header.includes(k)),
    );
    const text = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(original);
    const witness = csvWitness(text, ',');
    witness.record(header);
    const rows = new Map<number, Record<string, string>>();
    for (let row = 2; row <= s.records + 1; row++) {
      const item = r.inventory[cursor++];
      check(
        item?.source === i &&
          item.row === row &&
          item.raw.length === header.length,
      );
      witness.record(item.raw);
      const cells = Object.fromEntries(
        header.map((key, j) => [key, item.raw[j]]),
      );
      check(scopeKeys.every((k) => cells[k] === r.scope[k]));
      rows.set(row, cells);
    }
    witness.finish();
    return rows;
  });
  check(cursor === r.inventory.length);
  return tables;
}

function take(rows: Map<number, Record<string, string>>, row: number | null) {
  check(row !== null && rows.has(row));
  const cells = rows.get(row)!;
  rows.delete(row);
  return cells;
}

function amount(raw: string) {
  const parts = /^(-?(?:0|[1-9]\d*))(?:\.(\d{1,2}))?$/.exec(raw);
  check(!!parts);
  const minor = Number(parts[1] + (parts[2] ?? '').padEnd(2, '0'));
  check(
    Number.isSafeInteger(minor) && Math.abs(minor) <= Number(limits.minorAbs),
  );
  return minor;
}

function date(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    !s.startsWith('0000') &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}

export function assertHierarchy(r: FinHResult, state: FinHState) {
  if (r.status === 'blocked') {
    check(r.issues.length > 0 && r.facts === null && r.ownership === null);
    return;
  }
  const { facts, ownership } = r;
  check(
    r.status === 'eligible' &&
      r.issues.length === 0 &&
      !!facts &&
      !!ownership &&
      !!r.categories &&
      !!r.tb &&
      r.lines.length > 0,
  );
  const [tb, mapping, proofs, statement] = sources(r, state);
  const nodes = distinct(r.nodes, (n) => n.id);
  const controls = distinct(r.controls, (c) => c.id);
  const lines = distinct(r.lines, (l) => l.id);
  const children = new Set<string>();
  const accounts = new Set<string>(),
    mappings = new Set<string>(),
    evidence = new Set<string>();
  const totals = new Map<string, bigint>(categories.map((k) => [k, 0n]));
  let debit = 0n,
    credit = 0n;
  for (const n of r.nodes) {
    const cell = take(statement, n.row);
    check(
      !!n.id &&
        n.id === cell['Node ID'] &&
        n.parentId === cell['Parent ID'] &&
        n.kind === cell.Kind &&
        n.lineClass === cell['Line class'] &&
        n.label === cell['Line label'],
    );
    if (n.kind === 'title') {
      check(
        !n.parentId &&
          !n.lineClass &&
          !cell.Amount &&
          n.amount === null &&
          n.depth === null,
      );
      continue;
    }
    const parent = nodes.get(n.parentId);
    check(
      totals.has(n.lineClass) &&
        n.amount === amount(cell.Amount) &&
        ownership[n.id] === n.parentId &&
        n.depth !== null &&
        n.depth > 0 &&
        n.depth <= limits.depth,
    );
    if (n.parentId) {
      check(
        parent?.kind === 'parent' &&
          n.lineClass === parent.lineClass &&
          parent.depth !== null &&
          n.depth === parent.depth + 1,
      );
      children.add(n.id);
    } else check(n.depth === 1);

    if (n.kind === 'parent') {
      const c = controls.get(n.id);
      check(
        c?.row === n.row &&
          c.children.length > 0 &&
          c.supplied === n.amount &&
          c.childTotal === n.amount &&
          c.difference === 0 &&
          facts.parentMinor[n.id] === n.amount,
      );
      controls.delete(n.id);
      continue;
    }
    const line = lines.get(n.id);
    check(
      n.kind === 'leaf' &&
        line?.row === n.row &&
        line.label === n.label &&
        line.lineClass === n.lineClass &&
        line.reported === n.amount &&
        line.calculated === n.amount &&
        line.difference === 0 &&
        line.members.length > 0 &&
        facts.leafMinor[n.id] === n.amount,
    );
    lines.delete(n.id);
    const asset =
      n.lineClass === 'current-asset' || n.lineClass === 'noncurrent-asset';
    const sign = asset ? 'debit-positive' : 'credit-positive';
    const members = [];
    let sum = 0n;
    for (const m of line.members) {
      const a = take(tb, m.tbRow),
        map = take(mapping, m.mappingRow),
        proof = take(proofs, m.evidenceRow);
      const key = JSON.stringify([m.account, m.dimensions]);
      check(
        !!m.account &&
          !!m.dimensions &&
          !!m.mappingId &&
          !!m.evidenceId &&
          !accounts.has(key) &&
          !mappings.has(m.mappingId) &&
          !evidence.has(m.evidenceId),
      );
      accounts.add(key);
      mappings.add(m.mappingId);
      evidence.add(m.evidenceId);
      for (const source of [a, map, proof])
        check(
          source['Account ID'] === m.account &&
            source['Complete dimensions'] === m.dimensions,
        );
      for (const source of [map, proof])
        check(
          source['Line ID'] === n.id &&
            source.Sign === sign &&
            source['Evidence ID'] === m.evidenceId,
        );
      check(
        map['Mapping ID'] === m.mappingId &&
          a['Account class'] === n.lineClass &&
          proof['Account class'] === n.lineClass &&
          proof['Line class'] === n.lineClass &&
          proof['Line label'] === n.label &&
          !!proof['Evidence reference'] &&
          date(proof['Valid from']) &&
          date(proof['Valid to']) &&
          proof['Valid from'] <= r.scope['Period start'] &&
          proof['Valid to'] >= r.scope['Period end'],
      );
      const dr = amount(a.Debit),
        cr = amount(a.Credit);
      check(
        dr >= 0 &&
          cr >= 0 &&
          (!dr || !cr) &&
          m.net === dr - cr &&
          m.contribution === (asset ? dr - cr : cr - dr),
      );
      debit += BigInt(dr);
      credit += BigInt(cr);
      sum += BigInt(m.contribution);
      members.push(m.account + '|' + m.dimensions);
    }
    identical(members.sort(), facts.members[n.id]);
    check(sum === BigInt(n.amount));
    totals.set(n.lineClass, totals.get(n.lineClass)! + sum);
  }
  for (const control of r.controls) {
    let total = 0n;
    for (const id of control.children) {
      const child = nodes.get(id);
      check(
        children.delete(id) &&
          child?.parentId === control.id &&
          child.amount !== null,
      );
      total += BigInt(child.amount);
    }
    check(Number(total) === control.supplied);
  }
  check(
    !children.size &&
      !lines.size &&
      !controls.size &&
      !tb.size &&
      !mapping.size &&
      !proofs.size &&
      !statement.size &&
      Object.keys(ownership).length === r.lines.length + r.controls.length &&
      Object.keys(facts.members).length === r.lines.length &&
      Object.keys(facts.leafMinor).length === r.lines.length &&
      Object.keys(facts.parentMinor).length === r.controls.length,
  );
  check(
    debit === credit &&
      debit <= limits.minorAbs &&
      Number(debit) === r.tb.debit &&
      Number(credit) === r.tb.credit &&
      facts.debitMinor === r.tb.debit &&
      facts.creditMinor === r.tb.credit,
  );
  const expected = Object.fromEntries(
    categories.map((k) => [k, Number(totals.get(k))]),
  );
  sameFields(expected, facts.categoryMinor);
  sameFields(expected, r.categories.reported);
  sameFields(expected, r.categories.calculated);
  check(
    expected['current-asset'] + expected['noncurrent-asset'] ===
      expected['current-liability'] +
        expected['noncurrent-liability'] +
        expected.equity &&
      r.equation?.calculated === 0 &&
      r.equation.reported === 0 &&
      facts.equationMinor === 0,
  );
}
