import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { chainDoubts } from './balance-chain.ts';
import { balanceColumns } from './balance-column.ts';
import { parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { saysClosing, saysOpening, totalWords } from './non-movement.ts';
import { unnamedDateColumn } from './unnamed-date.ts';
import type { Mapping, SheetData, Transaction } from './types.ts';

// A row can be read without an error and still not be what the accountant
// means. Nothing here changes the reading: each doubt is said beside it.
export const listed = (rows: number[]) =>
  rows.slice(0, 12).join(', ') + (rows.length > 12 ? ' …' : '');

/** Rows whose day and month, read as the rest of the sheet, step out of its
 * order, and would keep it the other way round. Lines typed by hand under an
 * exported table are often dated the other way. */
function turnedDates(
  sheet: SheetData,
  mapping: Mapping,
  rows: readonly Transaction[],
): number[] {
  if (mapping.dateFormat === 'ymd') return [];
  const days = rows.map(({ row, date }) => {
    const text = sheet.numericCells?.[`${row}:${mapping.date + 1}`]
      ? ''
      : (sheet.rows[row - 1]?.[mapping.date] ?? '').trim();
    const [year, month, day] = date.split('-');
    const other =
      /^\p{Nd}{1,2}[-/.]\p{Nd}{1,2}[-/.]\p{Nd}{2,4}$/u.test(text) &&
      Number(day) <= 12 &&
      day !== month
        ? `${year}-${day}-${month}`
        : undefined;
    return { row, date, other };
  });
  const certain = days.filter(({ other }) => !other);
  if (
    certain.length < 3 ||
    certain.some(({ date }, i) => i > 0 && date < certain[i - 1].date)
  )
    return [];
  let before = '';
  const after: string[] = [];
  for (let i = days.length - 1, next = '9999-12-31'; i >= 0; i--) {
    after[i] = next;
    if (!days[i].other) next = days[i].date;
  }
  // Lines typed together share one order: a neighbour that reads well either
  // way is doubted with the line that does not.
  const turned: number[] = [];
  let group: number[] = [];
  let broken = false;
  const close = () => {
    if (broken) turned.push(...group);
    group = [];
    broken = false;
  };
  days.forEach(({ row, date, other }, i) => {
    if (!other) {
      close();
      before = date;
      return;
    }
    const fits = (value: string) => value >= before && value <= after[i];
    if (!fits(other)) return close();
    group.push(row);
    if (!fits(date)) broken = true;
  });
  close();
  return turned;
}

export function readingDoubts(
  sheet: SheetData,
  mapping: Mapping,
  transactions: readonly Transaction[],
  unread: readonly number[],
  decimals: number,
): string[] {
  const doubts: string[] = [];
  if (
    !headerLabels(sheet, mapping.header)[mapping.date]?.trim() &&
    unnamedDateColumn(sheet, mapping) === mapping.date
  )
    doubts.push(
      'عمود التاريخ بلا عنوان في الملف، ولا يوجد عمود آخر لتاريخ المستند. تأكد أنه هو.',
    );
  const turned = turnedDates(sheet, mapping, transactions);
  if (turned.length)
    doubts.push(
      `ترتيب اليوم والشهر في الصفوف ${listed(turned)} يخالف تسلسل بقية الكشف، ويوافقه لو عُكس. راجع تواريخها في الملف.`,
    );
  // No statement is that old. A few digits typed in a date cell make such a day.
  const old = transactions.filter(({ date }) => date < '1980-01-01');
  if (old.length)
    doubts.push(
      `تاريخ الصفوف ${listed(old.map(({ row }) => row))} قديم جدًا (${old[0].date}). غالبًا خطأ كتابة، فراجعه في الملف.`,
    );
  const amounts =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  const names = headerLabels(sheet, mapping.header);
  const width = names.length;
  const balances = balanceColumns(names, amounts);
  const balance = (row: number) =>
    balances.length === 1
      ? (sheet.rows[row - 1]?.[balances[0]]?.trim() ?? '')
      : '';
  const says = (row: number, test: (value: string) => boolean) =>
    (sheet.rows[row - 1] ?? [])
      .slice(0, width)
      .some((value, column) => !amounts.includes(column) && test(value));
  // A line named a total that is the sum of those just before it, or beside
  // which the balance stands still. It has a day and a document number, so it
  // may still be an invoice.
  const total = transactions.filter(({ row, amount }, at) => {
    if (!says(row, (value) => totalWords.test(normalizeHeaderLabel(value))))
      return false;
    if (
      amount &&
      at &&
      balance(row) &&
      balance(row) === balance(transactions[at - 1].row)
    )
      return true;
    for (let sum = 0, i = at - 1; i >= 0 && at - i <= 500; i--) {
      sum += transactions[i].amount;
      if (at - i > 1 && sum === amount) return amount !== 0;
    }
    return false;
  });
  if (total.length)
    doubts.push(
      `الصفوف ${listed(total.map(({ row }) => row))} مكتوب فيها مجموع، ومبلغها يساوي مجموع ما قبلها أو لا يتحرك معه الرصيد الجاري، وقُرئت كحركات. إن كانت مجاميع فاستبعدها.`,
    );
  // The items of an invoice before its tax do not add up to it. The running
  // balance, blank beside them, goes on from the line before to the one after.
  const size = (row: number): number | undefined => {
    const native = sheet.numericCells?.[`${row}:${balances[0] + 1}`]?.value;
    if (typeof native === 'number')
      return Math.round(Math.abs(native) * 10 ** decimals);
    try {
      return Math.abs(
        parseMoney(
          splitAmountCurrency(splitAmountSide(balance(row)).text).text,
          mapping.numberFormat,
          decimals,
        ),
      );
    } catch {
      return;
    }
  };
  const uncounted: number[] = [];
  let run: number[] = [];
  let from: number | undefined;
  // The way an amount moves the balance, as the steps with nothing between show.
  const step = (amount: number, to: number | undefined) =>
    from === undefined || !amount
      ? 0
      : from + amount === to
        ? 1
        : from - amount === to
          ? -1
          : 0;
  const steps = new Set<number>();
  const skips: { rows: number[]; way: number }[] = [];
  for (const { row, amount } of transactions) {
    if (!balance(row)) {
      if (amount) run.push(row);
      continue;
    }
    const to = size(row);
    const way = step(amount, to);
    if (way && run.length) skips.push({ rows: run, way });
    else if (way) steps.add(way);
    run = [];
    from = to;
  }
  for (const { rows, way } of skips)
    if (!steps.size || steps.has(way)) uncounted.push(...rows);
  if (uncounted.length)
    doubts.push(
      `الصفوف ${listed(uncounted)} لها مبلغ ولا رصيد بجانبها، والرصيد الجاري متصل من دونها، وقُرئت كحركات. إن كانت تفصيلًا لمستند قبلها فاستبعدها.`,
    );
  const opening = transactions.filter(
    ({ row, amount }) => amount !== 0 && says(row, saysOpening),
  );
  if (opening.length)
    doubts.push(
      `الصفوف ${listed(opening.map(({ row }) => row))} مكتوب فيها رصيد افتتاحي أو سابق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.`,
    );
  const closed = transactions.filter(
    ({ row, amount }) => amount !== 0 && says(row, saysClosing),
  );
  if (closed.length)
    doubts.push(
      `الصفوف ${listed(closed.map(({ row }) => row))} مكتوب فيها رصيد ختامي أو مستحق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.`,
    );
  const chain = chainDoubts(sheet, mapping, transactions, unread, decimals);
  const said = new Set([
    ...[...total, ...opening, ...closed].map(({ row }) => row),
    ...uncounted,
  ]);
  const broken = chain.broken.filter((row) => !said.has(row));
  if (broken.length)
    doubts.push(
      `الرصيد المكتوب بجانب الصفوف ${listed(broken)} لا يتحرك بمقدار مبلغها كما يتحرك مع بقية الصفوف. قد يكون المبلغ غير محسوب في الرصيد، أو سقط قبله سطر، أو في الملف خطأ. راجعها.`,
    );
  const after = chain.after.filter((row) => !said.has(row));
  if (after.length)
    doubts.push(
      `الصفوف ${listed(after)} مكتوبة بعد آخر رصيد في الكشف، ولها مبلغ بلا رصيد بجانبها، وقُرئت كحركات. إن كانت ملاحظة أو لم تُقيّد بعد فاستبعدها.`,
    );
  const below = chain.below.filter((row) => !said.has(row));
  if (below.length)
    doubts.push(
      `الصفوف ${listed(below)} مكتوبة تحت سطر المجموع، وقُرئت كحركات. إن كانت ملاحظة أو لم تُقيّد بعد فاستبعدها.`,
    );
  return doubts;
}
