import {
  applyAmountSide,
  amountMarks,
  splitAmountCell,
  splitAmountCurrency,
  splitAmountSide,
} from './amount-marks.ts';
import { balanceSides, runningColumns } from './balance-column.ts';
import {
  latinDigits,
  monthNumber,
  parseDate,
  parseMoney,
  repeatsHeaderRow,
} from './core.ts';
import { namesField } from './header-abbreviations.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel, plainArabic } from './header-labels.ts';
import {
  balanceCode,
  balanceKind,
  joinBalances,
  statedBalances,
} from './stated-balance.ts';
import { amountIssues } from './stored-number.ts';
import type { Mapping, SourceFile } from './types.ts';

// Accounting programs print lines among the movements that are not movements:
// the name of the account or the party above its lines, totals named after it,
// a balancing line, signatures. Each is set aside only on proof, never on the
// look of its words. A line that is not proven stays a reading error.
const digits = /\p{Nd}/u;
const closing =
  /^(?:closing balance|balance c\/f|balance carried forward|balance due|amount due|total due|الرصيد الختامي|رصيد ختامي|الرصيد المستحق|المبلغ المستحق|رصيد [أآا]خر المد[ةه])\s*[:：]?$/i;

/** Tally writes the side before the name: "To Opening Balance". */
const ledgerName = (value: string): string =>
  plainArabic(value).replace(/^(?:to|by) /i, '');

/** The words of a balance brought forward, alone or with the period they name:
 * «رصيد مرحّل من مارس», "Balance Before : 01-09-2031". */
const openingWords =
  /^\**(?:(?:opening|beginning|starting|initial|previous) bal(?:ance)?|balance (?:b\/f|brought forward|forward|before|carry ?forward)|brought forward|(?:ال)?رصيد (?:ال)?(?:افتتاحي|سابق|مرحل|منقول|مدور|ما قبله|(?:في )?(?:اول|بداي[ةه])(?: (?:المد[ةه]|الفتر[ةه]|السن[ةه]|العام|الشهر))?))(?=$|[\s:：*(.])/i;
export const saysOpening = (value: string): boolean =>
  openingWords.test(ledgerName(value));
export const saysClosing = (value: string): boolean =>
  closing.test(ledgerName(value));
/** What a program writes where the opening balance has no document. */
const openingNumber =
  /^(?:[-–—*.\s]*|0+|(?:op(?:e?n|b|ening)?|init(?:ial)?|ob|b\/?f|افتتاحي)(?:[-/ .#]?\d{1,8})?)$/i;
/** The same said by the document number alone. */
const openingCode =
  /^(?:op(?:e?n|b|ening)?|init(?:ial)?|ob|b\/?f|افتتاحي)(?:[-/ .#]?(\d{1,8}))?$/i;
/** With a number it may be one of a series of documents. */
export const openingSeries = (value = ''): boolean =>
  !!openingCode.exec(plainArabic(value))?.[1];
/** Whether a line says that it is the balance brought forward. */
export const opensLine = (cells: readonly string[], mapping: Mapping) =>
  cells.some(saysOpening) ||
  (openingCode.test(plainArabic(cells[mapping.reference] ?? '')) &&
    !openingSeries(cells[mapping.reference]));
/** Page after page, only its number changes. */
const page = (text: string): string =>
  text.replace(/(page|صفحة)\s*\p{Nd}+(?:\s*(?:of|من|\/)\s*\p{Nd}+)?/giu, '$1');
/** What a program prints between two pages of one account. A name is not among
 * them: it may begin another party's lines. */
const pageWords =
  /^(?:balance (?:as (?:on|of|at)|before|b\/f|c\/f|brought forward|carried forward)|(?:ال)?رصيد (?:ال)?(?:افتتاحي|سابق|مرحل|منقول|مدور|ختامي|في|حتي|حتى|كما في)|(?:amount|total) in words|المبلغ (?:كتابة|بالحروف)|فقط |(?:from|to|print|printed|statement) (?:date|on)|(?:من|الى|إلى) تاريخ|page |صفحة )|\band \p{Nd}{1,3}\/100\b|\bonly\.?$|لا غير\.?$/iu;
const rateName =
  /سعر|صرف|معدل|مبلغ|قيمة|ضريب|\b(?:rate|amount|amt|value|vat|tax|fc|usd|eur)\b/i;
/** The name of an age: "31-60", "+90 يوم", "Over 120 days". */
const ageBand =
  /^(?:(?:over|above|more than|(?:[اأ]كثر|[اأ]كبر) من|فوق|من)\s+|[<>+]\s*)?\d{1,3}(?:\s*(?:[-–]|to|[اإ]لى|حتى)\s*\d{1,3})?\s*\+?(?:\s*(?:days?|يوم(?:[اًا]*)?|[أا]يام))?$/i;
const saysAge = (value: string) => {
  const text = latinDigits(value).trim();
  return ageBand.test(text) && !/^\d+$/.test(text);
};
/** A remark that calls itself one is no party's name. */
const noteWords =
  /^(?:(?:(?:ال)?ملاحظ(?:[ةه]|ات)|تنبيه|تنويه|(?:ال)?مرفق(?:ات)?|notes?|remarks?|n\.?b\.?|attach(?:ed|ments?)|enclosed)(?=\s*(?:[:：-]|$))|مرفق طي[ةه]|يرجى |الرجاء |please )/i;
/** A branch of the same party. The balance says whether it is. */
const branchWords = /^(?:(?:ال)?فرع|branch)(?=$|[\s:：#-])/i;
/** Words that state an amount: with its fraction, its thousands apart, or
 * beside a currency. A day is not one. */
const statesSum = (value: string) =>
  /\d[.,\u066b]\d{2}(?!\d)|\d[,\u066c]\d{3}(?!\d)|\d\s*(?:ريال|ر\.?\s?س|sar\b|sr\b|usd\b|\$)|(?:sar|sr|usd|\$|ريال)\s*\d/iu.test(
    latinDigits(value).replace(/\d{1,4}([-/.])\d{1,2}\1\d{1,4}/g, ''),
  );
export const totalWords =
  /^(?:total|sub ?total|grand total|net (?:movement|change|activity)|sum|الإجمالي|الاجمالي|إجمالي|اجمالي|المجموع|مجموع|صافي (?:ال)?حرك(?:[ةه]|ات))(?=$|[\s:：-])/i;
/** Named after its place, and nothing else beside it: "Closing Totals". */
const placedTotal =
  /^(?:(?:closing|ending|final|overall|page(?: \d{1,4})?|period|mid[- ]?month|statement|account) )?(?:sub ?)?totals?$|^(?:ال)?مجاميع(?: (?:الكشف|الصفح[ةه]|الفتر[ةه]|الختامي[ةه]))?$/i;
const periodWord =
  /^(?:for|of|the|month|year|quarter|q[1-4]|(?:ل|ال)?شهر|(?:ال)?سن[ةه]|(?:ال)?عام|(?:19|20)\d\d|0?[1-9]|1[0-2])$/i;
/** A total named after its month or year alone: "Subtotal Jan 2026". The digits
 * in it are no document number. */
/** The period can stand first too: "Q1 Subtotal", "January 2026 Total". */
export const namesTotal = (value: string): boolean => {
  // The same said in two languages: "Closing Total / الإجمالي".
  const said = value.split(/\s+[/|]\s+/).filter((part) => part.trim());
  if (said.length > 1)
    return said.every((part) => namesTotal(part) || saysClosing(part));
  const text = normalizeHeaderLabel(value);
  const words = latinDigits(text).split(/[\s,/-]+/);
  const from = words.findIndex(
    (word) => !periodWord.test(word) && !(monthNumber(word) > 0),
  );
  return (
    totalWords.test(text) ||
    placedTotal.test(text) ||
    (from > 0 &&
      /^(?:(?:sub ?)?total|net (?:movement|change|activity))$/i.test(
        words.slice(from).join(' '),
      ))
  );
};
/** "North Branch Total": the name of a total, or of a party. Only its sums can
 * tell. */
const endsAsTotal = /\p{L}\s+(?:sub[- ]?)?totals?$/iu;
/** A word for a balance, or for a total, anywhere in the name. */
const balanceName =
  /(?:^|[\s/(-])(?:balance|(?:sub ?)?totals?|(?:ال)?رصيد|(?:ال)?[اإ]جمالي|(?:ال)?مجموع)(?=$|[\s/):-])/i;
const periodTotal = (value: string): boolean => {
  const text = latinDigits(normalizeHeaderLabel(value));
  const name = totalWords.exec(text)?.[0];
  return (
    !!name &&
    text
      .slice(name.length)
      .split(/[\s:：/-]+/)
      .filter(Boolean)
      .every((word) => periodWord.test(word) || monthNumber(word) > 0)
  );
};

/** The proof of a balance brought forward that is printed like a line. */
export const broughtForward =
  'رصيد افتتاحي مثبت حسابيًا: هو الرصيد المكتوب بجانبه، ومنه تبدأ أول حركة.';

/** Rows proven not to be movements, with the proof shown for each. Those that
 * the balances beside them show to be movements are added to `moving`: a name
 * alone, such as "Total", takes none of them away. */
export function provenNonMovements(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
  moving?: Set<number>,
): Map<number, string> {
  const proven = new Map<number, string>();
  const sheet = file.sheets[mapping.sheet];
  // A PDF line or an image row can be part of a neighbour; only a table whose
  // rows are the file's own rows can prove that a line stands alone.
  if (!sheet || file.pdf || file.visual || sheet.rowPages) return proven;
  const headers = headerLabels(sheet, mapping.header);
  const columns =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  if (mapping.date < 0 || columns.some((column) => column < 0)) return proven;
  const marks = amountMarks(sheet, mapping);
  if (marks.problem) return proven;
  const hidden = new Set(sheet.hiddenRows);
  const cell = (row: string[], column: number) =>
    column < 0 ? '' : (row[column] ?? '').trim();
  const side = (row: string[], column: number) =>
    splitAmountCell(cell(row, column));
  const read = (rn: number, column: number, text: string) => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`];
    return native
      ? parseMoney(String(native.value), 'dot', decimals)
      : parseMoney(
          splitAmountCurrency(text).text,
          mapping.numberFormat,
          decimals,
        );
  };
  /** Amounts by column (debit and credit, or the one signed amount). */
  const amounts = (row: string[], rn: number): bigint[] | undefined => {
    if (columns.every((column) => !side(row, column))) return;
    try {
      if (mapping.mode === 'signed')
        return [
          BigInt(
            applyAmountSide(sheet, mapping, marks, row, rn, (text) =>
              read(rn, mapping.amount, text),
            ),
          ),
        ];
      return columns.map((column) =>
        BigInt(side(row, column) ? read(rn, column, side(row, column)) : 0),
      );
    } catch {
      return;
    }
  };
  const dated = (row: string[]) => {
    try {
      parseDate(cell(row, mapping.date), mapping.dateFormat);
      return true;
    } catch {
      return false;
    }
  };
  type Line = {
    row: string[];
    rn: number;
    amounts?: bigint[];
    movement: boolean;
  };
  const lines: Line[] = sheet.rows.flatMap((row, i) => {
    if (i <= mapping.header || row.every((value) => !value.trim())) return [];
    const values = amounts(row, i + 1);
    return [
      { row, rn: i + 1, amounts: values, movement: !!values && dated(row) },
    ];
  });
  const add = (a: bigint[], b: bigint[]) => a.map((value, i) => value + b[i]);
  const zero = columns.map(() => 0n);
  const same = (a: bigint[], b: bigint[]) =>
    a.every((value, i) => value === b[i]);
  const size = (value: bigint) => (value < 0n ? -value : value);
  const net = (values: bigint[]) =>
    values.length > 1 ? values[0] - values[1] : values[0];
  const single = runningColumns(sheet, mapping, headers);
  const sides = single.length === 1 ? [] : balanceSides(headers);
  const balances = sides.length ? sides : single;
  /** Two balances that are not two sides of one: which of them runs is unknown. */
  const known = balances.length === 1 || sides.length > 0;
  /** Where the balance stands on a line: one of its two sides is blank. */
  const standing = (row: string[]): number => {
    if (!known) return -1;
    if (!sides.length) return balances[0];
    const filled = sides.filter((column) =>
      /[1-9]/.test(latinDigits(cell(row, column))),
    );
    return filled.length > 1 ? -1 : (filled[0] ?? sides[0]);
  };
  /** Whether a figure stands in the balance column; a sentence across merged
   * cells reaches it too. */
  const beside = ({ row }: Line) =>
    digits.test(cell(row, standing(row))) &&
    !/\p{L}{3}/u.test(splitAmountSide(cell(row, standing(row))).text);
  /** The one running balance beside a line, without its sign: a program may
   * print it as "677.82-", "(677.82)" or "677.82 Cr". It is only ever compared
   * with the amounts, and a wrong one agrees with none of them; so a formula
   * may give it, and the tail a sum leaves in Excel is dropped. */
  const balanceOf = (line: Line): bigint | undefined => {
    if (!beside(line)) return;
    const { row, rn } = line;
    const at = standing(row);
    const text = cell(row, at);
    const native = sheet.numericCells?.[`${rn}:${at + 1}`]?.value;
    if (typeof native === 'number') {
      const units = native * 10 ** decimals;
      const whole = Math.round(units);
      return Number.isSafeInteger(whole) && Math.abs(units - whole) < 1e-3
        ? size(BigInt(whole))
        : undefined;
    }
    try {
      return size(BigInt(read(rn, at, splitAmountSide(text).text)));
    } catch {
      return;
    }
  };
  // A title or a note printed across merged cells is one text, not a fault.
  const merge = /^(?:خلية مدمجة في |استخدم جدولًا دون دمج في )/;
  const whole = (rn: number) =>
    (sheet.rowIssues?.[rn] ?? []).every((issue) => merge.test(issue));
  const clean = ({ row, rn, amounts: figures }: Line) =>
    !hidden.has(rn) &&
    whole(rn) &&
    !row.slice(headers.length).some((value) => value.trim()) &&
    columns.every((column) =>
      amountIssues(sheet, rn, column).every(
        (issue) => !figures && merge.test(issue),
      ),
    );
  /** Whether the balance beside the second line is that of the first, moved by
   * the second line's own amount. */
  const sameSize = (text: string, { amounts: of }: Line): boolean => {
    try {
      const { text: figure } = splitAmountCurrency(text);
      return (
        !!of &&
        size(BigInt(parseMoney(figure, mapping.numberFormat, decimals))) ===
          size(net(of))
      );
    } catch {
      return false;
    }
  };
  const follows = (from: bigint, line: Line): boolean => {
    const to = balanceOf(line);
    const moved = line.amounts && net(line.amounts);
    return (
      to !== undefined &&
      moved !== undefined &&
      (size(from + moved) === to || size(from - moved) === to)
    );
  };
  /** The way a line moves the balance: 1 when its debit raises it, -1 when it
   * lowers it. Not known where the balance crosses zero. */
  const sense = (from: Line | undefined, line: Line | undefined) => {
    const start = from && balanceOf(from);
    const to = line && balanceOf(line);
    const moved = line?.amounts && net(line.amounts);
    if (start === undefined || to === undefined || !moved) return;
    return start + moved === to ? 1 : start - moved === to ? -1 : undefined;
  };
  // The balance brought forward often has a day, a number and an amount, like
  // an invoice. Its words prove nothing by themselves. It is set aside when it
  // leads the table, its amount is the balance beside it, no document number
  // belongs to it, and the next movement starts from it.
  let opened = zero;
  let ended = zero;
  const opens = (value: string) =>
    saysOpening(value) || balanceKind(value)?.kind === 'opening';
  const lead = lines.findIndex((line) => line.amounts || beside(line));
  const tail = lines.findLastIndex(
    (line) =>
      (line.amounts || beside(line)) &&
      (opensLine(line.row, mapping) || line.row.some(opens)),
  );
  // The accountant left it out: no balance goes on from it.
  const left = ({ rn }: Line) => !!mapping.excluded[String(rn)]?.trim();
  const moves = (line: Line) =>
    line.movement && !left(line) && line.amounts!.some((value) => value !== 0n);
  const endsNamed = ({ row }: Line) =>
    row.some((value) => endsAsTotal.test(value.trim()));
  const twoSided = ({ amounts: by }: Line) =>
    !!by && by.length > 1 && !by.includes(0n);
  // Without a number of its own: by its name, or by the figures on both of its
  // sides, that no document has.
  const noDocument = (line: Line) =>
    openingNumber.test(cell(line.row, mapping.reference)) && twoSided(line);
  const mayBeTotal = (line: Line) =>
    noDocument(line) ||
    (openingNumber.test(cell(line.row, mapping.reference)) &&
      (line.row.some(namesTotal) || endsNamed(line)));
  // A statement printed from the newest line to the oldest ends with it. That
  // order is itself proven: each balance starts from the one printed below it.
  // Totals can stand under it.
  const newer = lines
    .slice(tail + 1)
    .some((line) => moves(line) && !mayBeTotal(line))
    ? []
    : lines.slice(0, Math.max(tail, 0)).filter(moves);
  // Some programs print it above them all the same.
  const under = lines.slice(lead + 1).filter(moves);
  // Where the balances go on past a line that calls itself a total, it moved
  // nothing.
  const downward = (from: readonly Line[]) =>
    [from, from.filter((line) => !mayBeTotal(line))].some(
      (some) =>
        some.length > 1 &&
        some.slice(1).every((line, i) => {
          const balance = balanceOf(line);
          return balance !== undefined && follows(balance, some[i]);
        }),
    );
  const dayOf = ({ row }: Line): string | undefined => {
    try {
      return parseDate(cell(row, mapping.date), mapping.dateFormat);
    } catch {
      return;
    }
  };
  // The newest line first, as most of the steps between the days say: with
  // amounts that are all alike the balances fit both ways. A total carries a
  // later day than the lines around it, and one of another name is one step.
  const days = lines.flatMap((line) =>
    mayBeTotal(line) ? [] : (dayOf(line) ?? []),
  );
  const turned =
    days.reduce(
      (sum, day, i) => sum + +(day > days[i - 1]) - +(day < days[i - 1]),
      0,
    ) < 0;
  // A line that the balance before it in time leads to its own, by its own
  // amounts, is a movement: no name and no equal sum makes a total of it.
  const changes = (turned ? lines.toReversed() : lines)
    .flatMap((line) => {
      const balance = left(line) ? undefined : balanceOf(line);
      return balance === undefined ? [] : [{ line, balance }];
    })
    .filter(({ balance }, i, all) => balance !== all[i - 1]?.balance);
  const moved = new Set<Line>();
  changes.forEach(({ line, balance }, i) => {
    if (!follows(i ? changes[i - 1].balance : 0n, line)) return;
    const next = changes[i + 1];
    const goesOn = !!next && follows(balance, next.line);
    // The last one may sum up accounts of which one is settled, and one before
    // all the others in time is a movement only when they go on from it.
    if (!i && !goesOn) return;
    moved.add(line);
    if (goesOn && line.row.some((value) => namesTotal(value)))
      moving?.add(line.rn);
  });
  // A dated total stands among the movements until its sums are proven. An end
  // of the statement that is proven only without it waits for that proof.
  const sumsUp = (line: Line) =>
    line.movement &&
    !proven.has(line.rn) &&
    mayBeTotal(line) &&
    !moved.has(line);
  const pastTotals: { line: Line; moves: boolean }[] = [];
  /** Whether the first balance printed from that line on is the one brought
   * forward, moved by all the lines up to it: some print one for each day. */
  const leadsTo = (from: bigint, next: Line): boolean => {
    const rest = lines.slice(lines.indexOf(next)).filter(moves);
    const until = rest.findIndex((line) => balanceOf(line) !== undefined);
    if (until < 0 || !rest.slice(0, until + 1).every(clean)) return false;
    const to = balanceOf(rest[until])!;
    const moved = rest
      .slice(0, until + 1)
      .reduce((sum, line) => sum + net(line.amounts!), 0n);
    return size(from + moved) === to || size(from - moved) === to;
  };
  const openings: [Line | undefined, Line | undefined][] = [
    [lines[lead], under[0]],
    [downward(newer) ? lines[tail] : undefined, newer.at(-1)],
    [downward(under) ? lines[lead] : undefined, under.at(-1)],
  ];
  for (const [start, next] of openings) {
    if (!start || proven.size || !clean(start)) continue;
    const brought = balanceOf(start);
    const words = start.row.findIndex(
      (value, column) =>
        !columns.includes(column) && !balances.includes(column) && opens(value),
    );
    const named =
      words < 0 && opensLine(start.row, mapping) ? mapping.reference : words;
    // Without a figure of its own, a remark beside it changes nothing.
    const still = !start.amounts || net(start.amounts) === 0n;
    const plain = start.row.every((value, column) => {
      const text = plainArabic(value);
      return (
        column === named ||
        column === mapping.date ||
        columns.includes(column) ||
        balances.includes(column) ||
        !digits.test(text) ||
        saysOpening(text) ||
        openingNumber.test(text) ||
        // Its amount again, in the currency of the document.
        (column !== mapping.reference && sameSize(text, start)) ||
        // The account or the party, printed on every line alike.
        (column !== mapping.reference &&
          !!next &&
          under.length > 1 &&
          under.every((line) => cell(line.row, column) === value.trim())) ||
        (column !== mapping.reference &&
          ((still &&
            (/\p{L}/u.test(text) ||
              // The rate, or the balance in another currency.
              (/^\d[\d,]*(?:\.\d+)?$/.test(text) &&
                rateName.test(plainArabic(headers[column] ?? ''))))) ||
            /^(?:\d{1,3}|0+[.,]0+)$/.test(text) ||
            /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(text)))
      );
    });
    const number = plainArabic(cell(start.row, mapping.reference));
    const day = plainArabic(cell(start.row, mapping.date));
    if (
      named >= 0 &&
      plain &&
      brought !== undefined &&
      (openingNumber.test(number) || saysOpening(number)) &&
      // A dash or a code of the program's under the day is no day.
      (openingNumber.test(day) || named === mapping.date || dated(start.row)) &&
      (still || size(net(start.amounts!)) === brought) &&
      next &&
      leadsTo(brought, next)
    ) {
      start.movement = false;
      if (start.amounts) opened = start.amounts;
      proven.set(start.rn, broughtForward);
    }
  }
  /** Whether the first and the last of the balances printed beside the lines,
   * where there are any, go on from this one: down the lines or up them. One
   * misprinted between the two is told apart. */
  const agreesWithBalances = (from: bigint, all: readonly Line[]): boolean =>
    [all, all.toReversed()].some((order) =>
      [from, -from].some((start) => {
        let balance = start;
        const agrees = order.flatMap((line) => {
          balance += net(line.amounts!);
          const printed = balanceOf(line);
          return printed === undefined ? [] : [printed === size(balance)];
        });
        return !agrees.length || (agrees[0] && agrees.at(-1)!);
      }),
    );
  // The closing balance often stands on a line of its own with a day, a code and
  // the totals of the two sides. It moved nothing when the balance beside it is
  // the one the nearest movement left, and its amounts are none, those totals or
  // that balance again. Anything else in them is left to the accountant.
  const statesClosing = ({ row, amounts }: Line): boolean => {
    const number = plainArabic(cell(row, mapping.reference));
    const words = row.filter(
      (value, column) =>
        column !== mapping.date &&
        column !== mapping.reference &&
        /\p{L}{2}/u.test(value),
    );
    const named = words.some(
      (value) => saysClosing(value) || balanceKind(value)?.kind === 'closing',
    );
    // A code can also be that of a cash book: words beside it have to agree.
    // With a figure on both sides it is no document, whatever its number.
    return named
      ? balanceCode('closing', number) ||
          openingNumber.test(number) ||
          (!!amounts && amounts.length > 1 && !amounts.includes(0n))
      : !words.length && balanceCode('closing', number);
  };
  lines.forEach((line, at) => {
    if (proven.has(line.rn) || !clean(line) || !statesClosing(line)) return;
    const stays = balanceOf(line);
    if (stays === undefined) return;
    const provenBy = (counts: (each: Line) => boolean): boolean => {
      const ofLines = (from: readonly Line[]) =>
        from.filter(
          (each) => each.movement && !proven.has(each.rn) && counts(each),
        );
      // The newest line stands first in some statements, the closing over it.
      const prior = ofLines(lines.slice(0, at));
      const moved = prior.length ? prior : ofLines(lines.slice(at + 1));
      const nearest = prior.at(-1) ?? moved[0];
      if (!nearest || balanceOf(nearest) !== stays) return false;
      const own = line.amounts ?? zero;
      // Whether the program added up a line that it does not count is its own
      // way.
      const sums = [moved, moved.filter((each) => !left(each))].map((all) =>
        all.reduce((sum, each) => add(sum, each.amounts!), zero),
      );
      const oneFigure = own.length === 1 || own.includes(0n);
      return (
        same(own, zero) ||
        sums.some((totals) => same(own, totals)) ||
        (oneFigure &&
          [...sums.map((totals) => size(net(totals))), stays].includes(
            size(net(own)),
          ))
      );
    };
    const all = provenBy(() => true);
    if (!all && !provenBy((each) => !sumsUp(each))) return;
    if (!all) pastTotals.push({ line, moves: line.movement });
    line.movement = false;
    if (line.amounts) ended = line.amounts;
    proven.set(
      line.rn,
      'رصيد ختامي: الرصيد المكتوب بجانبه هو نفسه بعد أقرب حركة، فمبالغ السطر مجاميع وليست حركة.',
    );
  });
  // Two balances the statement names, in whatever words, around its lines or
  // like two of them. Both are proven when the lines lead from the one to the
  // other: then neither is a movement. More than two may be of two accounts.
  const named = sheet.rows.flatMap((row, i) =>
    i !== mapping.header && row.some((value) => value.trim())
      ? statedBalances(sheet, mapping, i + 1, decimals)
      : [],
  );
  const brought = lines.find(({ rn }) => proven.get(rn) === broughtForward);
  const [stated, ...starts] = named.filter(({ kind }) => kind === 'opening');
  // The one already proven by the balances beside the lines comes first.
  const start =
    stated ??
    (brought && {
      row: brought.rn,
      value: Number(balanceOf(brought)),
      own: false,
    });
  const [finish, ...finishes] = named.filter(({ kind }) => kind === 'closing');
  const ofNamed = (rn?: number) => lines.find((line) => line.rn === rn);
  const inside = lines.filter(
    (line) =>
      line.movement &&
      line.rn !== start?.row &&
      line.rn !== finish?.row &&
      !left(line),
  );
  const joinsEnds = (between: readonly Line[], past: boolean): boolean => {
    const outside = (rn: number) =>
      rn < between[0].rn || rn > between.at(-1)!.rn;
    if (
      !start ||
      !finish ||
      starts.length ||
      finishes.length ||
      between.length < 2
    )
      return false;
    const moved = net(
      between.reduce((sum, { amounts: by }) => add(sum, by!), zero),
    );
    const ends = [ofNamed(start.row), ofNamed(finish.row)];
    const joined =
      outside(start.row) &&
      outside(finish.row) &&
      (!brought || brought.rn === start.row) &&
      agreesWithBalances(BigInt(start.value), between) &&
      // Each in a currency of its own, they are not of one account.
      (!stated?.currencies.length ||
        !finish.currencies.length ||
        stated.currencies.some((one) => finish.currencies.includes(one))) &&
      Number.isSafeInteger(Number(moved)) &&
      ends.every((line) => !line || clean(line)) &&
      !!joinBalances(start, finish, Number(moved));
    if (joined)
      ends.forEach((line, i) => {
        if (!line || proven.has(line.rn)) return;
        if (past) pastTotals.push({ line, moves: line.movement });
        line.movement = false;
        if (line.amounts && [start, finish][i].own)
          if (i) ended = line.amounts;
          else opened = line.amounts;
        proven.set(
          line.rn,
          'رصيد مثبت حسابيًا: الحركات توصل من الرصيد الافتتاحي المكتوب إلى الرصيد الختامي المكتوب.',
        );
      });
    return joined;
  };
  if (!joinsEnds(inside, false))
    joinsEnds(
      inside.filter((line) => !sumsUp(line)),
      true,
    );
  // Tally prints the opening and the closing balance as lines of the ledger, on
  // the sides that make its two columns equal. Each is proven by the other.
  const ledger = lines.filter(({ movement }) => movement);
  const ends = [ledger[0], ledger.at(-1)!];
  if (
    !proven.size &&
    ledger.length > 3 &&
    ends.every(
      (line) =>
        clean(line) &&
        net(line.amounts!) !== 0n &&
        openingNumber.test(cell(line.row, mapping.reference)),
    ) &&
    ends[0].row.some(saysOpening) &&
    ends[1].row.some(saysClosing) &&
    ledger.reduce((sum, line) => sum + net(line.amounts!), 0n) === 0n
  ) {
    opened = ends[0].amounts!;
    ended = ends[1].amounts!;
    for (const line of ends) {
      line.movement = false;
      proven.set(
        line.rn,
        'رصيد مثبت حسابيًا: الافتتاحي والختامي مكتوبان كسطرين، وبهما يتساوى مجموع المدين ومجموع الدائن.',
      );
    }
  }
  // Some programs print the items of an invoice under it, each with its own
  // amount. They are proven to be parts of it when they add up to it and the
  // running balance, blank beside them, goes on as if they were not there, and
  // the same way as in the step beside: two invoices that add up to the one
  // before them can hide behind a payment of half their sum.
  lines.forEach((parent, at) => {
    if (!parent.movement || !clean(parent) || !parent.amounts) return;
    const number = cell(parent.row, mapping.reference);
    const day = cell(parent.row, mapping.date);
    const itemOf = (line: Line) =>
      line.amounts &&
      clean(line) &&
      known &&
      balances.every((column) => !cell(line.row, column)) &&
      ['', number].includes(cell(line.row, mapping.reference)) &&
      ['', day].includes(cell(line.row, mapping.date));
    // Copying the lines that follow each one would grow with their square.
    let end = at + 1;
    while (end < lines.length && itemOf(lines[end])) end++;
    const items = lines.slice(at + 1, end);
    if (!items.length || net(parent.amounts) === 0n) return;
    const sum = items.reduce((so, item) => add(so, item.amounts!), zero);
    const prior = lines
      .slice(0, at)
      .findLast((line) => balanceOf(line) !== undefined);
    const after = lines.slice(end).filter(({ movement }) => movement);
    const step = sense(prior, parent) ?? sense(after[0], after[1]);
    if (
      same(sum, parent.amounts) &&
      step !== undefined &&
      (!after.length || sense(parent, after[0]) === step)
    )
      for (const item of items) {
        item.movement = false;
        proven.set(
          item.rn,
          `تفصيل للمستند في الصف ${parent.rn}: مجموع سطور التفصيل يساوي مبلغه، والرصيد الجاري لا يتحرك معها.`,
        );
      }
  });
  /** A line that carries no day, no document and no figure: words alone, once
   * or across merged cells. "Balance As On 31-10-2026", the amount in words,
   * the page heading printed again. The balance beside it is told apart. */
  const wordsOnly = ({ row, rn }: Line, zeros = false): boolean => {
    if (
      hidden.has(rn) ||
      !whole(rn) ||
      row.slice(headers.length).some((value) => value.trim())
    )
      return false;
    const text = (column: number) => latinDigits(cell(row, column));
    const spread = (column: number) =>
      row.some(
        (value, other) =>
          other !== column && value.trim() === cell(row, column),
      ) && /\p{L}{3}/u.test(text(column));
    const says = (column: number) =>
      !digits.test(text(column)) ||
      spread(column) ||
      /^[\p{L} ./]*:/u.test(text(column));
    const nothing = (column: number) =>
      zeros && columns.includes(column) && /^[0.,]+$/.test(text(column));
    if (
      columns.some(
        (column) =>
          digits.test(text(column)) && !nothing(column) && !spread(column),
      )
    )
      return false;
    if (mapping.reference >= 0 && !says(mapping.reference)) return false;
    return row.every((value, column) => {
      if (
        !value.trim() ||
        balances.includes(column) ||
        !digits.test(value) ||
        nothing(column)
      )
        return true;
      if (column === mapping.date)
        try {
          parseDate(value, mapping.dateFormat);
          return false;
        } catch {
          // words that hold a date are not a day
        }
      // A sum written in the words may be one the accountant needs to see.
      return (/\p{L}{2}/u.test(value) || says(column)) && !statesSum(value);
    });
  };
  // "April Balance": a day, no amount, and the balance that the line before it
  // in time left.
  lines.forEach((line, at) => {
    const { row, rn } = line;
    if (
      proven.has(rn) ||
      line.amounts ||
      !dayOf(line) ||
      !row.some((value) => balanceName.test(plainArabic(value))) ||
      !wordsOnly({ ...line, row: row.with(mapping.date, '') })
    )
      return;
    const stays = balanceOf(line);
    const before = (
      turned ? lines.slice(at + 1) : lines.slice(0, at).reverse()
    ).find((each) => each.movement && !left(each));
    if (stays !== undefined && before && balanceOf(before) === stays)
      proven.set(
        rn,
        'سطر رصيد بلا مبلغ: الرصيد المكتوب بجانبه هو نفسه بعد الحركة التي قبله.',
      );
  });
  // A total can carry a day too. The balance beside it does not move.
  const totals = new Set<number>();
  const totalsIn = (order: readonly Line[]) => {
    // Added up with the lines that the accountant left out, and without them;
    // from the first line on, and since the last total. A second total under
    // the first one, of the page under that of the branch, sums the same lines.
    const sums = [false, true].flatMap((bare) =>
      [false, true].map((part) => ({ bare, part, sum: zero, count: 0 })),
    );
    let prior: Line | undefined;
    let top: Line | undefined;
    let ended = false;
    const isTotal = (line: Line): boolean => {
      const number = cell(line.row, mapping.reference);
      const numberless = openingNumber.test(number);
      const undated =
        !!line.amounts &&
        !cell(line.row, mapping.date) &&
        (numberless ||
          (totalWords.test(normalizeHeaderLabel(number)) &&
            (!digits.test(number) || periodTotal(number))));
      if (
        (!line.movement && !undated) ||
        !prior ||
        !clean(line) ||
        moved.has(line)
      )
        return false;
      const known = line.row.some(
        (value, column) => column !== mapping.date && namesTotal(value),
      );
      const stays = balanceOf(line);
      // Whatever its words: no document has the sums of the lines before it on
      // both of its sides and leaves the balance where it was.
      const named = known || endsNamed(line);
      if (
        (!known && !mayBeTotal(line)) ||
        (!named && stays === undefined) ||
        net(line.amounts!) === 0n
      )
        return false;
      const summed = sums.some(
        ({ sum, count }) =>
          count > 1 &&
          (same(line.amounts!, sum) ||
            same(line.amounts!, add(sum, opened)) ||
            // What the lines came to, on the side they came to: on the other
            // one a party called Total can have paid them.
            (line.amounts!.includes(0n) && net(line.amounts!) === net(sum))),
      );
      if (stays !== undefined) {
        // With a document number of its own, a balance that stands still is not
        // enough: the accountant may have left it uncounted. And the line above
        // it may be the later one: then it is that one that did not move, and
        // only the sums can tell.
        if (stays === balanceOf(prior))
          return (
            (known && numberless && turned === (order !== lines)) || summed
          );
        // Under the newest line first, a total stands beside the balance that
        // the top line left. The oldest movement can do so too: then the line
        // above goes on from it.
        return (
          turned &&
          order === lines &&
          stays === balanceOf(top!) &&
          !follows(stays, prior) &&
          summed
        );
      }
      // Without a balance beside it, it must be the sum of several lines before
      // it, on each side. Named after a branch, it must have both sides.
      return numberless && summed && (known || twoSided(line));
    };
    for (const line of order) {
      if (!proven.has(line.rn) && isTotal(line)) {
        line.movement = false;
        totals.add(line.rn);
        proven.set(
          line.rn,
          balanceOf(line) === undefined
            ? 'مجموع مثبت حسابيًا: يساوي مجموع الحركات المقروءة.'
            : 'مجموع مثبت حسابيًا: له مبلغ ولا يتحرك معه الرصيد الجاري.',
        );
      }
      if (totals.has(line.rn)) ended = true;
      // With both sides filled it is read as no movement, proven or not.
      if (!line.movement || noDocument(line)) continue;
      for (const tally of sums) {
        if (ended && tally.part) {
          tally.sum = zero;
          tally.count = 0;
        }
        if (tally.bare && left(line)) continue;
        tally.sum = add(tally.sum, line.amounts!);
        tally.count++;
      }
      ended = false;
      if (left(line)) continue;
      prior = line;
      top ??= line;
    }
  };
  totalsIn(lines);
  // The newest line first: a total can stand above the lines that it sums. The
  // balances must say that order too, each one starting from the one below it.
  const counting = lines.filter(
    (line) => line.movement && !left(line) && !mayBeTotal(line),
  );
  if (turned && downward(counting)) totalsIn(lines.toReversed());
  // Its sums say nothing, so it is still counted, and the ends do not hold.
  if (lines.some(sumsUp))
    for (const { line, moves: before } of pastTotals) {
      line.movement = before;
      proven.delete(line.rn);
      if (line.amounts === opened) opened = zero;
      if (line.amounts === ended) ended = zero;
    }
  // Many programs date the closing balance like a movement. It is one line
  // more than the movements only when it is the last, says nothing else, and
  // equals the net of all the lines before it.
  const final = lines.findLastIndex((line) => line.movement);
  const end = lines[final];
  if (end && !hidden.has(end.rn) && !sheet.rowIssues?.[end.rn]?.length) {
    const before = lines.slice(0, final).filter((line) => line.movement);
    const words = end.row.filter(
      (value, column) => /\p{L}/u.test(value) && column !== mapping.date,
    );
    if (
      before.length > 1 &&
      words.length === 1 &&
      closing.test(normalizeHeaderLabel(words[0])) &&
      !cell(end.row, mapping.reference) &&
      size(net(end.amounts!)) ===
        size(net(before.reduce((sum, line) => add(sum, line.amounts!), zero)))
    ) {
      end.movement = false;
      // Its amounts are proven. Another balance beside them is not.
      const beside = balanceOf(end);
      proven.set(
        end.rn,
        [
          undefined,
          balanceOf(before.at(-1)!),
          size(net(end.amounts!)),
        ].includes(beside)
          ? 'رصيد ختامي مثبت حسابيًا: يساوي صافي الحركات المقروءة.'
          : 'مجموع مثبت حسابيًا: يساوي مجموع الحركات المقروءة.',
      );
    }
  }
  const first = lines.findIndex((line) => line.movement);
  if (first < 0) return proven;
  const last = lines.findLastIndex((line) => line.movement);
  // Added up with the lines that the accountant left out, and without them: a
  // program may sum up a line that its balance does not count.
  const tallies = (lines.some(left) ? [false, true] : [false]).map((bare) => {
    const counts = (line: Line) => line.movement && !(bare && left(line));
    const some = lines.filter(counts);
    return {
      counts,
      movements: some.length,
      all: some.reduce((sum, line) => add(sum, line.amounts!), zero),
      before: zero,
      count: 0,
      // Since the last total: a report can total each branch by itself.
      part: zero,
      parts: 0,
    };
  });
  const { all } = tallies.at(-1)!;
  // A second heading can begin another party's lines. Then none is set aside.
  const heading = (line: Line) => {
    const filled = line.row.flatMap((value, column) =>
      value.trim() ? [column] : [],
    );
    return (
      filled.length === 1 &&
      filled[0] !== mapping.reference &&
      !columns.includes(filled[0]) &&
      (filled[0] !== mapping.date || !digits.test(page(line.row[filled[0]]))) &&
      /\p{L}/u.test(line.row[filled[0]])
    );
  };
  const once = (row: string[]) =>
    [
      ...new Set(
        row.map((value) => value.trim().replace(/\s+/g, ' ')).filter(Boolean),
      ),
    ].join(' ');
  const above = sheet.rows.slice(0, mapping.header);
  const preamble = new Set(
    above.flatMap((row) =>
      row.filter((value) => value.trim()).length === 1 ? [once(row)] : [],
    ),
  );
  // Lines of the first page: the title rows, and those before any movement.
  const firstPage = new Set(
    [...above, ...lines.slice(0, first).map(({ row }) => row)].map(once),
  );
  const names = new Set(
    headers.map((name) => normalizeHeaderLabel(name)).filter(Boolean),
  );
  /** The heading of the table again, in other words for the same columns. */
  const headingAgain = ({ row }: Line) =>
    !digits.test(row.join(' ')) &&
    namesField('date', cell(row, mapping.date)) &&
    columns.every(
      (column, i) =>
        namesField(
          columns.length < 2 ? 'amount' : i ? 'credit' : 'debit',
          cell(row, column),
        ) ||
        (!!cell(row, column) &&
          normalizeHeaderLabel(cell(row, column)) ===
            normalizeHeaderLabel(headers[column])),
    );
  /** Nothing begins at a line where the balance goes on, to the halala, from
   * the movement before it to the one after it. */
  const goesOn = (line: Line, at: number): boolean => {
    const from = lines.slice(0, at).findLast(({ movement }) => movement);
    const next = lines.slice(at + 1).find(({ movement }) => movement);
    const balance = from && balanceOf(from);
    return !!balance && !!next && follows(balance, next);
  };
  /** A branch of the same party. Any other name may be another party's, even
   * where one balance runs over both. */
  const within = (line: Line, at: number) =>
    heading(line) &&
    branchWords.test(plainArabic(once(line.row))) &&
    goesOn(line, at);
  const ofThePage = (line: Line) =>
    !/\p{L}/u.test(once(line.row)) ||
    headingAgain(line) ||
    firstPage.has(once(line.row)) ||
    pageWords.test(plainArabic(once(line.row)).replace(/^[-–—*=\s]+/, '')) ||
    // A balance in the middle, whatever it is called, that is still the same.
    (beside(line) &&
      line.row.some((value) => /\bbal(?:ance)?\b|رصيد/i.test(value))) ||
    line.row.every(
      (value) => !value.trim() || names.has(normalizeHeaderLabel(value)),
    );
  const pages = new Set([...preamble].map(page));
  const reprinted = (line: Line, at: number) =>
    pages.has(page(once(line.row))) &&
    lines
      .slice(at + 1, at + 8)
      .some(({ row }) => repeatsHeaderRow(row, headers));
  const headings = lines.filter(
    (line, at) =>
      at < last && heading(line) && !reprinted(line, at) && !within(line, at),
  );

  // One heading may name the party. A second one, before or among the
  // movements, may begin another party's.
  const notes = [
    ...lines
      .slice(0, first)
      .filter(
        (line) => !proven.has(line.rn) && wordsOnly(line) && !beside(line),
      ),
    ...headings.filter((line) => line.rn > lines[first].rn),
  ];
  const movements = lines.filter((line) => line.movement).length;
  /** The one amount column added up as printed, whatever way each line goes. */
  const gross = lines.reduce(
    (sum, line) => sum + (line.movement ? size(line.amounts![0]) : 0n),
    0n,
  );
  // Under the table many programs part what is owed by its age, in one line or
  // under a line of ages. The figures prove it: they add up to the last balance.
  const aged = 'أعمار المستحق مثبتة حسابيًا: مجموعها يساوي آخر رصيد.';
  const owed = balanceOf(lines[last]) ?? size(net(add(all, opened)));
  lines.forEach((line, at) => {
    if (at <= last || proven.has(line.rn)) return;
    const ages = ({ row }: Line) => row.filter(saysAge).length;
    // One text for them all: "0-30 days: 500.00 | over 30 days: 0.00".
    const text = latinDigits(once(line.row));
    const inText = [...text.matchAll(/\d[\d,]*\.\d{2}(?!\d)/g)].map(
      ([value]) => BigInt(value.replace(/\D/g, '')) * 10n ** BigInt(decimals),
    );
    if (
      owed &&
      new Set(line.row.filter((value) => value.trim())).size === 1 &&
      !hidden.has(line.rn) &&
      whole(line.rn) &&
      inText.length > 1 &&
      (text.match(/\d{1,3}\s*\+?\s*(?:days?|يوم)/gi) ?? []).length > 1 &&
      inText.reduce((so, value) => so + value, 0n) === owed * 100n
    ) {
      proven.set(line.rn, aged);
      return;
    }
    const rest = lines.slice(at);
    const single = rest.findIndex((each) => ages(each) !== 1);
    const list = single < 0 ? rest : rest.slice(0, single);
    const next = lines[at + 1];
    if (ages(line) < 2 && list.length < 2) return;
    const stated = ({ row, rn }: Line): bigint[] =>
      row.flatMap((value, column) => {
        if (!digits.test(value) || saysAge(value)) return [];
        try {
          return [BigInt(read(rn, column, value.trim()))];
        } catch {
          return [];
        }
      });
    const own = list.length > 1 ? list.flatMap(stated) : stated(line);
    const used =
      list.length > 1 ? list : own.length || !next ? [line] : [line, next];
    const parts = own.length || !next ? own : stated(next);
    const sum = parts.reduce((so, value) => so + value, 0n);
    if (
      owed &&
      parts.length > 1 &&
      used.every(({ rn }) => !hidden.has(rn) && whole(rn)) &&
      (sum === owed || (sum === 2n * owed && parts.includes(owed)))
    )
      // Their own heading stands above them: "Ages | Period | Amount".
      for (const each of [
        ...lines
          .slice(last + 1, at)
          .slice(-1)
          .filter(({ row, rn }) => !digits.test(row.join(' ')) && whole(rn)),
        ...used,
      ])
        proven.set(each.rn, aged);
  });
  const summedUp = () => {
    for (const tally of tallies) {
      tally.part = zero;
      tally.parts = 0;
    }
  };
  lines.forEach((line, at) => {
    if (line.movement) {
      for (const tally of tallies)
        if (tally.counts(line)) {
          tally.before = add(tally.before, line.amounts!);
          tally.part = add(tally.part, line.amounts!);
          tally.count++;
          tally.parts++;
        }
      return;
    }
    const { row, rn } = line;
    if (totals.has(rn)) summedUp();
    if (proven.has(rn)) return;
    if (
      hidden.has(rn) ||
      row.slice(headers.length).some((value) => value.trim()) ||
      !whole(rn)
    )
      return;
    if (
      noteWords.test(plainArabic(once(row))) &&
      wordsOnly(line) &&
      !beside(line)
    ) {
      proven.set(rn, `ملاحظة بلا تاريخ ولا مرجع ولا مبلغ: «${once(row)}».`);
      return;
    }
    // Nothing was lost at a line without a figure when the balance beside the
    // movement after it follows, to the halala, from the one before it.
    if (
      at < last &&
      (ofThePage(line) || within(line, at)) &&
      // Beside the balance itself, amounts of zero say that nothing moved.
      wordsOnly(line, beside(line))
    ) {
      const prior = lines.slice(0, at).findLast(({ movement }) => movement);
      const next = lines.slice(at + 1).find(({ movement }) => movement)!;
      const from = prior && balanceOf(prior);
      if (
        from !== undefined &&
        follows(from, next) &&
        (!beside(line) || balanceOf(line) === from)
      ) {
        proven.set(
          rn,
          'سطر بلا تاريخ ولا مبلغ، والرصيد الجاري متصل حسابيًا قبله وبعده.',
        );
        return;
      }
    }
    if (
      at < first &&
      !proven.has(rn) &&
      wordsOnly(line) &&
      !beside(line) &&
      notes.length === 1
    ) {
      proven.set(
        rn,
        `عنوان وحيد قبل أول حركة، بلا تاريخ ولا مرجع ولا مبلغ: «${once(line.row)}». تأكد أنه يخص هذا المورد.`,
      );
      return;
    }
    // After the last movement nothing vouches for a word where a document
    // number belongs.
    const named = cell(row, mapping.reference);
    if (
      at > last &&
      wordsOnly(line) &&
      !beside(line) &&
      (!named ||
        row.some(
          (value, column) =>
            column !== mapping.reference && value.trim() === named,
        ))
    ) {
      proven.set(rn, 'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.');
      return;
    }
    if (sheet.rowIssues?.[rn]?.length) return;
    if (heading(line)) {
      // One that states a sum may say what the lines leave out.
      if (statesSum(once(line.row))) return;
      if (reprinted(line, at))
        proven.set(
          rn,
          'سطر من ترويسة الصفحة تكرر حرفيًا قبل صف العناوين المكرر.',
        );
      else if (at < first && headings.length === 1)
        proven.set(
          rn,
          `عنوان وحيد قبل أول حركة، بلا تاريخ ولا مرجع ولا مبلغ: «${once(line.row)}». تأكد أنه يخص هذا المورد.`,
        );
      else if (at > last)
        proven.set(rn, 'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.');
      return;
    }
    // The name of a total may stand where a document number belongs.
    if (
      digits.test(cell(row, mapping.date)) ||
      (named &&
        (digits.test(named)
          ? !periodTotal(named)
          : !totalWords.test(normalizeHeaderLabel(named)) &&
            // "Approved by: M. Aziz" under the lines is no document number.
            !(at > last && /^[\p{L} ./]+[:：]/u.test(named))))
    )
      return;
    if (at > last && !digits.test(row.join(' '))) {
      proven.set(rn, 'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.');
      return;
    }
    if (moved.has(line)) return;
    const labels = row
      .map((value) => value.trim())
      .filter(
        (value, column) => /\p{L}/u.test(value) && !columns.includes(column),
      );
    // An undated movement could equal one earlier amount by chance, so an
    // unnamed line must equal several of them.
    const several = (n: number) =>
      n > 1 || (n === 1 && labels.some((label) => totalWords.test(label)));
    if (
      line.amounts &&
      tallies.some(
        ({ before, count, part, parts, all, movements }) =>
          (several(count) &&
            (same(line.amounts!, before) ||
              same(line.amounts!, add(before, opened)))) ||
          (several(parts) && same(line.amounts!, part)) ||
          (several(movements) &&
            (same(line.amounts!, all) ||
              same(line.amounts!, add(all, opened)) ||
              same(line.amounts!, add(add(all, opened), ended)))),
      )
    ) {
      proven.set(rn, 'مجموع مثبت حسابيًا: يساوي مجموع الحركات المقروءة.');
      summedUp();
      return;
    }
    // The accountant subtracted the payments; the file added every figure up.
    if (
      marks.ways &&
      several(movements) &&
      labels.some((label) => totalWords.test(label)) &&
      line.amounts?.[0] === gross
    ) {
      proven.set(
        rn,
        'مجموع مثبت حسابيًا: يساوي مجموع المبالغ كما كُتبت، قبل طرح السداد.',
      );
      return;
    }
    if (at < last) return;
    // The last balance printed once more, under any words.
    if (
      !line.amounts &&
      labels.length &&
      balanceOf(line) !== undefined &&
      balanceOf(line) === balanceOf(lines[last]) &&
      row.every(
        (value, column) =>
          balances.includes(column) ||
          !digits.test(value) ||
          /\p{L}/u.test(value),
      )
    ) {
      proven.set(
        rn,
        'رصيد ختامي مثبت حسابيًا: يساوي الرصيد الجاري بعد آخر حركة.',
      );
      return;
    }
    const larger = columns.length > 1 && all[0] < all[1] ? all[1] : all[0];
    const figures = row.flatMap((value, column) =>
      digits.test(value) ? [{ value: value.trim(), column }] : [],
    );
    if (
      columns.length > 1 &&
      !labels.length &&
      line.amounts?.every((value) => value === larger)
    )
      proven.set(
        rn,
        'سطر موازنة مثبت حسابيًا: جانباه يساويان الجانب الأكبر من الحركات.',
      );
    else if (
      figures.length === 1 &&
      row.some((value) => closing.test(normalizeHeaderLabel(value)))
    ) {
      let value: bigint;
      try {
        value = BigInt(read(rn, figures[0].column, figures[0].value));
      } catch {
        return;
      }
      if (size(value) === size(net(all)))
        proven.set(rn, 'رصيد ختامي مثبت حسابيًا: يساوي صافي الحركات المقروءة.');
    }
  });
  return proven;
}
