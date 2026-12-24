// Read the physical addresses, not the producer's section or account objects.
// GL and assets share the block boundary convention but *not* text trimming.
import type { GlsInput, GlsResult } from '../gl-tb-sections.ts';
import type {
  AssetSectionsInput,
  AssetSectionsResult,
} from '../fixed-assets-sections.ts';
import { currencyPrecision } from '../currency-precision.ts';
import { check } from './gate.ts';
import { distinct, field, identical, sameFields } from './evidence.ts';
import { minor } from './source-book.ts';

// A record outside a block has no owner. Losing it in both replays must
// not permit confirmation of accounts whose totals still happen to agree.
function verifyStrays(
  physical: Set<string>,
  result: GlsResult | AssetSectionsResult,
) {
  const held = physical.size > 0;
  check(result.run.includes('STRAY_ROW') === held);
  for (const a of result.accounts) {
    check(a.codes.includes('STRAY_ROW') === held);
    if (held) check(a.status === 'held');
  }
  for (const entry of result.unplaced) {
    const [file, row, code] = Array.isArray(entry)
      ? entry
      : [entry.file, entry.row, entry.code];
    if (code === 'STRAY_ROW')
      check(Number.isInteger(row) && physical.delete(file + ':' + row));
  }
  check(physical.size === 0);
}

function* blocks(
  rows: string[][],
  file: 'gl' | 'tb' | 'register-sections',
  strays: Set<string>,
) {
  const page = file === 'tb';
  const exact = file === 'register-sections';
  const text = (s = '') => (exact ? s : s.replace(/^ +| +$/g, ''));
  // Opening and closing markers each have exactly two meaningful fields.
  // Check all trailing cells, including those beyond a gap in a padded row.
  const marker = (at: number, id: string) =>
    id !== '' &&
    text(rows[at - 1][1]) === id &&
    rows[at - 1].every((cell, j) => j < 2 || !text(cell));
  const start = page ? 'Page' : 'Section',
    stop = page ? 'End page' : 'End section';
  let i = 0;
  while (i < rows.length) {
    if (text(rows[i][0]) !== start) {
      if (rows[i].some((v) => text(v))) strays.add(file + ':' + (i + 1));
      i++;
      continue;
    }
    const id = text(rows[i][1]),
      row = ++i;
    const labels = new Map<string, string>(),
      body: number[] = [];
    let columns: string[] | undefined;
    while (i < rows.length && ![start, stop].includes(text(rows[i][0]))) {
      const cells = rows[i++];
      if (!cells.some((v) => text(v))) continue;
      if (columns) body.push(i);
      else if (cells.some((v, j) => j >= 2 && text(v)))
        columns = cells.map((v) => text(v));
      else {
        const key = text(cells[0]);
        labels.set(key, labels.has(key) ? '' : text(cells[1]));
      }
    }
    const end = i < rows.length && text(rows[i][0]) === stop ? ++i : null;
    const get = (at: number, key: string) =>
      text(rows[at - 1][columns?.indexOf(key) ?? -1]);
    yield {
      row,
      id,
      labels,
      get,
      body,
      end,
      closed: !!end && marker(row, id) && marker(end, id),
    };
  }
}

export function ledgerSources(s: GlsInput, r: GlsResult) {
  const { scope } = s;
  sameFields(scope, r.scope);
  check(r.decimals === currencyPrecision(scope.currency));
  const [gl, tb] = s.files.map((f, i) => {
    check(r.sources[i].hash === f.sha256);
    return f.sheets[0].rows;
  });
  const inScope = (h: Map<string, string>) =>
    h.get('Entity') === scope.entity &&
    h.get('Ledger') === scope.ledger &&
    h.get('Currency') === scope.currency &&
    h.get('Currency basis') === scope.currencyBasis &&
    h.get('Posting status') === scope.postingStatus &&
    h.get('Posting layer') === scope.postingLayer &&
    h.get('Period start') === scope.start &&
    h.get('Period end') === scope.end;
  const sections = new Map<number, GlsResult['accounts'][number]>(),
    accounts = new Map<number, GlsResult['accounts'][number]>();
  for (const a of r.accounts) {
    check(
      a.key === a.account + '|' + a.dimensions &&
        a.sections.length + a.rows.length > 0,
    );
    for (const x of a.sections) {
      check(!sections.has(x.row));
      sections.set(x.row, a);
    }
    for (const x of a.rows) {
      check(!accounts.has(x.row));
      accounts.set(x.row, a);
    }
    if (a.status === 'consistent') check(!a.codes.length && !r.run.length);
  }
  const omitted = new Set(r.excludedSections.map((x) => x.row));
  const skipped = new Set(r.excludedPages.map((x) => x.row));
  const loose = new Set(r.unplaced.map((x) => x.file + ':' + x.row));
  const strays = new Set<string>();
  for (const b of blocks(gl, 'gl', strays)) {
    const a = sections.get(b.row);
    if (!a) {
      check(
        (omitted.has(b.row) && !inScope(b.labels)) || loose.has('gl:' + b.row),
      );
      continue;
    }
    sections.delete(b.row);
    if (a.status !== 'consistent') continue;
    check(
      b.closed &&
        b.id === a.sections[0].id &&
        inScope(b.labels) &&
        b.labels.get('Account') === a.account &&
        b.labels.get('Complete dimensions') === a.dimensions,
    );
    const six = [0, 0, 0, 0, 0, 0],
      ids = new Set<string>();
    let open = 0,
      close = 0;
    for (const row of b.body) {
      const kind = b.get(row, 'Record kind'),
        id = b.get(row, 'Record ID'),
        date = b.get(row, 'Posting date');
      check(!!id && !ids.has(id) && date >= scope.start && date <= scope.end);
      ids.add(id);
      let offset = 2;
      if (kind === 'opening') {
        check(++open === 1 && date === scope.start);
        offset = 0;
      } else if (kind === 'closing') {
        check(++close === 1 && date === scope.end);
        offset = 4;
      } else check(kind === 'movement');
      six[offset] += minor(b.get(row, 'Debit'), r.decimals);
      six[offset + 1] += minor(b.get(row, 'Credit'), r.decimals);
    }
    check(open === 1 && close === 1 && !!a.gl);
    identical(six, a.gl);
  }
  // A written parent control spans all pages of this scope. Defer reading
  // a sibling's figures until a positive claim actually needs that control.
  const amounts = [
    'Opening debit',
    'Opening credit',
    'Period debit',
    'Period credit',
    'Closing debit',
    'Closing credit',
  ];
  type Read = () => number[];
  const parents = new Map<
    string,
    { children: Read[]; totals: Read[]; needed: boolean }
  >();
  for (const b of blocks(tb, 'tb', strays)) {
    if (skipped.has(b.row)) {
      check(!inScope(b.labels));
      continue;
    }
    if (loose.has('tb:' + b.row)) continue;
    for (const row of b.body) {
      const a = accounts.get(row);
      const total = b.get(row, 'Row type') === 'total';
      const parent = b.get(row, total ? 'Account' : 'Parent account');
      const values = () => amounts.map((k) => minor(b.get(row, k), r.decimals));
      if (parent && (total || a)) {
        const key = JSON.stringify([parent, b.get(row, 'Complete dimensions')]);
        const group = parents.get(key) ?? {
          children: [],
          totals: [],
          needed: false,
        };
        if (total) group.totals.push(values);
        else {
          group.children.push(values);
          if (a?.status === 'consistent') group.needed = true;
        }
        parents.set(key, group);
      }
      if (!a) {
        check(total || loose.has('tb:' + row));
        continue;
      }
      accounts.delete(row);
      if (a.status !== 'consistent') continue;
      check(
        b.closed &&
          b.id === a.rows[0].page &&
          inScope(b.labels) &&
          b.get(row, 'Row type') === 'account' &&
          b.get(row, 'Account') === a.account &&
          b.get(row, 'Complete dimensions') === a.dimensions &&
          !!a.tb,
      );
      identical(values(), a.tb);
    }
  }
  verifyStrays(strays, r);
  for (const group of parents.values()) {
    if (!group.needed || !group.totals.length) continue;
    const sum = amounts.map(() => 0n);
    for (const read of group.children)
      read().forEach((v, i) => {
        sum[i] += BigInt(v);
      });
    for (const read of group.totals) identical(sum, read().map(BigInt));
  }
  check(!sections.size && !accounts.size);
}

export function assetSources(s: AssetSectionsInput, r: AssetSectionsResult) {
  check(
    s.scope.confirmed && r.decimals === currencyPrecision(s.scope.currency),
  );
  const [reg, map, gl] = s.files.map((f, i) => {
    check(f.sha256 === r.hashes[i]);
    return f.sheets[0].rows;
  });
  const physical = new Map<
    number,
    { section: number; get: (at: number, key: string) => string }
  >();
  let n = 0;
  const strays = new Set<string>();
  for (const b of blocks(reg, 'register-sections', strays)) {
    const sec = r.sections[n++];
    check(sec?.[0] === b.row && sec[1] === b.end);
    const inScope =
      b.labels.get('Entity') === s.scope.entity &&
      b.labels.get('Currency') === s.scope.currency &&
      b.labels.get('Asset ledger') === s.scope.assetLedger &&
      b.labels.get('As of') === s.scope.asOf;
    if (sec[5] === 'excluded') {
      check(!inScope);
      continue;
    }
    if (sec[5] === 'read') {
      check(
        !sec[6].length &&
          b.closed &&
          sec[2] === b.id &&
          b.labels.get('Location') === sec[3] &&
          b.labels.get('Category') === sec[4] &&
          inScope,
      );
      // Section controls can cover only a subset of the components.
      const seen = new Set<string>();
      for (const i of b.body) {
        const [kind, c, text] = reg[i - 1];
        if (kind !== 'Section total') continue;
        check(
          ['cost', 'depreciation', 'impairment', 'carrying'].includes(c) &&
            !seen.has(c),
        );
        seen.add(c);
        let sum = 0n;
        for (const row of b.body)
          if (
            reg[row - 1][0] !== 'Section total' &&
            b.get(row, 'Component') === c
          )
            sum += BigInt(minor(b.get(row, 'Amount'), r.decimals));
        check(sum === BigInt(minor(text, r.decimals)));
      }
    }
    for (const row of b.body)
      if (reg[row - 1][0] !== 'Section total')
        physical.set(row, { section: b.row, get: b.get });
  }
  check(n === r.sections.length && r.inventory.register.stray === strays.size);
  verifyStrays(strays, r);
  const sections = distinct(r.sections, (b) => b[0]);
  const pairs = new Map<string, string>(),
    m = field(map),
    g = field(gl);
  const key = (...parts: string[]) => JSON.stringify(parts);
  const classes = {
    cost: 'fixed-asset-cost',
    depreciation: 'accumulated-depreciation',
    impairment: 'accumulated-impairment',
  };
  for (let i = 2; i <= map.length; i++) {
    if (
      !(m(i, 'Valid from') <= s.scope.asOf && m(i, 'Valid to') >= s.scope.asOf)
    )
      continue;
    const c = m(i, 'Component') as keyof typeof classes;
    const pair = key(m(i, 'Category'), c);
    pairs.set(
      pair,
      pairs.has(pair) || m(i, 'Account class') !== classes[c]
        ? ''
        : key(m(i, 'GL account'), m(i, 'GL dimensions')),
    );
  }
  // Map defects hold that component. An unusable candidate cannot place
  // its asset into an unrelated component's independently supported account.
  const unavailable = new Set<string>();
  for (const [category, component] of r.unmapped) {
    unavailable.add(component);
    pairs.delete(key(category, component));
  }
  const accounts = distinct(r.accounts, (a) => key(a.account, a.dimensions));
  const expected = new Map<string, Map<string, number>>();
  for (const [id, a] of accounts) {
    if (a.status === 'consistent') {
      const i = a.glRow;
      check(
        !r.run.length &&
          !a.codes.length &&
          a.component !== null &&
          !unavailable.has(a.component) &&
          !!i &&
          g(i, 'GL account') === a.account &&
          g(i, 'GL dimensions') === a.dimensions &&
          g(i, 'Account class') === classes[a.component] &&
          g(i, 'Entity') === s.scope.entity &&
          g(i, 'GL ledger') === s.scope.glLedger &&
          g(i, 'Currency') === s.scope.currency &&
          g(i, 'As of') === s.scope.asOf,
      );
      const net =
        minor(g(i, 'Debit'), r.decimals) - minor(g(i, 'Credit'), r.decimals);
      check(a.gl === (a.component === 'cost' ? net : -net));
      expected.set(id, new Map());
    }
  }
  for (let i = 2; i <= gl.length; i++) {
    if (!gl[i - 1].some(Boolean) || r.run.includes('GL_UNREADABLE')) continue;
    const a = accounts.get(key(g(i, 'GL account'), g(i, 'GL dimensions')));
    check(!!a && (a.status !== 'consistent' || i === a.glRow));
  }
  for (const t of r.assets) {
    const sec = sections.get(t.sectionRow);
    check(
      !!sec &&
        sec[2] === t.section &&
        sec[3] === t.location &&
        sec[4] === t.category,
    );
    if (t.status === 'read')
      check(!t.codes.length && !t.unread.length && !!t.valuation);
    for (const i of t.unread) check(physical.delete(i));
    for (const c of [
      'cost',
      'depreciation',
      'impairment',
      'carrying',
    ] as const) {
      for (const i of t.rows[c]) {
        const p = physical.get(i);
        check(
          p?.section === t.sectionRow &&
            p.get(i, 'Asset ID') === t.assetId &&
            p.get(i, 'Asset dimensions') === t.dimensions &&
            p.get(i, 'Component') === c,
        );
        physical.delete(i);
        if (t.status === 'read')
          check(
            p.get(i, 'Valuation reference') === t.valuation &&
              minor(p.get(i, 'Amount'), r.decimals) === t.amounts[c],
          );
      }
      if (c === 'carrying') continue;
      const id = pairs.get(key(t.category, c));
      if (!id) continue;
      const members = expected.get(id);
      if (!members) continue;
      const member = key(t.section, t.assetId, t.dimensions, c);
      check(
        sec[5] === 'read' &&
          t.status === 'read' &&
          accounts.get(id)?.component === c &&
          !members.has(member),
      );
      members.set(member, t.amounts[c]!);
    }
  }
  for (const p of physical.values())
    check(sections.get(p.section)?.[5] === 'held');
  for (const [id, members] of expected) {
    const a = accounts.get(id)!;
    check(members.size > 0 && members.size === a.members.length);
    let total = 0n;
    for (const member of a.members) {
      const k = key(...member);
      check(members.has(k));
      total += BigInt(members.get(k)!);
      members.delete(k);
    }
    check(BigInt(a.register!) === total);
  }
}
