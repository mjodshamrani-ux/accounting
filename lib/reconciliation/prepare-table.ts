import {
  ASSET_CLASSES,
  ASSET_COMPONENTS,
  ASSET_LONG_COMPONENTS,
} from './fixed-assets.ts';
import { PAYROLL_CLASSES, PAYROLL_COMPONENTS } from './payroll.ts';
import { FINANCIAL_CATEGORIES } from './tb-financial.ts';
import {
  splitAmountCell,
  splitAmountCurrency,
  splitAmountSide,
  statedSide,
} from './amount-marks.ts';
import { parseDate, parseMoney } from './core.ts';
import { currencyPrecision } from './currency-precision.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { IMB_KINDS } from './inventory-movement-bridge.ts';
import { isHiddenSheet } from './sheet-visibility.ts';
import { MAX_ROWS } from './types.ts';
import type { Mapping, SheetData, SourceFile } from './types.ts';

// Nine of the reconciliations read a fixed template. Accounting programs do not
// print it: they add title rows, name columns their own way, group thousands and
// end with a total. This module writes such a report onto the template before
// its engine sees it. It adds no judgement of its own: every value comes from
// one cell or from something the accountant typed, every row that is left out is
// listed with a reason, and a row it cannot read stops the preparation.

export type PrepareKind = 'text' | 'date' | 'amount' | 'number';
export type PrepareField = { name: string; kind: PrepareKind };
export type DateFormat = Mapping['dateFormat'];
export type NumberFormat = Mapping['numberFormat'];
export type PrepareChoice = {
  sheet: number;
  header: number;
  /** Source column of each template column; absent or -1 when typed. */
  columns: Record<string, number>;
  /** One value for every row, typed by the accountant. */
  constants: Record<string, string>;
  /** What the program's own word means in the template ("DR": "outflow"). */
  values: Record<string, Record<string, string>>;
  dateFormat?: DateFormat;
  numberFormat?: NumberFormat;
  /** A D/C column beside one unsigned amount, or -1. */
  side: number;
  /** Fields the program prints with the opposite sign. */
  flip: string[];
  /** The cash direction is the sign of the one amount: positive came in. */
  bySign: boolean;
  /** Two sides that are both totals of one account: keep their difference. */
  net: boolean;
  /** Leave out rows whose every amount is zero. */
  dropZero: boolean;
  /** Keep only these rows of a wider export. */
  only: Record<string, string>;
  period?: { field: string; from: string; to: string };
  /** Rows the accountant left out by hand, by row number. */
  excluded: number[];
};
export type PrepareProblem = {
  row: number;
  field?: string;
  code:
    | 'UNMAPPED'
    | 'CONSTANT'
    | 'DATE_FORMAT'
    | 'NUMBER_FORMAT'
    | 'DATE'
    | 'AMOUNT'
    | 'CURRENCY'
    | 'BOTH_SIDES'
    | 'NO_SIDE'
    | 'EMPTY'
    | 'VALUE'
    | 'HIDDEN'
    | 'CELL'
    | 'EXTRA_CELLS'
    | 'NO_ROWS'
    | 'TOO_MANY_ROWS';
  value?: string;
};
export type PrepareSkip = {
  row: number;
  reason:
    | 'title'
    | 'blank'
    | 'header'
    | 'total'
    | 'scope'
    | 'period'
    | 'zero'
    | 'manual';
  text: string;
};
export type PreparedTable = {
  rows: string[][];
  /** The source row of each prepared row, the header first. */
  sourceRows: number[];
  skipped: PrepareSkip[];
  problems: PrepareProblem[];
  /** Empty amount cells that were written as zero. */
  zeros: number;
};

const datePattern =
  /(?:^|\s)date$|^period (?:start|end)$|^as of$|^valid (?:from|to)$/i;
const amountPattern =
  /^(?:(?:signed |original signed |original |available |allocation |carrying )?amount|(?:(?:opening|period|closing) )?(?:debit|credit)|withdrawal|deposit|receipts|payments|gross sales|refunds|fees|net|gross|deductions|employer contribution|cost|accumulated depreciation|impairment|posted value)$/i;
/** Figures only in the templates that carry these companions. */
const inContext: Record<string, string> = {
  Balance: 'Withdrawal',
  Opening: 'Closing',
  Closing: 'Opening',
  Value: 'Movement ID',
  'Expected counterparty amount': 'Counterparty posting date',
};
export const prepareFields = (headers: readonly string[]): PrepareField[] =>
  headers.map((name) => ({
    name,
    kind: datePattern.test(name)
      ? 'date'
      : amountPattern.test(name) || headers.includes(inContext[name] ?? '')
        ? 'amount'
        : name === 'Quantity'
          ? 'number'
          : 'text',
  }));

/** Two template columns that hold the two sides of one amount. `blank` is how
 * the template states an unused side. */
const pairs: { first: string; second: string; blank: string }[] = [
  { first: 'Debit', second: 'Credit', blank: '0.00' },
  { first: 'Opening debit', second: 'Opening credit', blank: '0.00' },
  { first: 'Period debit', second: 'Period credit', blank: '0.00' },
  { first: 'Closing debit', second: 'Closing credit', blank: '0.00' },
  { first: 'Withdrawal', second: 'Deposit', blank: '' },
  { first: 'Receipts', second: 'Payments', blank: '' },
];
export const pairOf = (names: readonly string[], name: string) =>
  pairs.find(
    (pair) =>
      (pair.first === name || pair.second === name) &&
      names.includes(pair.first) &&
      names.includes(pair.second),
  );

/** The words a template column accepts, where it accepts only some. */
export function prepareOptions(
  headers: readonly string[],
  name: string,
): readonly string[] | undefined {
  const has = (other: string) => headers.includes(other);
  switch (name) {
    case 'Cash direction':
      return ['inflow', 'outflow'];
    case 'Record kind':
      return ['opening', 'movement', 'closing'];
    case 'Balance role':
      return ['opening', 'period', 'closing'];
    case 'Balance kind':
      return ['opening', 'closing'];
    case 'Kind':
      return has('Movement ID')
        ? IMB_KINDS
        : has('Transaction ID')
          ? ['sale', 'refund']
          : has('Lifecycle ID')
            ? ['timing', 'bank-error', 'cashbook-error', 'settlement']
            : undefined;
    case 'Document type':
      return ['invoice', 'credit-note', 'receipt'];
    case 'Currency basis':
      return ['functional'];
    case 'Posting status':
      return ['posted'];
    case 'FX policy':
      return ['same-currency-no-conversion'];
    case 'Closing basis':
      return ['post-closing'];
    case 'Balance basis':
      return ['movement-date'];
    case 'Allocation basis':
      return ['before-proposed-allocation'];
    // Booked on the bank's side and posted on the company's: both sides use
    // the same template, so the engine checks which one belongs here.
    case 'Status':
      return ['booked', 'posted'];
    case 'Policy':
      return ['individual', 'outgoing-inclusive', 'incoming-net', 'reversal'];
    case 'Role':
      return [
        'principal',
        'settlement',
        'fee',
        'fee-tax',
        'periodic-fee',
        'reversal',
      ];
    case 'Point':
      return ['opening', 'closing'];
    case 'Adjust side':
    case 'Source side':
      return ['bank', 'cashbook'];
    case 'Side':
      return ['left', 'right'];
    case 'Direction':
      return ['inflow', 'outflow'];
    case 'Phase':
      return ['payroll', 'disbursement'];
    case 'Quantity precision':
      return ['0', '1', '2', '3', '4', '5', '6'];
    case 'Component':
      return has('Asset ID')
        ? has('Amount')
          ? ASSET_LONG_COMPONENTS
          : ASSET_COMPONENTS
        : PAYROLL_COMPONENTS;
    case 'Account class':
      return has('Asset ledger')
        ? ASSET_CLASSES
        : has('Payroll run')
          ? [...new Set(PAYROLL_CLASSES)]
          : has('Inventory ledger')
            ? ['inventory']
            : FINANCIAL_CATEGORIES;
    case 'Line class':
      return FINANCIAL_CATEGORIES;
    case 'Sign':
      return ['debit-positive', 'credit-positive'];
    case 'Value basis':
      return has('Asset ledger')
        ? ['provided-posted-component']
        : has('Payroll run')
          ? ['provided-posted-payroll-component']
          : ['provided-posted-carrying-value'];
  }
}

// Names programs print for a template column. A name is used only when exactly
// one column carries it; the accountant sees and can change every choice.
const synonyms: Record<string, RegExp> = {
  'Record ID':
    /^(?:record id|(?:line|entry|journal|transaction|trans\.?|posting) (?:id|no\.?|number|#)|document (?:no\.?|number)|doc\.? no\.?|voucher(?: no\.?)?|رقم القيد|رقم الحركة|رقم المستند|رقم السند)$/i,
  'Posting ID':
    /^(?:posting id|unique posting id|(?:entry|journal|transaction|line) (?:id|no\.?|number)|document (?:no\.?|number)|رقم القيد|رقم الحركة|معرف الحركة الفريد)$/i,
  'Transaction ID':
    /^(?:(?:transaction|trans\.?|entry|journal|payment|charge) (?:id|no\.?|number)|document (?:no\.?|number)|رقم العملية|رقم الحركة|رقم القيد)$/i,
  'Counterparty transaction ID':
    /^(?:counterparty (?:transaction id|document|ref(?:erence)?)|partner (?:document|ref(?:erence)?)|ic ref(?:erence)?|مرجع الطرف الآخر)$/i,
  'Payment ID':
    /^(?:payment (?:id|no\.?|number|ref(?:erence)?)|receipt (?:no\.?|number)|رقم الدفعة|رقم السند|رقم الإيصال)$/i,
  'Invoice ID':
    /^(?:invoice(?: (?:id|no\.?|number|#))?|inv\.? (?:no\.?|#)|رقم الفاتورة|الفاتورة)$/i,
  'Advice line ID':
    /^(?:(?:advice )?line(?: (?:id|no\.?|number))?|رقم السطر|رقم سطر الإشعار)$/i,
  'Own document number':
    /^(?:own document number|document (?:no\.?|number)|invoice (?:no\.?|number)|رقم المستند|رقم الفاتورة)$/i,
  'Document type':
    /^(?:(?:document |doc\.? |transaction )?type|نوع المستند|النوع|نوع الحركة)$/i,
  'Settlement ID':
    /^(?:settlement (?:id|no\.?|ref(?:erence)?)|transfer (?:id|ref(?:erence)?)|payout id|رقم التسوية)$/i,
  'Payout ID':
    /^(?:payout (?:id|no\.?|ref(?:erence)?)|رقم الإيداع|رقم التحويل)$/i,
  'Batch ID':
    /^(?:batch(?: (?:id|no\.?|number))?|رقم الدفعة المجمعة|رقم الدفعة)$/i,
  Voucher:
    /^(?:voucher(?: (?:no\.?|number))?|vch\.? no\.?|document (?:no\.?|number)|entry no\.?|رقم السند|رقم القيد|السند)$/i,
  Reference:
    /^(?:ref(?:erence)?\.?(?: (?:no\.?|number))?|bank ref(?:erence)?|cheque no\.?|المرجع|رقم المرجع|مرجع)$/i,
  Description:
    /^(?:description|details|narration|narrative|particulars|memo|remarks|text|البيان|الوصف|التفاصيل|الشرح|ملاحظات)$/i,
  'Account ID':
    /^(?:account(?: (?:id|no\.?|number|code))?|acct\.?(?: no\.?)?|g\/?l account|رقم الحساب|رمز الحساب|كود الحساب)$/i,
  Account:
    /^(?:account(?: (?:id|no\.?|number|code))?|acct\.?(?: no\.?)?|g\/?l account|رقم الحساب|رمز الحساب|الحساب)$/i,
  'GL account':
    /^(?:g\/?l account(?: (?:no\.?|code))?|account(?: (?:no\.?|number|code))?|رقم الحساب|رمز الحساب|حساب الأستاذ)$/i,
  'Account label': /^(?:account (?:label|name|description)|name|اسم الحساب)$/i,
  'Bank account':
    /^(?:bank account(?: (?:no\.?|number))?|iban|account (?:no\.?|number)|رقم الحساب البنكي|الحساب البنكي|الآيبان)$/i,
  'Employee ID':
    /^(?:employee(?: (?:id|no\.?|number|code))?|emp\.? (?:id|no\.?)|staff no\.?|رقم الموظف|الرقم الوظيفي)$/i,
  'Asset ID':
    /^(?:asset(?: (?:id|no\.?|number|code))?|fixed asset no\.?|رقم الأصل|رمز الأصل|كود الأصل)$/i,
  'Item ID':
    /^(?:item(?: (?:id|no\.?|number|code))?|sku|material|product code|part no\.?|رقم الصنف|رمز الصنف|كود الصنف)$/i,
  'Item dimensions':
    /^(?:item dimensions|location(?: code)?|warehouse|site|plant|المستودع|الموقع|المخزن)$/i,
  'Asset dimensions':
    /^(?:asset dimensions|cost cent(?:er|re)|department|location|مركز التكلفة|القسم|الموقع)$/i,
  'Employee dimensions':
    /^(?:employee dimensions|cost cent(?:er|re)|department|مركز التكلفة|القسم)$/i,
  'Complete dimensions':
    /^(?:complete dimensions|dimensions?|cost cent(?:er|re)|مركز التكلفة)$/i,
  Entity:
    /^(?:entity|company(?: code)?|legal entity|الشركة|الكيان|المنشأة|الجهة)$/i,
  Counterparty:
    /^(?:counterparty|partner|trading partner|intercompany partner|الطرف المقابل)$/i,
  Party: /^(?:party|supplier|vendor|customer|المورد|العميل|الطرف)$/i,
  Customer:
    /^(?:customer(?: (?:id|no\.?|code))?|رقم العميل|رمز العميل|معرف العميل|العميل)$/i,
  Ledger: /^(?:ledger|book|الدفتر)$/i,
  Currency: /^(?:currency(?: code)?|curr?\.?|lcurr|العملة)$/i,
  'Cash direction':
    /^(?:cash direction|direction|d\/c|dr\/cr|debit\/credit|cr\/dr|type|اتجاه الحركة|مدين\/دائن)$/i,
  Kind: /^(?:kind|type|transaction type|نوع العملية|النوع)$/i,
  Quantity: /^(?:quantity|qty\.?(?: on hand)?|on hand|الكمية|الكمية المتاحة)$/i,
  Unit: /^(?:(?:base )?unit(?: of measure)?|uom|الوحدة)$/i,
  'Allocation basis': /^(?:allocation basis|أساس التخصيص)$/i,
  'Movement ID': /^(?:movement (?:id|no\.?)|material document|رقم الحركة)$/i,
  'Payroll reference': /^(?:payroll ref(?:erence)?|مرجع المسير)$/i,
};
const dateNames: Record<string, RegExp> = {
  'Snapshot date': /^(?:snapshot date|as (?:of|at)(?: date)?|تاريخ اللقطة)$/i,
  'Payment date':
    /^(?:(?:payment|receipt) date|date|التاريخ|تاريخ (?:الدفعة|الدفع|السداد|الإيصال))$/i,
  'Invoice date':
    /^(?:(?:invoice|document|bill) date|date|التاريخ|تاريخ (?:الفاتورة|المستند))$/i,
  'Value date': /^(?:value date|تاريخ القيمة)$/i,
  'Value Date': /^(?:value date|تاريخ القيمة)$/i,
  'Posting date':
    /^(?:(?:posting|entry|gl|transaction) date|date|التاريخ|تاريخ (?:الترحيل|القيد|الحركة))$/i,
  'Period start': /^(?:period (?:start|from)|from date|بداية الفترة)$/i,
  'Period end': /^(?:period (?:end|to)|to date|نهاية الفترة)$/i,
};
const anyDate =
  /^(?:(?:transaction|trans\.?|trx|posting|entry|document|doc\.?|book(?:ing)?|gl|movement|value|payment|invoice|settlement|payout) date|date|date posted|التاريخ|تاريخ (?:الحركة|القيد|المستند|العملية|الترحيل|الفاتورة|الدفع))$/i;
const amountNames: Record<string, RegExp> = {
  Amount: /^(?:(?:transaction |net |settled )?amount|value|المبلغ|القيمة)$/i,
  'Signed amount': /^(?:(?:signed |transaction )?amount|المبلغ|القيمة)$/i,
  'Original signed amount':
    /^(?:(?:original |signed |original signed )?amount|المبلغ|القيمة)$/i,
  'Original amount':
    /^(?:original amount|(?:invoice |payment |total )?amount|المبلغ الأصلي|مبلغ الفاتورة|المبلغ)$/i,
  'Available amount':
    /^(?:available amount|(?:open|remaining|outstanding|unapplied|unpaid|balance)(?: (?:amount|balance|due))?|amount (?:due|remaining|open)|المتبقي|المبلغ المتاح|الرصيد المتبقي|المبلغ المتبقي)$/i,
  'Allocation amount':
    /^(?:allocation amount|(?:applied|paid|allocated) amount|amount (?:applied|paid)|amount|المبلغ المخصص|مبلغ التخصيص|المبلغ)$/i,
  Debit: /^(?:debit(?: amount)?|dr\.?|مدين|المدين)$/i,
  Credit: /^(?:credit(?: amount)?|cr\.?|دائن|الدائن)$/i,
  Withdrawal:
    /^(?:withdrawals?|debit(?: amount)?|paid out|money out|سحب|السحوبات|مدين)$/i,
  Deposit:
    /^(?:deposits?|credit(?: amount)?|paid in|money in|إيداع|الإيداعات|دائن)$/i,
  Receipts:
    /^(?:receipts?|received|money in|cash in|debit(?: amount)?|مقبوضات|المقبوضات|قبض|مدين)$/i,
  Payments:
    /^(?:payments?|paid|money out|cash out|credit(?: amount)?|مدفوعات|المدفوعات|صرف|دائن)$/i,
  'Opening debit':
    /^(?:opening (?:debit|dr\.?)|[اإأ]فتتاحي مدين|رصيد [اإأ]فتتاحي مدين)$/i,
  'Opening credit':
    /^(?:opening (?:credit|cr\.?)|[اإأ]فتتاحي دائن|رصيد [اإأ]فتتاحي دائن)$/i,
  'Period debit':
    /^(?:(?:period |movement )?(?:debit|dr\.?)(?: movement)?|حركة مدين|مدين الفترة)$/i,
  'Period credit':
    /^(?:(?:period |movement )?(?:credit|cr\.?)(?: movement)?|حركة دائن|دائن الفترة)$/i,
  'Closing debit':
    /^(?:(?:closing|ending) (?:debit|dr\.?)|ختامي مدين|رصيد ختامي مدين)$/i,
  'Closing credit':
    /^(?:(?:closing|ending) (?:credit|cr\.?)|ختامي دائن|رصيد ختامي دائن)$/i,
  Gross:
    /^(?:gross(?: (?:pay|salary))?|total earnings|إجمالي الراتب|الراتب الإجمالي)$/i,
  Deductions: /^(?:(?:total )?deductions|الاستقطاعات|الخصومات)$/i,
  Net: /^(?:net(?: (?:pay|salary|amount))?|صافي الراتب|الصافي)$/i,
  'Employer contribution':
    /^(?:employer (?:contribution|cost|share)|حصة المنشأة|حصة صاحب العمل)$/i,
  Cost: /^(?:(?:acquisition |historical |asset )?cost|acquisition value|تكلفة الأصل|التكلفة)$/i,
  'Accumulated depreciation':
    /^(?:acc(?:um(?:ulated)?|\.)? dep(?:r(?:eciation)?|\.)?|مجمع الإهلاك|الإهلاك المتراكم)$/i,
  Balance: /^(?:(?:running |account )?balance|الرصيد)$/i,
  Value:
    /^(?:value|(?:total )?amount|amount in (?:lc|local currency)|القيمة|المبلغ)$/i,
  Impairment: /^(?:(?:accumulated )?impairment|الهبوط|انخفاض القيمة)$/i,
  'Carrying amount':
    /^(?:carrying (?:amount|value)|net book value|nbv|book value|صافي القيمة الدفترية|القيمة الدفترية)$/i,
  'Posted value':
    /^(?:posted value|(?:inventory |stock |total )?value|total cost|قيمة المخزون|القيمة|إجمالي التكلفة)$/i,
};
/** "Debit (SAR)" and "المبلغ (ر.س)" name the same column as "Debit". */
const plainName = (value: string) =>
  normalizeHeaderLabel(value)
    .replace(/\s*\((?:[a-z]{3}|ر\.س\.?|⃁)\)$/i, '')
    .trim();

function columnFor(field: PrepareField, names: string[]): number {
  const same = names.flatMap((name, i) =>
    name.toLowerCase() === field.name.toLowerCase() ? [i] : [],
  );
  if (same.length === 1) return same[0];
  const pattern =
    field.kind === 'amount'
      ? amountNames[field.name]
      : field.kind === 'date'
        ? (dateNames[field.name] ??
          (/^(?:as of|valid)/i.test(field.name) ? undefined : anyDate))
        : synonyms[field.name];
  if (!pattern || same.length) return -1;
  const found = names.flatMap((name, i) => (pattern.test(name) ? [i] : []));
  return found.length === 1 ? found[0] : -1;
}

/** Suggest the sheet, the header row and the columns. Nothing here is accepted
 * for the accountant: ambiguous names stay open. */
export function suggestPreparation(
  file: SourceFile,
  headers: readonly string[],
  sheet?: number,
  header?: number,
): PrepareChoice {
  const fields = prepareFields(headers);
  const map = (row: string[]) => {
    const names = row.map(plainName);
    const columns: Record<string, number> = {};
    for (const field of fields) columns[field.name] = columnFor(field, names);
    // One signed amount feeds both sides when neither side has a column.
    for (const pair of pairs)
      if (columns[pair.first] === -1 && columns[pair.second] === -1) {
        const signed = columnFor(
          { name: 'Signed amount', kind: 'amount' },
          names,
        );
        if (signed >= 0) columns[pair.first] = columns[pair.second] = signed;
      }
    return columns;
  };
  const score = (row: string[]) =>
    new Set(Object.values(map(row)).filter((column) => column >= 0)).size;
  let best = { sheet: sheet ?? 0, header: header ?? 0 };
  if (header === undefined) {
    let top = 0;
    const search = (hidden: boolean) =>
      file.sheets.forEach((candidate, s) => {
        if (sheet !== undefined ? s !== sheet : isHiddenSheet(candidate) !== hidden)
          return;
        candidate.rows.slice(0, 100).forEach((row, i) => {
          const found = score(row);
          if (found > top) {
            top = found;
            best = { sheet: s, header: i };
          }
        });
      });
    search(false);
    // A hidden sheet is refused row by row: only when none in view fits.
    if (!top && sheet === undefined) search(true);
  }
  const row = file.sheets[best.sheet]?.rows[best.header] ?? [];
  return {
    ...best,
    columns: map(row),
    constants: {},
    values: {},
    side: row
      .map(plainName)
      .findIndex((name) =>
        /^(?:d ?\/ ?c|dr ?\/ ?cr|cr ?\/ ?dr|debit ?\/ ?credit|مدين ?\/ ?دائن)$/i.test(
          name,
        ),
      ),
    flip: [],
    bySign: false,
    net: false,
    dropZero: false,
    only: {},
    excluded: [],
  };
}

const total =
  /^(?:total|sub ?total|grand total|sum|الإجمالي|الاجمالي|إجمالي|اجمالي|المجموع|مجموع)(?=$|[\s:：-])/i;
const boundaryLabel = (value: string) => {
  const text = normalizeHeaderLabel(value);
  return /^(?:(?:opening|beginning) balance|balance (?:b\/f|brought forward)|الرصيد ال[اإأ]فتتاحي|رصيد [اإأ]فتتاحي|رصيد [أا]ول المدة)$/i.test(
    text,
  )
    ? 'Opening balance'
    : /^(?:(?:closing|ending) balance|الرصيد الختامي|رصيد ختامي|رصيد آخر المدة)$/i.test(
          text,
        )
      ? 'Closing balance'
      : undefined;
};
const zeroText = (places: number) => (places ? `0.${'0'.repeat(places)}` : '0');
const amountText = (minor: number, places: number) => {
  const digits = String(Math.abs(minor)).padStart(places + 1, '0');
  const whole = digits.slice(0, digits.length - places);
  return `${minor < 0 ? '-' : ''}${whole}${places ? `.${digits.slice(-places)}` : ''}`;
};

type Amount = { minor: number } | { code: 'AMOUNT' | 'CURRENCY' };
function readAmount(
  sheet: SheetData,
  row: number,
  column: number,
  text: string,
  format: NumberFormat,
  places: 0 | 2 | 3,
  currency: string,
): Amount {
  const native = sheet.numericCells?.[`${row}:${column + 1}`];
  try {
    if (native) {
      if (/%/.test(native.format)) return { code: 'AMOUNT' };
      return { minor: parseMoney(String(native.value), 'dot', places) };
    }
    const stated = splitAmountCurrency(text);
    if (stated.currency && currency && stated.currency !== currency)
      return { code: 'CURRENCY' };
    return { minor: parseMoney(stated.text, format, places) };
  } catch {
    return { code: 'AMOUNT' };
  }
}

export type FormatFinding<T> = { candidates: T[]; proven: boolean };
/** The formats under which every value of the chosen columns can be read. More
 * than one with different readings is a question for the accountant. */
export function preparationFormats(
  file: SourceFile,
  headers: readonly string[],
  choice: PrepareChoice,
): { date: FormatFinding<DateFormat>; number: FormatFinding<NumberFormat> } {
  const sheet = file.sheets[choice.sheet];
  const fields = prepareFields(headers);
  const values = (kinds: PrepareKind[]) => {
    const columns = new Set(
      fields.flatMap((f) =>
        kinds.includes(f.kind) && (choice.columns[f.name] ?? -1) >= 0
          ? [choice.columns[f.name]]
          : [],
      ),
    );
    const found: string[] = [];
    sheet?.rows.forEach((row, i) => {
      if (i <= choice.header || choice.excluded.includes(i + 1)) return;
      for (const column of columns) {
        const text = splitAmountCell(row[column] ?? '');
        if (text && !sheet.numericCells?.[`${i + 1}:${column + 1}`])
          found.push(text);
      }
    });
    return found;
  };
  const decide = <T extends string>(
    formats: T[],
    texts: string[],
    read: (text: string, format: T) => string,
  ): FormatFinding<T> => {
    const readable = texts.flatMap((text) => {
      const readings = formats.map((format) => {
        try {
          return read(text, format);
        } catch {
          return;
        }
      });
      return readings.some((r) => r !== undefined) ? [readings] : [];
    });
    const candidates = formats.filter((_, i) =>
      readable.every((r) => r[i] !== undefined),
    );
    const first = formats.indexOf(candidates[0]);
    return {
      candidates,
      proven:
        candidates.length > 0 &&
        readable.every((r) =>
          candidates.every((f) => r[formats.indexOf(f)] === r[first]),
        ),
    };
  };
  return {
    date: decide<DateFormat>(
      ['ymd', 'dmy', 'mdy'],
      values(['date']),
      (text, f) => parseDate(text, f),
    ),
    number: decide<NumberFormat>(
      ['dot', 'comma'],
      values(['amount', 'number']),
      (text, f) =>
        String(
          parseMoney(
            splitAmountCurrency(splitAmountSide(text).text).text,
            f,
            3,
          ),
        ),
    ),
  };
}

/** Write the chosen report onto the template. The result is usable only when
 * `problems` is empty. */
export function prepareTable(
  file: SourceFile,
  headers: readonly string[],
  choice: PrepareChoice,
): PreparedTable {
  const fields = prepareFields(headers);
  const sheet = file.sheets[choice.sheet];
  const out: PreparedTable = {
    rows: [[...headers]],
    sourceRows: [choice.header + 1],
    skipped: [],
    problems: [],
    zeros: 0,
  };
  const problem = (
    row: number,
    code: PrepareProblem['code'],
    field?: string,
    value?: string,
  ) => {
    out.problems.push({
      row,
      code,
      ...(field ? { field } : {}),
      ...(value ? { value: value.slice(0, 80) } : {}),
    });
  };
  if (!sheet || !sheet.rows[choice.header]) {
    problem(0, 'NO_ROWS');
    return out;
  }
  if (sheet.rows.length > MAX_ROWS + 30) {
    problem(0, 'TOO_MANY_ROWS');
    return out;
  }
  const names = fields.map((f) => f.name);
  const direct = names.includes('Cash direction');
  const bySign = choice.bySign && direct && names.includes('Amount');
  const column = (name: string) =>
    bySign && name === 'Cash direction' ? -1 : (choice.columns[name] ?? -1);
  const constant = (name: string) => (choice.constants[name] ?? '').trim();
  for (const field of fields)
    // An empty typed value is an answer too: the program does not state it.
    if (
      column(field.name) < 0 &&
      !(bySign && field.name === 'Cash direction') &&
      (field.kind === 'text'
        ? !Object.hasOwn(choice.constants, field.name)
        : !constant(field.name))
    )
      problem(0, field.kind === 'text' ? 'CONSTANT' : 'UNMAPPED', field.name);
  const formats = preparationFormats(file, headers, choice);
  const dateFormat =
    choice.dateFormat ??
    (formats.date.proven ? formats.date.candidates[0] : undefined);
  const numberFormat =
    choice.numberFormat ??
    (formats.number.proven ? formats.number.candidates[0] : undefined);
  const uses = (kinds: PrepareKind[]) =>
    fields.some((f) => kinds.includes(f.kind) && column(f.name) >= 0);
  if (!dateFormat && uses(['date'])) problem(0, 'DATE_FORMAT');
  if (!numberFormat && uses(['amount', 'number'])) problem(0, 'NUMBER_FORMAT');
  if (out.problems.length) return out;

  const header = sheet.rows[choice.header].map((v) => v.trim());
  const used = new Set(
    [...Object.values(choice.columns), choice.side].filter((c) => c >= 0),
  );
  const statement = names.includes('Balance') && names.includes('Withdrawal');
  const amountColumns = [
    ...new Set(
      fields.flatMap((f) =>
        f.kind === 'amount' && column(f.name) >= 0 ? [column(f.name)] : [],
      ),
    ),
  ];
  const identifiers = new Set(
    fields.flatMap((f) => (f.kind === 'text' ? [column(f.name)] : [])),
  );
  const hidden = new Set(sheet.hiddenRows);
  const formulas = new Set(sheet.formulaRows);
  const excluded = new Set(choice.excluded);
  let sums = new Map<number, number>();
  const sinceStart = new Map<number, number>();

  sheet.rows.forEach((row, i) => {
    const rn = i + 1;
    if (i === choice.header) return;
    const cells = row.map((v) => v.trim());
    const text = cells.filter(Boolean).join(' | ').slice(0, 200);
    const skip = (reason: PrepareSkip['reason']) => {
      out.skipped.push({ row: rn, reason, text });
    };
    if (i < choice.header) {
      if (text) skip('title');
      return;
    }
    if (!text && !sheet.rowIssues?.[rn]?.length) return skip('blank');
    if (excluded.has(rn)) return skip('manual');
    if (cells.length >= header.length && header.every((v, c) => v === cells[c]))
      return skip('header');

    const get = (c: number) => (c < 0 ? '' : (cells[c] ?? ''));
    const currency = (
      get(column('Currency')) || constant('Currency')
    ).toUpperCase();
    const places = currencyPrecision(currency) ?? 2;
    const amountAt = (c: number): Amount | undefined => {
      const cell = splitAmountCell(get(c));
      return cell
        ? readAmount(
            sheet,
            rn,
            c,
            splitAmountSide(cell).text,
            numberFormat!,
            places,
            currency,
          )
        : undefined;
    };

    // A total states a word and figures that equal the rows above it. Without
    // that arithmetic it stays a row to explain.
    const words = cells.filter(
      (v, c) => v && !amountColumns.includes(c) && /\p{L}/u.test(v),
    );
    if (words.length === 1 && total.test(normalizeHeaderLabel(words[0]))) {
      const stated = amountColumns.flatMap((c) => {
        const value = amountAt(c);
        return value ? [[c, value] as const] : [];
      });
      const equals = (against: Map<number, number>) =>
        stated.every(
          ([c, value]) =>
            'minor' in value && value.minor === (against.get(c) ?? 0),
        );
      if (
        stated.length &&
        out.rows.length > 1 &&
        (equals(sinceStart) || equals(sums))
      ) {
        sums = new Map();
        return skip('total');
      }
    }

    const boundary = statement && words.length === 1 && boundaryLabel(words[0]);
    const balance = boundary && amountAt(column('Balance'));

    const before = out.problems.length;
    if (hidden.has(rn)) problem(rn, 'HIDDEN');
    if (
      sheet.rowIssues?.[rn]?.length ||
      (!sheet.cellIssues && formulas.has(rn))
    )
      problem(rn, 'CELL');
    for (const c of used)
      if (
        sheet.cellIssues?.[`${rn}:${c + 1}`]?.length ||
        // A reference warning concerns identifiers, never figures.
        (identifiers.has(c) &&
          sheet.referenceIssues?.[`${rn}:${c + 1}`]?.length)
      )
        problem(rn, 'CELL', header[c], cells[c]);
    if (cells.slice(header.length).some(Boolean)) problem(rn, 'EXTRA_CELLS');
    if (out.problems.length > before) return;
    // A bank statement's own opening and closing lines hold a balance and no
    // movement. The template names them in English.
    if (boundary && balance) {
      if ('code' in balance)
        return problem(rn, balance.code, 'Balance', get(column('Balance')));
      if (
        amountColumns.some((c) => {
          const other = c !== column('Balance') && amountAt(c);
          return other && !('minor' in other && !other.minor);
        })
      )
        return problem(rn, 'BOTH_SIDES', 'Balance');
      out.rows.push(
        names.map((name) =>
          name === 'Description'
            ? boundary
            : name === 'Balance'
              ? amountText(balance.minor, places)
              : '',
        ),
      );
      out.sourceRows.push(rn);
      return;
    }

    const values: Record<string, string> = {};
    const added: [number, number][] = [];
    let zeros = 0;
    for (const field of fields) {
      const c = column(field.name);
      if (field.name in values) continue;
      if (c < 0) {
        if (!(bySign && field.name === 'Cash direction'))
          values[field.name] = constant(field.name);
        continue;
      }
      const cell = get(c);
      if (field.kind === 'date') {
        try {
          values[field.name] = parseDate(cell, dateFormat!);
        } catch {
          problem(rn, 'DATE', field.name, cell);
        }
        continue;
      }
      if (field.kind === 'number') {
        const read = readAmount(sheet, rn, c, cell, numberFormat!, 3, '');
        if ('code' in read) problem(rn, 'AMOUNT', field.name, cell);
        else
          values[field.name] =
            amountText(read.minor, 3).replace(/\.?0+$/, '') || '0';
        continue;
      }
      if (field.kind === 'text') {
        const map = choice.values[field.name];
        const value = map && Object.hasOwn(map, cell) ? map[cell] : cell;
        const options = prepareOptions(headers, field.name);
        if (options && value && !options.includes(value))
          problem(rn, 'VALUE', field.name, cell);
        else values[field.name] = value;
        continue;
      }
      const flip = choice.flip.includes(field.name);
      const pair = pairOf(names, field.name);
      const own = amountAt(c);
      // Two printed sides, one of them always negative ("Credit -500").
      if (
        own &&
        'minor' in own &&
        flip &&
        pair &&
        column(pair.first) !== column(pair.second)
      )
        own.minor = -own.minor;
      if (own && 'code' in own) {
        problem(rn, own.code, field.name, cell);
        continue;
      }
      if (!pair) {
        // A heading of a statement's tree carries no amount of its own.
        if (!own && names.includes('Node ID')) {
          values[field.name] = '';
          continue;
        }
        if (!own) {
          problem(rn, 'EMPTY', field.name);
          continue;
        }
        // Where the template has a direction of its own, the D/C word is mapped
        // there and the amount stays as printed.
        const side = direct
          ? undefined
          : choice.side >= 0
            ? statedSide(get(choice.side))
            : splitAmountSide(cell).side;
        // A side beside a one-column amount gives it its sign.
        if (choice.side >= 0 && !side && !direct) {
          problem(rn, 'NO_SIDE', field.name, get(choice.side));
          continue;
        }
        const minor = side === 'credit' ? -own.minor : own.minor;
        const signed = flip ? -minor : minor;
        if (bySign && field.name === 'Amount') {
          if (!signed) {
            problem(rn, 'EMPTY', field.name, cell);
            continue;
          }
          values['Cash direction'] = signed > 0 ? 'inflow' : 'outflow';
        }
        values[field.name] = amountText(
          bySign ? Math.abs(signed) : signed,
          places,
        );
        added.push([c, own.minor]);
        continue;
      }
      const other = pair.first === field.name ? pair.second : pair.first;
      const blank = pair.blank && zeroText(places);
      if (column(other) === c) {
        // One column holds both sides: by its sign, or by the side it states.
        if (!own) {
          problem(rn, 'EMPTY', field.name);
          continue;
        }
        const side =
          choice.side >= 0
            ? statedSide(get(choice.side))
            : splitAmountSide(cell).side;
        if (choice.side >= 0 && !side) {
          problem(rn, 'NO_SIDE', field.name, get(choice.side));
          continue;
        }
        let minor = side === 'credit' ? -own.minor : own.minor;
        if (flip) minor = -minor;
        values[pair.first] = minor > 0 ? amountText(minor, places) : blank;
        values[pair.second] = minor < 0 ? amountText(-minor, places) : blank;
        added.push([c, own.minor]);
        continue;
      }
      if (own) added.push([c, own.minor]);
      if (own && own.minor < 0) {
        problem(rn, 'AMOUNT', field.name, cell);
        continue;
      }
      if (own && own.minor === 0) values[field.name] = blank;
      else if (own) values[field.name] = amountText(own.minor, places);
      else {
        values[field.name] = blank;
        if (blank) zeros++;
      }
    }
    // The whole report is summed before it is narrowed: its totals include the
    // rows outside the chosen scope.
    for (const [c, minor] of added) {
      sums.set(c, (sums.get(c) ?? 0) + minor);
      sinceStart.set(c, (sinceStart.get(c) ?? 0) + minor);
    }
    if (
      Object.entries(choice.only).some(
        ([name, wanted]) =>
          wanted.trim() &&
          values[name] !== undefined &&
          values[name] !== wanted.trim(),
      )
    ) {
      // Another scope's row is not this review's to repair.
      out.problems.length = before;
      return skip('scope');
    }
    if (out.problems.length > before) return;
    if (amountColumns.length && !added.length && !names.includes('Node ID'))
      return problem(
        rn,
        'EMPTY',
        fields.find((f) => f.kind === 'amount')?.name,
      );
    if (choice.net)
      for (const pair of pairs) {
        const first = values[pair.first],
          second = values[pair.second];
        if (!first || !second) continue;
        const minor =
          parseMoney(first, 'dot', places) - parseMoney(second, 'dot', places);
        const blank = pair.blank && zeroText(places);
        values[pair.first] = minor > 0 ? amountText(minor, places) : blank;
        values[pair.second] = minor < 0 ? amountText(-minor, places) : blank;
      }
    for (const pair of pairs)
      if (
        pair.blank === '' &&
        values[pair.first] !== undefined &&
        values[pair.second] !== undefined &&
        !!values[pair.first] === !!values[pair.second]
      )
        return problem(
          rn,
          values[pair.first] ? 'BOTH_SIDES' : 'EMPTY',
          pair.first,
        );
    if (choice.dropZero && added.length && added.every(([, minor]) => !minor))
      return skip('zero');
    const period = choice.period;
    if (period?.from && values[period.field] < period.from)
      return skip('period');
    if (period?.to && values[period.field] > period.to) return skip('period');
    out.zeros += zeros;
    out.rows.push(names.map((name) => values[name]));
    out.sourceRows.push(rn);
  });
  // A header with nothing under it says "none"; rows that were all left out do not.
  if (
    out.rows.length === 1 &&
    !out.problems.length &&
    out.skipped.some((s) => s.reason !== 'title' && s.reason !== 'blank')
  )
    problem(0, 'NO_ROWS');
  return out;
}

/** The template as a UTF-8 CSV, the form every engine reads. */
export const preparedCsv = (table: PreparedTable): string =>
  table.rows
    .map((row) =>
      row
        .map((v) =>
          /[",;\t\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v,
        )
        .join(','),
    )
    .join('\r\n') + '\r\n';

/** The sum of each amount column, to set beside the program's own totals. A
 * file in several currencies has no single total and gets none. */
export function preparedTotals(table: PreparedTable): [string, string][] {
  const [headers, ...rows] = table.rows;
  const at = headers.indexOf('Currency');
  if (at >= 0 && new Set(rows.map((row) => row[at])).size > 1) return [];
  const places = (at < 0 ? undefined : currencyPrecision(rows[0]?.[at])) ?? 2;
  return prepareFields(headers).flatMap((field, i): [string, string][] => {
    if (field.kind !== 'amount' || field.name === 'Balance') return [];
    let sum = 0;
    for (const row of rows)
      if (row[i]) sum += parseMoney(row[i], 'dot', places);
    return Number.isSafeInteger(sum)
      ? [[field.name, amountText(sum, places)]]
      : [];
  });
}
