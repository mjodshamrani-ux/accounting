import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { balanceColumns, figure } from './balance-column.ts';
import { namesField, statesDay } from './header-abbreviations.ts';
import { plainArabic } from './header-labels.ts';
import { balanceKind } from './stated-balance.ts';
import type { SheetData } from './types.ts';

// "Amount (USD) | Debit (SAR) | Credit (SAR)": beside two columns that part
// what raises the balance from what lowers it, one amount without a sign is
// only the size of the document. Read alone it makes every payment an invoice.
export type SideColumns = {
  /** The two columns that part the lines. */
  beside: [number, number];
  /** Debit and credit, when their names say so and nothing is lost by them. */
  pair?: [number, number];
};

/** Columns that hold a part of a document, its state or its age. */
export const otherFigures =
  /\p{Nd}|\b(?:vat|tax|discount|wht|withholding|fees?|rate|price|qty|quantity|units?|weight|days?|age|cost|net|gross|total|paid|open|due|overdue|current|outstanding|remaining|balance|number|no|id|code|year|month)\b|ضريب|خصم|رسوم|سعر|كمية|عدد|وزن|عمر|يوم|تكلفة|صافي|جمالي|مجموع|مدفوع|مسدد|متبقي|مستحق|رصيد|رقم|كود|رمز|سنة|شهر/iu;

/** Two names that say by themselves which way a line goes. */
const raised =
  /^(?:(?:ال)?زياد[ةه]|(?:ال)?[إا]ضاف[ةه]|لنا|increases?|additions?)$/i;
const lowered =
  /^(?:(?:ال)?نقص(?:ان)?|(?:ال)?سحب|علينا|decreases?|deductions?)$/i;
/** Pairs of names that part a statement, whichever side each of them is. */
const parting: readonly (readonly [RegExp, RegExp])[] = [
  [raised, lowered],
  [/^(?:in|(?:ال)?وارد)$/i, /^(?:out|(?:ال)?(?:صادر|منصرف))$/i],
  [/^\+$/, /^[-–−]$/],
  [/مدين|\b(?:debit|dr)\b/i, /دائن|\b(?:credit|cr)\b/i],
  [
    /^(?:(?:ال)?(?:مبيعات|مشتريات|توريدات|بضاع[ةه]|فواتير)|charges?|invoices?|sales|purchases)$/i,
    /^(?:(?:ال)?(?:تحصيل(?:ات)?|سداد|دفعات|مدفوعات|مقبوضات|نقدي[ةه])|payments?|receipts?|collections?|cash)$/i,
  ],
];
const partOfAmount =
  /\b(?:vat|tax|discount|wht|withholding|fees?|rate)\b|ضريب|خصم|رسوم|سعر/iu;
const ofMoney =
  /مبلغ|قيمة|حركة|صافي|مبيعات|مشتريات|فواتير|(?<!\p{L})(?:amount|amt|value|net|movement|transaction|sales|charges?|invoiced)(?!\p{L})|^[+\-/ ]+$/iu;
const foreignAmount =
  /عمل[ةه]|[أا]جنبي|(?<!\p{L})(?:foreign|fc|currency|usd|eur|gbp|aed)(?!\p{L})/iu;
type Sheet = Pick<SheetData, 'rows' | 'numericCells'>;
type Read = (row: number, column: number) => number | undefined;
/** A line with a day of its own. The closing balance can have one too, beside
 * the totals of the lines: it moves nothing. */
const isLine = (row: readonly string[]) =>
  statesDay(row) &&
  !row.some((value) => balanceKind(value)?.kind === 'closing');
/** The figure in each cell, in hundredths, below nothing where one is owed. */
export const printedFigures =
  (sheet: Sheet): Read =>
  (i, n) => {
    const { text, side } = splitAmountSide((sheet.rows[i]?.[n] ?? '').trim());
    const native = sheet.numericCells?.[`${i + 1}:${n + 1}`]?.value;
    const value =
      typeof native === 'number'
        ? Math.round(native * 100)
        : figure(splitAmountCurrency(text).text);
    return value !== undefined && side === 'credit' ? -value : value;
  };

/** On which of the two columns a line stands: 1 for the first, -1 for the
 * second, 0 when neither or both hold a figure. */
export function sideOf(
  sheet: Sheet,
  row: number,
  [first, second]: readonly [number, number],
): number {
  const read = printedFigures(sheet);
  const [a, b] = [read(row - 1, first), read(row - 1, second)];
  return !a === !b ? 0 : Math.sign(a || -b!);
}

const oneWay = [[1], [-1]] as const;
const eitherWay = [[1, -1]] as const;

/** How many steps of the balance are, to the halala, what the lines between
 * them add up to; 0 when any one is not. It may be printed once a day. A line
 * without a figure of its own that moves the balance is a step missed. */
function steps(
  sheet: Sheet,
  header: number,
  balance: number,
  moved: (row: number) => number,
  ways: readonly (readonly number[])[],
): number {
  const read = printedFigures(sheet);
  const below = sheet.rows.flatMap((_, i) => (i > header ? [i] : []));
  const count = (order: readonly number[], allowed: readonly number[]) => {
    let from: number | undefined;
    let waiting = 0;
    let found = 0;
    let started = false;
    for (const i of order) {
      const to = read(i, balance);
      const own = moved(i);
      const dated = isLine(sheet.rows[i]);
      if (to === undefined) {
        if (dated) waiting += own;
        continue;
      }
      // A total beside the balance that stands still is no step. Under the
      // newest line first, it stands before the oldest with the opening.
      if (from !== undefined && (dated || (started && to !== from))) {
        if (allowed.some((way) => to - from! === way * (waiting + own)))
          found += own || waiting ? 1 : 0;
        // What stands before the oldest line may be that total alone.
        else if (started) return 0;
      }
      started ||= dated;
      from = to;
      waiting = 0;
    }
    return waiting ? 0 : found;
  };
  // The newest line may be printed first.
  return Math.max(
    ...[below, [...below].reverse()].flatMap((order) =>
      ways.map((allowed) => count(order, allowed)),
    ),
  );
}

export type MovedBy =
  | { pair: [number, number] }
  | { amount: number }
  /** Several of them move it alike: which is meant is not known. */
  | { unsure: true };

/** The columns whose figures the printed balance moves by, whatever they are
 * called: two that part its rises from its falls, or one amount. Undefined
 * unless every step of the balance is explained, and by them alone. */
export function movedBy(
  sheet: Sheet,
  header: number,
  names: readonly string[],
): MovedBy | undefined {
  const read = printedFigures(sheet);
  const at = (i: number, n: number) => read(i, n) ?? 0;
  const balances = balanceColumns(names, []);
  if (!balances.length) return;
  const lines = sheet.rows.flatMap((row, i) =>
    i > header && isLine(row) ? [i] : [],
  );
  const figures = names.flatMap((_, n) =>
    !balances.includes(n) && lines.some((i) => at(i, n)) ? [n] : [],
  );
  const follows = (
    moved: (row: number) => number,
    ways: readonly (readonly number[])[],
  ) =>
    balances.some((balance) => steps(sheet, header, balance, moved, ways) > 2);
  const pairs = figures.flatMap((a) =>
    figures.flatMap((b): [number, number][] =>
      a !== b &&
      lines.every((i) => !at(i, a) || !at(i, b)) &&
      follows((i) => at(i, a) - at(i, b), [[1]])
        ? [[a, b]]
        : [],
    ),
  );
  if (pairs.length)
    return pairs.length === 1 ? { pair: pairs[0] } : { unsure: true };
  const amounts = figures.filter((n) =>
    follows((i) => at(i, n), [...oneWay, ...eitherWay]),
  );
  if (!amounts.length) return;
  // The same figures twice are one amount; the one with a sign says more.
  const same = amounts.every((n) =>
    lines.every((i) => Math.abs(at(i, n)) === Math.abs(at(i, amounts[0]))),
  );
  if (!same) return { unsure: true };
  const minus = amounts.filter((n) => lines.some((i) => at(i, n) < 0));
  const signed = minus.length ? minus : amounts;
  return {
    amount: signed.find((n) => namesField('amount', names[n])) ?? signed[0],
  };
}

/** Another column of money beside the chosen amount, on every line of it, that
 * holds other figures: before tax, in another currency, or the whole document.
 * A tax that explains the difference leaves no doubt. */
export function otherAmount(
  sheet: Sheet,
  header: number,
  names: readonly string[],
  amount: number,
): number | undefined {
  const read = printedFigures(sheet);
  const at = (i: number, n: number) => read(i, n) ?? 0;
  const moving = sheet.rows.flatMap((row, i) =>
    i > header && statesDay(row) && at(i, amount) ? [i] : [],
  );
  if (moving.length < 3) return;
  const balances = balanceColumns(names, [amount]);
  const parts = names.flatMap((name, n) =>
    n !== amount && partOfAmount.test(name) ? [n] : [],
  );
  const found = names.findIndex((name, n) => {
    const plain = plainArabic(name);
    if (
      n === amount ||
      balances.includes(n) ||
      parts.includes(n) ||
      foreignAmount.test(plain) ||
      (plain && !ofMoney.test(plain)) ||
      !moving.every((i) => at(i, n)) ||
      moving.every((i) => Math.abs(at(i, n)) === Math.abs(at(i, amount)))
    )
      return false;
    return !parts.some((part) =>
      moving.every(
        (i) =>
          Math.abs(
            Math.abs(at(i, n)) +
              Math.abs(at(i, part)) -
              Math.abs(at(i, amount)),
          ) <= 1,
      ),
    );
  });
  return found < 0 ? undefined : found;
}

/** A column that carries a sign where the chosen amount has none: with the
 * same figures it is the amount, otherwise which of them is meant is unsure. */
export function signedBeside(
  sheet: Sheet,
  header: number,
  names: readonly string[],
  amount: number,
): MovedBy | undefined {
  const read = printedFigures(sheet);
  const at = (i: number, n: number) => read(i, n) ?? 0;
  const moving = sheet.rows.flatMap((row, i) =>
    i > header && statesDay(row) && at(i, amount) ? [i] : [],
  );
  if (moving.some((i) => at(i, amount) < 0)) return;
  const balances = balanceColumns(names, [amount]);
  const signed = names.flatMap((name, n) =>
    n !== amount &&
    !balances.includes(n) &&
    !partOfAmount.test(name) &&
    moving.every((i) => at(i, n)) &&
    moving.some((i) => at(i, n) < 0) &&
    moving.some((i) => at(i, n) > 0)
      ? [n]
      : [],
  );
  if (!signed.length) return;
  const same = signed.filter((n) =>
    moving.every((i) => Math.abs(at(i, n)) === at(i, amount)),
  );
  return same.length === 1 && signed.length === 1
    ? { amount: same[0] }
    : { unsure: true };
}

const says = {
  debit: /مدين|عليه|عليكم|منه|\b(?:debit|dr)\b/i,
  credit: /دائن|(?:^|\s)(?:له|لكم)(?:$|\s)|\b(?:credit|cr)\b/i,
};
/** Debit and credit of two proven columns: as their names say, otherwise what
 * raises the balance first. Which of them is owed is asked for elsewhere. */
export function bySide(
  names: readonly string[],
  [rises, falls]: readonly [number, number],
): [number, number] {
  const named = (n: number, side: 'debit' | 'credit') =>
    says[side].test(names[n]);
  return (named(rises, 'credit') && !named(rises, 'debit')) ||
    (named(falls, 'debit') && !named(falls, 'credit'))
    ? [falls, rises]
    : [rises, falls];
}

/** Whether the printed balance moves by this one amount on every line. */
export const movesBalance = (
  sheet: Sheet,
  header: number,
  names: readonly string[],
  amount: number,
): boolean => {
  const read = printedFigures(sheet);
  return balanceColumns(names, [amount]).some(
    (balance) =>
      steps(sheet, header, balance, (i) => read(i, amount) ?? 0, eitherWay) > 1,
  );
};

/** The two columns beside `amount` that say which way each line goes, unless
 * the amount already says the same or the balance itself tells it. Without an
 * amount, only two named columns that the balance follows are given. */
export function sideColumns(
  sheet: Sheet,
  header: number,
  names: readonly string[],
  amount: number,
): SideColumns | undefined {
  const read = printedFigures(sheet);
  const at = (i: number, n: number) => read(i, n) ?? 0;
  const lines = sheet.rows.flatMap((row, i) =>
    i > header && statesDay(row) ? [i] : [],
  );
  const named = names.flatMap((debit, d) =>
    d !== amount && namesField('debit', debit)
      ? names.flatMap((credit, c): [number, number][] =>
          c !== amount && namesField('credit', credit) ? [[d, c]] : [],
        )
      : [],
  );
  const balances = balanceColumns(names, [amount, ...named.flat()]);
  const balanced = ([a, b]: readonly [number, number]) =>
    balances.some(
      (balance) =>
        steps(sheet, header, balance, (i) => at(i, a) - at(i, b), oneWay) > 1,
    );
  // An account may be named by its side too: its codes stand on both at once.
  const parted = ([a, b]: readonly [number, number]) =>
    lines.filter((i) => !at(i, a) !== !at(i, b));
  if (amount < 0) {
    const [ups, downs] = [raised, lowered].map((words) =>
      names.flatMap((name, n) => (words.test(plainArabic(name)) ? [n] : [])),
    );
    const told: [number, number] = [ups[0], downs[0]];
    // Without a balance, every line must stand on one of the two and no more.
    const held = lines.filter((i) => at(i, ups[0]) || at(i, downs[0]));
    if (
      ups.length === 1 &&
      downs.length === 1 &&
      held.length > 2 &&
      held.length === parted(told).length &&
      held.some((i) => at(i, downs[0])) &&
      held.some((i) => at(i, ups[0]))
    )
      return { beside: told, pair: told };
    const proven = named.filter(balanced);
    return named.length === 1 && proven.length === 1
      ? { beside: proven[0], pair: proven[0] }
      : undefined;
  }
  const moving = lines.filter((i) => at(i, amount));
  if (!moving.length) return;
  const agrees = ([a, b]: readonly [number, number]) =>
    [1, -1].some((way) =>
      moving.every((i) => at(i, amount) === way * (at(i, a) - at(i, b))),
    );
  const known = parting.flatMap(([first, second]) =>
    names.flatMap((a, i) =>
      i !== amount && first.test(plainArabic(a))
        ? names.flatMap((b, j): [number, number][] =>
            j !== amount && j !== i && second.test(plainArabic(b))
              ? [[i, j]]
              : [],
          )
        : [],
    ),
  );
  const found = [...(named.length ? named : known)].filter(
    (pair) =>
      parted(pair).length > 0 && parted(pair).length * 2 >= moving.length,
  );
  if (!found.length && moving.every((i) => at(i, amount) > 0)) {
    // Under names nobody here knows, every line must stand on one of the two.
    const others = names.flatMap((name, n) =>
      n !== amount &&
      !balances.includes(n) &&
      name.trim() &&
      !otherFigures.test(name) &&
      moving.some((i) => at(i, n))
        ? [n]
        : [],
    );
    found.push(
      ...others.flatMap((a, k) =>
        others.slice(k + 1).flatMap((b): [number, number][] => {
          if (!moving.every((i) => !at(i, a) !== !at(i, b))) return [];
          // On one side the amount is the figure itself, at one rate; on the
          // other it may be the whole document that was paid in part.
          return [a, b].some((side) => {
            const rates = moving
              .flatMap((i) =>
                at(i, side) ? [Math.abs(at(i, side) / at(i, amount))] : [],
              )
              .sort((one, other) => one - other);
            return rates.at(-1)! <= rates[0] * 1.02;
          })
            ? [[a, b]]
            : [];
        }),
      ),
    );
  }
  if (!found.length || found.some(agrees)) return;
  // The balance beside each amount says which way it goes: that is read
  // elsewhere. Printed once a day, it does not say it of every line.
  const [pair] = found;
  if (
    !balanced(pair) &&
    balances.some((n) => moving.every((i) => read(i, n) !== undefined)) &&
    movesBalance(sheet, header, names, amount)
  )
    return;
  const whole =
    balanced(pair) ||
    moving.every(
      (i) =>
        Math.abs(at(i, amount)) === Math.abs(at(i, pair[0]) - at(i, pair[1])),
    );
  return {
    beside: pair,
    ...(found.length === 1 &&
    whole &&
    (named.includes(pair) || raised.test(plainArabic(names[pair[0]])))
      ? { pair }
      : {}),
  };
}
