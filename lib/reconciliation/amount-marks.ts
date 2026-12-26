import { headerLabels, headerCellIssues } from './header-view.ts';
import { currencyPrecision } from './currency-precision.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { confirmedLowers } from './confirmed-readings.ts';
import { unsignedAmounts, type Way } from './unsigned-amounts.ts';
import type { Mapping, SheetData, SourceFile } from './types.ts';

// Many programs print one unsigned amount and state its side elsewhere: in a
// D/C column beside it, or after the figure itself ("575.00 Cr"). Such an
// amount has no sign of its own. It is read as debit less credit, exactly like
// two separate columns, and the direction is asked for or proven the same way.
export type AmountSide = 'debit' | 'credit';

const words: Record<string, AmountSide> = {
  dr: 'debit',
  debit: 'debit',
  مدين: 'debit',
  cr: 'credit',
  credit: 'credit',
  دائن: 'credit',
};
// One letter means a side only under a header that says so. S and H are the
// German Soll and Haben that SAP prints.
const letters: Record<string, AmountSide> = {
  d: 'debit',
  s: 'debit',
  م: 'debit',
  c: 'credit',
  h: 'credit',
  د: 'credit',
};
const key = (value: string) =>
  normalizeHeaderLabel(value).toLowerCase().replace(/\.$/, '');
const wordSide = (value: string) => words[key(value)];
const anySide = (value: string) => words[key(value)] ?? letters[key(value)];

const sideHeader =
  /^(?:(?:d ?\/ ?c|c ?\/ ?d|dr\.? ?\/ ?cr\.?|cr\.? ?\/ ?dr\.?|debit ?\/ ?credit|credit ?\/ ?debit)(?: (?:ind(?:icator|\.)?|flag|sign|type))?|(?:dr|debit) or (?:cr|credit)|(?:مدين|دائن) ?(?:\/|أو|او) ?(?:مدين|دائن))$/i;
const balanceHeader = /(?:balance|الرصيد|رصيد)/i;
const suffix = /^(.*[\d٠-٩۰-۹)])\s*(dr\.?|cr\.?|debit|credit|مدين|دائن)$/i;

/** Separate a stated side from the end of an amount. The figure is unchanged. */
export function splitAmountSide(text: string): {
  text: string;
  side?: AmountSide;
} {
  const found = suffix.exec(text.trim());
  return found ? { text: found[1].trim(), side: wordSide(found[2]) } : { text };
}

/** A lone dash in a debit or credit column is how a program prints nothing. */
export const splitAmountCell = (value: string): string =>
  /^[-–—−]$/.test(value.trim()) ? '' : value.trim();

/** The side a D/C cell states, in a column the accountant chose as one. */
export const statedSide = (value: string): AmountSide | undefined =>
  anySide(value);

/** A cell that only states a side, under a header that says it does. */
export const isSideCell = (header: string, value: string): boolean =>
  sideHeader.test(normalizeHeaderLabel(header)) && !!anySide(value);

// The Saudi riyal is the only currency whose printed sign names one currency.
const riyalSign = /^(?:ر\.س\.?|\u20c1)$/;
const currencyBefore =
  /^([-−+(]?)\s*([A-Z]{3}|ر\.س\.?|\u20c1)\s*(?=[-−+(\d٠-٩۰-۹])/u;
const currencyAfter = /(?<=[\d٠-٩۰-۹−)-])\s*([A-Z]{3}|ر\.س\.?|\u20c1)$/u;
// Three capitals are a currency only if they name one: INV-1 is a document.
const currencyOf = (name = '') =>
  riyalSign.test(name)
    ? 'SAR'
    : currencyPrecision(name) === undefined
      ? undefined
      : name;
/** Separate a currency printed beside an amount. A second one is left in
 * place, so that the amount is refused. */
export function splitAmountCurrency(text: string): {
  text: string;
  currency?: string;
} {
  const trimmed = text.trim();
  const before = currencyBefore.exec(trimmed);
  const after = before ? null : currencyAfter.exec(trimmed);
  const currency = currencyOf(before?.[2] ?? after?.[1]);
  if (!currency) return { text };
  return {
    text: before
      ? before[1] + trimmed.slice(before[0].length)
      : trimmed.slice(0, after!.index),
    currency,
  };
}

export type AmountMarks = {
  /** Column that states the side, or -1 when each amount states its own. */
  column: number;
  /** The amounts carry sides that must be applied. */
  applies: boolean;
  /** Why the sides cannot be trusted; the source must not be read as is. */
  problem?: string;
  /** Which way each amount moves the running balance, where that alone says it. */
  ways?: ReadonlyMap<number, Way>;
  /** The rows it takes off the balance. */
  falls?: number[];
  /** A sign that is read as printed and may not be what it says. */
  doubt?: string;
};
const none: AmountMarks = { column: -1, applies: false };
const listedRows = (rows: readonly number[]) =>
  rows.slice(0, 12).join(', ') + (rows.length > 12 ? ' …' : '');

/** Decide, from every dated row, whether a single amount column needs a side. */
export function amountMarks(sheet: SheetData, mapping: Mapping): AmountMarks {
  if (mapping.mode !== 'signed' || mapping.amount < 0) return none;
  const headers = headerLabels(sheet, mapping.header);
  const body = sheet.rows.flatMap((row, i) => {
    const amount = (row[mapping.amount] ?? '').trim();
    return i > mapping.header && (row[mapping.date] ?? '').trim() && amount
      ? [{ row, amount: splitAmountSide(amount), rn: i + 1 }]
      : [];
  });
  const negative = ({ amount, rn }: (typeof body)[number]) =>
    (sheet.numericCells?.[`${rn}:${mapping.amount + 1}`]?.value ?? 0) < 0 ||
    /^[-−(]|[-−]$/.test(splitAmountCurrency(amount.text).text);
  const moving = body.filter(({ amount }) => /[1-9١-٩۱-۹]/.test(amount.text));
  const bySuffix = body.some(({ amount }) => amount.side);

  const taken = [
    mapping.date,
    mapping.reference,
    mapping.amount,
    mapping.currencyColumn,
  ];
  const free = headers.flatMap((_, column) =>
    taken.includes(column) ? [] : [column],
  );
  const cell = (row: string[], column: number) => (row[column] ?? '').trim();
  const named = free.filter((column) =>
    sideHeader.test(normalizeHeaderLabel(headers[column])),
  );
  const filled = (side: (value: string) => AmountSide | undefined) =>
    free.filter(
      (column) =>
        !named.includes(column) &&
        // A line without a side (an opening balance) does not hide the column.
        moving.some(({ row }) => cell(row, column)) &&
        moving.every(
          ({ row }) => !cell(row, column) || side(cell(row, column)),
        ),
    );
  const columns = [...named, ...filled(wordSide)];
  if (columns.length > 1)
    return {
      ...none,
      problem: `أكثر من عمود يحدد المدين والدائن: «${headers[columns[0]].trim()}» و«${headers[columns[1]].trim()}». أبقِ العمود الذي يخص المبلغ وحده.`,
    };
  if (!columns.length) {
    const unnamed = moving.some(negative)
      ? []
      : filled((value) => letters[key(value)]).filter(
          (column) =>
            new Set(
              moving.flatMap(({ row }) => anySide(cell(row, column)) ?? []),
            ).size === 2,
        );
    if (unnamed.length && !bySuffix)
      return {
        ...none,
        problem: `يبدو أن العمود «${headers[unnamed[0]].trim()}» يحدد المدين والدائن للمبلغ، وعنوانه لا يصرّح بذلك. إن كان كذلك فسمِّه «مدين/دائن»، وإلا فاحذفه من نسخة الملف.`,
      };
    if (bySuffix) return { ...none, applies: true };
    const unsigned = unsignedAmounts(sheet, mapping);
    if (!unsigned) return none;
    const { ways, rows } = unsigned;
    if (unsigned.known && confirmedLowers(mapping, rows))
      return { ...none, ways: new Map(rows.map((row) => [row, -1])) };
    // One such line can be a wrong label. More of them, and none with a minus,
    // are how the program prints them all.
    if (unsigned.problem === 'type' && rows.length === 1)
      return {
        ...none,
        doubt: `الصف ${rows[0]} سداد أو إشعار ومبلغه موجب مثل الفواتير، فقُرئ كأنه يزيد المستحق مثلها. إن كان ينقصه فضع سالبًا أمامه في الملف ثم أعد رفعه.`,
      };
    return ways
      ? { ...none, ways, falls: rows }
      : {
          ...none,
          problem:
            unsigned.problem === 'balance'
              ? `الرصيد يزيد مع بعض المبالغ وينقص مع بعضها (الصفوف ${listedRows(rows)})، وإشارة المبلغ لا تبيّن ذلك. لم تُفترض إشارة. ضع سالبًا أمام ما ينقص الرصيد أو أضف عمود «مدين/دائن»، ثم أعد رفع الملف.`
              : `المبالغ كلها موجبة، وفيها فواتير ومعها سداد أو إشعارات (الصفوف ${listedRows(rows)})، ولا يبيّن الملف أيها ينقص المستحق. لم تُفترض إشارة. ضع سالبًا أمام ما ينقصه أو أضف عمود «مدين/دائن»، ثم أعد رفع الملف.`,
        };
  }
  const column = columns[0];
  const signed = moving.some(negative);
  // Amounts already signed the same way as every stated side need nothing
  // more: the column repeats what the sign says.
  if (signed && !bySuffix) {
    const agree = new Set<boolean | undefined>(
      moving.map((entry) => {
        const side = anySide(cell(entry.row, column));
        return side && (side === 'credit') === negative(entry);
      }),
    );
    const sides = new Set(moving.map(({ row }) => anySide(cell(row, column))));
    if (agree.size === 1 && !agree.has(undefined) && sides.size === 2)
      return none;
  }
  // "Balance | Dr/Cr" states the side of the balance, not of the movement.
  if (
    column > 0 &&
    column - 1 !== mapping.amount &&
    balanceHeader.test(headers[column - 1])
  )
    return signed || bySuffix
      ? { ...none, applies: bySuffix }
      : {
          ...none,
          problem: `العمود «${headers[column].trim()}» يلي الرصيد، فلا يُعرف أهو لجهة الرصيد أم لجهة المبلغ. استخدم تقريرًا يوضح جهة كل مبلغ.`,
        };
  if (headerCellIssues(sheet, mapping.header, column).length)
    return { ...none, problem: 'تعذرت قراءة عنوان عمود المدين والدائن بثقة.' };
  return { column, applies: true };
}

/** Debit less credit for one row, from an amount already read without its side. */
export function applyAmountSide(
  sheet: SheetData,
  mapping: Mapping,
  marks: AmountMarks,
  row: string[],
  rn: number,
  read: (text: string) => number,
): number {
  const own = splitAmountSide((row[mapping.amount] ?? '').trim());
  const value = read(own.text);
  // A figure on a line without a day is no movement and stays as printed.
  if (marks.ways) return value * (marks.ways.get(rn) ?? 1);
  if (!marks.applies) return value;
  const stated = marks.column < 0 ? '' : (row[marks.column] ?? '').trim();
  if (
    marks.column >= 0 &&
    (sheet.cellIssues?.[`${rn}:${marks.column + 1}`]?.length ||
      sheet.referenceIssues?.[`${rn}:${marks.column + 1}`]?.length)
  )
    throw new Error('تعذرت قراءة جهة المبلغ (مدين أو دائن) بثقة.');
  const side = marks.column < 0 ? own.side : anySide(stated);
  if (value === 0 && !stated) return 0;
  if (!side)
    throw new Error(
      stated
        ? `علامة جهة المبلغ غير معروفة: ${stated}. لم تُفترض إشارة للمبلغ.`
        : 'لا توجد علامة مدين أو دائن لهذا المبلغ. لم تُفترض إشارة له.',
    );
  if (own.side && own.side !== side)
    throw new Error('العلامة بعد المبلغ تخالف عمود المدين والدائن.');
  if (value < 0)
    throw new Error(
      'المبلغ سالب ومعه علامة مدين أو دائن، فلا تتضح إشارته. راجع الصف في المصدر.',
    );
  return side === 'debit' ? value : -value;
}

/** True when a reading is debit less credit, so its direction must be proven
 * or confirmed by the accountant before the source is used. */
export function usesDebitCredit(file: SourceFile, mapping: Mapping): boolean {
  if (mapping.mode === 'split') return true;
  const sheet = file.sheets[mapping.sheet];
  return !!sheet && amountMarks(sheet, mapping).applies;
}
