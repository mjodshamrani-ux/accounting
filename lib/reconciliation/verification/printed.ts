// What a movement's own cells print, read again without the engine's amount,
// side, currency or date readers. Acceptance stays upstream: a print this file
// cannot follow is a contradiction, never a guess.
import type { Mapping, SheetData } from '../types.ts';
import { filledCopy, headerLabels } from '../header-view.ts';
import {
  balanceColumns,
  balanceSides,
  runningColumns,
} from '../balance-column.ts';
import { check } from './gate.ts';

const plain = (raw: string) =>
  raw
    .replace(/[\u200e\u200f\u061c]/g, '')
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
    .replaceAll('−', '-')
    .trim();

// Independently reconstruct minor units by concatenating decimal digits.
// No decimal floating-point conversion or call into the financial parser.
export function printedMinor(
  raw: string,
  decimals: number,
  separator: Mapping['numberFormat'],
) {
  const decimal = separator === 'dot' ? '.' : ',';
  const group = decimal === '.' ? ',' : '.';
  if (/^-?\d+(?:[.,]\d+)?$/.test(raw) && !raw.includes(group)) {
    const point = raw.indexOf(decimal);
    const fraction = point < 0 ? '' : raw.slice(point + 1);
    check(fraction.length <= decimals);
    const result = Number(
      (point < 0 ? raw : raw.slice(0, point)) + fraction.padEnd(decimals, '0'),
    );
    check(Number.isSafeInteger(result) && Math.abs(result) <= 1e14);
    return result;
  }
  const value = plain(raw).replaceAll('٬', group).replaceAll('٫', decimal);
  const bracket = value.startsWith('(') && value.endsWith(')');
  const after = !bracket && /\d\s*-$/.test(value);
  // One statement of the sign only: before, after or by brackets.
  const digits = bracket
    ? value.slice(1, -1).trim()
    : after
      ? value.slice(0, -1).trim()
      : value.replace(/^[+-]/, '');
  const [integer, fraction = '', extra] = digits.split(decimal);
  const parts = integer.split(group);
  check(
    extra === undefined &&
      fraction.length <= decimals &&
      (!digits.includes(decimal) || /^\d+$/.test(fraction)) &&
      /^\d+$/.test(parts[0]) &&
      (parts.length === 1 ||
        (parts[0].length <= 3 &&
          parts.slice(1).every((x) => /^\d{3}$/.test(x)))),
  );
  const absolute = Number(parts.join('') + fraction.padEnd(decimals, '0'));
  check(Number.isSafeInteger(absolute) && absolute <= 1e14);
  return bracket || after || value.startsWith('-') ? -absolute : absolute;
}

/** Drop the stated currency from beside a figure. Any other word stays, and
 * the figure is then not a number. */
export function withoutCurrency(raw: string, currency: string) {
  const names = [currency.toUpperCase()];
  if (names[0] === 'SAR') names.push('ر.س.', 'ر.س', '\u20c1');
  const text = raw.trim();
  for (const name of names) {
    const lead = /^[-−+(]/.test(text) ? text[0] : '';
    const rest = text.slice(lead.length).trimStart();
    if (rest.startsWith(name)) return lead + rest.slice(name.length).trim();
    if (text.endsWith(name)) return text.slice(0, -name.length).trim();
  }
  return text;
}

type Side = 1 | -1;
const debitNames = ['dr', 'debit', 'مدين'];
const creditNames = ['cr', 'credit', 'دائن'];
const label = (s: string) =>
  s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
function word(s: string): Side | undefined {
  const name = label(s).replace(/\.$/, '');
  if (debitNames.includes(name)) return 1;
  return creditNames.includes(name) ? -1 : undefined;
}
// SAP prints Soll and Haben; Arabic reports print the first letter.
function letter(s: string): Side | undefined {
  const name = label(s).replace(/\.$/, '');
  if (['d', 's', 'م'].includes(name)) return 1;
  return ['c', 'h', 'د'].includes(name) ? -1 : undefined;
}
const either = (s: string) => word(s) ?? letter(s);

/** A heading that names both sides, and nothing but them. */
function namesBothSides(heading: string) {
  const text = label(heading);
  if (!/\/|(?:^| )(?:or|أو|او)(?: |$)/.test(text)) return false;
  const names = text
    .split(/[\s/]+/)
    .map((s) => s.replace(/\.$/, ''))
    .filter(
      (s) =>
        s &&
        !['or', 'أو', 'او', 'ind', 'indicator', 'flag', 'sign', 'type'].includes(s),
    );
  const sides = names.map((s) => word(s) ?? (s === 'd' ? 1 : s === 'c' ? -1 : 0));
  return sides.length === 2 && sides[0] + sides[1] === 0 && sides[0] !== 0;
}

function ending(text: string): { figure: string; side?: Side } {
  const found = /^(.*[\d٠-٩۰-۹)])\s*(\p{L}+\.?)$/u.exec(text.trim());
  const side = found ? word(found[2]) : undefined;
  return side ? { figure: found![1].trim(), side } : { figure: text };
}

/** Where the sheet says debit or credit for a single amount column. `unclear`
 * means that the print supports no reading and the source must say so. */
export type StatedSides = { column: number; applies: boolean; unclear: boolean };

export function statedSides(sheet: SheetData, mapping: Mapping): StatedSides {
  const none = { column: -1, applies: false, unclear: false };
  if (mapping.mode !== 'signed' || mapping.amount < 0) return none;
  const headings = headerLabels(sheet, mapping.header);
  const cell = (row: string[], n: number) => (row[n] ?? '').trim();
  const lines: { row: string[]; negative: boolean; ended: boolean }[] = [];
  let suffixed = false;
  sheet.rows.forEach((row, i) => {
    if (i <= mapping.header || !cell(row, mapping.date)) return;
    const { figure, side } = ending(cell(row, mapping.amount));
    if (!figure) return;
    if (side) suffixed = true;
    if (!/[1-9١-٩۱-۹]/.test(figure)) return;
    const native = sheet.numericCells?.[i + 1 + ':' + (mapping.amount + 1)];
    lines.push({
      row,
      ended: !!side,
      negative: (native?.value ?? 0) < 0 || /^[-−(]|[-−]$/.test(figure),
    });
  });
  const used = new Set([
    mapping.date,
    mapping.reference,
    mapping.amount,
    mapping.currencyColumn,
  ]);
  const open = [...headings.keys()].filter((n) => !used.has(n));
  const states = (n: number, read: (s: string) => Side | undefined) => {
    const cells = lines.map(({ row }) => cell(row, n)).filter(Boolean);
    return cells.length > 0 && cells.every((s) => read(s) !== undefined);
  };
  const columns = open.filter(
    (n) => namesBothSides(headings[n]) || states(n, word),
  );
  const signed = lines.some((x) => x.negative);
  if (columns.length > 1) return { ...none, unclear: true };
  if (!columns.length) {
    const unnamed =
      !signed &&
      !suffixed &&
      open.some(
        (n) =>
          states(n, letter) &&
          [1, -1].every((side) =>
            lines.some(({ row }) => letter(cell(row, n)) === side),
          ),
      );
    return { column: -1, applies: suffixed, unclear: unnamed };
  }
  const [column] = columns;
  if (signed && !suffixed) {
    // A sign that always repeats the stated side needs nothing more.
    const sides = lines.map(({ row }) => either(cell(row, column)));
    const repeats = lines.map((x, i) => (sides[i] === -1) === x.negative);
    if (
      sides.includes(1) &&
      sides.includes(-1) &&
      !sides.includes(undefined) &&
      repeats.every((same) => same === repeats[0])
    )
      return none;
  }
  if (
    column > 0 &&
    column - 1 !== mapping.amount &&
    /balance|رصيد/.test(label(headings[column - 1]))
  )
    return { column: -1, applies: suffixed, unclear: !signed && !suffixed };
  return { column, applies: true, unclear: false };
}

/** Debit less credit for one amount cell, with `read` for its figure. */
export function sidedAmount(
  text: string,
  stated: string,
  sides: StatedSides,
  read: (figure: string) => number,
) {
  const { figure, side: own } = ending(text);
  const value = read(figure);
  if (!sides.applies || (value === 0 && !stated)) return value;
  const side = sides.column < 0 ? own : either(stated);
  check(side !== undefined && (own === undefined || own === side) && value >= 0);
  return side === 1 ? value : -value;
}

/** A printed figure in thousandths, negative on the credit side. A balance is
 * read to the `decimals` of its currency: a stored number as it is shown, and
 * a text that states more than they hold is no balance at all. */
function printedFigure(
  sheet: SheetData,
  mapping: Mapping,
  currency: string,
  decimals = 3,
) {
  const unit = 10 ** (3 - decimals);
  return (n: number, i: number, part?: string): number | undefined => {
    const native = sheet.numericCells?.[`${i + 1}:${n + 1}`]?.value;
    if (part === undefined && typeof native === 'number')
      return Math.round((native * 1000) / unit) * unit;
    const { figure: raw, side } = ending((part ?? sheet.rows[i][n] ?? '').trim());
    if (/^-?[0-9]+[.][0-9]{6,}$/.test(raw)) {
      // What a computed sum leaves behind, never a figure of six decimals.
      const near = Math.round(Number(raw) * 1000);
      if (Math.abs(Number(raw) * 1000 - near) >= 0.01 || near % unit)
        return undefined;
      return side === -1 ? -near : near;
    }
    try {
      const value = printedMinor(
        withoutCurrency(raw, currency),
        3,
        mapping.numberFormat,
      );
      if (value % unit) return undefined;
      return side === -1 ? -value : value;
    } catch {
      return undefined;
    }
  };
}

const NAMED = {
  opening:
    /opening|beginning|starting|initial|\bprev|prior|brought|b\/f|\bop(?:e?n)?\b|افتتاحي|سابق|مرحل|منقول|مدور|ما قبله|رصيد (?:في )?(?:[أا]ول|بداي)/i,
  closing:
    /closing|ending|final|carried|c\/f|\bcl(?:os(?:e|ing))?\b|ختامي|نهائي|رصيد (?:في )?(?:[آأا]خر|نهاي)/i,
};
const OF_LINE = {
  opening: /^(?:op|init|ob|b\/?f|افتتاحي)[a-z]{0,5}[-/ .#]?\d{0,8}$/i,
  closing: /^(?:cl|cb|c\/?f|end|ختامي)[a-z]{0,5}[-/ .#]?\d{0,8}$/i,
};
const SIDE = /(?:^|\s)(dr\.?|cr\.?|debit|credit|مدين|دائن)$/i;
const DAY =
  /^\d{1,4}[-/. ](?:\d{1,2}|\p{L}{3,9})[-/. ]\d{1,4}(?:[ T][\d:.Z]+)?$|^\d{5}(?:\.0+)?$/u;

/** The size of the balance written in a cell beside its name, or after its
 * name in the same cell; nothing where the row says anything else. */
function namedBalance(
  sheet: SheetData,
  mapping: Mapping,
  scope: { currency: string; decimals: number },
  cell: { row: number; column?: number },
  kind: 'opening' | 'closing',
): number | undefined {
  if (!cell.column) return;
  const other = kind === 'opening' ? 'closing' : 'opening';
  const says = (text: string) =>
    NAMED[kind].test(text) && !NAMED[other].test(text);
  const read = printedFigure(sheet, mapping, scope.currency, scope.decimals);
  const [i, n] = [cell.row - 1, cell.column - 1];
  // Its side and its currency, however written, are not part of its size.
  const figure = (part?: string) => {
    const text = plain(part ?? sheet.rows[i][n] ?? '').replace(SIDE, '').trim();
    return (
      read(n, i, part) ??
      read(n, i, text.replace(/^\D*?(?=[-(]?\d)|(?<=[\d)-])[^\d)-]*$/gu, ''))
    );
  };
  const written = (sheet.rows[i] ?? []).flatMap((text, k) =>
    text.trim() ? [{ text: plain(text), k }] : [],
  );
  // In a column of currencies a balance is of the one that is compared.
  if (
    i > mapping.header &&
    written.some(
      ({ text, k }) =>
        k === mapping.currencyColumn && text.toUpperCase() !== scope.currency,
    )
  )
    return;
  if (written.length === 1) {
    if (written[0].k !== n) return;
    const found = written[0].text.split(/[|;؛•·]/).filter(says);
    const after = found[0]?.search(/[:：]/) ?? -1;
    return found.length === 1 && after > 0
      ? figure(found[0].slice(after + 1))
      : undefined;
  }
  // "Opening Balance | 1,000 | Closing Balance | 1,825": a name and the one
  // figure next to it, on the side from which the row is read. A line of the
  // table begins with its day instead.
  const numbers = written.map(({ k }) => read(k, i) !== undefined);
  const way = numbers[0] ? 1 : -1;
  if (!DAY.test(written.at(way > 0 ? -1 : 0)?.text ?? '')) {
    const at = written.findIndex(({ k }) => k === n);
    const words = numbers.filter((number) => !number).length;
    if (
      at >= 0 &&
      numbers[at] &&
      words > 1 &&
      numbers.at(way > 0 ? -1 : 0) === false &&
      !numbers[at - way] &&
      says(written[at + way]?.text ?? '')
    )
      return figure();
  }
  const amounts = [mapping.amount, mapping.debit, mapping.credit];
  const inside = i > mapping.header;
  const running = runningColumns(
    sheet,
    mapping,
    headerLabels(sheet, mapping.header),
  );
  const names = written.filter(({ text, k }) => k !== n && says(text));
  const rest = written.filter(
    ({ text, k }) =>
      k !== n &&
      !says(text) &&
      !(k === mapping.date && DAY.test(text)) &&
      !(amounts.includes(k) && (/^[-–—]$/.test(text) || read(k, i) === 0)) &&
      !(
        inside &&
        ((k === mapping.reference && /^[-–—*.]+$/.test(text)) ||
          (!amounts.includes(k) && OF_LINE[kind].test(text)) ||
          // Totals of the lines in the amounts, beside the running balance.
          (running.includes(n) && amounts.includes(k)) ||
          // The same figure again under the running balance.
          (amounts.includes(n) &&
            running.includes(k) &&
            Math.abs(read(k, i) ?? NaN) === Math.abs(figure() ?? NaN)) ||
          // Printed on other lines alike, it is a branch or an account.
          (![...amounts, mapping.date, mapping.reference].includes(k) &&
            /\p{L}/u.test(text) &&
            sheet.rows.some((row, j) => j !== i && plain(row[k] ?? '') === text)))
      ),
  );
  const plainWords = rest.every(
    ({ text, k }) =>
      !/\d/.test(text) &&
      (!inside ||
        (k !== mapping.date && k !== mapping.reference) ||
        SIDE.test(text) ||
        /^(?:[A-Z]{3}|\p{L}\.\s?\p{L}\.?)$/u.test(text)),
  );
  return names.length && plainWords && written.some(({ k }) => k === n)
    ? figure()
    : undefined;
}

/** Whether two balances written around the lines, or like two of them, are the
 * figures printed in their cells, and the lines lead from the one to the
 * other in one way alone. */
export function joinHolds(
  sheet: SheetData,
  mapping: Mapping,
  scope: { currency: string; decimals: number },
  reading: {
    opening: number | null;
    closing: number | null;
    total: number;
    transactions: readonly { row: number }[];
    metadata?: {
      balanceRowReference: Record<
        string,
        { row: number; column?: number; method?: string } | undefined
      >;
    };
  },
): boolean {
  const { opening, closing, total, transactions } = reading;
  if (opening === null || closing === null) return false;
  const cells = reading.metadata?.balanceRowReference;
  const from = cells?.opening;
  // Lines that add up to nothing lead either way: then only the amount column
  // a balance stands in, on its side, says which way it goes.
  if (!total && opening) {
    const n = (from?.column ?? 0) - 1;
    const row = sheet.rows[(from?.row ?? 0) - 1] ?? [];
    const word = row.map((text) => SIDE.exec(plain(text))?.[1]).find(Boolean);
    const side =
      mapping.mode === 'split'
        ? n === mapping.debit
          ? 1
          : -Number(n === mapping.credit)
        : n !== mapping.amount
          ? 0
          : word
            ? /^(?:d|مدين)/i.test(word)
              ? 1
              : -1
            : /^[-(]|-$/.test(plain(row[n]))
              ? -1
              : 1;
    if (
      from!.row <= mapping.header ||
      side * mapping.multiplier !== Math.sign(opening)
    )
      return false;
  }
  const unit = 10 ** (3 - scope.decimals);
  return (
    opening + total === closing &&
    (['opening', 'closing'] as const).every((kind) => {
      const cell = cells?.[kind];
      if (!cell || transactions.some(({ row }) => row === cell.row))
        return false;
      if (cell.method !== 'joined') return kind === 'opening';
      const stated = namedBalance(sheet, mapping, scope, cell, kind);
      return (
        stated !== undefined &&
        Math.abs(stated) === Math.abs(reading[kind]!) * unit
      );
    })
  );
}

/** Whether a balance brought forward is the figure printed in its cell, and the
 * lines read after it lead from it to the next balance printed there. */
export function openingHolds(
  sheet: SheetData,
  mapping: Mapping,
  scope: { currency: string; decimals: number },
  cell: { row: number; column?: number },
  opening: number | null,
  lines: readonly { row: number; amount: number }[],
): boolean {
  if (!cell.column || opening === null) return false;
  const figure = printedFigure(
    sheet,
    mapping,
    scope.currency,
    scope.decimals,
  );
  const names = headerLabels(sheet, mapping.header);
  const one = runningColumns(sheet, mapping, names);
  const columns = one.length === 1 ? one : balanceSides(names);
  const unit = 10 ** (3 - scope.decimals);
  const size = (row: number) => {
    const printed = columns.flatMap((column) => figure(column, row - 1) ?? []);
    return printed.length ? Math.max(...printed.map(Math.abs)) : undefined;
  };
  if (!columns.includes(cell.column - 1) || cell.row <= mapping.header) {
    // Around the lines: its label and its figure, and nothing else beside.
    if (lines.some(({ row }) => row === cell.row)) return false;
    const stated = namedBalance(sheet, mapping, scope, cell, 'opening');
    if (
      stated === undefined ||
      Math.abs(stated) !== Math.abs(opening) * unit
    )
      return false;
  } else if (size(cell.row) !== Math.abs(opening) * unit) return false;
  const away = [...lines].sort(
    (a, b) => Math.abs(a.row - cell.row) - Math.abs(b.row - cell.row),
  );
  const reached = (order: typeof away, least: number) => {
    let balance = opening;
    let asked = 0;
    for (const { row, amount } of order) {
      balance += amount;
      const printed = size(row);
      // Back where it began, either sign would do.
      if (printed === undefined || (!asked && balance === opening)) continue;
      if (printed !== Math.abs(balance) * unit) return false;
      if (++asked > 1) break;
    }
    return asked >= least;
  };
  // The newest line may stand first, under the balance brought forward.
  return !away.length || reached(away, 1) || reached([...away].reverse(), 2);
}

/** Whether every line leads from the opening balance to the balance printed
 * beside it, and the last of them is the closing one. */
export function closingHolds(
  sheet: SheetData,
  mapping: Mapping,
  scope: { currency: string; decimals: number },
  cell: { row: number; column?: number },
  balances: { opening: number | null; closing: number | null },
  lines: readonly { row: number; amount: number }[],
): boolean {
  const { opening, closing } = balances;
  if (!cell.column || opening === null || closing === null) return false;
  const figure = printedFigure(
    sheet,
    mapping,
    scope.currency,
    scope.decimals,
  );
  const names = headerLabels(sheet, mapping.header);
  const one = runningColumns(sheet, mapping, names);
  const columns = one.length === 1 ? one : balanceSides(names);
  if (!columns.includes(cell.column - 1)) return false;
  const unit = 10 ** (3 - scope.decimals);
  const down = [...lines].sort((a, b) => a.row - b.row);
  return [down, [...down].reverse()].some((order) => {
    let balance = opening;
    for (const { row, amount } of order) {
      balance += amount;
      const beside = columns.flatMap((column) => figure(column, row - 1) ?? []);
      if (!beside.some((n) => Math.abs(n) === Math.abs(balance) * unit))
        return false;
    }
    return order.at(-1)?.row === cell.row && balance === closing;
  });
}

/** The rows whose unsigned amount the printed balance moves by, up or down, and
 * the ones it says nothing of. `both` when two steps in a row go apart. */
export function balanceSteps(
  sheet: SheetData,
  mapping: Mapping,
  currency: string,
): { side: Map<number, Side>; silent: number[]; both: boolean } {
  const figure = printedFigure(sheet, mapping, currency);
  const at = balanceColumns(headerLabels(sheet, mapping.header), [
    mapping.amount,
  ]);
  const steps = sheet.rows.flatMap((row, i) => {
    if (i <= mapping.header || at.length !== 1) return [];
    const moves =
      row[mapping.date]?.trim() && !mapping.excluded[String(i + 1)]?.trim();
    const by = moves ? figure(mapping.amount, i) : undefined;
    const to = figure(at[0], i);
    return by === undefined && to === undefined ? [] : [{ row: i + 1, by, to }];
  });
  // Oldest first or newest first: the order in which more of it adds up.
  const read = (list: typeof steps) => {
    const side = new Map<number, Side>();
    let both = false;
    list.forEach(({ row, by, to }, k) => {
      const from = list[k - 1]?.to;
      if (!by || from === undefined || to === undefined) return;
      if (Math.abs(to - from) !== Math.abs(by)) return;
      side.set(row, to - from === by ? 1 : -1);
      const last = side.get(list[k - 1].row);
      if (from !== 0 && last !== undefined && last !== side.get(row))
        both = true;
    });
    // From nothing the oldest amount is the balance itself. When the next one
    // lowers it, the two go apart as well.
    const [first, ...rest] = list.filter(({ by }) => by);
    if (
      rest.length > 0 &&
      first.by! > 0 &&
      first.to === first.by &&
      !side.has(first.row) &&
      rest.every(({ row, by }) => by! > 0 && side.has(row)) &&
      side.get(rest[0].row) === -1
    )
      both = true;
    return { side, both };
  };
  const down = read(steps);
  const up = read([...steps].reverse());
  const best = up.side.size > down.side.size ? up : down;
  return {
    ...best,
    silent: steps.flatMap(({ row, by }) =>
      by && !best.side.has(row) ? [row] : [],
    ),
  };
}

/** The sheet with the days the accountant confirmed, found again here: a blank
 * day, or one cell over several rows, under the nearest printed one. */
export function withDays(
  sheet: SheetData,
  mapping: Mapping,
  rows: readonly number[],
): SheetData {
  if (!rows.length) return sheet;
  const copy = [...sheet.rows];
  for (const rn of rows) {
    const own = (sheet.rows[rn - 1]?.[mapping.date] ?? '').trim();
    let above = rn - 1;
    while (
      above > mapping.header + 1 &&
      (rows.includes(above) || !sheet.rows[above - 1][mapping.date]?.trim())
    )
      above--;
    const day = (sheet.rows[above - 1]?.[mapping.date] ?? '').trim();
    check(above > mapping.header + 1 && day !== '' && (!own || own === day));
    copy[rn - 1] = sheet.rows[rn - 1].map((s, n) =>
      n === mapping.date ? day : s,
    );
  }
  return filledCopy(sheet, copy, sheet.cellIssues);
}

const paidOrCredited =
  /^(?:سداد|سند|دفع|مدفوع|تحويل|حوال|شيك|[إا]شعار دائن|مرتجع|مردود|receipt|cheque|check|bank transfer|(?:\w+ )?payment|paid|credit|(?:\w+ )?return|pmt|cn\b)/iu;
/** Whether a line says somewhere that it is a payment or a credit note. */
export const lowersByKind = (row: readonly string[]) =>
  row.some((s) => paidOrCredited.test(plain(s)));

/** The way the printed balance moves by each line that has a negative debit or
 * credit, counted as debit less credit. Every line must follow the balance the
 * same way, or nothing is said. */
export function negativeLines(
  sheet: SheetData,
  mapping: Mapping,
  currency: string,
): Map<number, Side> {
  const at = balanceColumns(headerLabels(sheet, mapping.header), [
    mapping.debit,
    mapping.credit,
  ]);
  if (at.length !== 1) return new Map();
  const value = (i: number, n: number) => {
    const native = sheet.numericCells?.[`${i + 1}:${n + 1}`]?.value;
    if (typeof native === 'number') return Math.round(native * 1000);
    const text = (sheet.rows[i][n] ?? '').trim();
    return !text || /^[-–—−]$/.test(text)
      ? undefined
      : printedMinor(withoutCurrency(text, currency), 3, mapping.numberFormat);
  };
  const lines: { row: number; d: number; c: number; to: number }[] = [];
  let first: number | undefined;
  const read = (order: number[]) => {
    lines.length = 0;
    first = undefined;
    for (const i of order) {
      const to = value(i, at[0]);
      const dated = !!sheet.rows[i][mapping.date]?.trim();
      const [d, c] = dated
        ? [value(i, mapping.debit) ?? 0, value(i, mapping.credit) ?? 0]
        : [0, 0];
      if (to === undefined) {
        if (d || c) return new Map<number, Side>();
        continue;
      }
      if (first === undefined && !lines.length && !d && !c) first = to;
      lines.push({ row: i + 1, d, c, to });
    }
    const ways = new Set<number>();
    const negative = new Map<number, number>();
    let from = first;
    for (const { row, d, c, to } of lines) {
      const step = from === undefined ? undefined : to - from;
      from = to;
      if (d < 0 || c < 0) {
        if (step === undefined || (d && c) || Math.abs(step) !== Math.abs(d + c))
          return new Map<number, Side>();
        negative.set(row, step);
      } else if (step !== undefined && (d || c)) {
        if (Math.abs(step) !== Math.abs(d - c)) return new Map<number, Side>();
        ways.add(Math.sign(step) * Math.sign(d - c));
      }
    }
    const [way] = ways;
    if (ways.size !== 1) return new Map<number, Side>();
    // A figure that went against its own sign needs a column that is all so.
    const against = lines.filter(
      ({ row, d, c }) => negative.has(row) && negative.get(row)! * way !== d - c,
    );
    if (
      against.some(({ d }) => lines.some((x) => (d ? x.d : x.c) > 0))
    )
      return new Map<number, Side>();
    return new Map<number, Side>(
      [...negative].map(([row, step]) => [row, step * way > 0 ? 1 : -1]),
    );
  };
  const below = sheet.rows.flatMap((_, i) => (i > mapping.header ? [i] : []));
  const down = read(below) as Map<number, Side>;
  return down.size ? down : (read([...below].reverse()) as Map<number, Side>);
}

const iso = /^\d{4}-\d{2}-\d{2}$/;
const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const months = [
  'january jan يناير كانون-الثاني',
  'february feb فبراير شباط',
  'march mar مارس اذار',
  'april apr ابريل نيسان',
  'may مايو ايار',
  'june jun يونيو يونيه حزيران',
  'july jul يوليو يوليه تموز',
  'august aug اغسطس اب',
  'september sep sept سبتمبر ايلول',
  'october oct اكتوبر تشرين-الاول',
  'november nov نوفمبر تشرين-الثاني',
  'december dec ديسمبر كانون-الاول',
].map((names) => names.split(' '));

function calendarDay(year: number, month: number, day: number) {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1)
    return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= (month === 2 && leap ? 29 : monthLengths[month - 1]);
}

export function provesDate(
  raw: string,
  format: Mapping['dateFormat'],
  claimed: string,
) {
  const year = Number(claimed.slice(0, 4));
  const month = Number(claimed.slice(5, 7));
  const day = Number(claimed.slice(8, 10));
  if (!iso.test(claimed) || !calendarDay(year, month, day)) return false;
  if (iso.test(raw.trim())) return raw.trim() === claimed;
  let text = plain(raw);
  // A time of day without a zone does not move the accounting day.
  const clock =
    /^(.*\d)(?:T| +)(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?(?: ?[AP]M)?$/i.exec(text);
  if (clock) {
    if (+clock[2] > 23 || +clock[3] > 59 || +(clock[4] ?? 0) > 59) return false;
    text = clock[1];
  }
  if (iso.test(text)) return text === claimed;
  const name = /\p{L}[\p{L} ]*/u.exec(text);
  if (name) {
    const spelled = name[0]
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ +/g, '-');
    if (!months[month - 1].includes(spelled)) return false;
    const numbers = [
      ...text.slice(0, name.index).split(/[-/., ]+/),
      ...text.slice(name.index + name[0].length).split(/[-/., ]+/),
    ].filter(Boolean);
    if (numbers.length !== 2 || numbers.some((s) => !/^\d+$/.test(s)))
      return false;
    // The day comes first in both orders; only DD-MON-YY shortens the year.
    const short = name.index > 0 && numbers[1].length === 2;
    return (
      Number(numbers[0]) === day &&
      (short
        ? Number(numbers[1]) < 70 && Number(numbers[1]) + 2000 === year
        : numbers[1].length === 4 && Number(numbers[1]) === year)
    );
  }
  const numeric = /^(\d+)[/.-](\d+)[/.-](\d+)$/.exec(text);
  if (!numeric) return false;
  const [first, second, third] = numeric.slice(1).map(Number);
  if (format === 'ymd')
    return first === year && second === month && third === day;
  if (format === 'dmy')
    return first === day && second === month && third === year;
  return first === month && second === day && third === year;
}
