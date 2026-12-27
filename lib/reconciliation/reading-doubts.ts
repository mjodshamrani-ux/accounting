import { splitAmountCurrency, splitAmountSide } from './amount-marks.ts';
import { chainDoubts } from './balance-chain.ts';
import { balanceColumns, figure } from './balance-column.ts';
import { statesDay } from './header-abbreviations.ts';
import { parseMoney } from './core.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel, plainArabic } from './header-labels.ts';
import {
  openingSeries,
  opensLine,
  saysClosing,
  saysOpening,
  namesTotal,
  totalWords,
} from './non-movement.ts';
import { knownByContent } from './numbered-column.ts';
import { balanceKind, type BalanceKind } from './stated-balance.ts';
import { columnLetters } from './stored-number.ts';
import {
  movedBy,
  otherAmount,
  otherFigures,
  printedFigures,
  sideColumns,
  sideOf,
} from './side-columns.ts';
import { unsignedAmounts } from './unsigned-amounts.ts';
import { unnamedDateColumn } from './unnamed-date.ts';
import type { Mapping, SheetData, Transaction } from './types.ts';

/** A heading that speaks of money, in any of its usual words. */
const moneyName =
  /مبلغ|قيمة|مدين|دائن|صافي|فاتور|فواتير|مدفوع|مسدد|سداد|مستحق|(?:^|\s)(?:له|عليه|منه|لكم|عليكم)(?:$|\s)|\b(?:amount|amt|value|debit|credit|dr|cr|net|charges?|payments?|paid|invoiced?|movement)\b/i;

/** What is taken off a document or a payment, in a column of its own. */
const deduction =
  /(?<!\p{L})(?:ال)?خصم(?!\p{L})|مستقطع|(?<!\p{L})(?:discounts?|wht|withh?olding|deduct(?:ed|ions?))(?!\p{L})/iu;
/** What was paid is another side of the account, not a part of a document. */
const settled = /paid|مدفوع|مسدد/i;
/** Words and document numbers of what lowers a debt. They decide nothing. A
 * batch of goods is a "دفعة" too, and their arrival a "receipt". */
const lowering =
  /سداد|دفع[ةه](?=\s*$|\s+(?:نقدي|بنكي|مقدم|من الحساب))|تحويل|حوال[ةه]|شيك|قبض|مرتجع|مردود|[إا]شعار دائن|(?<!\p{L})(?:payment|paid|transfer|(?:cash )?receipt voucher|returns?|credit (?:note|memo)|cheque|check)(?!\p{L})/iu;
const loweringNumber =
  /^(?:PAY|PMT|PYMT|PV|RV|RCT|RCPT|CN|CRN|TRF)[-/ ]?\p{Nd}/iu;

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

/** The last printed total that is not what the lines above it add up to, and
 * the column where it is not. A statement may count its opening balance in. */
function missedTotal(
  sheet: SheetData,
  mapping: Mapping,
  transactions: readonly Transaction[],
  amounts: readonly number[],
  balances: readonly number[],
): { row: number; column: number } | undefined {
  const cell = printedFigures(sheet);
  const at = (row: number, column: number) => cell(row - 1, column) ?? 0;
  const read = new Set(transactions.map(({ row }) => row));
  const last = transactions.reduce((so, { row }) => Math.max(so, row), 0);
  const totals: number[] = [];
  const opening: number[] = [];
  for (let row = mapping.header + 2; row <= sheet.rows.length; row++) {
    const cells = sheet.rows[row - 1];
    if (read.has(row) || !cells.some((value) => /\p{Nd}/u.test(value)))
      continue;
    const names = (words: (value: string) => boolean) =>
      cells.some((value) => words(value));
    if (names((value) => totalWords.test(normalizeHeaderLabel(value)))) {
      if (row > last && amounts.some((column) => at(row, column)))
        totals.push(row);
    } else if (opensLine(cells, mapping)) opening.push(row);
    // Another line with a figure of its own may be counted in or not.
    else if (amounts.some((column) => at(row, column))) return;
  }
  if (!totals.length || transactions.length < 2) return;
  const [first] = transactions;
  const net = (row: number) =>
    at(row, amounts[0]) - (amounts.length > 1 ? at(row, amounts[1]) : 0);
  const before = [
    0,
    ...opening.flatMap((row) =>
      [...amounts, ...balances].map((column) => at(row, column)),
    ),
    // What the first balance was before its line.
    ...balances.flatMap((balance) =>
      [1, -1].map((way) => at(first.row, balance) - way * net(first.row)),
    ),
  ];
  const wrong = (row: number) =>
    amounts.find((column) => {
      const printed = Math.abs(at(row, column));
      if (!printed) return false;
      // The total of the last part of a longer sheet covers its lines alone.
      let sum = 0;
      let size = 0;
      const meets = (value: number) => Math.abs(value) === printed;
      for (const line of [...transactions].reverse()) {
        const own = at(line.row, column);
        sum += own;
        size += Math.abs(own);
        if (meets(sum) || meets(size)) return false;
      }
      return !before.some((value) => meets(sum + value) || meets(sum - value));
    });
  // Two equal sides count the closing balance in.
  const even = (row: number) =>
    amounts.length > 1 && at(row, amounts[0]) === at(row, amounts[1]);
  if (totals.some((row) => wrong(row) === undefined || even(row))) return;
  return { row: totals[0], column: wrong(totals[0])! };
}

/** "2025 Closing Balance" names one as well. */
const namesBalance = (value: string, kind: BalanceKind): boolean => {
  const text = value.replace(/^\s*\p{Nd}{4}\s+/u, '');
  return (
    (kind === 'opening' ? saysOpening : saysClosing)(text) ||
    balanceKind(text)?.kind === kind
  );
};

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
    if (!says(row, namesTotal)) return false;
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
  const unproven = transactions.filter(
    (line) =>
      line.amount &&
      !total.includes(line) &&
      !sheet.rows[line.row - 1]?.[mapping.reference]?.trim() &&
      says(line.row, namesTotal),
  );
  if (unproven.length)
    doubts.push(
      `الصفوف ${listed(unproven.map(({ row }) => row))} مكتوب فيها مجموع ولا رقم مستند لها، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت مجاميع فاستبعدها.`,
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
    ({ row, amount }) => amount !== 0 && says(row, (text) => namesBalance(text, 'opening')),
  );
  if (opening.length)
    doubts.push(
      `الصفوف ${listed(opening.map(({ row }) => row))} مكتوب فيها رصيد افتتاحي أو سابق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.`,
    );
  // A number of its own may be a document's: only one that leads and is alone.
  const code = (row: number) =>
    (sheet.rows[row - 1]?.[mapping.reference] ?? '').trim();
  const [first] = transactions;
  if (
    first?.amount &&
    openingSeries(code(first.row)) &&
    !says(first.row, saysOpening) &&
    transactions.filter(({ row }) => openingSeries(code(row))).length === 1
  )
    doubts.push(
      `رقم المستند «${code(first.row)}» في الصف ${first.row} يشبه رمز رصيد افتتاحي، وقُرئ الصف حركة. إن كان رصيدًا فاستبعده.`,
    );
  const closed = transactions.filter(
    ({ row, amount }) => amount !== 0 && says(row, (text) => namesBalance(text, 'closing')),
  );
  if (closed.length)
    doubts.push(
      `الصفوف ${listed(closed.map(({ row }) => row))} مكتوب فيها رصيد ختامي أو مستحق، وقُرئت كحركات لأن الحساب لم يثبت غير ذلك. إن كانت أرصدة فاستبعدها.`,
    );
  const above = sheet.rows.flatMap((row, i) =>
    i < mapping.header &&
    statesDay([row[mapping.date] ?? '']) &&
    amounts.some((column) => figure((row[column] ?? '').trim()))
      ? [i + 1]
      : [],
  );
  if (above.length)
    doubts.push(
      `الصفوف ${listed(above)} فوق صف العناوين ولها تاريخ ومبلغ، فلم تُقرأ. إن كانت حركات فاختر صف العناوين الذي فوقها.`,
    );
  // Columns under names that say nothing of an amount were chosen by arithmetic.
  const chosen = movedBy(sheet, mapping.header, names);
  if (
    chosen &&
    !('unsure' in chosen) &&
    ('pair' in chosen ? chosen.pair : [chosen.amount]).every((column) =>
      amounts.includes(column),
    ) &&
    amounts.some((column) => !moneyName.test(plainArabic(names[column] ?? '')))
  )
    doubts.push(
      `أعمدة المبالغ «${amounts.map((column) => names[column]?.trim() || columnLetters(column + 1)).join(' / ')}» عُرفت من حركة الرصيد، لا من عناوينها. تأكد أنها هي.`,
    );
  if (knownByContent(sheet, mapping))
    doubts.push(
      `عمود رقم المستند «${names[mapping.reference]?.trim() || columnLetters(mapping.reference + 1)}» عُرف من محتواه، لا من عنوانه. تأكد أنه هو.`,
    );
  // Two columns beside the chosen amount may say that some lines go the other way.
  const parted =
    mapping.mode === 'signed'
      ? sideColumns(sheet, mapping.header, names, mapping.amount)
      : undefined;
  if (parted) {
    const against = ([1, -1] as const)
      .map((way) =>
        transactions.filter(
          ({ row, amount }) =>
            amount * way * sideOf(sheet, row, parted.beside) < 0,
        ),
      )
      .reduce((so, each) => (each.length < so.length ? each : so));
    if (against.length)
      doubts.push(
        `بجانب عمود المبلغ المختار عمودان «${names[parted.beside[0]].trim()}» و«${names[parted.beside[1]].trim()}» يفصلان بين ما يزيد الرصيد وما ينقصه، والصفوف ${listed(against.map(({ row }) => row))} قُرئت بعكس ما فيهما. راجع اختيار أعمدة المبالغ.`,
      );
  }
  // A line read as nothing, whose figure stands in a column that was not read.
  const read = printedFigures(sheet);
  const nothing = transactions.filter(({ amount }) => !amount);
  names.forEach((name, column) => {
    if (
      [
        ...amounts,
        ...balances,
        mapping.date,
        mapping.reference,
        mapping.description,
      ].includes(column) ||
      (otherFigures.test(name) && !settled.test(name))
    )
      return;
    const rows = nothing.filter(({ row }) => read(row - 1, column));
    // A code or a number of days stands beside the other lines as well.
    const both = transactions.filter(
      ({ row, amount }) => amount && read(row - 1, column),
    );
    if (rows.length && both.length * 2 <= transactions.length - nothing.length)
      doubts.push(
        `الصفوف ${listed(rows.map(({ row }) => row))} قُرئ مبلغها صفرًا، وبجانبها أرقام في العمود «${name.trim() || columnLetters(column + 1)}» لم تُقرأ. راجع اختيار أعمدة المبالغ.`,
      );
  });
  const missed = missedTotal(sheet, mapping, transactions, amounts, balances);
  if (missed)
    doubts.push(
      `المجموع المكتوب في الصف ${missed.row} لا يساوي مجموع ما قُرئ في العمود «${names[missed.column]?.trim() || columnLetters(missed.column + 1)}». قد يكون في الكشف سطر ناقص أو مبلغ مكتوب خطأ، فراجعه.`,
    );
  const chain = chainDoubts(sheet, mapping, transactions, unread, decimals);
  const other =
    mapping.mode === 'signed' && !chain.runs
      ? otherAmount(sheet, mapping.header, names, mapping.amount)
      : undefined;
  if (other !== undefined)
    doubts.push(
      `بجانب عمود المبلغ المختار «${names[mapping.amount]?.trim() || columnLetters(mapping.amount + 1)}» عمود آخر «${names[other].trim() || columnLetters(other + 1)}» بأرقام مختلفة، ولا يبيّن الملف أيهما الذي يُحسب في الرصيد. تأكد من اختيارك.`,
    );
  const said = new Set([
    ...[...total, ...opening, ...closed].map(({ row }) => row),
    ...uncounted,
  ]);
  if (chain.also)
    doubts.push(
      `الرصيد يتحرك أيضًا بالعمود «${names[chain.also.column].trim() || columnLetters(chain.also.column + 1)}» في الصفوف ${listed(chain.also.rows)}، ولم يُقرأ مع مبالغها. إن كان خصمًا أو ضريبة مستقطعة من الحساب فأضفه إلى المبلغ في الملف ثم أعد رفعه.`,
    );
  // Without a balance that settles it, a deduction beside the amount is only
  // named: it may be counted in the amount already.
  const cut =
    chain.whole || chain.also
      ? []
      : names.flatMap((name, column) => {
          if (amounts.includes(column) || !deduction.test(plainArabic(name)))
            return [];
          const rows = transactions
            .filter(({ row }) =>
              figure((sheet.rows[row - 1]?.[column] ?? '').trim()),
            )
            .map(({ row }) => row);
          return rows.length ? [{ name: name.trim(), rows }] : [];
        });
  for (const { name, rows } of cut)
    doubts.push(
      `في العمود «${name}» أرقام بجانب الصفوف ${listed(rows)}، ولا يبيّن الملف هل هي محسوبة في مبالغها. إن كانت تنقص الحساب فوق المبلغ فأضفها إليه في الملف ثم أعد رفعه.`,
    );
  const broken = chain.broken.filter(
    (row) => !said.has(row) && !chain.also?.rows.includes(row),
  );
  if (broken.length)
    doubts.push(
      `الرصيد المكتوب بجانب الصفوف ${listed(broken)} لا يتحرك بمقدار مبلغها كما يتحرك مع بقية الصفوف. قد يكون المبلغ غير محسوب في الرصيد، أو سقط قبله سطر، أو في الملف خطأ. راجعها.`,
    );
  const marked =
    mapping.mode === 'signed' ? unsignedAmounts(sheet, mapping) : undefined;
  // Payments printed like the invoices, without a sign, a side or a balance.
  if (mapping.mode === 'signed') {
    const told = new Set(marked?.problem === 'type' ? marked.rows : []);
    const lowers = new Set(
      transactions
        .filter(
          ({ row, amount }) =>
            amount > 0 &&
            says(
              row,
              (value) =>
                lowering.test(value) || loweringNumber.test(value.trim()),
            ),
        )
        .map(({ row }) => row),
    );
    // A payment in advance raises a balance of nothing as an invoice does,
    // where the balance is printed without a sign or a side.
    const signless = transactions.every(({ row }) =>
      balances.every(
        (column) =>
          (printedFigures(sheet)(row - 1, column) ?? 0) >= 0 &&
          !splitAmountSide((sheet.rows[row - 1]?.[column] ?? '').trim()).side,
      ),
    );
    const advance = new Set(
      chain.begun.flatMap((lines) =>
        signless && lowers.has(lines[0]) ? lines : [],
      ),
    );
    const open =
      !chain.whole && transactions.every(({ amount }) => amount >= 0);
    const rows = [...lowers].filter(
      (row) => !told.has(row) && (open || advance.has(row)),
    );
    if (rows.length && lowers.size < transactions.length)
      doubts.push(
        `الصفوف ${listed(rows)} قد تكون سدادًا أو إشعارات، من وصفها أو رقمها، ومبالغها موجبة مثل الفواتير، فقُرئت كأنها تزيد المستحق. إن كانت تنقصه فضع سالبًا أمامها في الملف ثم أعد رفعه.`,
      );
  }
  // The balance goes down by amounts that are printed as if they raised it.
  const [oldest, ...down] = chain.falls;
  if (
    mapping.mode === 'signed' &&
    !marked &&
    down.length &&
    transactions.every(({ amount }) => amount >= 0)
  )
    doubts.push(
      `الرصيد ينقص بمبالغ الصفوف ${listed(down)} وهي مكتوبة موجبة، ولا يبيّن الملف هل الصف ${oldest} يزيده أو ينقصه. إن كان يزيده فضع سالبًا أمام المبالغ التي تنقصه ثم أعد رفع الملف.`,
    );
  // The file is stopped already where the balance itself speaks against them.
  if (chain.loose && !chain.also && marked?.problem !== 'balance')
    doubts.push(
      `عمود الرصيد «${names[balances[0]].trim()}» لا يتحرك بمقدار المبالغ المقروءة، فلا يثبتها. راجع اختيار أعمدة المبالغ، وهل السداد مكتوب بالسالب.`,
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
