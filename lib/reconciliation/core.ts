import {
  abbreviatedColumn,
  headingAbove,
  mayNameDay,
  overWeakName,
  sameTable,
  statesDay,
  unknownRival,
  documentColumn,
  sideBySide,
} from './header-abbreviations.ts';
import {
  amountMarks,
  applyAmountSide,
  isSideCell,
  splitAmountCell,
  splitAmountCurrency,
  splitAmountSide,
} from './amount-marks.ts';
import {
  headerLabels,
  headerCellIssues,
  layeredHeaderView,
  hasLayeredHeaderCandidate,
} from './header-view.ts';
import {
  companyCodeLabel, currencyDisplayConflict, currencyLabel, ledgerIdLabel, scopeLabelMatches,
} from './scope-labels.ts';
import { defaultMapping } from './types.ts';
import { resolveSupplierAggregateAuthority, type SupplierAggregateAuthority } from './invoice-overlap-review.ts';
import { assertNativeAccountingSource } from './source-boundary.ts';
import {
  assertVisualAccountingReading,
  visualNonMovementProven,
  visualRowFactsRetained,
} from './visual-accounting-source.ts';
import {
  createReferenceReader,
  shortDocumentCandidate,
  exactShortDocumentPair,
  SHORT_DOCUMENT_RULE,
} from './transaction-references.ts';
import {
  balanceOnlyError,
  localizedReadErrors,
  unverifiedExclusions,
  safeReferenceEnvelope,
  sourceRowsForScope,
} from './localized-read-errors.ts';
import { statedBalances } from './stated-balance.ts';
import { provenNonMovements } from './non-movement.ts';
import { changedHeading, keepsHeading } from './changed-heading.ts';
import { runsOverOthers } from './balance-column.ts';
import { chargeColumns } from './charge-columns.ts';
import { bySide, movedBy, movesBalance, sideColumns, signedBeside } from './side-columns.ts';
import { negativeSides } from './negative-sides.ts';
import { staleAnswer, withConfirmedDays } from './confirmed-readings.ts';
import { listed, readingDoubts } from './reading-doubts.ts';
import { summaryLabel } from './row-labels.ts';
import { amountIssues } from './stored-number.ts';
import { acceptedAsShown } from './accepted-difference.ts';
import { SAME_NUMBER_RULE } from './same-number.ts';
import {
  PRINTED_DOCUMENT_MATCH_RULE,
  printedDocumentPairs,
  printedNumberStandsAlone,
  underPrintedNumber,
} from './printed-document.ts';
export { summaryLabel } from './row-labels.ts';
import {
  certifiedDocumentPairs,
  DOCUMENT_PAIR_RULE,
} from './document-pairs.ts';
import {
  automaticConflicts,
  buildReconciliationCases,
  identityConflicts,
} from './cases.ts';
import { extractStatementMetadata } from './statement-metadata.ts';
import {
  stateClosing,
  stateOpening,
  statesNoBalance,
} from './opening-balance.ts';
import { headerMatches, headingCurrencies, normalizeHeaderLabel } from './header-labels.ts';
import {
  enforceDeclaredReport,
  collectGenericAccounts,
  assertGenericAccountsCompatible,
} from './report-scope.ts';
import type {
  Mapping,
  Scope,
  SheetData,
  SourceFile,
  SourceResult,
  Transaction,
  Comparison,
  Decision,
  Match,
} from './types.ts';
export function latinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[\u200e\u200f\u061c]/g, '');
}
export function parseMoney(
  value: string,
  format: 'dot' | 'comma' = 'dot',
  decimals = 2,
): number {
  if (![0, 2, 3].includes(decimals))
    throw new Error('عدد المنازل العشرية للعملة غير مدعوم');
  let s = latinDigits(String(value)).trim().replace(/−/g, '-');
  if (!s) throw new Error('مبلغ فارغ');
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  // SAP and other programs print the minus after the figure.
  if (!negative && /^[^-+]*\d\s*-$/.test(s)) {
    negative = true;
    s = s.slice(0, -1).trim();
  } else if (s.startsWith('-') || s.startsWith('+')) {
    if (negative)
      throw new Error(
        'إشارة المبلغ مزدوجة: لا تجمع الأقواس مع علامة موجب أو سالب.',
      );
    negative = s[0] === '-';
    s = s.slice(1);
  }
  s = s
    .replace(/٬/g, format === 'dot' ? ',' : '.')
    .replace(/٫/g, format === 'dot' ? '.' : ',');
  const sep = format === 'dot' ? '.' : ',';
  const group = format === 'dot' ? ',' : '.';
  const pieces = s.split(sep);
  if (pieces.length > 2) throw new Error('فواصل المبلغ غير صحيحة');
  let whole = pieces[0];
  const fraction = pieces[1] ?? '';
  if (whole.includes(group)) {
    const groups = whole.split(group);
    if (
      !/^\d{1,3}$/.test(groups[0]) ||
      groups.slice(1).some((g) => !/^\d{3}$/.test(g))
    )
      throw new Error('مواضع فواصل الآلاف غير صحيحة');
    whole = groups.join('');
  }
  if (
    !/^\d+$/.test(whole) ||
    !/^\d*$/.test(fraction) ||
    (pieces.length === 2 && !fraction) ||
    fraction.length > decimals
  )
    throw new Error('المبلغ غير صالح أو يتجاوز عدد المنازل العشرية للعملة');
  const n = Number(
    BigInt(whole) * 10n ** BigInt(decimals) +
      BigInt(fraction.padEnd(decimals, '0') || '0'),
  );
  if (!Number.isSafeInteger(n) || n > 1e14)
    throw new Error('مبلغ يتجاوز الحد الآمن');
  return negative ? -n : n;
}
export function safeSum(values: number[]): number {
  let sum = 0n;
  for (const v of values) {
    if (!Number.isSafeInteger(v) || Math.abs(v) > 1e14)
      throw new Error('قيمة غير صحيحة في الإجمالي');
    sum += BigInt(v);
  }
  if (sum > 100000000000000n || sum < -100000000000000n)
    throw new Error('الإجمالي يتجاوز الحد الآمن');
  return Number(sum);
}
export function money(value: number, decimals = 2): string {
  const sign = value < 0 ? '-' : '';
  const s = Math.abs(value)
    .toString()
    .padStart(decimals + 1, '0');
  return (
    sign +
    (decimals
      ? s.slice(0, -decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ',') +
        '.' +
        s.slice(-decimals)
      : s.replace(/\B(?=(\d{3})+(?!\d))/g, ','))
  );
}
const monthNames = [
  /^(?:jan(?:uary)?|يناير|كانون الثاني)$/i,
  /^(?:feb(?:ruary)?|فبراير|شباط)$/i,
  /^(?:mar(?:ch)?|مارس|[آا]ذار)$/i,
  /^(?:apr(?:il)?|[أاإ]بريل|نيسان)$/i,
  /^(?:may|مايو|[أا]يار)$/i,
  /^(?:june?|يوني[وه]|حزيران)$/i,
  /^(?:july?|يولي[وه]|تموز)$/i,
  /^(?:aug(?:ust)?|[أا]غسطس|[آا]ب)$/i,
  /^(?:sept?(?:ember)?|سبتمبر|[أا]يلول)$/i,
  /^(?:oct(?:ober)?|[أا]كتوبر|تشرين ال[أا]ول)$/i,
  /^(?:nov(?:ember)?|نوفمبر|تشرين الثاني)$/i,
  /^(?:dec(?:ember)?|ديسمبر|كانون ال[أا]ول)$/i,
];
export const monthNumber = (name: string) =>
  monthNames.findIndex((month) => month.test(name.trim())) + 1;
export function parseDate(
  value: string,
  format: Mapping['dateFormat'],
): string {
  // The time of day is not part of the accounting date. A zone could move the
  // day, so a zoned time is refused.
  const s = latinDigits(value)
    .trim()
    .replace(
      /(?<=\d)(?:T| +)(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?: ?[AP]M)?$/i,
      '',
    );
  let y: number, m: number, d: number;
  // A spelled-out month is unambiguous. Do not use Date.parse, which varies by
  // runtime and can silently roll impossible calendar dates forward.
  const dayFirst =
    /^(\d{1,2})[-/. ]+(\p{L}[\p{L} ]*?)[-/., ]+(\d{4}|\d{2})$/u.exec(s);
  const monthFirst =
    /^(\p{L}[\p{L} ]*?)[-/. ]+(\d{1,2})(?:, ?| )(\d{4})$/u.exec(s);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) [y, m, d] = s.split('-').map(Number);
  else if (dayFirst) {
    d = Number(dayFirst[1]);
    m = monthNumber(dayFirst[2]);
    y = Number(dayFirst[3]);
    // Oracle and Tally print DD-MON-YY. This century is assumed only where the
    // month is a word, so that day and year cannot change places.
    if (dayFirst[3].length === 2 && y < 70) y += 2000;
  } else if (monthFirst) {
    m = monthNumber(monthFirst[1]);
    d = Number(monthFirst[2]);
    y = Number(monthFirst[3]);
  } else {
    const p = s.split(/[/.-]/);
    if (p.length !== 3 || p.some((x) => !/^\d+$/.test(x)))
      throw new Error(unreadableDate);
    if (format === 'ymd') [y, m, d] = p.map(Number);
    else if (format === 'dmy') [d, m, y] = p.map(Number);
    else [m, d, y] = p.map(Number);
  }
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31)
    throw new Error('تاريخ خارج النطاق أو صيغة غير صحيحة');
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  )
    throw new Error('اليوم المحدد غير موجود في التقويم');
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function normalizeReference(s: string): string {
  return latinDigits(s)
    .normalize('NFKC')
    .trim()
    .toUpperCase()
    .replace(/[\s\-/]/g, '');
}
function validateScope(scope: Scope) {
  if (
    !scope ||
    typeof scope.confirmed !== 'boolean' ||
    typeof scope.coverageConfirmed !== 'boolean' ||
    ![
      scope.supplier,
      scope.entity,
      scope.account,
      scope.currency,
      scope.cutoff,
    ].every((v) => typeof v === 'string') ||
    ![0, 2, 3].includes(scope.decimals) ||
    !Number.isInteger(scope.dateWindow) ||
    scope.dateWindow < 0 ||
    scope.dateWindow > 7
  )
    throw new Error(
      'إعدادات نطاق التسوية أو تأكيداته غير صالحة. راجع إعدادات القراءة وأكد النطاق.',
    );
}
export function inferMapping(
  file: SourceFile,
  sheet = 0,
  header?: number,
): Mapping {
  const m = defaultMapping();
  m.sheet = sheet;
  const patterns = {
    date: /^(date|transaction date|posting date|invoice date|doc\.? date|document date|value date|التاريخ|تاريخ الحركة|تاريخ المستند|تاريخ القيد)$/i,
    reference:
      /^(reference|ref\.?|our ref\.?|your ref\.?|invoice|invoice no\.?|invoice number|document reference|document no\.?|doc\.? ref\.?|doc\.? no\.?|voucher|voucher no\.?|المرجع|رقم الفاتورة|رقم المستند|رقم السند|السند)$/i,
    description:
      /^(description|details|narration|particulars|memo|remarks|البيان|الوصف|التفاصيل|الشرح|ملاحظات)$/i,
    amount:
      /^(amount|signed amount|outstanding|remaining|value|net|net amount|charge|المبلغ|القيمة|المتبقي|الرصيد المتبقي|الصافي|صافي المبلغ|المبلغ الصافي)(?:\s*\([a-z]{3}\))?$/i,
    debit: /^(debit|dr\.?|مدين)(?:\s*\([a-z]{3}\))?$/i,
    credit: /^(credit|cr\.?|دائن)(?:\s*\([a-z]{3}\))?$/i,
    currencyColumn: currencyLabel,
  };
  const rows = file.sheets[sheet]?.rows ?? [];
  const headerRows = rows.slice(0, 100);
  // The FIRST plausible table is a barrier even when its money column is
  // unresolved. Skipping it for a more familiar later table can lose movements.
  const firstTable = headerRows.findIndex(
    (row) =>
      row.some((c) => headerMatches(patterns.date, c)) &&
      row.some((c) =>
        [
          patterns.reference,
          patterns.amount,
          patterns.debit,
          patterns.credit,
          /^(supplier ref(?:erence)?|مرجع المورد)$/i,
        ].some((pattern) => headerMatches(pattern, c)),
      ),
  );
  // A table under the company's own names: its first row that gives a day and
  // money, with a dated line among those below it.
  const ownNames = (row: string[]) =>
    mayNameDay(row) &&
    abbreviatedColumn(row, 'date') >= 0 &&
    (abbreviatedColumn(row, 'amount') >= 0 ||
      (abbreviatedColumn(row, 'debit') >= 0 &&
        abbreviatedColumn(row, 'credit') >= 0));
  const ownTable =
    firstTable >= 0
      ? -1
      : headerRows.findIndex(
          (row, i) =>
            ownNames(row) &&
            rows.slice(i + 1, i + 31).some((below) => statesDay(below)),
        );
  m.header =
    header ??
    (firstTable >= 0
      ? firstTable
      : ownTable >= 0
        ? ownTable
        : headerRows.reduce((best, row, i) => {
          const score = (r: string[]) =>
            r.filter((c) =>
              Object.values(patterns).some((p) => headerMatches(p, c)),
            ).length;
          return score(row) > score(rows[best] ?? []) ? i : best;
        }, 0));
  // That count can settle on a line whose description is "Invoice", or on a
  // title where no name is known at all.
  if (header === undefined && firstTable < 0 && ownTable < 0) {
    const above = headingAbove(rows);
    const settled = rows[m.header] ?? [];
    if (
      above >= 0 &&
      ((above < m.header && statesDay(settled)) ||
        settled.filter((cell) => cell.trim()).length < 3)
    )
      m.header = above;
  }
  // Compose only at the first plausible table, never skip an unresolved one.
  const sourceSheet = file.sheets[sheet];
  if (
    header === undefined &&
    firstTable >= 0 &&
    sourceSheet &&
    layeredHeaderView(sourceSheet, firstTable + 1)
  )
    m.header = firstTable + 1;
  // A heading printed again in better known words is not where the table begins:
  // the lines above it are its lines too.
  if (header === undefined) {
    const earlier = headingAbove(rows);
    if (earlier >= 0 && sameTable(rows, earlier, m.header)) m.header = earlier;
  }
  const derivedNames = sourceSheet ? headerLabels(sourceSheet, m.header) : [];
  // Headers printed by programs, tried only where the usual name is absent and
  // the sheet holds one table: beside a second table, a guess here would read
  // that table's rows under this one's columns.
  const isHeader = (row: string[]) =>
    row.some((c) => headerMatches(patterns.date, c)) &&
    row.some((c) =>
      [patterns.reference, patterns.amount, patterns.debit, patterns.credit].some(
        (pattern) => headerMatches(pattern, c),
      ),
    );
  const sameNames = (row: string[]) =>
    row.join('\u0000') === (rows[m.header] ?? []).join('\u0000');
  const oneTable = !rows
    .slice(m.header + 1)
    .some((row) => (isHeader(row) || ownNames(row)) && !sameNames(row));
  const otherNames: Partial<Record<keyof typeof patterns, RegExp>> = {
    date: /^(?:trans(?:action)?\.? date|trx date|gl date|bill date|entry date|تاريخ الفاتورة|تاريخ العملية|تاريخ السند)$/i,
    reference:
      /^(?:num|inv(?:oice)?\.? ?(?:#|num\.?|no\.?)|bill (?:no\.?|number|#)|document number|external document no\.?|vch\.? no\.?|رقم المرجع|رقم السند|رقم العملية)$/i,
    amount:
      /^(?:amount in local cur(?:rency|\.)?|amount in lc|invoice amount|total amount|amount \(gross\)|amt\.?|(?:amt|amount) sar|مبلغ الفاتورة|مبلغ الحركة)(?:\s*\([a-z]{3}\))?$/i,
  };
  for (const [key, regex] of Object.entries(patterns)) {
    const named = (pattern: RegExp) =>
      derivedNames.flatMap((c, index) =>
        (key === 'currencyColumn' ? scopeLabelMatches(pattern, c) : headerMatches(pattern, c))
          ? [index] : [],
      );
    const usual = named(regex);
    const other = otherNames[key as keyof typeof patterns];
    const candidates =
      usual.length || !other || !oneTable ? usual : named(other);
    m[key as keyof typeof patterns] =
      candidates.length === 1
        ? candidates[0]
        : candidates.length || !oneTable
          ? -1
          : abbreviatedColumn(derivedNames, key as keyof typeof patterns);
  }
  for (const key of ['date', 'description', 'amount'] as const)
    m[key] = overWeakName(derivedNames, key, m[key]);
  for (const key of ['date', 'amount'] as const)
    if (unknownRival(derivedNames, key, m[key], rows.slice(m.header + 1)))
      m[key] = -1;
  // Beside a tax, discount or gross column, "Net" is only part of the invoice. Which of
  // them the other party's report shows is the accountant's to say.
  if (
    m.amount >= 0 &&
    headerMatches(/^(?:net|net amount|الصافي|صافي المبلغ|المبلغ الصافي)(?:\s*\([a-z]{3}\))?$/i, derivedNames[m.amount]) &&
    derivedNames.some((name) =>
      /^(?:vat|tax|discount|gross|total|ضريبة|الضريبة|القيمة المضافة|(?:قيمة )?(?:ال)?خصم|الإجمالي|الاجمالي)(?=$|[\s\d(%])/i.test(normalizeHeaderLabel(name)),
    )
  )
    m.amount = -1;
  // "Amount" beside the tax and the total is the invoice before tax as often as
  // it is the movement.
  const says = (name: RegExp) =>
    derivedNames.some((label) => name.test(normalizeHeaderLabel(label)));
  if (
    m.amount >= 0 &&
    headerMatches(/^(?:amount|value|المبلغ|القيمة)(?:\s*\([a-z]{3}\))?$/i, derivedNames[m.amount]) &&
    says(/^(?:vat|tax|(?:قيمة )?(?:ال)?ضريبة|القيمة المضافة)(?=$|[\s\d(%_])/i) &&
    says(/^(?:total|gross|الإجمالي|الاجمالي|المجموع)(?=$|[\s(_])/i)
  )
    m.amount = -1;
  // Beside the charges and the payments, or the value of the movement itself,
  // what remains is a balance, not a movement.
  const named = (name: RegExp) =>
    derivedNames.some((label) => headerMatches(name, label));
  if (
    m.amount >= 0 &&
    headerMatches(/^(?:outstanding|remaining|المتبقي|الرصيد المتبقي)(?:\s*\([a-z]{3}\))?$/i, derivedNames[m.amount]) &&
    ((named(/^(?:charges|invoiced|المطالبات|الفواتير)$/i) &&
      named(/^(?:payments|paid|المدفوعات|المسدد)$/i)) ||
      named(/^(?:(?:transaction|movement) (?:amount|value)|(?:قيمة|مبلغ) (?:الحركة|العملية))$/i))
  )
    m.amount = -1;
  // Under any name, a column that moves by the figures of another is the balance.
  if (m.amount >= 0 && sourceSheet && runsOverOthers(sourceSheet, m.header, m.amount))
    m.amount = -1;
  if (m.reference < 0 && oneTable)
    m.reference = documentColumn(derivedNames, rows.slice(m.header + 1));
  // What was charged and what was paid, in two columns: both or neither.
  const sides =
    sourceSheet && m.debit < 0 && m.credit < 0
      ? chargeColumns(sourceSheet, m.header, derivedNames)
      : undefined;
  // An open-items report names what is left of each document: that counts.
  if (
    sides &&
    (m.amount < 0 || [...sides.charges, ...sides.payments].includes(m.amount))
  ) {
    m.amount = -1;
    if (sides.proven) [m.debit, m.credit] = [sides.charges[0], sides.payments[0]];
  }
  // An amount beside a debit and a credit is only the size of the document,
  // often in another currency.
  const chosen = m.debit >= 0 && m.credit >= 0;
  const parted =
    sourceSheet && !sides?.proven && (m.amount >= 0 || !chosen)
      ? sideColumns(sourceSheet, m.header, derivedNames, m.amount)
      : undefined;
  if (parted) {
    m.amount = -1;
    [m.debit, m.credit] = ((oneTable || chosen) && parted.pair) || [-1, -1];
  }
  // The statement's own arithmetic says which figures are the movements, where
  // no name does or the balance does not move by the one that was named.
  if (
    sourceSheet &&
    !sides?.proven &&
    (m.amount < 0
      ? m.debit < 0 || m.credit < 0
      : !movesBalance(sourceSheet, m.header, derivedNames, m.amount))
  ) {
    const proven =
      movedBy(sourceSheet, m.header, derivedNames) ??
      (m.amount < 0
        ? undefined
        : signedBeside(sourceSheet, m.header, derivedNames, m.amount));
    if (proven) {
      m.amount = 'amount' in proven ? proven.amount : -1;
      [m.debit, m.credit] =
        'pair' in proven ? bySide(derivedNames, proven.pair) : [-1, -1];
    }
  }
  if (sideBySide(derivedNames, rows.slice(m.header + 1)).length)
    m.date = m.reference = m.description = m.amount = m.debit = m.credit = -1;
  if (m.amount < 0 && m.debit >= 0 && m.credit >= 0) m.mode = 'split';
  // Meaning comes from explicit labels, never from the shape or uniqueness of
  // values: a decimal quantity is not evidence of a monetary amount.
  const names = derivedNames;
  const posting = names.flatMap((name, i) =>
    headerMatches(/^(posting date|تاريخ القيد)$/i, name) ? [i] : [],
  );
  if (
    m.date < 0 &&
    posting.length === 1 &&
    names.some((name) => headerMatches(/^AP voucher$/i, name)) &&
    names.every(
      (name, i) =>
        i === posting[0] ||
        !headerMatches(patterns.date, name) ||
        headerMatches(/^(invoice date|تاريخ المستند)$/i, name),
    )
  )
    m.date = posting[0];
  const supplierRefs = names.flatMap((name, i) =>
    headerMatches(
      /^(supplier ref(?:erence)?|supplier invoice(?: no\.?)?|مرجع المورد|رقم فاتورة المورد)$/i,
      name,
    )
      ? [i]
      : [],
  );
  if (supplierRefs.length === 1) m.reference = supplierRefs[0];
  // A label in a formula, hidden cell or unproved merge cannot auto-select a
  // column. Manual selection remains available and does not erase the issue.
  if (sourceSheet?.xlsxHeaders)
    for (const key of Object.keys(patterns) as (keyof typeof patterns)[])
      if (m[key] >= 0 && headerCellIssues(sourceSheet, m.header, m[key]).length)
        m[key] = -1;
  if (
    header === undefined &&
    sourceSheet &&
    firstTable >= 0 &&
    m.header === firstTable &&
    hasLayeredHeaderCandidate(sourceSheet, firstTable)
  ) {
    m.amount = m.debit = m.credit = -1;
  }
  if (m.amount < 0 && m.debit >= 0 && m.credit >= 0) m.mode = 'split';
  return m;
}
// A cell whose whole text is one of these names marks a total or balance line,
// not a transaction. Matching the entire cell keeps a description that merely
// mentions a balance from being excluded.
export function inlineBalanceSummary(row: string[], mapping: Mapping) {
  const nonempty = row.flatMap((value, column) =>
    value.trim() ? [{ value: value.trim(), column }] : [],
  );
  if (nonempty.length !== 1) return;
  const match = /^([^:：]+)[:：]\s*([^\s]+)(?:\s+([A-Za-z]{3}))?$/i.exec(
    nonempty[0].value,
  );
  if (!match) return;
  const label = normalizeHeaderLabel(match[1]);
  if (
    !/^(opening balance|closing (?:ap )?balance|الرصيد ال[اإأ]فتتاحي|الرصيد الختامي|رصيد [اإأ]فتتاحي|رصيد ختامي)$/i.test(
      label,
    )
  )
    return;
  try {
    parseMoney(match[2], mapping.numberFormat, 3);
  } catch {
    return;
  }
  return {
    label,
    amount: match[2],
    currency: match[3]?.toUpperCase(),
    column: nonempty[0].column,
    original: nonempty[0].value,
  };
}
// A label in a description/helper cell cannot erase a dated invoice. Only
// an isolated structural label, or the leading B/F opening record, qualifies.
const openingLine =
  /^(?:opening balance|balance b\/f|balance brought forward|الرصيد ال[اإأ]فتتاحي|رصيد [اإأ]فتتاحي|الرصيد السابق|رصيد سابق|رصيد ما قبله|رصيد [أا]ول المدة)$/i;
const openingText = (value: string) =>
  normalizeHeaderLabel(value.replace(/^\*+|\*+$/g, '')).replace(/ ?[:：]$/, '');
export function structuralSummaryLabel(
  row: string[],
  mapping: Mapping,
  headers: readonly string[],
  leading = false,
): string | undefined {
  const inline = inlineBalanceSummary(row, mapping);
  if (inline) return inline.label;
  const cells = row
    .map((value, column) => ({ value: value.trim(), column }))
    .filter((x) => x.value);
  const first = cells[0];
  if (!first) return;
  const date = row[mapping.date]?.trim() ?? '';
  const reference = row[mapping.reference]?.trim() ?? '';
  // A numeric reference is still a document identity. Consider explicit source
  // headers as well when reference mapping is absent or ambiguous.
  const referenceColumns = new Set(
    [
      mapping.reference,
      ...headers.flatMap((header, column) =>
        /^(?:reference|ref\.?|our ref\.?|your ref\.?|invoice|invoice no\.?|invoice number|document reference|document no\.?|doc\.? ref\.?|doc\.? no\.?|voucher|voucher no\.?|supplier ref(?:erence)?|supplier invoice(?: no\.?)?|customer ref\s*\/\s*po|المرجع|رقم الفاتورة|رقم المستند|رقم السند|السند|مرجع المورد|رقم فاتورة المورد)$/i.test(
          normalizeHeaderLabel(header),
        )
          ? [column]
          : [],
      ),
    ].filter((column) => column >= 0),
  );
  const references = [...referenceColumns]
    .map((column) => row[column]?.trim() ?? '')
    .filter(Boolean);
  const typeColumns = headers.flatMap((header, column) =>
    /^(type|doc type|document type|النوع|نوع المستند)$/i.test(
      normalizeHeaderLabel(header),
    )
      ? [column]
      : [],
  );
  const type =
    typeColumns.length === 1 ? (row[typeColumns[0]]?.trim() ?? '') : '';
  const openingType =
    /^(opening balance|balance b\/f|balance brought forward|الرصيد ال[اإأ]فتتاحي|رصيد [اإأ]فتتاحي)$/i;
  const closingType =
    /^(closing (?:ap )?balance|balance c\/f|balance carried forward|الرصيد الختامي|رصيد ختامي)$/i;
  const openingReference = /^(B\/F|B-F|BF|OPENING|[اإأ]فتتاحي)$/i;
  const closingReference = /^(C\/F|C-F|CF|CLOSING|ختامي)$/i;
  const balanceIdentity =
    leading &&
    openingType.test(normalizeHeaderLabel(type)) &&
    openingReference.test(normalizeHeaderLabel(reference))
      ? openingReference
      : closingType.test(normalizeHeaderLabel(type)) &&
          closingReference.test(normalizeHeaderLabel(reference))
        ? closingReference
        : undefined;
  if (
    balanceIdentity &&
    references.every((value) =>
      balanceIdentity.test(normalizeHeaderLabel(value)),
    )
  ) {
    // An explicit balance identity can have an as-of date, but a malformed date
    // must remain a parsing issue rather than being erased by classification.
    if (date) {
      try {
        parseDate(date, mapping.dateFormat);
      } catch {
        return;
      }
    }
    return type;
  }
  // Odoo prints "الرصيد الافتتاحي" where a document number belongs, with a date
  // and an amount. It is the balance brought forward, not a document, when it
  // opens the table and the running balance beside it is that same amount.
  if (
    leading &&
    date &&
    openingLine.test(openingText(reference)) &&
    references.every((value) => openingLine.test(openingText(value)))
  ) {
    const running = headers.flatMap((header, column) =>
      headerMatches(/^(?:(?:running )?balance|الرصيد)$/i, header)
        ? [column]
        : [],
    );
    const stated = (
      mapping.mode === 'split'
        ? [mapping.debit, mapping.credit]
        : [mapping.amount]
    )
      .map((column) => row[column]?.trim() ?? '')
      .filter((value) => value && !/^[-–—−]$|^0+(?:[.,]0+)?$/.test(value));
    if (
      running.length === 1 &&
      stated.length === 1 &&
      (row[running[0]]?.trim() ?? '').replace(/^[-−]/, '') ===
        stated[0].replace(/^[-−]/, '')
    )
      try {
        parseDate(date, mapping.dateFormat);
        return openingText(reference);
      } catch {
        return;
      }
  }
  // A statement may put Amount before Description. Only an explicitly mapped
  // description label can qualify in that position; arbitrary helper text cannot.
  // A right-to-left table leads each row from the right: an Arabic label there
  // is the row's last cell in column order, and is checked as one that is not
  // first (every other cell an untouched amount).
  // A dated opening line of zero hides nothing. One with an amount could be a
  // movement someone described that way, so it stays for the accountant.
  // Only the starred form a program prints: a plain label may be a person's.
  const opening = cells.find(
    (cell) =>
      /^\*{2,}.+\*{2,}$/.test(cell.value) &&
      openingLine.test(openingText(cell.value)),
  );
  if (
    leading &&
    opening &&
    opening.column !== mapping.date &&
    date &&
    !references.length &&
    cells.every(
      (cell) =>
        cell === opening ||
        cell.column === mapping.date ||
        isSideCell(headers[cell.column] ?? '', cell.value) ||
        /^(?:[-–—−]|[0٠۰]+(?:[.,٫][0٠۰]+)?)$/.test(
          splitAmountCurrency(splitAmountSide(cell.value).text).text,
        ),
    )
  )
    try {
      parseDate(date, mapping.dateFormat);
      return openingText(opening.value);
    } catch {
      return;
    }
  // A balance under its full name with its figure beside it, and nothing else
  // on the line: no column they stand in makes a document of it.
  if (
    cells.length === 2 &&
    balanceIdentityLabel.test(openingText(first.value)) &&
    /\d/.test(latinDigits(cells[1].value))
  )
    try {
      parseMoney(
        splitAmountSide(cells[1].value).text,
        mapping.numberFormat,
        3,
      );
      return first.value;
    } catch {
      return;
    }
  const last = cells[cells.length - 1];
  const labelCell = summaryLabel.test(normalizeHeaderLabel(first.value))
    ? first
    : /\p{Script=Arabic}/u.test(last.value) &&
        summaryLabel.test(normalizeHeaderLabel(last.value))
      ? last
      : cells.find(
        (cell) =>
          cell.column === mapping.description &&
          headerMatches(
            /^(description|details|narration|particulars|memo|remarks|البيان|الوصف|التفاصيل|الشرح|ملاحظات)$/i,
            headers[cell.column] ?? '',
          ) &&
          summaryLabel.test(normalizeHeaderLabel(cell.value)),
      );
  if (!labelCell) return;
  // Date-like punctuation is also accepted by simpleValue below. Check mapped
  // identities first, so changing column order cannot erase a dated transaction.
  // Nonempty malformed dates are retained for normal parsing for the same reason.
  if (
    (date && date !== labelCell.value) ||
    references.some((value) => value !== labelCell.value)
  )
    return;
  // The side of a balance ("1,000.00 Cr", or D in a D/C column) belongs to it.
  const isSide = (cell: { value: string; column: number }) =>
    isSideCell(headers[cell.column] ?? '', cell.value);
  const simpleValue = (value: string) =>
    /^[A-Z]{3}$/.test(value) ||
    /^[()\s+−\-0-9٠-٩۰-۹.,٬٫]+$/.test(splitAmountSide(value).text);
  if (
    cells.every(
      (cell) =>
        cell.value === labelCell.value || isSide(cell) || simpleValue(cell.value),
    )
  )
    if (labelCell === first) return labelCell.value;
    else {
      // The new column-order path must not turn malformed amounts into excluded
      // rows. Check untouched numeric tokens; never normalize their characters.
      try {
        for (const cell of cells) {
          if (cell === labelCell || isSide(cell) || /^[A-Z]{3}$/.test(cell.value))
            continue;
          parseMoney(splitAmountSide(cell.value).text, mapping.numberFormat, 3);
        }
        return labelCell.value;
      } catch {
        return;
      }
    }
}
/** Cheap pre-filter for structuralSummaryLabel, and deliberately permissive:
 * it must never reject a row that the full check would classify. Only rows
 * carrying the total/balance vocabulary can ever produce a label, so an ordinary
 * movement row is spared the repeated per-reading checks in format inference. */
export function mayCarrySummaryLabel(row: string[]): boolean {
  return row.some((value) => {
    const label = normalizeHeaderLabel(value);
    if (!label) return false;
    if (summaryLabel.test(label) || balanceIdentityLabel.test(label))
      return true;
    const colon = label.search(/[:：]/);
    return colon > 0 && summaryLabel.test(label.slice(0, colon).trim());
  });
}
const balanceIdentityLabel =
  /^(opening balance|balance b\/f|balance brought forward|closing (?:ap )?balance|balance c\/f|balance carried forward|الرصيد ال[اإأ]فتتاحي|رصيد [اإأ]فتتاحي|الرصيد الختامي|رصيد ختامي)$/i;
export function nonFinancialFooter(row: string[]): boolean {
  const nonempty = [...new Set(row.map((v) => v.trim()).filter(Boolean))];
  if (
    row.filter((value) => value.trim()).length === 1 &&
    /^(?:Page|صفحة|الصفحة)\s+[1-9]\d*(?:\s+(?:of|من)\s+[1-9]\d*)?$/i.test(
      latinDigits(nonempty[0] ?? ''),
    )
  )
    return true;
  return (
    nonempty.length === 1 &&
    !/[0-9٠-٩۰-۹]/.test(nonempty[0]) &&
    /^(?:This (?:document|export|statement) (?:contains|is) .{20,}|(?:هذا المستند|هذا التقرير) .{20,})[.!؟]?$/i.test(
      nonempty[0],
    )
  );
}
const scopeColumnPatterns = {
  supplierName:
    /^(?:(?:supplier|vendor)(?: (?:legal )?name(?: \(english\))?)?|المورد|اسم المورد(?: القانوني| بالإنجليزية)?)$/i,
  entityName:
    /^(?:entity|legal entity|customer name|buyer name|الجهة القانونية|الكيان القانوني|اسم العميل)$/i,
  supplierCode: /^(?:(?:supplier|vendor) (?:code|id|no|number)|رمز المورد|رقم المورد)$/i,
  companyCode: companyCodeLabel,
  ledgerId: ledgerIdLabel,
  vendorAccount: /^(?:vendor account|رقم حساب المورد)$/i,
  supplierStatementAccount:
    /^(?:customer account|customer a\/c|supplier statement account|حساب العميل)$/i,
  apControlAccount:
    /^(?:ap control account|control account|حساب مراقبة الموردين)$/i,
  currency: currencyLabel,
};
const identityKey = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toUpperCase();

// Explicit financial labels constrain the user's mapping. Equal numbers cannot
// make invoice principal, open remaining, payments, and running balances equal
// accounting concepts. Unlabelled/generic Amount remains governed by report type.
function incompatibleAmountMeaning(
  header: string,
  reportType: Mapping['reportType'],
): boolean {
  const parts = header
    .trim()
    .replace(/\([A-Za-z]{3}\)/g, '')
    .split(/\s+\/\s+|\s*\|\s*/)
    .map((part) => part.trim());
  const nonMovement =
    /^(?:running(?: ap)? balance|cumulative balance|paid(?: amount)?|amount paid|الرصيد الجاري|الرصيد المتحرك|الرصيد التراكمي|المبلغ المدفوع|المدفوع|\d+\s*[-–—]\s*\d+(?:\s*days?)?|\d+\s*\+\s*(?:days?)?)$/i;
  const original =
    /^(?:original(?: document| invoice)? amount|invoice amount|document amount|gross amount|أصل مبلغ المستند|اصل مبلغ المستند|مبلغ الفاتورة|أصل الفاتورة|اصل الفاتورة)$/i;
  const remaining =
    /^(?:outstanding(?: amount| balance)?|remaining(?: amount| balance)?|balance(?: due)?|open amount|unpaid(?: amount)?|المتبقي|المبلغ المتبقي|الرصيد|الرصيد المتبقي|المبلغ غير المسدد)$/i;
  return parts.some(
    (part) =>
      nonMovement.test(part) ||
      (reportType === 'open-items'
        ? original.test(part)
        : remaining.test(part)),
  );
}

/** A register grouped by party writes its name once, on a line of its own above
 * the movements, and leaves the column empty beside them. That line names the
 * party of all of them only when it is the one name in the column: anything
 * else there must be a total, plain or of that same party. */
function groupHeading(
  sheet: SheetData,
  mapping: Mapping,
  column: number,
  movements: readonly { row: number }[],
): { row: number } | undefined {
  const cell = (rn: number) => sheet.rows[rn - 1]?.[column]?.trim() ?? '';
  if (!movements.length || movements.some(({ row }) => cell(row))) return;
  const first = Math.min(...movements.map(({ row }) => row));
  let heading = 0;
  for (let rn = mapping.header + 2; rn <= sheet.rows.length; rn++) {
    const value = cell(rn);
    if (!value) continue;
    if (!heading) {
      if (
        rn > first ||
        summaryLabel.test(normalizeHeaderLabel(value)) ||
        sheet.hiddenRows.includes(rn) ||
        sheet.rows[rn - 1].some((v, i) => i !== column && v.trim())
      )
        return;
      heading = rn;
      continue;
    }
    const total = value.replace(
      /^(?:grand total|total|الإجمالي|إجمالي|المجموع|مجموع)(?:\s*[-:–]\s*|\s+|$)/i,
      '',
    );
    if (total === value || (total && identityKey(total) !== identityKey(cell(heading))))
      return;
  }
  return heading ? { row: heading } : undefined;
}

function enforceSourceScope(
  file: SourceFile,
  mapping: Mapping,
  scope: Scope,
  result: SourceResult,
  side: 'supplier' | 'ledger',
) {
  const sheet = file.sheets[mapping.sheet];
  const metadata = result.metadata!;
  const labels = headerLabels(sheet, mapping.header);
  for (const [field, pattern] of Object.entries(scopeColumnPatterns)) {
    const key = field as keyof typeof scopeColumnPatterns;
    // In the AP ledger Partner names the vendor. In a supplier-issued
    // statement it may instead name the buyer.
    const columns = labels.flatMap((header, column) =>
      scopeLabelMatches(pattern, header) ||
      (side === 'ledger' && key === 'supplierName' &&
        scopeLabelMatches(/^partner(?: name)?$/i, header)) ? [column] : [],
    );
    if (!columns.length) continue;
    const values = new Map<string, string>();
    if (metadata[key]) values.set(identityKey(metadata[key]), metadata[key]);
    let invalid = columns.some(
      (column) => headerCellIssues(sheet, mapping.header, column).length,
    );
    const rowsInScope = sourceRowsForScope(result);
    const group =
      key === 'supplierName' && columns.length === 1
        ? groupHeading(sheet, mapping, columns[0], rowsInScope)
        : undefined;
    for (const transaction of rowsInScope)
      for (const column of columns) {
        const rn = group?.row ?? transaction.row;
        const rawValue = sheet.rows[rn - 1][column]?.trim() ?? '';
        if (
          !rawValue ||
          sheet.cellIssues?.[`${rn}:${column + 1}`]?.length ||
          sheet.referenceIssues?.[`${rn}:${column + 1}`]?.length ||
          (!sheet.cellIssues && sheet.formulaRows.includes(rn))
        ) {
          invalid = true;
          continue;
        }
        const value = key === 'currency' ? rawValue.toUpperCase() : rawValue;
        if (!values.has(identityKey(value)))
          metadata.evidence.push({
            field: key,
            value,
            sheet: sheet.name,
            row: rn,
            column: column + 1,
            originalValue: rawValue,
            method: 'literal',
            ...(transaction.sourcePage ? { page: transaction.sourcePage } : {}),
          });
        values.set(identityKey(value), value);
      }
    if (
      invalid ||
      values.size !== 1 ||
      (key === 'currency' && [...values.values()][0] !== scope.currency)
    ) {
      result.errors.push({
        row: 0,
        message: `نطاق غير متحقق في عمود ${headerLabels(sheet, mapping.header)[columns[0]]}: توجد قيم ناقصة أو متعارضة أو أكثر من نطاق. افصل نطاق المورد والجهة والحساب والعملة قبل المطابقة.`,
      });
    } else metadata[key] = [...values.values()][0];
  }
  if (
    metadata.warnings.some((warning) =>
      /^METADATA_CONFLICT: (?:supplierName|entityName|supplierCode|companyCode|ledgerId|vendorAccount|supplierStatementAccount|apControlAccount)$/.test(
        warning,
      ),
    )
  )
    result.errors.push({
      row: 0,
      message:
        'هوية المورد أو الجهة أو الحساب متعارضة داخل المصدر. لا يمكن اعتماد نطاق موحد.',
    });
  if (metadata.warnings.some((warning) => warning.startsWith('CURRENCY_INVALID:')))
    result.errors.push({
      row: 0,
      message:
        'عملة المصدر المعلنة غير صالحة؛ لا يجوز استبدالها بعملة النطاق دون تحقق.',
    });
  if (
    metadata.warnings.some((warning) =>
      warning.startsWith('BALANCE_CURRENCY_MISMATCH:'),
    )
  )
    result.errors.push({
      row: 0,
      message:
        'عملة رصيد المصدر لا تطابق نطاق المقارنة؛ إدخال رصيد يدوي لا يلغي هذا التعارض.',
    });
}
const beforePeriod = 'قبل بداية الفترة المؤكدة';
export function repeatsHeaderRow(
  row: string[],
  headerRow: readonly string[] | undefined,
): boolean {
  return (
    !!headerRow &&
    row.length === headerRow.length &&
    headerRow.some((value) => value.trim()) &&
    row.every((value, i) => value.trim() === headerRow[i].trim())
  );
}
/** Rows of a PDF page banner that is repeated verbatim above the table header.
 * A statement reprints its title, currency, period and sign note on every page.
 * They are structural, never transactions, and both the normalizer and format
 * inference must agree on them: one banner fragment read into the date column
 * is enough to make an otherwise readable statement look unprovable.
 * Structural only when the row repeats the original pre-header prefix exactly,
 * precedes an identical table header on that page, and carries no
 * amount/identity pair. It marks rows; it never removes or rewrites one.
 */
export function repeatedPageMetadataRows(
  file: SourceFile,
  sheet: SheetData,
  mapping: Mapping,
): Set<number> {
  const rowNumbers = new Set<number>();
  if (
    !file.pdf ||
    !sheet.rowPages ||
    !Number.isInteger(mapping.header) ||
    mapping.header < 0 ||
    mapping.header >= sheet.rows.length
  )
    return rowNumbers;
  const headerRow = headerLabels(sheet, mapping.header);
  const signature = (row: string[], page?: number) => {
    const values = row.map((value) => value.trim());
    // A manually excluded page title may print the actual page counter. Only
    // that counter can vary; every other literal, column and table header stays
    // identical to the original preamble. No amount/identity pair is waived.
    if (page && values.filter(Boolean).length === 1) {
      const column = values.findIndex(Boolean);
      const match = /^(.*\p{L}[^\p{Nd}]*\s)([0-9]+)$/u.exec(values[column]);
      if (match && Number(match[2]) === page)
        values[column] = `${match[1]}<page-counter>`;
    }
    return JSON.stringify(values);
  };
  const prefix = new Set(
    sheet.rows.slice(0, mapping.header).map((row) => signature(row)),
  );
  const numberedPrefix = new Set(
    sheet.rows
      .slice(0, mapping.header)
      .map((row, index) => signature(row, sheet.rowPages![String(index + 1)])),
  );
  const pages = new Map<number, number[]>();
  sheet.rows.forEach((_, index) => {
    const page = sheet.rowPages![String(index + 1)];
    if (page !== undefined) {
      const indexes = pages.get(page);
      if (indexes) indexes.push(index);
      else pages.set(page, [index]);
    }
  });
  for (const [page, rows] of pages) {
    if (page === sheet.rowPages[String(mapping.header + 1)]) continue;
    const headerIndex = rows.find((index) =>
      repeatsHeaderRow(sheet.rows[index], headerRow),
    );
    if (headerIndex === undefined) continue;
    for (const index of rows) {
      if (index >= headerIndex) break;
      const row = sheet.rows[index];
      const amountPresent = (
        mapping.mode === 'signed'
          ? [mapping.amount]
          : [mapping.debit, mapping.credit]
      ).some((column) => column >= 0 && (row[column] ?? '').trim());
      const identityPresent = [mapping.date, mapping.reference].some(
        (column) => column >= 0 && (row[column] ?? '').trim(),
      );
      if (
        (prefix.has(signature(row)) ||
          (mapping.excluded[String(index + 1)]?.trim() &&
            numberedPrefix.has(signature(row, page)))) &&
        !(amountPresent && identityPresent)
      )
        rowNumbers.add(index + 1);
    }
  }
  return rowNumbers;
}
/** A fingerprint of a sheet's cells, for files read without a SHA-256. It
 * only tells two sides apart; nothing is approved or rejected on it alone. */
function sheetFingerprint(sheet: SourceFile['sheets'][number] | undefined) {
  const text = JSON.stringify(sheet?.rows ?? []);
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16)}${(h1 >>> 0).toString(16)}:${text.length}`;
}
export function normalizeSource(
  source: SourceFile,
  mapping: Mapping,
  scope: Scope,
  side: 'supplier' | 'ledger',
  /** Proven from both files: see supplier-reconciliation.ts. */
  internalNumbers = false,
): SourceResult {
  assertNativeAccountingSource(source);
  assertVisualAccountingReading(source, mapping, scope, side);
  validateScope(scope);
  if (
    ![0, 2, 3].includes(scope.decimals) ||
    ![1, -1].includes(mapping.multiplier) ||
    !['signed', 'split'].includes(mapping.mode) ||
    !['dot', 'comma'].includes(mapping.numberFormat) ||
    !['ymd', 'dmy', 'mdy'].includes(mapping.dateFormat) ||
    !['transactions', 'open-items'].includes(mapping.reportType)
  )
    throw new Error('إعدادات القراءة غير صالحة');
  if (!Number.isInteger(mapping.sheet) || mapping.sheet < 0)
    throw new Error('ورقة غير صالحة');
  const printed = source.sheets[mapping.sheet];
  if (!printed) throw new Error('ورقة غير موجودة');
  if (
    !mapping.excluded ||
    typeof mapping.excluded !== 'object' ||
    Array.isArray(mapping.excluded) ||
    Object.entries(mapping.excluded).some(
      ([row, reason]) =>
        !/^[1-9]\d*$/.test(row) ||
        Number(row) > printed.rows.length ||
        typeof reason !== 'string' ||
        !reason.trim(),
    )
  )
    throw new Error(
      'تعذر استبعاد الصف. اختر صفًا موجودًا واكتب سببًا واضحًا للاستبعاد.',
    );
  const file = withConfirmedDays(source, mapping, scope.decimals);
  const sheet = file.sheets[mapping.sheet];
  if (
    !Number.isInteger(mapping.header) ||
    mapping.header < 0 ||
    mapping.header >= sheet.rows.length
  )
    throw new Error('صف العناوين غير صالح');
  const width = headerLabels(sheet, mapping.header).length;
  for (const col of [
    mapping.date,
    mapping.reference,
    mapping.description,
    mapping.currencyColumn,
    ...(mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit]),
  ])
    if (!Number.isInteger(col) || col < -1 || col >= width)
      throw new Error('العمود المختار خارج نطاق صف العناوين');
  const result: SourceResult = {
    transactions: [],
    excluded: [],
    errors: [],
    warnings: [],
    total: 0,
    opening: null,
    closing: null,
    balanceValid: false,
    rowCount: 0,
    mapping,
    sourceName: file.name,
    sourceHash: file.sha256,
    sourceOrigin: file.visual
      ? `visual-pixels:${file.visual.table.image.pixelSha256}#1`
      : `${file.sha256 ?? `content:${sheetFingerprint(file.sheets[mapping.sheet])}`}#${mapping.sheet}`,
  };
  if (
    mapping.mode === 'signed' &&
    incompatibleAmountMeaning(
      headerLabels(sheet, mapping.header)[mapping.amount] ?? '',
      mapping.reportType,
    )
  )
    result.errors.push({
      row: 0,
      message:
        'معنى عمود المبلغ لا يوافق نوع التقرير: أصل المستند والمتبقي والمدفوع والرصيد الجاري حقول مختلفة. حدد حقل المبلغ الموافق لنوع التقرير.',
    });
  if (file.pdf && mapping.pdfReviewed !== true)
    throw new Error(
      'راجع الصفوف المستخرجة من PDF مع الملف الأصلي، ثم أكد اكتمال المراجعة.',
    );
  const selected = [
    mapping.date,
    mapping.reference,
    mapping.description,
    mapping.currencyColumn,
    ...(mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit]),
  ].filter((i) => i >= 0);
  if (new Set(selected).size !== selected.length)
    throw new Error('لا يمكن تعيين العمود نفسه لأكثر من حقل');
  if (
    mapping.date < 0 ||
    (mapping.mode === 'signed'
      ? mapping.amount < 0
      : mapping.debit < 0 || mapping.credit < 0)
  )
    throw new Error('حدد أعمدة التاريخ والمبلغ أو المدين والدائن');
  // Currency in a selected value header is evidence, not decorative text.
  for (const column of mapping.mode === 'signed'
    ? [mapping.amount]
    : [mapping.debit, mapping.credit]) {
    const codes = headingCurrencies(
      headerLabels(sheet, mapping.header)?.[column] ?? '',
    );
    if (codes.some((code) => code !== scope.currency.toUpperCase()))
      throw new Error('عملة عنوان المبلغ لا تطابق العملة المؤكدة');
  }
  const stale = staleAnswer(source, mapping, scope.decimals);
  if (stale) result.errors.push({ row: 0, message: stale });
  const { datesAbove, lowers } = (!stale && mapping.confirmed) || {};
  if (datesAbove)
    result.warnings.push(
      `الصفوف ${listed(datesAbove)} مكتوبة بلا تاريخ، فأخذت التاريخ المكتوب فوقها بتأكيدك.`,
    );
  if (lowers)
    result.warnings.push(
      `الصفوف ${listed(lowers)} سداد أو إشعارات مكتوبة دون سالب، فطُرحت بتأكيدك.`,
    );
  const gaps = sideBySide(
    headerLabels(sheet, mapping.header),
    sheet.rows.slice(mapping.header + 1),
  );
  if (gaps.length) {
    const tables = new Set(
      [
        mapping.date,
        mapping.reference,
        ...(mapping.mode === 'signed'
          ? [mapping.amount]
          : [mapping.debit, mapping.credit]),
      ].flatMap((column) =>
        column < 0 ? [] : [gaps.filter((gap) => gap < column).length],
      ),
    );
    if (tables.size > 1)
      result.errors.push({
        row: 0,
        message:
          'في الورقة جدولان متجاوران، والأعمدة المختارة من الاثنين معًا. اختر أعمدة جدول واحد.',
      });
    else
      result.warnings.push(
        'في الورقة جدولان متجاوران، وقُرئ الجدول المختار وحده. تأكد أن الآخر لا يخص هذه المطابقة.',
      );
  }
  const marks = amountMarks(sheet, mapping);
  if (marks.problem) result.errors.push({ row: 0, message: marks.problem });
  if (marks.doubt) result.warnings.push(marks.doubt);
  if (marks.falls)
    result.warnings.push(
      `إشارة المبالغ في الملف لا تبيّن اتجاهها، فأُخذ اتجاه كل مبلغ من الرصيد المكتوب بجانبه. الصفوف ${listed(marks.falls)} تنقص الرصيد. راجعها.`,
    );
  const cutoff = parseDate(scope.cutoff, 'ymd');
  result.metadata = extractStatementMetadata(file, mapping, scope);
  enforceDeclaredReport(file, mapping, result);
  result.warnings.push(...result.metadata.warnings);
  const periodEvidenceValid = !result.metadata.warnings.some((warning) =>
    /^PERIOD_INVALID:|^METADATA_CONFLICT: period(?:Start|End)$/.test(warning),
  );
  let start = '';
  if (mapping.periodStart) start = parseDate(mapping.periodStart, 'ymd');
  else if (periodEvidenceValid) start = result.metadata.periodStart;
  if (start && start > cutoff)
    throw new Error('بداية الفترة تأتي بعد تاريخ المقارنة');
  const get = (row: string[], col: number) =>
    col < 0 ? '' : (row[col] ?? '').trim();
  const headerRow = headerLabels(sheet, mapping.header);
  // Astra 0.4.6: the amount-basis column keeps a movement amount from being read
  // as an original or remaining balance that the report type does not support.
  const assignments = headerRow.flatMap((value, index) =>
    headerMatches(/^(?:assignment(?: (?:no|number))?|(?:رقم )?التخصيص)$/i, value)
      ? [index]
      : [],
  );
  const assigned = assignments.length === 1 ? assignments[0] : -1;
  const amountBasisColumns = headerRow.flatMap((value, index) =>
    headerMatches(
      /^(?:amount basis|value basis|أساس المبلغ|اساس المبلغ)$/i,
      value,
    )
      ? [index]
      : [],
  );
  if (amountBasisColumns.length > 1)
    result.errors.push({
      row: 0,
      message:
        'أكثر من عمود يحدد أساس المبلغ. يلزم توضيح معنى المبالغ قبل المقارنة.',
    });
  const repeatedHeader = (row: string[]) => repeatsHeaderRow(row, headerRow);
  const repeatedPageMetadata = repeatedPageMetadataRows(file, sheet, mapping);
  // An isolated balance is not a continuation of a reference. Require the
  // metadata reader to have verified its exact cell, currency and precision.
  const verifiedBalances = new Set<number>();
  if (sheet.rowPages) {
    for (const ev of result.metadata.evidence) {
      if ((ev.field === 'openingBalance' || ev.field === 'closingBalance') &&
          result.metadata[ev.field] === ev.value && ev.method === 'literal' &&
          ev.column === mapping.reference + 1 &&
          inlineBalanceSummary(sheet.rows[ev.row - 1], mapping))
        verifiedBalances.add(ev.row);
    }
  }
  const firstBodyRow = sheet.rows.findIndex((values, i) =>
    i > mapping.header && values.some(v => v.trim()),
  );
  const formulaRows = new Set(sheet.formulaRows);
  const hiddenRows = new Set(sheet.hiddenRows);
  let negativeRows: ReturnType<typeof negativeSides> | undefined;
  const negatives = () => (negativeRows ??= negativeSides(sheet, mapping));
  const moving = new Set<number>();
  const nonMovements = provenNonMovements(file, mapping, scope.decimals, moving);
  const readReferences = createReferenceReader(sheet, mapping);
  // The row of a second heading that puts another figure in an amount column.
  let changed = 0;
  for (let i = 0; i < sheet.rows.length; i++) {
    const row = sheet.rows[i];
    const rn = i + 1;
    if (i <= mapping.header) {
      result.excluded.push({
        row: rn,
        reason: i === mapping.header ? 'صف العناوين المؤكد' : 'قبل صف العناوين',
        kind: 'non-movement',
        values: row,
      });
      continue;
    }
    result.rowCount++;
    changed = changedHeading(row, headerRow, mapping) ? rn : keepsHeading(row, mapping) ? 0 : changed;
    let references: ReturnType<typeof readReferences> | undefined;
    try {
      const visualRow = file.visual?.table.rows[i - 1];
      if (visualRow?.disposition === 'non-movement') {
        const proven = visualNonMovementProven(file, i - 1, mapping);
        result.excluded.push({
          row: rn,
          kind: proven ? 'non-movement' : 'manual',
          reason: visualRow.note,
          values: row,
          ...(proven ? {} : {
            isolation: visualRowFactsRetained(file, i - 1)
              ? safeReferenceEnvelope(sheet, mapping, row, rn,
                readReferences(row, rn))
              : undefined,
          }),
        });
        continue;
      }
      if (file.visual) {
        references = readReferences(row, rn);
        if (sheet.rowIssues?.[rn]?.length) throw new Error(sheet.rowIssues[rn].join('; '));
      }
      // A statement's own totals and its headers repeated on each page are not
      // transactions. Exclude them with a recorded reason instead of demanding a
      // typed justification per row; they stay listed, counted and exported.
      const label = structuralSummaryLabel(
        row,
        mapping,
        headerRow,
        firstBodyRow === -1 || i <= firstBodyRow,
      );
      const unsafeLabel =
        label &&
        row.some(
          (value, column) =>
            (value.trim() === label ||
              inlineBalanceSummary(row, mapping)?.column === column) &&
            ((sheet.cellIssues?.[`${rn}:${column + 1}`] ?? []).some(
              (issue) => !issue.startsWith('خلية مدمجة في '),
            ) ||
              sheet.referenceIssues?.[`${rn}:${column + 1}`]?.length),
        );
      const structuralReadingSafe =
        !row.slice(headerRow.length).some((value) => value.trim()) &&
        !hiddenRows.has(rn) &&
        !unsafeLabel &&
        !(sheet.rowIssues?.[rn] ?? []).some(
          (issue) => !issue.startsWith('نص يعبر حد عمود؛'),
        );
      const wholeTextRowSafe = (allowTextLayout = false) =>
        structuralReadingSafe &&
        !formulaRows.has(rn) &&
        !(sheet.rowIssues?.[rn] ?? []).some(
          (issue) => !(allowTextLayout && issue.startsWith('نص يعبر حد عمود؛')),
        ) &&
        row.every(
          (_, column) =>
            !(sheet.cellIssues?.[`${rn}:${column + 1}`] ?? []).some(
              (issue) =>
                !(allowTextLayout && issue.startsWith('خلية مدمجة في ')),
            ) && !sheet.referenceIssues?.[`${rn}:${column + 1}`]?.length,
        );
      if (repeatedPageMetadata.has(rn) && wholeTextRowSafe(true)) {
        result.excluded.push({
          row: rn,
          reason:
            'بيانات رأس صفحة متكررة حرفيًا قبل عنوان الجدول المطابق — محفوظة في المصدر',
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      if (!file.visual && label && structuralReadingSafe && !moving.has(rn)) {
        result.excluded.push({
          row: rn,
          reason: `صف إجمالي أو رصيد — استُبعد تلقائيًا («${label.trim()}»)`,
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      if (!file.visual && nonFinancialFooter(row) && wholeTextRowSafe(true)) {
        result.excluded.push({
          row: rn,
          reason:
            'تذييل نصي أو ترقيم صفحة مستقل بلا بيانات حركة — استُبعد تلقائيًا',
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      if (!file.visual && repeatedHeader(row) && wholeTextRowSafe()) {
        result.excluded.push({
          row: rn,
          reason: 'صف عناوين مُكرر — استُبعد تلقائيًا',
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      // A line in another currency is none of this statement's, balance or not.
      const proof =
        [scope.currency.toUpperCase(), ''].includes(
          get(row, mapping.currencyColumn).toUpperCase(),
        ) && nonMovements.get(rn);
      if (proof) {
        result.excluded.push({
          row: rn,
          reason: proof,
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      if (mapping.excluded[String(rn)]?.trim()) {
        result.excluded.push({
          row: rn,
          reason: mapping.excluded[String(rn)],
          kind:
            row.every((value) => !value.trim()) && wholeTextRowSafe()
              ? 'non-movement'
              : 'manual',
          isolation: safeReferenceEnvelope(
            sheet,
            mapping,
            row,
            rn,
            readReferences(row, rn),
            true,
          ),
          values: row,
        });
        continue;
      }
      if (
        row
          .slice(headerLabels(sheet, mapping.header)?.length ?? 0)
          .some((v) => v.trim())
      )
        throw new Error(
          'توجد قيم إضافية خارج أعمدة العناوين. تحقق من فاصل CSV وترتيب بيانات الصف.',
        );
      references = readReferences(
        row,
        rn,
        verifiedBalances,
        side,
        internalNumbers,
      );
      if (sheet.rowIssues?.[rn]?.length)
        throw new Error(sheet.rowIssues[rn].join('؛ '));
      const amounts =
        mapping.mode === 'split'
          ? [mapping.debit, mapping.credit]
          : [mapping.amount];
      const mappedIssues = selected.flatMap((column) =>
        amounts.includes(column) && column !== mapping.reference
          ? amountIssues(sheet, rn, column)
          : (sheet.cellIssues?.[`${rn}:${column + 1}`] ?? []),
      );
      if (mapping.reference >= 0)
        mappedIssues.push(
          ...(sheet.referenceIssues?.[`${rn}:${mapping.reference + 1}`] ?? []),
        );
      if (mappedIssues.length) throw new Error(mappedIssues.join('؛ '));
      // Older in-memory sources have only row-level formula metadata. Parsed
      // Excel files carry precise cell issues, including formulas, instead.
      if (!sheet.cellIssues && formulaRows.has(rn))
        throw new Error(
          'الصف يحتوي معادلة. استخدم نسخة موثوقة بقيم ثابتة، أو استبعد الصف مع توضيح السبب.',
        );
      if (file.visual && row.every((v) => !v.trim())) throw new Error('صف صورة غير مقروء');
      if (row.every((v) => !v.trim())) {
        result.excluded.push({
          row: rn,
          reason: 'صف فارغ',
          kind: 'non-movement',
          values: row,
        });
        continue;
      }
      if (hiddenRows.has(rn))
        result.warnings.push(`الصف ${rn} مخفي في المصدر وأُدرج في المقارنة`);
      if (changed)
        throw new Error(
          `عناوين الأعمدة تغيّرت في الصف ${changed}، فصار في عمود المدين أو الدائن أو المبلغ رقم آخر. لم يُقرأ ما بعده بالترتيب الأول. وحّد ترتيب الأعمدة في الملف ثم أعد رفعه.`,
        );
      if (!get(row, mapping.date))
        throw new Error(
          'خلية التاريخ فارغة في هذا السطر. إن كان تاريخه هو المكتوب في سطر فوقه فاكتبه في الملف، وإن لم يكن حركة فاستبعده مع توضيح السبب.',
        );
      const date = parseDate(get(row, mapping.date), mapping.dateFormat);
      if (
        date > cutoff ||
        (mapping.reportType === 'transactions' && start && date < start)
      ) {
        result.excluded.push({
          row: rn,
          reason:
            date > cutoff ? 'بعد تاريخ المقارنة' : beforePeriod,
          kind: 'outside-period',
          isolation: safeReferenceEnvelope(sheet, mapping, row, rn, references),
          values: printed.rows[i],
        });
        continue;
      }
      if (
        mapping.currencyColumn >= 0 &&
        get(row, mapping.currencyColumn).toUpperCase() !==
          scope.currency.toUpperCase()
      )
        throw new Error('عملة الصف لا تطابق العملة المؤكدة');
      if (
        result.metadata.currency &&
        result.metadata.currency !== scope.currency
      )
        throw new Error(
          'عملة المصدر المعلنة لا تطابق العملة المؤكدة. لم تُحوّل مبالغ المصدر إلى عملة أخرى.',
        );
      if (amountBasisColumns.length === 1) {
        const column = amountBasisColumns[0];
        const cellKey = `${rn}:${column + 1}`;
        if (
          sheet.cellIssues?.[cellKey]?.length ||
          sheet.referenceIssues?.[cellKey]?.length ||
          headerCellIssues(sheet, mapping.header, column).length
        )
          throw new Error('تعذر التحقق من أساس مبلغ الصف من المصدر');
        const value = get(row, column);
        const basis = /^(?:original|أصل المستند|اصل المستند)$/i.test(value)
          ? 'Original Amount'
          : /^(?:remaining|متبقي)$/i.test(value)
            ? 'Remaining Amount'
            : value;
        const knownBasis =
          /^(?:movement(?: amount)?|transaction(?: amount)?|original(?: document| invoice)? amount|invoice amount|document amount|gross amount|outstanding(?: amount| balance)?|remaining(?: amount| balance)?|balance due|open amount|unpaid(?: amount)?|مبلغ الحركة|أصل مبلغ المستند|اصل مبلغ المستند|مبلغ الفاتورة|أصل الفاتورة|اصل الفاتورة|المتبقي|المبلغ المتبقي|الرصيد المتبقي|المبلغ غير المسدد)$/i.test(
            basis,
          );
        const movementInOpenItems =
          mapping.reportType === 'open-items' &&
          /^(?:movement(?: amount)?|transaction(?: amount)?|مبلغ الحركة)$/i.test(
            basis,
          );
        if (
          !knownBasis ||
          movementInOpenItems ||
          incompatibleAmountMeaning(basis, mapping.reportType)
        )
          throw new Error(
            `أساس مبلغ الصف لا يوافق نوع التقرير أو لم يُفهم: ${value || 'فارغ'}`,
          );
      }
      const original =
        mapping.mode === 'signed'
          ? [get(row, mapping.amount), marks.column < 0 ? '' : get(row, marks.column)]
              .filter(Boolean)
              .join(' ')
          : `${get(row, mapping.debit)} | ${get(row, mapping.credit)}`;
      const readAmount = (col: number, text: string) => {
        const native = sheet.numericCells?.[`${rn}:${col + 1}`];
        if (!native) {
          const stated = splitAmountCurrency(text);
          if (
            stated.currency &&
            stated.currency !== scope.currency.toUpperCase()
          )
            throw new Error(
              `عملة المبلغ المكتوبة بجانبه (${stated.currency}) لا تطابق العملة المؤكدة.`,
            );
          return parseMoney(stated.text, mapping.numberFormat, scope.decimals);
        }
        if (currencyDisplayConflict(sheet, rn, col, scope.currency))
          throw new Error('عملة تنسيق خلية المبلغ تخالف عملة المقارنة. تحقّق من المصدر قبل المطابقة.');
        if (/%/.test(native.format))
          throw new Error(
            'الخلية تحتوي نسبة مئوية وليست مبلغًا. حدد العمود الذي يحتوي قيمة المبلغ.',
          );
        // Excel numeric cells are locale-independent. Never interpret their decimal point as grouping.
        return parseMoney(String(native.value), 'dot', scope.decimals);
      };
      let amount: number;
      if (mapping.mode === 'signed')
        amount = applyAmountSide(sheet, mapping, marks, row, rn, (text) =>
          readAmount(mapping.amount, text),
        );
      else {
        const debit = splitAmountCell(get(row, mapping.debit));
        const credit = splitAmountCell(get(row, mapping.credit));
        if (!debit && !credit) throw new Error(bothEmpty);
        const d = debit ? readAmount(mapping.debit, debit) : 0;
        const c = credit ? readAmount(mapping.credit, credit) : 0;
        const proven = d < 0 || c < 0 ? negatives().get(rn) : undefined;
        if ((d < 0 || c < 0) && !proven)
          throw new Error(
            'توجد قيمة سالبة في عمود المدين أو الدائن. يلزم مصدر يوضح إشارات المبالغ.',
          );
        if (d !== 0 && c !== 0)
          throw new Error(
            bothFilled,
          );
        amount = proven ? Math.sign(proven) * Math.abs(d + c) : d - c;
      }
      amount *= mapping.multiplier;
      const reference = references.primaryReference;
      result.transactions.push({
        id: `${side}:${mapping.sheet}:${rn}`,
        side,
        row: rn,
        sheet: sheet.name,
        date,
        reference,
        normalizedReference: normalizeReference(reference),
        description: get(row, mapping.description),
        amount,
        amountMinor: amount,
        currency: scope.currency,
        ...references,
        ...(assigned >= 0 &&
        get(row, assigned) &&
        !sheet.cellIssues?.[`${rn}:${assigned + 1}`]?.length
          ? { assignment: get(row, assigned) }
          : {}),
        originalAmount: original,
        ...(sheet.rowPages ? { sourcePage: sheet.rowPages[String(rn)] } : {}),
      });
    } catch (error) {
      // References were captured before financial parsing. Build their negative
      // collision envelope only for a failed row; successful rows discard it.
      // An earlier structural failure has no trusted references to isolate.
      const isolation = references
        ? safeReferenceEnvelope(sheet, mapping, row, rn, references)
        : undefined;
      const { message } = error as Error;
      result.errors.push({
        row: rn,
        // It has no day or no amount because it is no movement: say what it is
        // instead.
        message:
          [unreadableDate, bothEmpty, bothFilled].includes(message) &&
          statedBalances(sheet, mapping, rn, scope.decimals).length
            ? 'سطر رصيد لا توصل إليه الحركات المقروءة، فلم يُقرأ. راجع الحركات قبله، ثم استبعده إن كان رصيدًا.'
            : message === unreadableDate && headsAnotherTable(row, mapping)
              ? 'هذا الصف عنوان جدول آخر تحت الكشف. لا يُستبعد ما بعده تلقائيًا، فراجع كل صف تحته واستبعد ما ليس من حركات الكشف.'
              : message,
        ...(sheet.rowPages?.[String(rn)]
          ? { sourcePage: sheet.rowPages[String(rn)] }
          : {}),
        ...(isolation ? { isolation } : {}),
      });
    }
  }
  result.total = safeSum(result.transactions.map((t) => t.amount));
  if (!file.visual) {
    result.warnings.push(...readingDoubts(
      sheet,
      mapping,
      result.transactions,
      [
        ...result.errors.map(({ row }) => row),
        ...result.excluded.flatMap(({ row, kind }) => kind === 'non-movement' ? [] : [row]),
      ],
      scope.decimals,
    ));
    stateOpening(sheet, mapping, result, scope.decimals);
    stateClosing(sheet, mapping, result, scope.decimals);
  }
  // A statement does not print lines from before the period it states: a year
  // typed wrong makes one. It is left out, and the accountant is told.
  const early = result.excluded.filter(
    ({ kind, reason }) =>
      kind === 'outside-period' && reason === beforePeriod,
  );
  if (early.length && start === result.metadata.periodStart)
    result.warnings.push(
      `الصفوف ${listed(early.map(({ row }) => row))} تاريخها قبل بداية الفترة المكتوبة في الكشف نفسه (${start})، فلم تدخل في المقارنة. راجع تواريخها في الملف.`,
    );
  for (const excluded of result.excluded)
    if (
      excluded.row > mapping.header + 1 &&
      mapping.excluded[String(excluded.row)]?.trim()
    )
      excluded.reason = mapping.excluded[String(excluded.row)];
  enforceSourceScope(file, mapping, scope, result, side);
  collectGenericAccounts(file, mapping, scope, result);
  if (
    mapping.reportType === 'open-items' &&
    (!periodEvidenceValid ||
      (result.metadata.periodEnd && result.metadata.periodEnd !== cutoff))
  )
    result.errors.push({
      row: 0,
      message:
        'تاريخ لقطة البنود المفتوحة لا يطابق تاريخ القطع أو لم يُقرأ بثقة. لا يمكن إعادة بناء المتبقي التاريخي بحذف المستندات الأحدث.',
    });
  if (
    (result.metadata.currency && result.metadata.currency !== scope.currency) ||
    result.metadata.warnings.includes('METADATA_CONFLICT: currency')
  )
    result.errors.push({
      row: 0,
      message:
        'عملة الكشف تتعارض مع العملة المؤكدة أو مع عملة أخرى مذكورة في الملف. راجع نطاق التسوية والمصدر.',
    });
  if (!start) start = result.metadata.periodStart;
  try {
    result.opening = mapping.opening.trim()
      ? parseMoney(mapping.opening, mapping.numberFormat, scope.decimals)
      : result.metadata.openingBalance;
    result.closing = mapping.closing.trim()
      ? parseMoney(mapping.closing, mapping.numberFormat, scope.decimals)
      : result.metadata.closingBalance;
  } catch (error) {
    result.errors.push({
      row: 0,
      scope: 'balance',
      message: `الأرصدة: ${(error as Error).message}`,
    });
  }
  const explicitEmptyPeriod =
    result.transactions.length === 0 &&
    result.metadata.periodEnd === cutoff &&
    !!result.metadata.balanceRowReference.closing &&
    (mapping.reportType === 'open-items'
      ? result.metadata.closingBalance === 0
      : !!result.metadata.periodStart &&
        !!result.metadata.balanceRowReference.opening &&
        result.metadata.openingBalance === result.metadata.closingBalance);
  const hasData =
    (result.transactions.length > 0 || explicitEmptyPeriod) &&
    result.errors.length === 0;
  // The equation holds on every line of such a statement, or from the first
  // balance to the last; that its period is not written keeps it out of a
  // balance comparison, not out of the equation.
  const bothPrinted = !mapping.opening.trim() && !mapping.closing.trim();
  const arithmeticValid =
    hasData &&
    periodEvidenceValid &&
    !result.metadata.warnings.some((warning) =>
      /^BALANCE_VALUE_(?:CONFLICT|UNVERIFIED):/.test(warning),
    ) &&
    (!mapping.periodStart ||
      !result.metadata.periodStart ||
      mapping.periodStart === result.metadata.periodStart) &&
    result.closing !== null &&
    (mapping.reportType === 'open-items'
      ? result.total === result.closing
      : (!!start || bothPrinted) &&
        result.opening !== null &&
        safeSum([result.opening, result.total]) === result.closing);
  result.balanceArithmeticStatus =
    result.closing === null ||
    (mapping.reportType === 'transactions' && result.opening === null)
      ? 'BALANCE_ROW_NOT_FOUND'
      : arithmeticValid
        ? 'BALANCE_ARITHMETIC_VERIFIED'
        : 'BALANCE_ARITHMETIC_FAILED';
  result.periodStatus =
    result.metadata.periodStart && result.metadata.periodEnd
      ? 'PERIOD_DETECTED'
      : 'PERIOD_NOT_DETECTED';
  result.coverageStatus = scope.coverageConfirmed
    ? 'PERIOD_COVERAGE_CONFIRMED'
    : 'PERIOD_COVERAGE_UNCONFIRMED';
  result.balanceValid =
    arithmeticValid &&
    (mapping.reportType === 'open-items' || !!start) &&
    scope.coverageConfirmed &&
    !unverifiedExclusions(result).length;
  if (file.visual) {
    // Human-reviewed movement values do not prove an opening/closing balance
    // or economic period coverage, even if scope flags claim otherwise.
    result.opening = result.closing = null;
    result.balanceValid = false;
    result.balanceArithmeticStatus = 'BALANCE_ROW_NOT_FOUND';
    result.coverageStatus = 'PERIOD_COVERAGE_UNCONFIRMED';
    result.warnings.push('القيم من صورة مراجعة يدويًا وتخص مقارنة الحركات فقط. لم تُثبت تسوية الأرصدة أو اكتمال الفترة.');
  }
  if (result.closing !== null) {
    const expected =
      mapping.reportType === 'open-items'
        ? result.total
        : result.opening !== null && (start || bothPrinted)
          ? safeSum([result.opening, result.total])
          : null;
    if (expected !== null && expected !== result.closing)
      result.warnings.push(
        `عدم اتساق الرصيد: المحسوب ${money(expected, scope.decimals)}؛ المدخل ${money(result.closing, scope.decimals)}؛ الفرق ${money(safeSum([expected, -result.closing]), scope.decimals)}. راجع تغطية الفترة وإشارات المبالغ والصفوف المستبعدة.`,
      );
  }
  return result;
}
const key = (t: Transaction) => `${t.normalizedReference}\u0000${t.amount}`;
const explicitNumericDocument = (t: Transaction) =>
  (t.documentType === 'Invoice' || t.documentType === 'Credit Note') &&
  t.documentReference === t.reference &&
  /^\d{4,}$/.test(latinDigits(t.reference)) &&
  !t.referenceEvidenceIssues?.length;
const strongAutomaticReference = (t: Transaction) =>
  t.normalizedReference.length >= 4 &&
  ((/\p{L}/u.test(t.normalizedReference) &&
    /[0-9]/.test(t.normalizedReference)) ||
    explicitNumericDocument(t));
function indexBy(items: Transaction[], by: (t: Transaction) => string) {
  const map = new Map<string, Transaction[]>();
  for (const t of items) {
    const k = by(t);
    const bucket = map.get(k);
    if (bucket) bucket.push(t);
    else map.set(k, [t]);
  }
  return map;
}
export const SAME_SOURCE_MESSAGE =
  'الطرفان يقرآن نطاق البيانات نفسه من المصدر نفسه (الملف والورقة والصفوف). هذه مقارنة تشخيصية للمصدر بنفسه، ولا تُعتمد منها أي مطابقة ولا تُعد تسوية مكتملة.';
export function compare(
  supplier: SourceResult,
  ledger: SourceResult,
  scope: Scope,
  decisions: Decision[] = [],
  rejected: string[] = [],
  aggregateAuthority?: SupplierAggregateAuthority,
): Comparison {
  if (aggregateAuthority !== undefined)
    resolveSupplierAggregateAuthority(aggregateAuthority, supplier, ledger, scope, decisions, rejected);
  validateScope(scope);
  if (
    !scope.confirmed ||
    !scope.currency.trim() ||
    (scope.coverageConfirmed &&
      ![scope.supplier, scope.entity, scope.account].every((x) => x.trim()))
  )
    throw new Error(
      'أكد نطاق الملفين والعملة. عند طلب تسوية الأرصدة، أدخل أيضًا اسم المورد والجهة والحساب.',
    );
  if (!/^[A-Z]{3}$/.test(scope.currency))
    throw new Error('استخدم رمز عملة من ثلاثة أحرف لاتينية');
  if (
    !Number.isInteger(scope.dateWindow) ||
    scope.dateWindow < 0 ||
    scope.dateWindow > 7
  )
    throw new Error('يجب أن يكون فرق الأيام المسموح للمطابقة من 0 إلى 7 أيام.');
  if (supplier.mapping.reportType !== ledger.mapping.reportType)
    throw new Error(
      'لا يمكن مقارنة نوعين مختلفين من التقارير. اختر تقريرين من النوع نفسه.',
    );
  assertGenericAccountsCompatible(supplier, ledger);
  // Compare only identities with the same explicit role. A supplier's customer
  // account is not the AP system's vendor code, even when both are account IDs.
  for (const field of Object.keys(
    scopeColumnPatterns,
  ) as (keyof typeof scopeColumnPatterns)[]) {
    const a = supplier.metadata?.[field];
    const b = ledger.metadata?.[field];
    if (field !== 'currency' && a && b && identityKey(a) !== identityKey(b))
      throw new Error(
        `تعارض هوية نطاق الملفين (${field}). تحقق من المورد والجهة والحساب والعملة قبل المطابقة.`,
      );
  }
  if (
    decisions.length &&
    [...supplier.errors, ...ledger.errors].some(
      (error) => error.row === 0 && !balanceOnlyError(error),
    )
  )
    throw new Error(
      'لا يمكن تجاوز خطأ منهجي في القراءة أو النطاق بقرار مطابقة يدوي. صحح معنى المبلغ أو نطاق المصدر أولًا.',
    );
  const evidencedEmpty = (source: SourceResult) =>
    source.transactions.length === 0 &&
    source.errors.length === 0 &&
    source.balanceArithmeticStatus === 'BALANCE_ARITHMETIC_VERIFIED' &&
    source.metadata?.periodEnd === scope.cutoff &&
    (source.mapping.reportType === 'open-items'
      ? source.closing === 0
      : !!source.metadata?.periodStart &&
        source.opening !== null &&
        source.opening === source.closing);
  if (
    [supplier, ledger].some(
      (source) => !source.transactions.length && !evidencedEmpty(source),
    )
  ) {
    const conflict = [supplier, ledger].flatMap(source => source.errors).find(
      e => e.message === 'عملة تنسيق خلية المبلغ تخالف عملة المقارنة. تحقّق من المصدر قبل المطابقة.',
    );
    throw new Error(conflict?.message ?? 'لا توجد حركات كافية في أحد الطرفين');
  }
  if (
    [...supplier.transactions, ...ledger.transactions].some(
      (t) => t.currency !== undefined && t.currency !== scope.currency,
    )
  )
    throw new Error(
      'عملة إحدى الحركات لا تطابق عملة نطاق المقارنة. صحح النطاق وأعد قراءة الملف.',
    );
  const a = indexBy(supplier.transactions, key),
    b = indexBy(ledger.transactions, key),
    refA = indexBy(supplier.transactions, (t) => t.normalizedReference),
    refB = indexBy(ledger.transactions, (t) => t.normalizedReference);
  const rejectedSet = new Set(rejected);
  const matches: Match[] = [],
    usedA = new Set<string>(),
    usedB = new Set<string>(),
    ambiguousIds: string[] = [];
  const byA = new Map(supplier.transactions.map((t) => [t.id, t])),
    byB = new Map(ledger.transactions.map((t) => [t.id, t]));
  for (const d of decisions) {
    const s = byA.get(d.supplierId),
      l = byB.get(d.ledgerId);
    if (
      !s ||
      !l ||
      usedA.has(s.id) ||
      usedB.has(l.id) ||
      !d.note.trim() ||
      (d.accepted === undefined && s.amount !== l.amount)
    )
      throw new Error(
        'تعذر اعتماد المطابقة اليدوية. يجب أن تتساوى المبالغ، وأن تكون الحركات غير مستخدمة، مع كتابة سبب القرار.',
      );
    if (d.accepted !== undefined && !acceptedAsShown(d.accepted, s, l))
      throw new Error(
        'لا ينطبق قبول الفرق على هذين المبلغين. إما أن أحدهما تغيّر بعد القبول، أو أنهما متساويان أو متعاكسا الإشارة. راجع المستند ثم قرر من جديد.',
      );
    if (identityConflicts(s, l).length)
      throw new Error(
        'تعارض صريح في أدلة المستند يمنع اعتماد هذا الربط يدويًا. صحح المصدر أو تفسيره وأعد القراءة قبل اتخاذ القرار.',
      );
    matches.push({
      ...d,
      kind: 'manual',
      reason: d.accepted
        ? `قبل المحاسب هذا المستند مع فرق ${money(safeSum([s.amount, -l.amount]), scope.decimals)} ${scope.currency}: المورد ${money(s.amount, scope.decimals)} والدفتر ${money(l.amount, scope.decimals)}. يبقى الفرق ضمن فرق الرصيدين، وقبوله لا يثبت سببه.`
        : 'أكد المحاسب هذا الربط. تأكيده لا يثبت صحة المستند أو سبب الفرق.',
    });
    usedA.add(s.id);
    usedB.add(l.id);
  }
  for (const t of [...supplier.transactions, ...ledger.transactions]) {
    if (
      t.normalizedReference &&
      ((t.side === 'supplier' ? refA : refB).get(t.normalizedReference)
        ?.length ?? 0) > 1
    )
      ambiguousIds.push(t.id);
  }
  // Row errors keep arithmetic incomplete. Automatic identity proofs can only
  // survive when every erroneous row has a safe, disjoint reference envelope.
  const completeReading =
    supplier.errors.length === 0 &&
    ledger.errors.length === 0 &&
    !unverifiedExclusions(supplier).length &&
    !unverifiedExclusions(ledger).length;
  const readErrors = localizedReadErrors(supplier, ledger);
  for (const s of supplier.transactions) {
    if (
      !readErrors.canMatch([s]) ||
      s.referenceEvidenceIssues?.length ||
      usedA.has(s.id) ||
      !s.normalizedReference ||
      !(strongAutomaticReference(s) || shortDocumentCandidate(s)) ||
      s.amount === 0
    )
      continue;
    const ac = a.get(key(s))!,
      bc = b.get(key(s));
    if (
      ac.length !== 1 ||
      bc?.length !== 1 ||
      refA.get(s.normalizedReference)?.length !== 1 ||
      refB.get(s.normalizedReference)?.length !== 1
    )
      continue;
    const l = bc[0];
    if (l.referenceEvidenceIssues?.length || !readErrors.canMatch([l]))
      continue;
    // Numeric document IDs need explicit document-role evidence on BOTH sides.
    if (!(strongAutomaticReference(l) || shortDocumentCandidate(l))) continue;
    const shortDocument =
      shortDocumentCandidate(s) || shortDocumentCandidate(l);
    if (shortDocument && !exactShortDocumentPair(s, l)) continue;
    if (
      explicitNumericDocument(s) &&
      (!explicitNumericDocument(l) || s.documentType !== l.documentType)
    )
      continue;
    if (automaticConflicts(s, l).length) continue;
    if (s.reference.trim() !== l.reference.trim()) continue;
    if (usedB.has(l.id) || rejectedSet.has(`${s.id}|${l.id}`)) continue;
    const days = Math.abs(Date.parse(s.date) - Date.parse(l.date)) / 86400000;
    if (days <= scope.dateWindow) {
      matches.push({
        supplierId: s.id,
        ledgerId: l.id,
        kind: 'auto',
        reason: shortDocument
          ? 'رقم المستند القصير ونوعه مذكوران صراحة في الملفين. الرقم مطابق بكل رموزه وغير مكرر، والتاريخ والمبلغ بإشارته متطابقان. فُحصت الحركات الخاطئة والمستبعدة قبل اعتماد المطابقة.'
          : `المرجع الأصلي مطابق بكل رموزه، وغير مكرر في أي طرف. المبلغ وإشارته متطابقان، وفرق التاريخ ${days} يوم.`,
        evidence: {
          rule: shortDocument
            ? SHORT_DOCUMENT_RULE
            : 'EXACT_REFERENCE_SIGNED_AMOUNT_UNIQUE_V2',
          supplierRow: s.row,
          ledgerRow: l.row,
          amount: s.amount,
          dateGap: days,
          reference: s.reference,
        },
      });
      usedA.add(s.id);
      usedB.add(l.id);
    }
  }
  // The complete certificate batch uses original source membership, not the
  // rows left after manual or automatic consumption. Financial equality alone
  // cannot resolve a repeated document number.
  const documentPairs = certifiedDocumentPairs(supplier, ledger);
  for (const [s, l] of documentPairs) {
    if (
      !readErrors.canMatch([s, l]) ||
      !strongAutomaticReference(s) ||
      !strongAutomaticReference(l) ||
      s.amount === 0 ||
      s.amount !== l.amount ||
      (explicitNumericDocument(s) &&
        (!explicitNumericDocument(l) || s.documentType !== l.documentType)) ||
      automaticConflicts(s, l).length ||
      usedA.has(s.id) ||
      usedB.has(l.id) ||
      rejectedSet.has(`${s.id}|${l.id}`)
    )
      continue;
    const days = Math.abs(Date.parse(s.date) - Date.parse(l.date)) / 86400000;
    if (!(days <= scope.dateWindow)) continue;
    matches.push({
      supplierId: s.id,
      ledgerId: l.id,
      kind: 'auto',
      reason: `رقم المستند ${s.reference} متكرر، لكن المرجع المختار ${s.chosenReference} يميز هذا الصف وحده داخل المستند في كل طرف. يتطابق المرجعان بنصهما الأصلي والمبلغ بإشارته، وفرق التاريخ ${days} يوم.`,
      evidence: {
        rule: DOCUMENT_PAIR_RULE,
        supplierRow: s.row,
        ledgerRow: l.row,
        amount: s.amount,
        dateGap: days,
        reference: s.reference,
        discriminator: {
          value: s.chosenReference!,
          supplierHeader: s.chosenReferenceEvidence!.header,
          supplierColumn: s.chosenReferenceEvidence!.column,
          ledgerHeader: l.chosenReferenceEvidence!.header,
          ledgerColumn: l.chosenReferenceEvidence!.column,
        },
      },
    });
    usedA.add(s.id);
    usedB.add(l.id);
  }
  // One full document number, written differently by the two programs
  // ("RTV-RFND/2026/70012" and "RFND/2026/70012 (a note)"). It is matched on
  // the terms of the first loop: one row in each book, one signed amount, the
  // allowed days and no conflict. Any amount but the same stays for review.
  const standsAlone = printedNumberStandsAlone(supplier, ledger);
  for (const { number, supplier: s, ledger: l } of printedDocumentPairs(
    supplier.transactions,
    ledger.transactions,
  )) {
    const days = Math.abs(Date.parse(s.date) - Date.parse(l.date)) / 86400000;
    if (
      s.reference.trim() === l.reference.trim() ||
      s.amount === 0 ||
      s.amount !== l.amount ||
      !(days <= scope.dateWindow) ||
      usedA.has(s.id) ||
      usedB.has(l.id) ||
      rejectedSet.has(`${s.id}|${l.id}`) ||
      s.referenceEvidenceIssues?.length ||
      l.referenceEvidenceIssues?.length ||
      refA.get(s.normalizedReference)?.length !== 1 ||
      refB.get(l.normalizedReference)?.length !== 1 ||
      refA.get(l.normalizedReference)?.some((t) => t !== s) ||
      refB.get(s.normalizedReference)?.some((t) => t !== l) ||
      !standsAlone(number) ||
      !readErrors.canMatch([s, l]) ||
      automaticConflicts(underPrintedNumber(s), underPrintedNumber(l)).length
    )
      continue;
    matches.push({
      supplierId: s.id,
      ledgerId: l.id,
      kind: 'auto',
      reason: `رقم المستند ${number} واحد في الطرفين وإن اختلفت كتابته: ${s.reference} / ${l.reference}. لا يحمله صف آخر في أي طرف. المبلغ وإشارته متطابقان، وفرق التاريخ ${days} يوم.`,
      evidence: {
        rule: PRINTED_DOCUMENT_MATCH_RULE,
        supplierRow: s.row,
        ledgerRow: l.row,
        amount: s.amount,
        dateGap: days,
        reference: s.reference,
      },
    });
    usedA.add(s.id);
    usedB.add(l.id);
  }
  // One source on both sides: the same file (by content, whatever its name),
  // the same sheet, and rows read by both. The comparison stays available as
  // a diagnostic, but nothing in it is approved.
  const ledgerRows = new Set(ledger.transactions.map((t) => t.row));
  const sameSource =
    !!supplier.sourceOrigin &&
    supplier.sourceOrigin === ledger.sourceOrigin &&
    (supplier.sourceOrigin.startsWith('visual-pixels:') ||
      supplier.transactions.some((t) => ledgerRows.has(t.row)));
  const caseResult = buildReconciliationCases(
    supplier,
    ledger,
    scope,
    matches,
    rejected,
    sameSource ? SAME_SOURCE_MESSAGE : undefined,
    aggregateAuthority,
    decisions,
  );
  const cases = caseResult.cases;
  matches.splice(0, matches.length, ...caseResult.matches);
  const supplierOnly = cases
      .filter((c) => c.status === 'Unmatched')
      .flatMap((c) => c.supplierMembers),
    ledgerOnly = cases
      .filter((c) => c.status === 'Unmatched')
      .flatMap((c) => c.ledgerMembers);
  const matchedRows = new Set(
    cases
      .filter((c) => c.status === 'Matched')
      .flatMap((c) => c.sourceTrace.map((t) => t.sourceRowId)),
  );
  // Stable in-place compaction: interleaved approved/review rows must not
  // repeatedly shift a large suffix while removing approved identities.
  let remainingAmbiguous = 0;
  for (const id of ambiguousIds)
    if (!matchedRows.has(id)) ambiguousIds[remainingAmbiguous++] = id;
  ambiguousIds.length = remainingAmbiguous;
  const suggestions: Record<string, string[]> = {};
  const unmatchedReferences = indexBy(ledgerOnly, (t) => t.normalizedReference);
  for (const s of supplierOnly) {
    if (s.normalizedReference)
      suggestions[s.id] = (unmatchedReferences.get(s.normalizedReference) ?? [])
        .slice(0, 20)
        .filter((l) => !usedB.has(l.id) && !rejectedSet.has(`${s.id}|${l.id}`))
        .slice(0, 20)
        .map((l) => l.id);
  }
  const arithmeticVerified = (source: SourceResult) =>
    source.balanceArithmeticStatus === 'BALANCE_ARITHMETIC_VERIFIED' ||
    (!source.balanceArithmeticStatus && source.balanceValid);
  const periodStart = (source: SourceResult) =>
    source.mapping.periodStart || source.metadata?.periodStart || '';
  const periodEnd = (source: SourceResult) =>
    source.metadata?.periodEnd || scope.cutoff;
  const periodsAligned =
    supplier.mapping.reportType === 'open-items' ||
    (!!periodStart(supplier) &&
      periodStart(supplier) === periodStart(ledger) &&
      periodEnd(supplier) === scope.cutoff &&
      periodEnd(ledger) === scope.cutoff);
  const arithmeticComparable =
    completeReading &&
    arithmeticVerified(supplier) &&
    arithmeticVerified(ledger) &&
    periodsAligned;
  const balanceComparable =
    arithmeticComparable && supplier.balanceValid && ledger.balanceValid;
  let bridge: Comparison['bridge'] = null;
  if (arithmeticComparable) {
    const openingAdjustment =
      supplier.mapping.reportType === 'transactions'
        ? safeSum([ledger.opening!, -supplier.opening!])
        : 0;
    const itemAdjustment = safeSum(cases.map((c) => c.bridgeEffect));
    const adjusted = safeSum([
      supplier.closing!,
      openingAdjustment,
      itemAdjustment,
    ]);
    bridge = {
      delta: safeSum([supplier.closing!, -ledger.closing!]),
      openingAdjustment,
      itemAdjustment,
      adjusted,
      residual: safeSum([adjusted, -ledger.closing!]),
    };
  }
  const diagnostics: Comparison['diagnostics'] = [];
  if (sameSource)
    diagnostics.push({
      code: 'SAME_SOURCE_BOTH_SIDES',
      message: SAME_SOURCE_MESSAGE,
      transactionIds: [],
    });
  for (const t of [...supplier.transactions, ...ledger.transactions])
    if (t.referenceEvidenceIssues?.length)
      diagnostics.push({
        code: 'REFERENCE_EVIDENCE_UNVERIFIED',
        message: t.referenceEvidenceIssues.join('؛ '),
        transactionIds: [t.id],
      });
  for (const [source, label] of [
    [supplier, 'المورد'],
    [ledger, 'الدفتر'],
  ] as const) {
    if (source.errors.length)
      diagnostics.push({
        code: 'SKIPPED_ROWS',
        message: `${label}: توجد ${source.errors.length} مشكلة قراءة محفوظة للمراجعة. المصالحة الكاملة للأرصدة غير متحققة. ${readErrors.wildcard ? 'أُوقفت المطابقات الآلية لأن نطاق تأثير أحد الأخطاء غير معلوم.' : 'يمكن اعتماد الحركات المثبتة خارج المراجع المتأثرة فقط؛ بقيت الحركات المتأثرة للمراجعة.'}`,
        transactionIds: [...readErrors.taintedIds],
      });
    if (unverifiedExclusions(source).length)
      diagnostics.push({
        code: 'EXCLUDED_MOVEMENT_MEMBERSHIP',
        message: `${label}: ${
          readErrors.wildcard
            ? 'يوجد صف مستبعد لم تتضح هويته؛ أُوقف الاعتماد الآلي حتى تتضح القراءة.'
            : 'الصفوف المستبعدة محفوظة كدليل منافسة؛ لا تُعتمد آليًا الحركات التي تتداخل هويتها معها.'
        } لم يُثبت اكتمال تسوية الأرصدة.`,
        transactionIds: [...readErrors.taintedIds],
      });
    else if (
      source.excluded.some((row) => row.kind === 'outside-period') &&
      readErrors.taintedIds.size
    )
      diagnostics.push({
        code: 'EXCLUDED_MOVEMENT_MEMBERSHIP',
        message: `${label}: توجد هوية متداخلة مع صف خارج الفترة؛ يلزم مراجعتها قبل اعتماد المطابقة.`,
        transactionIds: [...readErrors.taintedIds],
      });
    for (const warning of source.warnings)
      diagnostics.push({
        code: 'SOURCE_WARNING',
        message: `${label}: ${warning}`,
        transactionIds: [],
      });
    diagnostics.push({
      code:
        source.balanceArithmeticStatus ??
        (source.balanceValid
          ? 'BALANCE_ARITHMETIC_VERIFIED'
          : 'BALANCE_ROW_NOT_FOUND'),
      message: `${label}: ${arithmeticVerified(source) ? 'معادلة الرصيد متحققة من الرصيد الافتتاحي والحركات والرصيد الختامي.' : source.closing === null ? (statesNoBalance(source) ? 'لا يذكر هذا الملف رصيدًا افتتاحيًا أو ختاميًا، فلا معادلة رصيد تُختبر. مطابقة الحركات لا تتأثر بذلك.' : 'لم يُستخرج رصيد كافٍ لاختبار المعادلة.') : 'لم تتحقق معادلة الرصيد. راجع المصدر وإشارات المبالغ والفترة.'}`,
      transactionIds: [],
    });
    if (source.metadata?.periodStart && source.metadata?.periodEnd)
      diagnostics.push({
        code: 'PERIOD_DETECTED',
        message: `${label}: الفترة المعلنة ${source.metadata.periodStart} إلى ${source.metadata.periodEnd}.`,
        transactionIds: [],
      });
    if (!scope.coverageConfirmed)
      diagnostics.push({
        code: 'PERIOD_COVERAGE_UNCONFIRMED',
        message: `${label}: لم يؤكد المستخدم بعد اكتمال تغطية الفترة. هذا لا يغيّر نتيجة اختبار معادلة الرصيد.`,
        transactionIds: [],
      });
  }
  for (const c of cases.filter((c) => c.status !== 'Unmatched'))
    diagnostics.push({
      code: c.classification,
      message: c.evidence.join('\n'),
      transactionIds: c.sourceTrace.map((t) => t.sourceRowId),
    });
  const ambiguousSet = new Set(ambiguousIds);
  // A pair shown by its number alone keeps the notes on what separates it.
  const noted = [
    ...supplierOnly,
    ...cases.flatMap((c) =>
      c.matchingRule === SAME_NUMBER_RULE ? c.supplierMembers : [],
    ),
  ];
  for (const s of noted) {
    const candidates = (refB.get(s.normalizedReference) ?? []).slice(0, 20);
    const ids = [s.id, ...candidates.slice(0, 20).map((t) => t.id)];
    const add = (code: string, message: string) =>
      diagnostics.push({ code, message, transactionIds: ids });
    if (
      ambiguousSet.has(s.id) ||
      candidates.some((t) => ambiguousSet.has(t.id))
    )
      add(
        'DUPLICATE_REFERENCE',
        'المرجع متكرر. تساوي المبالغ أو ترتيب الصفوف لا يكفي لحسم هذا التكرار.',
      );
    if (candidates.some((t) => t.amount === -s.amount && s.amount !== 0))
      add(
        'SIGN_CONFLICT',
        'يوجد مرجع متشابه ومبلغ بالقيمة نفسها لكن بإشارة معاكسة. لا يغيّر المحرك إشارة المبلغ تلقائيًا.',
      );
    if (candidates.some((t) => t.reference.trim() !== s.reference.trim()))
      add(
        'REFERENCE_VARIANT',
        'يتشابه المرجعان بعد توحيد كتابتهما فقط. اختلاف الرموز أو الحروف يحتاج إلى مراجعة.',
      );
    if (candidates.some((t) => t.amount !== s.amount))
      add(
        'AMOUNT_DIFFERENCE',
        'توجد حركة بمرجع متشابه، لكن مبلغها بإشارته مختلف.',
      );
    if (
      candidates.some(
        (t) =>
          Math.abs(Date.parse(t.date) - Date.parse(s.date)) / 86400000 >
          scope.dateWindow,
      )
    )
      add('DATE_GAP', 'فرق التاريخ يتجاوز فرق الأيام المسموح للمطابقة.');
    if (!candidates.length)
      add(
        'NO_REFERENCE_CANDIDATE',
        'لا يوجد مرجع مقابل في الملف المقدم. هذا لا يثبت غياب المستند عن النظام المحاسبي.',
      );
  }
  for (const l of ledgerOnly) {
    diagnostics.push({
      code: 'NO_SUPPLIER_COUNTERPART',
      message:
        'لم يُعثر في الملفات المقدمة على حركة مورد تصلح مقابلًا لهذه الحركة.',
      transactionIds: [l.id],
    });
    if (ambiguousSet.has(l.id))
      diagnostics.push({
        code: 'DUPLICATE_REFERENCE',
        message: 'مرجع الدفتر متكرر ولم تثبت مجموعة مطابقة فريدة.',
        transactionIds: [l.id],
      });
  }
  return {
    cases,
    numbering: caseResult.numbering,
    caseCounts: caseResult.caseCounts,
    diagnostics,
    supplier,
    ledger,
    scope,
    matches,
    supplierOnly,
    ledgerOnly,
    ambiguousIds,
    suggestions,
    rejectedPairs: [...rejected],
    balanceComparable,
    bridge,
  };
}

/** Words and no figure in the day, in every amount and in two more places: the
 * heading of a table of its own, such as the ages of what is owed. */
function headsAnotherTable(row: readonly string[], mapping: Mapping): boolean {
  const named = (column: number) => /^[^\d٠-٩]*\p{L}{2}[^\d٠-٩]*$/u.test(row[column] ?? '');
  const amounts =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  return (
    [mapping.date, ...amounts].every(named) &&
    row.filter((value) => value.trim()).length > amounts.length + 2
  );
}
const unreadableDate =
  'التاريخ غير صالح. حدد ترتيب اليوم والشهر والسنة.';
const bothEmpty = 'المدين والدائن فارغان';
const bothFilled = 'يحتوي الصف نفسه مبلغًا غير صفري في كل من المدين والدائن';
