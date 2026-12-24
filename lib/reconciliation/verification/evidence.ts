import { check } from './gate.ts';

// Flat domain descriptors are compared by field, never by serialization order.
export function sameFields(a: object, b: object) {
  const keys = Object.keys(a) as (keyof typeof a)[];
  check(
    keys.length === Object.keys(b).length &&
      keys.every((k) => Object.hasOwn(b, k) && a[k] === b[k]),
  );
}
export function distinct<T, K>(rows: T[], key: (row: T) => K) {
  const byKey = new Map<K, T>();
  for (const row of rows) {
    const k = key(row);
    check(!byKey.has(k));
    byKey.set(k, row);
  }
  return byKey;
}
export function identical(a: readonly unknown[], b: readonly unknown[]) {
  check(a.length === b.length && a.every((v, i) => b[i] === v));
}

// Compare the physical decimal digits to an integer, without parseMoney,
// rounding, decimal floating point or constructing arbitrary-size BigInts.
export function digits(text: string, places: number, expected: number) {
  const s = /^[0-9.-]+$/.test(text)
    ? text
    : text
        .replace(/[\u200e\u200f\u061c]/g, '')
        .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
        .replace('٫', '.');
  const [whole, fraction = ''] = s.split('.');
  check(
    Number.isSafeInteger(expected) &&
      /^-?\d+(?:\.\d+)?$/.test(s) &&
      fraction.length <= places &&
      Number(whole + fraction.padEnd(places, '0')) === expected,
  );
}

export function field(rows: string[][]) {
  const columns = new Map(rows[0]?.map((s, i) => [s.trim(), i]));
  return (row: number, name: string) => rows[row - 1][columns.get(name)!];
}
