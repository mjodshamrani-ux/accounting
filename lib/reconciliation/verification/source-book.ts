import type { AssetInput, AssetResult } from '../fixed-assets.ts';
import type { GatewayInput, GatewayResult } from '../payment-gateway.ts';
import type { PayrollInput, PayrollResult } from '../payroll.ts';
import { currencyPrecision } from '../currency-precision.ts';
import { check } from './gate.ts';

// Compare fixed-point text with integer minor units without floating point
// scaling or calling an engine's amount parser. Format acceptance stays upstream.
export const digits = (text: string) =>
  /^[\x20-\x7e]*$/.test(text)
    ? text
    : text
        .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
        .replace(/[\u200e\u200f\u061c]/g, '')
        .replace('٫', '.')
        .replace('−', '-');
export function minor(text: string, places: number) {
  const parts = /^([+-]?\d+)(?:\.(\d+))?$/.exec(digits(text));
  check(parts !== null && (parts[2]?.length ?? 0) <= places);
  const value = Number(parts[1] + (parts[2] ?? '').padEnd(places, '0'));
  check(Number.isSafeInteger(value) && Math.abs(value) <= 1e14);
  return value;
}

export function column(
  input: GatewayInput | PayrollInput | AssetInput,
  source: number,
) {
  const rows = input.files[source].sheets[0].rows;
  const header = Object.fromEntries(
    (rows[0] ?? []).map((name, i) => [name, i]),
  );
  return (row: number, key: string) => rows[row - 1][header[key]];
}

// These contracts share a physical member per nonblank data row
// and a whole-book decision. A source-error still has an inventory.
export function book(
  input: GatewayInput | PayrollInput | AssetInput,
  r: GatewayResult | PayrollResult | AssetResult,
  fields: readonly string[],
  headers: readonly string[],
  longComponents = false,
) {
  check(
    r.decimals === currencyPrecision(input.scope.currency) && r.scope.confirmed,
  );
  for (const [key, value] of Object.entries(input.scope))
    check(Reflect.get(r.scope, key) === value);
  check(JSON.stringify(input.completeness) === JSON.stringify(r.completeness));
  check(fields.length === headers.length);
  const expected = fields.map((k) => Reflect.get(input.scope, k));
  let line = 0,
    cell = 0,
    members = 0;
  input.files.forEach((file, source) => {
    const rows = file.sheets[0].rows;
    const scoped = r.issues.length
      ? []
      : headers.map((h) => rows[0].indexOf(h));
    const compound = source === 0 && longComponents;
    let index = 0;
    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i];
      const entry = r.inventory[line++];
      check(entry?.source === source && entry.row === i + 1);
      let data = false;
      for (let j = 0; j < raw.length; j++) {
        const c = r.cells[cell++];
        check(
          c?.source === source &&
            c.row === i + 1 &&
            c.column === j + 1 &&
            c.text === raw[j] &&
            c.field === (rows[0][j] ?? ''),
        );
        if (!data && raw[j].trim()) data = true;
      }
      if (!i || !data) continue;
      const id = r.memberIds[members++];
      check(id === JSON.stringify([r.version, source, file.sha256, 0, i + 1]));
      for (let j = 0; j < scoped.length; j++)
        check(scoped[j] >= 0 && raw[scoped[j]] === expected[j]);
      if (!r.issues.length && !compound) {
        const record = r.records[source][index++];
        check(
          record?.source === source &&
            record.row === i + 1 &&
            ('memberId' in record ? record.memberId : record.id) === id,
        );
      }
    }
    if (!r.issues.length && !compound)
      check(index === r.records[source].length);
  });
  check(
    line === r.inventory.length &&
      cell === r.cells.length &&
      members === r.memberIds.length,
  );
  check(input.events.length === r.events.length);
  if (input.events.length) {
    const ids = new Set(r.memberIds);
    for (const [i, e] of input.events.entries()) {
      check(
        e.context === r.context &&
          e.memberIds.length === members &&
          new Set(e.memberIds).size === members &&
          e.memberIds.every((id) => ids.has(id)) &&
          JSON.stringify(e) === JSON.stringify(r.events[i]),
      );
    }
  }
  const last = input.events.at(-1)?.type;
  check(
    r.review ===
      (last === 'accept'
        ? 'accepted'
        : last === 'reject'
          ? 'rejected'
          : 'needs-review'),
  );
  if (last === 'accept')
    check(r.completeness.confirmed && r.financial === 'ready');
  check(
    r.status ===
      (r.financial === 'ready'
        ? last === 'accept'
          ? 'consistent-with-evidence'
          : 'needs-review'
        : r.financial),
  );
  if (r.issues.length)
    check(r.financial === 'source-error' && r.totals === null);
}
