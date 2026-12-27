import {
  headingCurrency,
  normalizeHeaderLabel,
  twoLanguages,
} from './header-labels.ts';

/** Headings a company writes its own way ("Trx Dt", "DrAmt", "تاريخ الترحيل").
 * They are tried only where no usual name was found, and a column is named only
 * when nothing beside it could hold the same thing: two dates or two amounts
 * stay for the accountant to choose. */
export type AbbreviatedField =
  | 'date'
  | 'reference'
  | 'description'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'currencyColumn';

const words: Record<string, string> = {
  dt: 'date',
  txn: 'transaction',
  trx: 'transaction',
  trn: 'transaction',
  trans: 'transaction',
  tran: 'transaction',
  tx: 'transaction',
  pst: 'posting',
  pstg: 'posting',
  pstng: 'posting',
  post: 'posting',
  inv: 'invoice',
  doc: 'document',
  vch: 'voucher',
  vchr: 'voucher',
  eff: 'effective',
  ref: 'reference',
  no: 'number',
  num: 'number',
  nbr: 'number',
  amt: 'amount',
  val: 'value',
  desc: 'description',
  descr: 'description',
  narr: 'narration',
  narrative: 'narration',
  dr: 'debit',
  db: 'debit',
  cr: 'credit',
  curr: 'currency',
  cur: 'currency',
  ccy: 'currency',
  crcy: 'currency',
  cd: 'code',
};

/** The heading in whole words. Only the label is read this way, never a cell. */
export function wholeWords(label: string): string {
  const text = normalizeHeaderLabel(label);
  return (
    /^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(text)
      ? text.replace(/([a-z])([A-Z])/g, '$1 $2')
      : text
  )
    .toLowerCase()
    .replace(/#/g, ' number ')
    .replace(/[._]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => (Object.hasOwn(words, word) ? words[word] : word))
    .join(' ');
}

/** The name in whole words, without a currency written after it. */
const nameOnly = (label: string): string =>
  twoLanguages(label)?.map(wholeWords).join(' / ') ??
  wholeWords(
    // In two languages, each part keeps its own: they may not agree.
    (/\s\/\s|\|/.test(label) ? undefined : headingCurrency(label)?.name) ??
      label,
  );

const names: Record<AbbreviatedField, RegExp> = {
  date: /^(?:(?:transaction|posting|movement|value|entry|document|effective|voucher|invoice|bill|issue|gl|accounting|booking) )?date$|^(?:ال)?تاريخ$|^تاريخ (?:الترحيل|التسجيل|الحركة|المستند|القيد|الفاتورة|العملية|السند|المعاملة)$|^التاريخ (?:الميلادي|م)$|^(?:يوم الحركة|ت (?:الحركة|القيد|العملية|المستند|السند|الفاتورة))$/,
  reference:
    /^(?:(?:transaction|document|invoice|bill|voucher) )?reference(?: number| code| 1)?$|^(?:(?:supplier|vendor|external) )?(?:document|invoice|bill|voucher) number$|^invoice reference number$|^(?:ال)?مرجع$|^رقم (?:ال)?مرجع$|^رقم (?:الفاتورة|المستند|السند|الوثيقة|العملية|الإشعار)$|^رقم (?:الفاتورة|المستند|السند|الوثيقة)\s*\/\s*(?:رقم )?(?:الفاتورة|المستند|السند|الوثيقة|الإشعار|القيد)$|^(?:الرقم المرجعي|ر المرجع|الوثيقة)$/,
  description:
    /^(?:(?:line|item|transaction) )?(?:description|narration|memo)$|^(?:(?:item|line) )?text$|^(?:particular|notes?)$|^(?:ال)?(?:بيان|وصف|شرح|تفاصيل)$|^(?:السرد|البيان والتفاصيل|تفاصيل العملية|تفاصيل الحركة|البند)$/,
  amount:
    /^(?:transaction |net |signed )?amount(?: currency| in (?:lc|local currency|document currency))?(?: \([a-z]{3}\))?$|^total(?: amount)?(?: \([a-z]{3}\))?$|^(?:ال)?مبلغ$|^net (?:movement|change)$|^(?:قيمة الحركة|صافي الحركة|صافي القيمة|صافي المبلغ|المبلغ الصافي|المبلغ بالريال|القيمة|المبلغ الإجمالي|إجمالي المبلغ)$/,
  debit:
    /^(?:paid|payments?|billed|invoiced|invoices?|charges?|charged|receipts?|received) ?(?:\/ ?|\()(?:dr|debit)\)?$|^(?:entered |accounted )?debit(?: amount)?(?: \([a-z]{3}\))?$|^debits$|^amount debit$|^(?:مدين|المدين|المبلغ المدين|مبلغ مدين|مدينة|حركة مدينة|الحركة المدينة|قيمة مدينة|القيمة المدينة)$|^(?:منه|عليه|عليكم)(?: \(مدين\))?$/,
  credit:
    /^(?:paid|payments?|billed|invoiced|invoices?|charges?|charged|receipts?|received) ?(?:\/ ?|\()(?:cr|credit)\)?$|^(?:entered |accounted )?credit(?: amount)?(?: \([a-z]{3}\))?$|^credits$|^amount credit$|^(?:دائن|الدائن|المبلغ الدائن|مبلغ دائن|دائنة|حركة دائنة|الحركة الدائنة|قيمة دائنة|القيمة الدائنة)$|^(?:له|لكم)(?: \(دائن\))?$/,
  currencyColumn:
    /^(?:(?:document|transaction) )?currency(?: code)?$|^(?:ال)?عملة$|^عملة المبلغ$/,
};
/** "له" and "منه" say which side a figure is on only as a pair. */
const pairWord = /^(?:له|لكم|منه|عليه|عليكم)$/;

// What a neighbour would have to be called to hold the same thing.
const rivals: Record<AbbreviatedField, RegExp> = {
  date: /\b(?:date|posted|effective)\b|\b(?:booked|issued|paid|settled|created|received|cleared) (?:on|at)\b|تاريخ|(?:^|\s)يوم(?:\s|$)|^ت /,
  reference:
    /\breference\b|\b(?!(?:account|customer|vendor|supplier|company|branch|tax|vat|line|page|phone|store|site|currency) )\p{L}+ (?:number|id)\b|\b(?:order|document|voucher|transaction) code\b|مرجع|^رقم$|(?:رقم|معرف|كود) (?!الحساب|المورد|العميل|الشركة|الفرع|الضريبي)|^ر /u,
  description:
    /\b(?:description|narration|memo|notes?|particulars?|details?|remarks?|text|purpose)\b|بيان|وصف|شرح|السرد|تفاصيل|ملاحظات|الغرض|البند/,
  amount:
    /\b(?:amount|total|subtotal|gross|net|vat|tax|value|sum|price|original|open|paid|charges?|payments?|invoiced|credited|withdrawals?|deposits?|positive|negative|debit|credit|local|foreign|equivalent|discount|fees?|shipping|freight|cost|wht|withholding|settled|remaining|outstanding|due|applied|sar|usd|eur|gbp|aed|kwd|qar|bhd|omr|egp|jod)\b|مبلغ|قيمة|جمالي|ضريبة|صافي|مدفوع|مطالب|خصم|متبقي|مدين|دائن|معادل|رسوم|استقطاع|مستحق|سداد|مسدد|شحن|تكلفة|ريال|دولار|^(?:له|لكم|عليه|عليكم|منه)$/,
  // Beside one plain amount, "المدين" and "DB" may be a party or a code.
  debit:
    /\bdebit\b|\bequivalent\b|^amount$|مدين|معادل|^(?:ال)?مبلغ$|^(?:منه|عليه|عليكم)$/,
  credit:
    /\bcredit\b(?! note)|\bequivalent\b|^amount$|دائن|معادل|^(?:ال)?مبلغ$|^(?:له|لكم)$/,
  currencyColumn: /\b(?:currency|(?:ccy|curr?)\d)\b|عملة|النقد/,
};
// A due date is never the day of the movement, and "Amount in local currency"
// is a figure: neither competes for the day or for the currency.
const unrelated: Partial<Record<AbbreviatedField, RegExp>> = {
  date: /\b(?:due|maturity)\b|استحقاق|هجري|^التاريخ ه$/,
  currencyColumn: /\b(?:amount|balance|value|debit|credit)\b|مبلغ|رصيد|قيمة/,
};
const competes = (field: AbbreviatedField, label: string): boolean =>
  rivals[field].test(label) && !unrelated[field]?.test(label);
/** One name, or two languages that both give it: "Date / التاريخ". */
const isNamed = (field: AbbreviatedField, label: string): boolean => {
  const parts = label.split(/\s+\/\s+|\s*\|\s*/);
  const codes = new Set(
    [...label.matchAll(/\(([a-z]{3})\)/g)].map((m) => m[1]),
  );
  // "رقم الفاتورة / Doc": the one word says no more than the other part.
  const says = (part: string) => names[field].test(part);
  return (
    codes.size <= 1 &&
    parts.some(says) &&
    parts.every(
      (part) => says(part) || (field === 'reference' && document.test(part)),
    )
  );
};
/** Whether every part of a heading in two languages is such a name. */
const everyPart = (name: RegExp | undefined, label: string): boolean =>
  !!name && label.split(' / ').every((part) => name.test(part));
/** Whether a heading names this field by itself, in any of its usual names. */
export const namesField = (field: AbbreviatedField, label: string): boolean =>
  !!label.trim() && isNamed(field, nameOnly(label));
const document =
  /^(?:document|voucher|invoice)$|^(?:ال)?(?:مستند|سند|وثيقة|فاتورة)$/;
const kindName =
  /^(?:(?:document|voucher|transaction) )?type$|^(?:ال)?نوع$|^نوع (?:المستند|السند|الحركة|العملية)$/;
const plainNumber = /^number$|^(?:ال)?رقم$/;
/** The column headed "Document" and no more. That name can also stand over the
 * kind of document or its amount, so its dated lines must hold numbers of their
 * own there, and nothing beside it may be another number. */
export function documentColumn(
  labels: readonly string[],
  below: readonly (readonly string[])[],
): number {
  // "Inv/Voucher" is two names, with or without spaces between them.
  const whole = labels.map((label) =>
    nameOnly(label.replace(/(?<=\p{L}{3}) ?\/ ?(?=\p{L}{3})/gu, ' / ')),
  );
  const called = (name: RegExp) =>
    whole.flatMap((label, i) => (label && everyPart(name, label) ? [i] : []));
  // "Type | Number": the kind beside it says whose number it is.
  const typed = called(kindName).length === 1;
  const plain = typed && !called(document).length;
  const found = called(plain ? plainNumber : document);
  if (
    found.length !== 1 ||
    whole.some((label, i) => i !== found[0] && competes('reference', label))
  )
    return -1;
  const held = below
    .filter(statesDay)
    .map((row) => (row[found[0]] ?? '').trim())
    // The code of a balance line is the number of no document.
    .filter(
      (value) => value && !/^(?:o[bp]|opn|cb|bf|cf|[bc]\/f)$/i.test(value),
    );
  const numbers = held.filter(
    (value) =>
      /^(?=.*\p{Nd})[\p{L}\p{N}][\p{L}\p{N} ./_#-]*$/u.test(value) &&
      !/[.,٫]\p{Nd}{1,3}$/u.test(value) &&
      !dayCell(value),
  );
  // Lines counted one by one are not documents.
  const counted = numbers.every(
    (value, i) => !i || Number(value) === Number(numbers[i - 1]) + 1,
  );
  return numbers.length > 2 &&
    !(plain && counted) &&
    numbers.length * 4 >= held.length * 3 &&
    new Set(numbers).size * 4 >= numbers.length * 3
    ? found[0]
    : -1;
}

/** Two tables printed beside each other, a blank column between them, each with
 * a day of its own: one column of each would make lines that neither holds.
 * Gives the blank columns that part them. */
export function sideBySide(
  labels: readonly string[],
  below: readonly (readonly string[])[],
): number[] {
  const days = labels.flatMap((label, i) =>
    namesField('date', label) ||
    // A day under a longer name begins a table when a number and an amount
    // stand beside it.
    (/^تاريخ | date$/.test(nameOnly(label)) &&
      !/\b(?:due|maturity|expiry)\b|استحقاق|انتهاء|صلاحية/.test(nameOnly(label)) &&
      [1, 2].every((next) => !!labels[i + next]?.trim()))
      ? [i]
      : [],
  );
  return days.slice(1).flatMap((day, k) => {
    const gap = labels
      .slice(days[k] + 1, day)
      .findIndex(
        (label, n) =>
          !label.trim() &&
          below.every((row) => !(row[days[k] + 1 + n] ?? '').trim()),
      );
    return gap < 0 ? [] : [days[k] + 1 + gap];
  });
}

/** A side stated beside an amount ("Dr/Cr") belongs to it and rivals nothing. */
const side =
  /^(?:debit|credit|dr|cr|d|c)\s*[/\\]\s*(?:debit|credit|dr|cr|d|c)$|^(?:مدين\s*\/\s*دائن|دائن\s*\/\s*مدين)$/;

/** Whether a row could name a day at all: a quick look before the full reading,
 * for the many lines of a long table. Marks and stretching inside a
 * word, and letters stored in their printed shapes, are allowed for. */
const dayWord =
  /d\P{L}*(?:a\P{L}*t\P{L}*e|t)|ت[\P{L}\u0640]*[اأ][\P{L}\u0640]*ر|ي[\P{L}\u0640]*و[\P{L}\u0640]*م|(?:^|\P{L})ت(?:$|\P{L})|[\ufb50-\ufefc\uff21-\uff5a]/iu;
export const mayNameDay = (row: readonly string[]): boolean =>
  row.some((cell) => cell.length <= 200 && dayWord.test(cell));

export function abbreviatedColumn(
  labels: readonly string[],
  field: AbbreviatedField,
): number {
  const whole = labels.map(nameOnly);
  // Two currencies in one line: which of them the figure is in is not stated.
  if (
    ['amount', 'debit', 'credit'].includes(field) &&
    (whole.filter((label) => competes('currencyColumn', label)).length > 1 ||
      new Set(labels.flatMap((label) => headingCurrency(label)?.code ?? []))
        .size > 1)
  )
    return -1;
  // A neighbour is read more freely than a name: "Cr/SAR", "رقم-الفاتورة".
  const like = whole.flatMap((label, i) =>
    label &&
    !side.test(label) &&
    competes(field, wholeWords(label.replace(/[-/\\]+/g, ' ')))
      ? [i]
      : [],
  );
  const named = whole.flatMap((label, i) => (isNamed(field, label) ? [i] : []));
  const other = field === 'debit' ? 'credit' : 'debit';
  if (
    named.length === 1 &&
    pairWord.test(whole[named[0]]) &&
    !whole.some((label) => isNamed(other, label))
  )
    return -1;
  return named.length === 1 && like.every((i) => i === named[0])
    ? named[0]
    : -1;
}

// Names that hold the field only where nothing beside them says it better.
const weak: Partial<Record<AbbreviatedField, RegExp>> = {
  date: /^value date$/,
  description: /^(?:remarks|ملاحظات)$/,
  amount:
    /^(?:net|net amount|value|الصافي|القيمة|صافي المبلغ|المبلغ الصافي)(?:\s*\([a-z]{3}\))?$/,
};
// A balance: beside a debit or a credit it is not the movement.
const remains = /^(?:outstanding|remaining|المتبقي|الرصيد المتبقي)$/;
const sided =
  /\bdebit\b|\bcredit\b(?! note)|مدين|دائن|^(?:له|لكم|عليه|عليكم|منه)$/;

/** The column to keep when a weak name was picked beside the company's own name
 * for the same thing: its own day or description, otherwise the person's choice.
 * "Net" or what remains beside debit or credit is never the movement. */
export function overWeakName(
  labels: readonly string[],
  field: AbbreviatedField,
  picked: number,
): number {
  const whole = labels.map(nameOnly);
  const besideSides =
    field === 'amount' &&
    whole.some((label) => !side.test(label) && sided.test(label));
  if (besideSides && everyPart(remains, whole[picked] ?? '')) return -1;
  if (picked < 0 || !everyPart(weak[field], whole[picked])) return picked;
  const own = whole.flatMap((label, i) =>
    i !== picked && isNamed(field, label) ? [i] : [],
  );
  if (field === 'description') return own.length === 1 ? own[0] : picked;
  // The day of the entry, not the day the bank counts from.
  if (field === 'date' && own.length === 1) return own[0];
  return own.length || besideSides ? -1 : picked;
}

const dayValue =
  /^(?:\p{Nd}{4}[-/.]\p{Nd}{1,2}[-/.]\p{Nd}{1,2}|\p{Nd}{1,2}[-/. ](?:\p{Nd}{1,2}|\p{L}{3,9})[-/. ]\p{Nd}{2,4}|(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))(?:[ T]\p{Nd}{1,2}:\p{Nd}{2}.*)?$/u;
const figure = /^[-+(]?\p{Nd}[\p{Nd},.٬٫]*\)?-?$/u;

const dayCell = (cell: string) => dayValue.test(cell.trim());
const figureCell = (cell: string) => figure.test(cell.trim());
// Columns of days or figures that are known to be something else.
const elsewhere: Record<'date' | 'amount', RegExp> = {
  date: /\b(?:due|maturity|date|posted|created|printed|updated|period|start|end|as of|on|at|from|to)\b|تاريخ|استحقاق|تحديث|طباعة|فترة|بداية|نهاية/,
  amount:
    /\b(?:balance|quantity|qty|units?|count|days?|hours?|weight|rate|price|percent|number|no|id|code|line|serial|sequence|period|year|month|week|age|account|phone|po|tax|vat|discount|gross|total|debit|credit|local|equivalent)\b|[#%]|رصيد|معادل|محلي|كمية|عدد|وزن|سعر|نسبة|رقم|كود|رمز|تسلسل|سنة|شهر|فترة|عمر|حساب|هاتف|ضريبة|خصم|إجمالي|^م$|^ت$/,
};

// Columns of document numbers and words, whose values may look like figures.
const documents =
  /\b(?:reference|invoice|bill|voucher|document|cheque|check|batch|journal|entry|item|project|order|contract|description|details|narration|memo|notes?|remarks|particulars?|text)\b|مرجع|فاتورة|سند|مستند|قيد|شيك|مشروع|طلب|أمر|عقد|بيان|وصف|شرح|تفاصيل|ملاحظات/;
const money = /\b(?:amount|value|cost)\b|قيمة|مبلغ/;

/** Whether a weak name stands beside a column of the same kind of values under
 * a name nobody here knows ("Betrag" beside "Net"). The values are never a
 * reason to choose that column, only not to be sure of this one. */
export function unknownRival(
  labels: readonly string[],
  field: 'date' | 'amount',
  picked: number,
  below: readonly (readonly string[])[],
): boolean {
  const whole = labels.map(nameOnly);
  if (picked < 0 || !everyPart(weak[field], whole[picked])) return false;
  const holds = field === 'date' ? dayCell : figureCell;
  const lines = below.filter((row) => holds(row[picked] ?? '')).slice(0, 30);
  return (
    lines.length > 0 &&
    whole.some(
      (label, i) =>
        i !== picked &&
        !!label &&
        !elsewhere[field].test(label.replace(/[-/\\_]+/g, ' ')) &&
        !(documents.test(label) && !money.test(label)) &&
        lines.filter((row) => holds(row[i] ?? '')).length * 2 > lines.length,
    )
  );
}

/** A row that states a day is a line of the table, not the names above it. */
export const statesDay = (row: readonly string[]): boolean => row.some(dayCell);

/** Whether a second heading stands over the columns of the first, with lines of
 * the same table between them: their days stand in the same column. */
export function sameTable(
  rows: readonly (readonly string[])[],
  first: number,
  second: number,
): boolean {
  const days = (from: number, to?: number) => {
    const line = rows.slice(from + 1, to).find(statesDay);
    return line?.flatMap((cell, i) => (dayCell(cell) ? [i] : [])) ?? [];
  };
  const [above, below] = [days(first, second), days(second)];
  return (
    first < second &&
    above.some((column) => below.includes(column)) &&
    rows[second].every((name, i) => !name.trim() || !!rows[first][i]?.trim())
  );
}

/** A line under the names that names nothing: "----", "(SAR)". */
const underNames = (cells: readonly string[]) =>
  cells.every((cell) => /^(?:[-=_.*]+|\([^)]*\))$/.test(cell.trim()));

/** The names of a table the usual words do not recognise: the first row of
 * three or more texts with a dated line of figures directly below it. A line
 * that states something itself ("Currency: SAR") is not the names. */
export function headingAbove(rows: readonly (readonly string[])[]): number {
  for (let i = 0; i < Math.min(rows.length, 100); i++) {
    const cells = rows[i].filter((cell) => cell.trim());
    if (
      cells.length < 3 ||
      statesDay(rows[i]) ||
      underNames(cells) ||
      cells.some((cell) => figure.test(cell.trim()) || /[:：]/.test(cell))
    )
      continue;
    const next = rows.slice(i + 1, i + 6).find((row) => {
      const below = row.filter((cell) => cell.trim());
      return below.length > 0 && !underNames(below);
    });
    if (
      next &&
      statesDay(next) &&
      next.some((cell) => figure.test(cell.trim()))
    )
      return i;
  }
  return -1;
}
