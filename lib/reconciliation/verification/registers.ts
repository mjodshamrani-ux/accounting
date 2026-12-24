import {
  ASSET_FIELDS,
  ASSET_SCOPE_HEADERS,
  ASSET_LONG_FAMILY,
} from '../fixed-assets.ts';
import type {
  AssetInput,
  AssetResult,
  AssetComponent,
} from '../fixed-assets.ts';
import type { StockInput, StockResult } from '../inventory-register.ts';
import { check, guard } from './gate.ts';
import { book, column, minor } from './source-book.ts';
import { distinct, field, identical, sameFields } from './evidence.ts';
import { currencyPrecision } from '../currency-precision.ts';
import type { InventoryPdfSpan } from '../inventory-pdf-register.ts';

// G3 has already checked each operator boundary. At the G4 release point
// connect each item to that literal, independently of the intermediate raw
// record and of the account total (which cannot prove quantities).
export function verifyStockPdf(hash: string, r: StockResult) {
  return guard(r, () => {
    const pdf = r.pdfEvidence;
    check(!!pdf && pdf.reading.source.sha256 === hash);
    if (r.issues.length) return;
    const { reading, records, literals } = pdf;
    check(reading.status === 'interpreted' && !pdf.issues.length);
    const pages = reading.source.pages;
    const byItem = distinct(
      literals,
      ({ span }) => span.page + ':' + span.items[0],
    );
    const literal = (span: InventoryPdfSpan) => {
      const ref = byItem.get(span.page + ':' + span.items[0]);
      check(!!ref && ref.span.line === span.line && span.sourceHash === hash);
      identical(ref.span.items, span.items);
      const text = pages[span.page - 1].literals.text.slice(ref.start, ref.end);
      check(ref.text === text);
      return text;
    };
    let index = 0;
    let remaining = new Set<number>();
    let page = 0,
      line = 0;
    for (const [i, physical] of reading.inventory.entries()) {
      if (physical.page !== page) {
        check(!remaining.size);
        remaining = new Set(pages[page++].tokens.map((t) => t.item));
        line = 0;
      }
      check(physical.page === page && physical.line === ++line);
      for (const token of physical.items) check(remaining.delete(token));
      if (physical.kind !== 'record') continue;
      const record = reading.records[index],
        raw = records[index],
        item = r.records[0][index];
      const id = JSON.stringify([reading.family, 0, hash, page, line]);
      check(
        record?.page === page &&
          record.line === line &&
          raw?.id === id &&
          raw.row === i + 1 &&
          item?.id === id &&
          item.row === i + 1 &&
          item.page === page &&
          r.memberIds[index] === id,
      );
      const owned = new Set(physical.items);
      for (const [field, pair] of Object.entries(record.fields)) {
        check(
          pair.value.page === page &&
            pair.value.line === line &&
            literal(pair.role) === field &&
            literal(pair.value) === raw.raw[field],
        );
        for (const token of pair.value.items) check(owned.delete(token));
      }
      check(!owned.size);
      if (record.parent && record.batch) {
        check(
          raw.raw['Item dimensions'] ===
            'warehouse=' +
              literal(record.parent.value) +
              ';batch=' +
              literal(record.batch.value),
        );
      } else check(!!record.fields['Item dimensions']);
      const v = raw.raw,
        precision = Number(v['Quantity precision']);
      identical(item.values, [
        v['Item ID'],
        v['Item dimensions'],
        minor(v.Quantity, precision),
        v.Unit,
        precision,
        minor(v['Posted value'], r.decimals),
        v['Valuation reference'],
      ]);
      index++;
    }
    check(
      page === pages.length &&
        !remaining.size &&
        index === records.length &&
        index === reading.records.length &&
        index === r.records[0].length,
    );
  });
}

export function verifyAssets(s: AssetInput, r: AssetResult) {
  return guard(r, () => {
    book(
      s,
      r,
      ASSET_FIELDS,
      ASSET_SCOPE_HEADERS,
      s.readings[0].family === ASSET_LONG_FAMILY,
    );
    if (r.issues.length) return;
    const [items, maps, evidence, gl] = r.records;
    const reads = s.files.map((_, i) => column(s, i));
    const money = (i: number, n: number, h: string) =>
      minor(reads[i](n, h), r.decimals);
    const components = ['cost', 'depreciation', 'impairment'] as const;
    const register = { cost: 0n, depreciation: 0n, impairment: 0n },
      ledger = { ...register };
    const index = new Map<string, (typeof items)[number]>();
    const used = new Set<string>();
    const componentRows = new Set<number>();
    for (const t of items) {
      check(
        t.asset === reads[0](t.row, 'Asset ID') &&
          t.dimensions === reads[0](t.row, 'Asset dimensions') &&
          t.carrying === t.cost - t.depreciation - t.impairment &&
          t.carrying >= 0,
      );
      check(
        (t.representation === 'long-components') ===
          (s.readings[0].family === ASSET_LONG_FAMILY),
      );
      if (t.representation === 'long-components') {
        check(
          t.componentEvidence?.length === 4 &&
            new Set(t.componentEvidence.map((c) => c.component)).size === 4,
        );
        for (const c of t.componentEvidence) {
          check(!componentRows.has(c.row));
          componentRows.add(c.row);
          check(
            c.asset === reads[0](c.row, 'Asset ID') &&
              c.dimensions === reads[0](c.row, 'Asset dimensions') &&
              c.asset === t.asset &&
              c.dimensions === t.dimensions &&
              c.component === reads[0](c.row, 'Component') &&
              c.sourceHash === s.files[0].sha256 &&
              c.minor === money(0, c.row, 'Amount') &&
              c.minor === t[c.component as AssetComponent | 'carrying'],
          );
        }
      } else {
        check(
          t.cost === money(0, t.row, 'Cost') &&
            t.depreciation === money(0, t.row, 'Accumulated depreciation') &&
            t.impairment === money(0, t.row, 'Impairment') &&
            t.carrying === money(0, t.row, 'Carrying amount'),
        );
      }
      for (const k of components) {
        register[k] += BigInt(t[k]);
        const key =
          k +
          ':' +
          (t.componentEvidence?.find((e) => e.component === k)?.row ?? t.row);
        check(!index.has(key));
        index.set(key, t);
      }
    }
    for (const [i, rows] of [maps, evidence].entries()) {
      const read = reads[i + 1];
      for (const m of rows) {
        check(
          m.asset === read(m.row, 'Asset ID') &&
            m.dimensions === read(m.row, 'Asset dimensions') &&
            m.component === read(m.row, 'Component') &&
            m.account === read(m.row, 'GL account') &&
            m.glDimensions === read(m.row, 'GL dimensions') &&
            m.id === read(m.row, i ? 'Evidence ID' : 'Mapping ID'),
        );
        if ('evidence' in m) check(m.evidence === read(m.row, 'Evidence ID'));
      }
    }
    if (s.readings[0].family === ASSET_LONG_FAMILY) {
      for (const entry of r.inventory)
        if (
          entry.source === 0 &&
          entry.row > 1 &&
          s.files[0].sheets[0].rows[entry.row - 1].some((t) => t.trim())
        )
          check(componentRows.delete(entry.row));
      check(!componentRows.size);
    }
    const lookup = distinct(maps, (m) =>
      JSON.stringify([m.asset, m.dimensions, m.component]),
    );
    const accounts = distinct(gl, (g) => g.row);
    for (const c of r.comparisons) {
      const g = accounts.get(c.glRow);
      check(
        !!g &&
          g.account === c.account &&
          g.glDimensions === c.dimensions &&
          g.component === c.component &&
          g.debit === money(3, g.row, 'Debit') &&
          g.credit === money(3, g.row, 'Credit'),
      );
      accounts.delete(g.row);
      const net = (g.debit - g.credit) * (g.component === 'cost' ? 1 : -1);
      ledger[c.component] += BigInt(net);
      let sum = 0n;
      for (const row of c.registerRows) {
        const key = c.component + ':' + row,
          t = index.get(key);
        check(!!t && !used.has(key));
        used.add(key);
        const m = lookup.get(
          JSON.stringify([t.asset, t.dimensions, c.component]),
        );
        check(m?.account === c.account && m.glDimensions === c.dimensions);
        sum += BigInt(t[c.component]);
      }
      check(
        c.gl === net &&
          c.register === Number(sum) &&
          c.difference === c.register - net,
      );
    }
    check(!accounts.size && !!r.totals);
    for (const [i, t] of [register, ledger].entries()) {
      const report = i ? r.totals.gl : r.totals.register;
      for (const k of components) check(t[k] === BigInt(report[k]));
      check(BigInt(report.carrying) === t.cost - t.depreciation - t.impairment);
    }
    if (r.financial === 'ready')
      check(
        index.size === used.size &&
          !r.missing.length &&
          r.comparisons.every((c) => c.difference === 0),
      );
  });
}

// Quantity never crosses units. Only supported posted values enter an
// account. Alternative register geometries keep their own existing readers.
export function verifyStock(s: StockInput, r: StockResult) {
  return guard(r, () => {
    sameFields(s.scope, r.scope);
    check(
      currencyPrecision(s.scope.currency) === r.decimals &&
        JSON.stringify(s.events) === JSON.stringify(r.events),
    );
    const last = s.events.at(-1)?.type;
    check(
      r.review ===
        (last === 'accept'
          ? 'accepted'
          : last === 'reject'
            ? 'rejected'
            : 'needs-review'),
    );
    check(
      r.status ===
        (r.financial === 'ready'
          ? last === 'accept'
            ? 'consistent-with-evidence'
            : 'needs-review'
          : r.financial),
    );
    if (last === 'accept')
      check(r.financial === 'ready' && s.completeness.confirmed);
    if (r.issues.length) {
      check(r.financial === 'source-error' && r.totals === null);
      return;
    }
    const [items, maps, policies, accounts] = r.records;
    const physical = distinct(items, (t) => t.id),
      mapping = distinct(maps, (t) => t.id),
      evidence = distinct(policies, (t) => t.id);
    if (s.readings[0].family === r.version) {
      const rows = s.files[0].sheets[0].rows,
        read = field(rows);
      check(
        rows.slice(1).filter((row) => row.some((text) => text.trim()))
          .length === items.length,
      );
      for (const t of items) {
        const v = t.values;
        check(
          v[0] === read(t.row, 'Item ID') &&
            v[1] === read(t.row, 'Item dimensions') &&
            v[3] === read(t.row, 'Unit') &&
            v[4] === Number(read(t.row, 'Quantity precision')) &&
            v[2] === minor(read(t.row, 'Quantity'), Number(v[4])) &&
            v[5] === minor(read(t.row, 'Posted value'), r.decimals),
        );
      }
    }
    const supported = new Map<string, bigint>();
    for (const link of r.links) {
      const item = physical.get(link.id);
      check(
        !!item &&
          link.item === item.values[0] &&
          link.dimensions === item.values[1] &&
          link.row === item.row,
      );
      physical.delete(item.id);
      if (link.status === 'unlinked') {
        check(link.reasons.length > 0);
        continue;
      }
      check(link.mappings.length === 1 && link.evidence.length === 1);
      const m = mapping.get(link.mappings[0].id),
        p = evidence.get(link.evidence[0].id);
      check(
        !!m &&
          !!p &&
          m.values[1] === link.item &&
          m.values[2] === link.dimensions &&
          m.values[5] === p.values[0] &&
          m.values[3] === link.account?.account &&
          m.values[4] === link.account.dimensions,
      );
      identical(p.values.slice(1, 8), [
        link.item,
        link.dimensions,
        item.values[3],
        item.values[4],
        item.values[6],
        m.values[3],
        m.values[4],
      ]);
      const key = JSON.stringify([m.values[3], m.values[4]]);
      supported.set(key, (supported.get(key) ?? 0n) + BigInt(item.values[5]));
    }
    check(
      !physical.size && r.comparisons.length === accounts.length && !!r.totals,
    );
    let net = 0n;
    for (const [i, g] of accounts.entries()) {
      const c = r.comparisons[i],
        v = g.values;
      const amount = Number(
        supported.get(JSON.stringify([c.account, c.dimensions])) ?? 0n,
      );
      check(
        c.account === v[0] &&
          c.dimensions === v[1] &&
          c.debitMinor === v[3] &&
          c.creditMinor === v[4] &&
          c.registerMinor === amount &&
          c.glMinor === Number(v[3]) - Number(v[4]) &&
          c.differenceMinor === amount - c.glMinor,
      );
      net += BigInt(c.glMinor);
    }
    check(
      BigInt(r.totals.glMinor) === net &&
        BigInt(r.totals.registerMinor) ===
          [...supported.values()].reduce((a, b) => a + b, 0n),
    );
    if (r.financial === 'ready')
      check(
        !r.missing.length &&
          r.comparisons.every((c) => c.differenceMinor === 0),
      );
  });
}
