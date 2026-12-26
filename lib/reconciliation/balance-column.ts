import { latinDigits } from './core.ts';
import { headingCurrency, plainArabic, twoLanguages } from './header-labels.ts';
import type { SheetData } from './types.ts';

// The running balance is the statement's own arithmetic. Nothing is read from
// it; it only proves or doubts what was read, so a column whose name is missed
// here silently takes that proof away.
const usual =
  /^(?:(?:running|cumulative)(?: ap)? )?balance(?:\s*\([a-z]{3}\))?$|^(?:ال)?رصيد(?: (?:الجاري|المتحرك|التراكمي|بعد (?:ال)?(?:حركة|عملية)))?(?:\s*\([a-z]{3}\))?$/i;
const other =
  /^(?:(?:running|cumulative|cum\.?|account|current|net|progressive|debit|credit|eod|end of day|daily|weekly|closing|ending)(?: ap)? )?bal(?:ance|\.)?(?: amount| after| due)?$|^(?:صافي )?(?:ال)?رصيد(?: (?:الجاري|المتحرك|التراكمي|المتراكم|الحالي|المتبقي|المستحق|الدائن|المدين|الحساب|اليومي|الأسبوعي|الاسبوعي|الختامي|(?:آخر|اخر|نهاية) اليوم|بعد (?:ال)?(?:حركة|عملية)))?$/i;
const currencyWord =
  /\s*\((?:ب?ال)?(?:ريال|درهم|دينار|جنيه|دولار)(?: \p{L}{3,10})?\)/gu;
/** «الرصيد / Balance», "Balance الرصيد", "Balance SAR": every part of the
 * heading names the balance, or its currency. */
export function namesBalance(heading: string): boolean {
  const label = plainArabic(heading);
  if (usual.test(label)) return true;
  const parts =
    twoLanguages(label.replace(currencyWord, '')) ??
    label.split(/\s*[/|\\]\s*|\s+[-–—]\s+/);
  return parts.every((part) =>
    other.test(
      (headingCurrency(part)?.name ?? part).replace(currencyWord, '').trim(),
    ),
  );
}

/** The columns named as the running balance. A usual name is kept before the
 * others: a second balance beside it, in another currency, is not a rival. */
export function balanceColumns(
  names: readonly string[],
  amounts: readonly number[],
): number[] {
  const found = (test: (name: string) => boolean) =>
    names.flatMap((name, column) =>
      !amounts.includes(column) && test(name) ? [column] : [],
    );
  const first = found((name) => usual.test(plainArabic(name)));
  return first.length ? first : found(namesBalance);
}

const twoSides = [
  /^(?:(?:ال)?رصيد (?:ال)?مدين|debit balance|balance (?:debit|dr\.?))$/i,
  /^(?:(?:ال)?رصيد (?:ال)?دائن|credit balance|balance (?:credit|cr\.?))$/i,
];
/** The running balance printed on two sides, one of them blank on each line. */
export function balanceSides(names: readonly string[]): number[] {
  const found = twoSides.map((side) =>
    names.flatMap((name, column) =>
      side.test(headingCurrency(plainArabic(name))?.name ?? plainArabic(name))
        ? [column]
        : [],
    ),
  );
  return found.every((columns) => columns.length === 1) ? found.flat() : [];
}

/** A printed figure in hundredths, whatever its grouping. */
export const figure = (text: string): number | undefined => {
  const plain = latinDigits(text)
    .replace(/\u066c/g, ',')
    .replace(/\u066b/g, '.')
    .trim();
  const value = /^[-+(]?\s*(\d[\d,.]*)\s*\)?-?$/.exec(plain)?.[1];
  if (!value) return;
  const [, whole, fraction = ''] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(value)!;
  // A computed figure keeps what a sum leaves behind: "2471350.0999999999".
  const size = /^(?:\d+\.\d{4,}|\d{4,}\.\d{3,})$/.test(value)
    ? Math.round(Number(value) * 100)
    : Number(whole.replace(/[.,]/g, '') + fraction.padEnd(2, '0'));
  return /^[-(]|-$/.test(plain) ? -size : size;
};

/** Whether a column moves from each line to the next by a figure that stands in
 * another column: then it is the running balance, whatever its name is, and
 * never the amount of the movement. A step from zero or to it proves nothing: so
 * does what remains of the same rent, paid one month and not the next. */
export function runsOverOthers(
  sheet: Pick<SheetData, 'rows' | 'numericCells'>,
  header: number,
  column: number,
): boolean {
  const at = (i: number, n: number) => {
    const native = sheet.numericCells?.[`${i + 1}:${n + 1}`]?.value;
    return typeof native === 'number'
      ? Math.round(native * 100)
      : figure(sheet.rows[i][n] ?? '');
  };
  let from: number | undefined;
  let moved = 0;
  let still = 0;
  for (let i = header + 1; i < sheet.rows.length && moved + still < 200; i++) {
    const to = at(i, column);
    if (to === undefined) continue;
    if (from && to) {
      const start = from;
      const by = sheet.rows[i].some((_, n) => {
        const value = n === column ? 0 : at(i, n);
        return !!value && Math.abs(to - start) === Math.abs(value);
      });
      if (by) moved++;
      else still++;
    }
    from = to;
  }
  return moved > 1 && moved > 2 * still;
}
