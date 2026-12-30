import { wholeWords } from './header-abbreviations.ts';
import { headerCellIssues, headerLabels } from './header-view.ts';
import { balanceKind } from './stated-balance.ts';
import type { Mapping, SheetData } from './types.ts';

// Filled like a document's number, and by its name something else: it is no
// document, and no rival to the column that is one.
const otherThing =
  /\b(?:account|customer|vendor|supplier|company|branch|cost|tax|vat|line|page|phone|mobile|store|site|project|user|serial|sr|age(?:ing)?|due|period|rate|quantity|qty|unit|bal(?:ance)?|remaining|amount|description|details?|particulars?|narration|remarks?|memo|notes?|text)\b|حساب|عميل|مورد|شركة|فرع|مركز|ضريب|صفحة|هاتف|جوال|مشروع|مستخدم|مسلسل|تسلسل|استحقاق|كمية|وحدة|رصيد|الباقي|المتبقي|مبلغ|بيان|وصف|شرح|تفاصيل|ملاحظات|^م$/u;
/** A number each book gives on its own, or of another paper: never taken for
 * the document's, and beside one that could be, the accountant chooses. */
const ownOrOrder =
  /\b(?:order|po|voucher|journal|posting|batch|entry|receipt|delivery|cheque|check|chq|contract|shipment|tracking|waybill|awb|bank|transfer)\b|طلب|أمر|امر|قيد|سند|استلام|تسليم|شيك|عقد|شحن|بوليصة|حوالة|بنك/u;

const mostlyOwn = (values: readonly string[]) =>
  new Set(values).size * 10 >= values.length * 8;

/** A program may head its document numbers with any word: "Transaction",
 * «رقم الإذن». They are known by what they are: the one column whose every
 * dated line holds a number like a document's, and hardly any twice. */
export function numberedColumn(
  sheet: SheetData,
  mapping: Mapping,
  /** Columns that are known to be something else: a proven balance. */
  known: readonly number[] = [],
): number | undefined {
  if (mapping.header < 0 || mapping.date < 0) return;
  const amounts = [mapping.amount, mapping.debit, mapping.credit].filter(
    (column) => column >= 0,
  );
  const dated = sheet.rows.slice(mapping.header + 1).filter(
    (row) =>
      /\p{Nd}/u.test(row[mapping.date] ?? '') &&
      // The number of a balance is a word of the program's.
      !row.some((value) => balanceKind(value)) &&
      amounts.some((column) => row[column]?.trim()),
  );
  if (dated.length < 5) return;
  const names = headerLabels(sheet, mapping.header).map(wholeWords);
  const columns = names.flatMap((name, column) => {
    if (
      [mapping.date, mapping.currencyColumn, ...amounts, ...known].includes(
        column,
      ) ||
      otherThing.test(name)
    )
      return [];
    const values = dated.map((row) => row[column]?.trim() ?? '');
    const filled = values.filter(Boolean);
    // One that leaves some lines out may be the document's all the same. A
    // cheque or an order is one only where each line has its own.
    return (ownOrOrder.test(name)
      ? filled.length === values.length && mostlyOwn(values)
      : filled.length * 3 >= values.length) &&
      filled.every((value) =>
        /^(?=.*\p{Nd})(?:\p{L}[\p{L}\p{N}/._#-]*|\p{Nd}{4,}|\p{Nd}+[-/]\p{L}[\p{L}\p{N}/._#-]*)$/u.test(
          value,
        ),
      ) &&
      new Set(filled).size > 1
      ? [{ column, values }]
      : [];
  });
  const [{ column: only, values } = { column: -1, values: [''] }] = columns;
  return columns.length === 1 &&
    values.every(Boolean) &&
    mostlyOwn(values) &&
    names[only] &&
    !ownOrOrder.test(names[only]) &&
    !headerCellIssues(sheet, mapping.header, only).length
    ? only
    : undefined;
}

const saysNumber =
  /\b(?:reference|number|document|invoice|bill|voucher)\b|رقم|مرجع|مستند|فاتورة|وثيقة|سند/u;

/** Whether the chosen column was known only by what stands in it: its heading
 * says nothing of a number, so the accountant is told. */
export const knownByContent = (sheet: SheetData, mapping: Mapping): boolean =>
  mapping.reference >= 0 &&
  !saysNumber.test(
    wholeWords(headerLabels(sheet, mapping.header)[mapping.reference] ?? ''),
  ) &&
  numberedColumn(sheet, mapping) === mapping.reference;
