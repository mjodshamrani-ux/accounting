import {
  amountMarks,
  applyAmountSide,
  splitAmountSide,
  statedSide,
} from './amount-marks.ts';
import { runningColumns } from './balance-column.ts';
import { latinDigits, parseDate, parseMoney } from './core.ts';
import { currenciesOfCell, statedCurrencies } from './currency-names.ts';
import { headingCurrency, plainArabic, twoLanguages } from './header-labels.ts';
import { headerLabels } from './header-view.ts';
import { amountIssues } from './stored-number.ts';
import type { Mapping, SheetData } from './types.ts';

// Every program has its own words for the balance a statement starts from and
// the one it ends with: "Opening Balance as of 01-Jan-2026", «الرصيد النهائي /
// Closing». The words only say where to look. What stands there is taken where
// the lines themselves lead from the one to the other, and never otherwise.
const opening =
  /^(?:(?:op(?:n|en(?:ing)?)?|beginning|starting|initial)(?: bal(?:ance)?)?(?: b\/?f)?|prev(?:ious)? bal(?:ance)?|prior bal(?:ance)?|(?:bal(?:ance)? )?(?:b\/f|brought forward)(?: bal(?:ance)?)?|(?:الرصيد |رصيد )?(?:ال)?افتتاحي|(?:ال)?رصيد (?:(?:ال)?(?:سابق|مرحل|منقول|مدور)|ما قبله|(?:في )?(?:اول|بداي[ةه])(?: (?:المد[ةه]|الفتر[ةه]|السن[ةه]|العام|الشهر))?))$/i;
const closing =
  /^(?:(?:cl(?:os(?:e|ing))?|ending|final)(?: bal(?:ance)?)?(?: (?:due|c\/?f))?|(?:bal(?:ance)? )?(?:c\/f|carried forward)(?: bal(?:ance)?)?|(?:الرصيد |رصيد )?(?:ال)?(?:ختامي|نهائي)(?: (?:ال)?مستحق)?|(?:ال)?رصيد (?:في )?(?:اخر|نهاي[ةه]) (?:المد[ةه]|الفتر[ةه]|السن[ةه]|العام|الشهر))$/i;
/** The day a balance is given for: "as of 01-Jan-2026", «في 2026/01/31»,
 * "(01-Jul-2026)"; or the account it is given for: "(#4410)". */
const day =
  /\s*(?:\(\s*|(?:as (?:of|at|on)|at|on|في|بتاريخ|حتى|كما في)\s*[:：]?\s*)(?:as (?:of|at|on)\s*)?(?=[\p{L}\d ,./-]*\d{4})[\p{L}\d ,./-]{6,20}\)?$|\s*\(#\d{1,12}\)$/iu;
/** Whose balance it is, and that the totals of the lines stand beside it. */
const whose =
  /^(?:supplier|vendor|customer|account|a\/c|ledger|statement) (?=\S+ bal)/i;
const totalsAnd =
  /^(?:totals?|(?:ال)?(?:مجاميع|مجموع|اجمالي(?:ات)?))\s*(?:&|\+|\/|\band\b|(?<=\s)و(?=\S))\s*/i;
const andTotals =
  /\s*(?:&|\+|\band|(?<=\s)و)\s*(?:totals?|(?:ال)?(?:مجاميع|مجموع|اجمالي(?:ات)?))$/i;
/** What programs write as the number of such a line. */
const code = {
  opening:
    /^(?:op(?:e?n|b|ening)?|init(?:ial)?|ob|b\/?f|افتتاحي)(?:[-/ .#]?\d{1,8})?$/i,
  closing:
    /^(?:cl(?:o?s|b|os(?:e|ing))?|cb|c\/?f|end|ختامي)(?:[-/ .#]?(?:bal|\d{1,8}))?$/i,
};

export type BalanceKind = 'opening' | 'closing';

/** Whether a document number says no more than which balance the line is. */
export const balanceCode = (kind: BalanceKind, text: string): boolean =>
  code[kind].test(plainArabic(text));

/** A long book has many thousand cells, and hardly one names a balance. A text
 * in plain letters without any of these beginnings is passed over at once. */
const mayName =
  /op|beginning|starting|initial|prev|prior|b\/f|brought|cl|ending|final|c\/f|carried|رصيد|فتتاحي|ختامي|نهائي|[^\x20-\x7e\u0621-\u063a\u0641-\u064a\u0660-\u0669]/i;

/** Which balance a text names, when it names nothing else. In two languages
 * both have to name the same one. */
export function balanceKind(
  text: string,
): { kind: BalanceKind; currency?: string; side?: string } | undefined {
  if (!mayName.test(text) || !/\p{L}/u.test(text)) return;
  const [, said, side] =
    /^(.*\S)\s+\(?(dr\.?|cr\.?|debit|credit|مدين|دائن)\)?$/i.exec(
      text.trim().replace(/\s*[:：]$/, ''),
    ) ?? [];
  const whole = latinDigits(plainArabic(said ?? text))
    .replace(/\s*[:：]$/, '')
    .replace(day, '')
    .replace(andTotals, '')
    .replace(totalsAnd, '')
    .replace(whose, '')
    .replace(/\s*\((b\/?f|c\/?f)\)/gi, ' $1');
  const money = headingCurrency(whole);
  const name = (money?.name ?? whole)
    .replace(/\s*[:：]$/, '')
    .replace(/\.(?=\s|$)/g, '')
    .trim();
  for (const [kind, words] of [
    ['opening', opening],
    ['closing', closing],
  ] as const)
    if ((twoLanguages(name) ?? [name]).every((part) => words.test(part.trim())))
      return {
        kind,
        ...(money ? { currency: money.code } : {}),
        ...(side ? { side } : {}),
      };
  return undefined;
}

export type StatedBalance = {
  kind: BalanceKind;
  row: number;
  column: number;
  original: string;
  value: number;
  /** The print itself says which side it is on. */
  side: boolean;
  /** Written in the amounts, on a line like those of the movements: its sign
   * is that of the amounts. */
  own: boolean;
  currencies: string[];
};

/** The sides and the currencies written after a figure or beside it. */
function figureOf(text: string) {
  // The side can follow the currency: "42,500.00 ج.م دائن".
  const [, before = text, word] =
    /^(.*\S)\s+(dr\.?|cr\.?|debit|credit|مدين|دائن)$/i.exec(text.trim()) ?? [];
  const { text: rest, side } = word
    ? { text: before, side: statedSide(word) }
    : splitAmountSide(text);
  const [, figure, tail = ''] =
    /^([-−+(]?[\s]*[\d.,٬٫\s]+\)?[-−]?)\s*(\D*)$/.exec(latinDigits(rest)) ?? [];
  const ahead = /^(\D*?)\s*([-−+(]?\d[\d.,٬٫\s]*\)?[-−]?)$/.exec(
    latinDigits(rest),
  );
  const [number, money] =
    figure && /\d/.test(figure)
      ? [figure, tail]
      : ahead
        ? [ahead[2], ahead[1]]
        : [];
  if (number === undefined || money === undefined) return;
  const currencies = money.trim()
    ? /^rs\.?$/i.test(money.trim())
      ? ['INR', 'PKR', 'LKR', 'NPR', 'MUR']
      : statedCurrencies(money.trim())
    : [];
  if (money.trim() && !currencies.length) return;
  return { number: number.trim(), side, currencies };
}

/** The balances a row states and nothing else: a name in one cell and its
 * figure in another, or both in one text, as "Opening Balance: 3,000.00". Above
 * the table such a text may share its cell: "Account: V-88 | Opening: 1,000".
 * A line of the table may carry its day, and a number that says the same. */
export function statedBalances(
  sheet: SheetData,
  mapping: Mapping,
  row: number,
  decimals: number,
): StatedBalance[] {
  const inside = row > mapping.header + 1;
  const cells = (sheet.rows[row - 1] ?? []).flatMap((value, column) =>
    value.trim() ? [{ value: value.trim(), column }] : [],
  );
  const state = (
    named: ReturnType<typeof balanceKind>,
    column: number,
    text: string,
    beside: readonly string[] = [],
  ): StatedBalance[] => {
    const native = sheet.numericCells?.[`${row}:${column + 1}`];
    const alone = text === cells.find((cell) => cell.column === column)?.value;
    if (!named || (alone && native && /%/.test(native.format))) return [];
    const read = figureOf(text);
    if (!read) return [];
    // Its side and its currency can stand in cells of their own, or its side
    // after its name: "Opening Balance Cr".
    const all = [
      read,
      ...[...beside, named.side ?? ''].flatMap(
        (word) => (word && figureOf(`1 ${word}`)) || [],
      ),
    ];
    const sides = new Set(all.flatMap(({ side }) => side ?? []));
    if (sides.size > 1) return [];
    const [side] = sides;
    const said = [
      ...(named.currency ? [[named.currency]] : []),
      ...all.flatMap(({ currencies }) =>
        currencies.length ? [currencies] : [],
      ),
    ];
    const currencies = said.reduce(
      (all, next) => all.filter((one) => next.includes(one)),
      said[0] ?? [],
    );
    if (said.length && !currencies.length) return [];
    try {
      const value =
        alone && native
          ? Math.round(native.value * 10 ** decimals)
          : parseMoney(read.number, mapping.numberFormat, decimals);
      return [
        {
          kind: named.kind,
          row,
          column,
          original: sheet.rows[row - 1][column],
          value: side === 'credit' ? -value : value,
          side: !!side,
          own: false,
          currencies,
        },
      ];
    } catch {
      return [];
    }
  };
  if (cells.length === 1) {
    const { value, column } = cells[0];
    const parts = value.split(/\s*[|;؛•·]\s*/).filter(Boolean);
    if (parts.length > 1 && inside) return [];
    return parts.flatMap((part) => {
      const [, name, text] = /^([^:：]+)[:：]\s*(\S.*)$/.exec(part) ?? [];
      return name ? state(balanceKind(name), column, text) : [];
    });
  }
  const names = cells.flatMap((cell) => {
    const named = balanceKind(cell.value);
    return named ? [{ ...cell, named }] : [];
  });
  const listed = names.length ? asList(cells, inside) : undefined;
  if (listed)
    return listed.flatMap(({ name, figures, beside }) => {
      const named = balanceKind(name.value);
      return named && figures.length === 1
        ? state(named, figures[0].column, figures[0].value, beside)
        : [];
    });
  const kind = names[0]?.named.kind;
  if (!kind || names.some(({ named }) => named.kind !== kind)) return [];
  const amounts =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  const headings = headerLabels(sheet, mapping.header);
  const others = cells.filter(({ value, column }) => {
    if (names.some((name) => name.column === column)) return false;
    // Its currency is part of it, whatever stands on other lines. A user or a
    // branch of three letters is not.
    if (
      inside &&
      ![...amounts, mapping.date, mapping.reference].includes(column) &&
      statedCurrencies(value).length
    )
      return currenciesOfCell(headings[column] ?? '', value).length > 0;
    if (inside && !amounts.includes(column) && balanceCode(kind, value))
      return false;
    if (amounts.includes(column) && isNothing(value)) return false;
    // The branch or the account, printed on other lines alike.
    if (
      inside &&
      ![...amounts, mapping.date, mapping.reference].includes(column) &&
      /\p{L}/u.test(value) &&
      sheet.rows.some(
        (line, i) => i !== row - 1 && line[column]?.trim() === value,
      )
    )
      return false;
    if (column !== mapping.date) return true;
    try {
      parseDate(value, mapping.dateFormat);
      return false;
    } catch {
      return true;
    }
  });
  let figures = others.filter(({ value }) => /\d/.test(latinDigits(value)));
  // A balance of nothing, where no other figure stands.
  if (!figures.length)
    figures = cells
      .filter(
        ({ value, column }) =>
          amounts.includes(column) && /\d/.test(latinDigits(value)),
      )
      .slice(0, 1);
  const beside = others.filter((cell) => !figures.includes(cell));
  const running =
    inside && figures.length > 1
      ? runningColumns(sheet, mapping, headings)
      : [];
  const besideIt = figures.filter(({ column }) => !running.includes(column));
  if (
    running.length === 1 &&
    besideIt.length < figures.length &&
    besideIt.every(({ column }) => amounts.includes(column))
  ) {
    const size = (cell: (typeof cells)[number]) =>
      Math.abs(state(names[0].named, cell.column, cell.value)[0]?.value ?? NaN);
    const balance = figures.find(({ column }) => running.includes(column))!;
    // The same figure again under the running balance says nothing else. Any
    // other in the amounts is a total of the lines, not the balance.
    figures =
      besideIt.length === 1 && size(besideIt[0]) === size(balance)
        ? besideIt
        : [balance];
  }
  if (
    figures.length !== 1 ||
    amountIssues(sheet, row, figures[0].column).length ||
    // Under the day or the number of a document there is a document, but for a
    // side or a currency.
    (inside &&
      beside.some(
        ({ column, value }) =>
          (column === mapping.date || column === mapping.reference) &&
          !figureOf(`1 ${value}`),
      ))
  )
    return [];
  const { value, column } = figures[0];
  const named = names[0].named;
  const [found] = state(
    named,
    column,
    value,
    beside.map(({ value: text }) => text),
  );
  if (!found) return [];
  if (!inside || !amounts.includes(column)) return [found];
  const size = Math.abs(found.value);
  try {
    const own =
      mapping.mode === 'split'
        ? column === mapping.debit
          ? size
          : -size
        : applyAmountSide(
            sheet,
            mapping,
            amountMarks(sheet, mapping),
            sheet.rows[row - 1],
            row,
            () => (found.side ? size : found.value),
          );
    return [{ ...found, value: own, own: true }];
  } catch {
    // Without a side of its own it is a figure like any other.
    return [found];
  }
}

type Placed = { value: string; column: number };
/** A row that is a list and no line of the table: each name with the figures
 * after it, "Opening Balance | 1,000 | Closing Balance | 1,825". In a sheet that
 * runs from right to left the names come after. One name alone is no list.
 * Above the table the name of the supplier can stand there too. */
function asList(cells: readonly Placed[], inside: boolean) {
  const isFigure = ({ value }: Placed) =>
    /\d/.test(latinDigits(value)) && !!figureOf(value);
  const isName = (cell: Placed) =>
    /\p{L}{2}/u.test(cell.value) && !isFigure(cell);
  const ordered = isName(cells[0]) ? cells : cells.toReversed();
  if (!isName(ordered[0])) return;
  const list: { name: Placed; figures: Placed[]; beside: string[] }[] = [];
  for (const cell of ordered) {
    const about = list.at(-1);
    if (isFigure(cell)) about?.figures.push(cell);
    else if (figureOf(`1 ${cell.value}`)) about?.beside.push(cell.value);
    else if (isName(cell)) list.push({ name: cell, figures: [], beside: [] });
    else return;
    // A side, a currency or a figure before any name is no list.
    if (!list.length) return;
  }
  const said = list.filter(
    ({ name, figures }) =>
      inside || figures.length || balanceKind(name.value) !== undefined,
  );
  return list.length > 1 && said.every(({ figures }) => figures.length)
    ? said
    : undefined;
}

/** Whether an amount says that there is none. */
const isNothing = (value: string): boolean =>
  /^(?:[-–—−]|0+(?:[.,]0+)?)$/.test(
    latinDigits(figureOf(value)?.number ?? value),
  );

type Figure = Pick<StatedBalance, 'value'> & {
  own?: boolean;
  side?: boolean;
};

/** What two balances printed around the lines are in the direction of these:
 * the one way in which the lines lead from the first to the second. Lines that
 * add up to nothing do not say it of figures without a direction. */
export function joinBalances(
  first: Figure,
  last: Figure,
  total: number,
): [number, number] | undefined {
  const both = (value: number) => [value || 0, -value || 0];
  const found = (first.own ? [first.value] : both(first.value)).flatMap(
    (from) =>
      both(last.value).flatMap((to): [number, number][] =>
        from + total === to ? [[from, to]] : [],
      ),
  );
  if (new Set(found.map(String)).size !== 1) return;
  const [from, to] = found[0];
  // Among the amounts a program may put the last balance on the side that makes
  // the two sides equal. Elsewhere the two are printed as they are: on two sides
  // only where the print says so of both.
  const across = !!first.side === !!last.side && first.value * last.value < 0;
  return first.own || last.own || from * to < 0 === across
    ? found[0]
    : undefined;
}
