import { namesBalance } from './balance-column.ts';
import { balanceWitness, witnessFigure } from './balance-witness.ts';
import type { BalanceWitness } from './balance-witness.ts';
import { namesField } from './header-abbreviations.ts';
import { plainArabic } from './header-labels.ts';
import { headerLabels } from './header-view.ts';
import { namesTotal, saysClosing, saysOpening } from './non-movement.ts';
import { numberedColumn } from './numbered-column.ts';
import type { Mapping, SheetData } from './types.ts';

// The arithmetic says how a table moves, and not what it is about. What it
// leaves open is answered here by the words beside it. Where they do not answer,
// nothing is offered; what is offered changes nothing before the accountant
// takes it.

/** A running total of one side has the arithmetic of a balance. */
const gathers =
  /\btotal\b|\bcum(?:ulative)?\b|\bto date\b|\bytd\b|\bcount(?:er)?\b|\bline\b|\bserial\b|جمالي|مجموع|تراكم|متراكم|مسلسل|^م$/i;
/** Amounts that a balance may leave out: then it is not the whole account. */
const side =
  /\b(?:paid|payments?|receipts?|received|settled|credits?|debits?|discounts?|returns?|refunds?|withheld|withholding|wht|deductions?|adjustments?)\b|مدفوع|دفع|سداد|مسدد|مقبوض|خصم|مرتجع|استقطاع|مدين|دائن|تسوي/i;
/** Figures that no account moves by. */
const beside =
  /\b(?:vat|tax|qty|quantity|rate|price|fees?|days?|age|discount|cost)\b|ضريب|كمي[ةه]|سعر|رسوم|[اأ]يام|عمر|خصم/i;
/** Accounts that are not between a supplier and a customer. */
const elsewhere =
  /\b(?:withdrawals?|withdrawn|loans?|payroll|salar(?:y|ies)|wages|employees?|petty cash|cash ?book|escrow|trust (?:fund|balance|account|ledger)|wallet)\b|(?<!\p{L})(?:ال)?(?:سحب|سحوبات|مسحوبات|قرض|قروض|راتب|رواتب|سلف[ةه]?|عهد[ةه]|موظف|موظفين|محفظ[ةه])(?!\p{L})/iu;
/** What an invoice or a payment is called over a column of its amounts. */
const moving =
  /\b(?:invoices?|bills?|sales|purchases?|charges?|payments?|paid|receipts?|received|credits?|debits?|returns?|dr|cr)\b|فاتور|فواتير|مبيعات|مشتريات|مدين|دائن|سداد|دفع|مدفوع|مقبوض|قبض|مرتجع|تحصيل/i;
/** What is no money: leave hours, points, a meter, a stock, a budget. */
const measured =
  /\b(?:hours?|hrs?|meters?|metres?|points?|pts|miles|[kmg]wh?|t?co2e?|litres?|liters?|lt?rs?|kgs?|tons?|tonnes?|units?|pcs|pieces|cartons?|bags?|km|stock|on hand|budget(?:ed)?|planned|allocat(?:ed|ion)|committed|commitment|forecast|principal|interest)\b|(?<!\p{L})(?:ال)?(?:ساع[ةه]|ساعات|نقط[ةه]|نقاط|كيلو|لتر|طن|[اأ]طنان|قطع[ةه]?|وحد[ةه]|وحدات|حب[ةه]|كرتون|مخزون|[اإ]جاز(?:[ةه]|ات)|ميزاني[ةه]|موازن[ةه]|مخطط|فعلي|[اأ]صل القرض|فائد[ةه])(?!\p{L})/iu;
/** What only an account between two parties has: a paper of theirs, or money
 * that passed from one to the other. */
const dealing =
  /\b(?:inv(?:oice)?s?|bills?|credit (?:note|memo)|debit note|pay(?:ment|mt)s?|pay(?=[-/ .#]?\d)|pmt|paid|receipts?|rcp?t|transfer|trf|wire|cheques?|checks?|chq|cash|deposit|remittance|settle(?:d|ment)|ach|bacs|eft|sepa|virement|r[eè]glement|paiement|ch[eè]que|facture|[oö]demesi?|havale|fatura(?:s[iı])?)(?![\p{L}])|فاتور|فواتير|سداد|دفع[ةه]?|حوال[ةه]|تحويل|شيك|نقد|قبض|[اإ]شعار (?:دائن|مدين)/iu;
/** Papers that lower what is owed and are no payment. */
const credits =
  /\bcredit (?:note|memo)|\bcn\b|\breturns?\b|\brebate|\bdiscount|[اإ]شعار دائن|(?<!شيك )مرتجع|مردود|خصم/i;
/** A line that the program itself says it does not count. */
const waits =
  /\b(?:post[- ]?dated|pdc|on hold|held|pending|cancell?ed|void(?:ed)?|unposted|draft|info(?:rmation)?[- ]only|for info(?:rmation)?|not yet (?:due|cleared)|uncleared|duplicate|memo(?:randum)? only|^memo(?:randum)?$|proforma|quot(?:e|ation))\b|مؤجل|[اآ]جل|معلق|ملغ|لاغ|غير مرحل|مسود[ةه]|مكرر|للعلم|للاطلاع|عرض سعر|تحت التحصيل/i;

const says = (row: readonly string[], test: (value: string) => boolean) =>
  row.some((value) => !!value?.trim() && test(value));
/** «الرصيد الختامي المستحق», "Page total", "Total for the period". */
const ends =
  /^(?:closing|ending|final) balance\b|^(?:ال)?رصيد (?:ال)?(?:ختامي|نهائي)(?=$|\s)|^(?:page(?: \d{1,4})?|period|month(?:ly)?|running) (?:sub ?)?totals?\b|^totals\b|^(?:carried|brought) forward\b|\b[bc]\/f$|^(?:ال)?(?:مجموع|[اإ]جمالي)(?=$|\s)|^(?:ما قبله|(?:ال)?منقول|(?:ال)?مرحل)(?=$|\s)/i;
/** 2031-05-31, 31/5/31, 31 May 2031. */
const aDay =
  /^\p{Nd}{1,4}[-/. ](?:\p{Nd}{1,2}|\p{L}{3,9})[-/. ,]+\p{Nd}{1,4}(?:[T ][\p{Nd}:.]+Z?)?$/u;
/** Any word for what a column or an account comes to. */
const comesTo =
  /\b(?:sub ?)?totals?\b|\bbalance\b|\bnet\b|toplam|\btotaux\b|رصيد|مجموع|مجاميع|جمالي|صافي/i;
/** Lines that the reading sets aside on its own words, where they add up. */
const settled = (value: string) =>
  saysOpening(value) || saysClosing(value) || namesTotal(value);
const bounds = (value: string) =>
  settled(value) || ends.test(plainArabic(value));

// It runs on the page itself, where a longer one would hold up a phone.
const MOST_ROWS = 5000;
/** The arithmetic of a sheet does not change with the columns chosen. */
const known = new WeakMap<object, BalanceWitness | undefined>();

export type WitnessReading = BalanceWitness & {
  /** Lines that say what the others come to, and are no movement. */
  ends: number[];
};

/** The reading that the balance proves and the words do not deny. */
export function witnessReading(
  sheet: SheetData,
  header: number,
): WitnessReading | undefined {
  const { rows } = sheet;
  if (rows.length > MOST_ROWS) return;
  if (!known.has(rows)) known.set(rows, balanceWitness(rows));
  const found = known.get(rows);
  if (!found || found.counted[0] <= header) return;
  const names = headerLabels(sheet, header).map(plainArabic);
  const name = (column: number) => names[column]?.trim() ?? '';
  const used = [found.balance, found.plus, found.minus];
  const own = used.slice(1).filter((column) => column >= 0);
  const money = (row: number, column: number) => {
    const cell = witnessFigure(rows[row][column] ?? '', found.format);
    return typeof cell === 'number' ? cell : 0;
  };
  // A total only gathers. One that payments bring down again is a balance.
  const by = found.counted
    .filter((row) => row !== found.first)
    .map(
      (row) =>
        money(row, found.plus) - (own.length > 1 ? money(row, own[1]) : 0),
    );
  /** No number but a day stands beside its amounts. */
  const unnumbered = (row: number) =>
    rows[row].every(
      (value, column) =>
        used.includes(column) ||
        !/\p{Nd}/u.test(value ?? '') ||
        aDay.test(value.trim()),
    );
  const bothWays = by.some((sum) => sum > 0) && by.some((sum) => sum < 0);
  if (
    !bothWays &&
    !namesBalance(name(found.balance)) &&
    gathers.test(name(found.balance))
  )
    return;
  // «إضافة» and «خصم» are the two sides of an account, and no discount.
  const sides =
    own.length > 1 &&
    own.some((column) => /[اإ]ضاف[ةه]/.test(name(column))) &&
    own.some((column) => /خصم/.test(name(column)));
  if (!sides && own.some((column) => beside.test(name(column)))) return;
  if (
    used.some(
      (column) =>
        column >= 0 &&
        (measured.test(name(column)) || elsewhere.test(name(column))),
    ) ||
    rows
      .slice(0, header)
      .some((row) => says(row, (value) => elsewhere.test(plainArabic(value))))
  )
    return;
  // A subtotal that moves the balance is some other thing than it says. One
  // with a number is a paper: "Total Coolants Supply".
  if (
    found.counted.some(
      (row) =>
        money(row, found.plus) !== (own.length > 1 ? money(row, own[1]) : 0) &&
        !says(rows[row], saysOpening) &&
        says(rows[row], (value) => namesTotal(value)) &&
        unnumbered(row),
    )
  )
    return;
  // An account moves by one amount on most of its lines. A budget has its two
  // on every line, planned and spent, and so has a loan: only the names tell.
  const filled = (row: number, column: number) =>
    /[1-9١-٩]/.test(rows[row][column] ?? '');
  const two = found.counted.filter((row) =>
    used.slice(1).every((column) => column >= 0 && filled(row, column)),
  );
  if (
    two.length * 2 > found.counted.length &&
    !used.slice(1).every((column) => moving.test(name(column)))
  )
    return;
  // What the lines come to is no movement, whatever it is called: no number but
  // a day stands on it, and its amounts are the sums of the lines before it,
  // from the first of them or from the sum before.
  const aside = [...found.still, ...found.quiet, ...found.below];
  const wordy = aside.filter(
    (row) =>
      says(rows[row], (value) => comesTo.test(plainArabic(value))) &&
      unnumbered(row),
  );
  const lines = [
    found.counted,
    [...found.counted, ...aside.filter((row) => !wordy.includes(row))],
  ];
  const sums = (row: number) => {
    if (!wordy.includes(row) || !own.some((column) => filled(row, column)))
      return false;
    const above = Math.max(-1, ...wordy.filter((other) => other < row));
    const below = Math.min(
      rows.length,
      ...wordy.filter((other) => other > row),
    );
    const spans = [
      [-1, row],
      [above, row],
      ...(found.newestFirst
        ? [
            [row, rows.length],
            [row, below],
          ]
        : []),
    ];
    return spans.some(([from, to]) =>
      lines.some((all) => {
        const some = all.filter((line) => line > from && line < to);
        return (
          some.length > 0 &&
          own.every(
            (column) =>
              some.reduce((sum, line) => sum + money(line, column), 0) ===
              money(row, column),
          )
        );
      }),
    );
  };
  // Payments on the line of their invoice, that the balance passes over.
  // A column of the numbers of receipts holds no amounts.
  const figures = (column: number) => {
    const cells = found.counted.flatMap(
      (row) => rows[row][column]?.trim() || [],
    );
    const read = cells.filter(
      (value) => typeof witnessFigure(value, found.format) === 'number',
    );
    return read.length * 2 >= cells.length;
  };
  const passed = (column: number) =>
    !used.includes(column) &&
    side.test(name(column)) &&
    !namesBalance(name(column)) &&
    !/\b(?:no|num(?:ber)?|ref(?:erence)?)\b|#|رقم|مرجع/i.test(name(column)) &&
    figures(column) &&
    [...found.counted, ...found.quiet].some((row) => filled(row, column));
  if (names.some((_, column) => passed(column))) return;
  const ends = aside.filter((row) => says(rows[row], bounds) || sums(row));
  if (found.quiet.some((row) => !ends.includes(row))) return;
  const said = (row: number) => says(rows[row], (value) => waits.test(value));
  if (found.against.some((row) => !ends.includes(row) && !said(row))) return;
  if (found.below.some((row) => !ends.includes(row) && !said(row))) return;
  return { ...found, ends };
}

/** Lines that the balance passes over without a word why, and that may still
 * be the account's: then the accountant hears of them and is offered nothing. */
function unexplained(
  sheet: SheetData,
  reading: WitnessReading,
  reference: number,
): (row: number) => boolean {
  const { rows } = sheet;
  const { counted, plus, minus } = reading;
  const cell = (row: number, column: number) =>
    plainArabic(rows[row]?.[column] ?? '').trim();
  const kind = (row: number) =>
    /^(\p{L}{1,6})[^\p{L}]*\p{Nd}/u
      .exec(cell(row, reference))?.[1]
      .toUpperCase();
  const kinds = new Set(counted.map(kind).filter(Boolean));
  const lowers = (row: number) =>
    says(rows[row], (value) => credits.test(plainArabic(value)));
  const lowered = counted.some(lowers);
  // The branch, the type or the currency of the lines that count.
  const sorts = (rows[0] ?? []).flatMap((_, column) => {
    if ([reference, plus, minus, reading.balance].includes(column)) return [];
    const values = counted
      .filter((row) => row !== reading.first)
      .map((row) => cell(row, column))
      .filter(Boolean);
    const seen = new Set(values);
    // Days repeat as well, and a line of another day is no other branch.
    return values.length > 3 &&
      seen.size * 2 <= values.length &&
      values.every((value) => /\p{L}/u.test(value) && !aDay.test(value))
      ? [{ column, seen }]
      : [];
  });
  const another = (row: number) =>
    sorts.some(
      ({ column, seen }) => cell(row, column) && !seen.has(cell(row, column)),
    );
  const twins = (row: number, other: number) =>
    counted.includes(other) &&
    cell(row, reference) !== cell(other, reference) &&
    [plus, minus].every(
      (column) => column < 0 || cell(row, column) === cell(other, column),
    );
  const silent = [...reading.still, ...reading.below].filter(
    (row) =>
      !reading.ends.includes(row) &&
      !says(rows[row], (value) => waits.test(value)),
  );
  // One line may be an exception. Many are an account of which the balance
  // counts a part.
  const many = silent.length > 1 && silent.length * 3 > counted.length;
  return (row) => {
    if (!silent.includes(row)) return false;
    if (many || another(row)) return true;
    // No paper of its kind is counted anywhere: all the credit notes of the
    // account are missing from its balance, and not this one alone.
    const own = kind(row);
    if ((own && kinds.size && !kinds.has(own)) || (lowers(row) && !lowered))
      return true;
    // Two alike, one below the other: which of them counts is not said.
    return [row - 1, row + 1].some((other) => twins(row, other));
  };
}

export type WitnessOffer = {
  /** Columns that no heading gave, and a number format that was in doubt. */
  patch: Partial<Mapping>;
  /** Lines, counted from one, that the statement does not count itself. */
  leave: number[];
  reading: WitnessReading;
};

/** What the balance would add to a reading, or nothing. A column that was read
 * already is never changed, unless it is the balance itself: two that disagree
 * are for the accountant. */
export function witnessOffer(
  sheet: SheetData,
  mapping: Mapping,
  formatInDoubt: boolean,
  /** Lines, counted from one, that the engine sets aside by itself. */
  proven: () => ReadonlyMap<number, string> = () => new Map(),
): WitnessOffer | undefined {
  const reading = witnessReading(sheet, mapping.header);
  if (!reading) return;
  const { plus, minus, format } = reading;
  const chosen =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  const own = minus < 0 ? [plus] : [plus, minus];
  const patch: Partial<Mapping> = {};
  // What the lines come to was taken for what they move: that is no reading.
  const missing = (column: number) => column < 0 || column === reading.balance;
  // One heading was read and not the other: half of the account.
  const half = chosen.length < own.length && own.includes(chosen[0]);
  if (half || chosen.some(missing)) {
    if (chosen.some((column) => !missing(column) && !own.includes(column)))
      return;
    const names = headerLabels(sheet, mapping.header);
    if (minus < 0)
      Object.assign(patch, {
        mode: 'signed',
        amount: plus,
        debit: -1,
        credit: -1,
      });
    else {
      const turned =
        namesField('credit', names[plus] ?? '') ||
        namesField('debit', names[minus] ?? '');
      Object.assign(patch, {
        mode: 'split',
        amount: -1,
        debit: turned ? minus : plus,
        credit: turned ? plus : minus,
      });
    }
    // Leave hours and loyalty points move their balance as an account does.
    if (
      !own.every((column) => {
        const title = plainArabic(names[column] ?? '');
        return moving.test(title) || dealing.test(title);
      }) &&
      !reading.counted.some((row) =>
        says(sheet.rows[row], (value) => dealing.test(plainArabic(value))),
      )
    )
      return;
    // A number column that no heading gave is known once the amounts are.
    if (mapping.reference < 0) {
      const number = numberedColumn(sheet, { ...mapping, ...patch }, [
        reading.balance,
      ]);
      if (number !== undefined) patch.reference = number;
    }
  } else if (
    chosen.length !== own.length ||
    chosen.some((column) => !own.includes(column))
  )
    return;
  if (formatInDoubt) patch.numberFormat = format;
  const doubtful = unexplained(
    sheet,
    reading,
    patch.reference ?? mapping.reference,
  );
  const passed = [...reading.still, ...reading.below];
  const known = passed.length ? proven() : undefined;
  const leave = passed
    .filter(
      (row) =>
        !(reading.ends.includes(row) && says(sheet.rows[row], settled)) &&
        !doubtful(row) &&
        !known?.has(row + 1) &&
        !mapping.excluded[String(row + 1)]?.trim(),
    )
    .map((row) => row + 1)
    .sort((a, b) => a - b);
  if (!leave.length && !Object.keys(patch).length) return;
  return { patch, leave, reading };
}
