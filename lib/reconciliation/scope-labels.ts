import { normalizeHeaderLabel } from './header-labels.ts';
import { currencyPrecision } from './currency-precision.ts';
import type { SheetData } from './types.ts';

// Normalize the label only. Never fold two different values into one identity.
export const scopeLabel = (text: string) =>
  normalizeHeaderLabel(text)
    .replace(/[\u061c\u0640\u064b-\u065f\u0670\u200e\u200f]/gu, '')
    .replace(/[._]+/g, ' ')
    .replace(/\s*[:：]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

export function scopeLabelMatches(pattern: RegExp, text: string) {
  const label = scopeLabel(text);
  return (
    pattern.test(label) ||
    label.split(/\s*[/|]\s*/).every((part) => pattern.test(part))
  );
}

export const currencyLabel =
  /^(?:currency|ccy|(?:iso )?currency code|(?:document|transaction|source) currency(?: code)?|العملة|رمز العملة|عملة (?:الحركة|المستند|القيد))$/i;
export const companyCodeLabel =
  /^(?:company code|entity code|رمز الشركة|كود الشركة)$/i;
export const ledgerIdLabel =
  /^(?:ledger id|ledger code|معرف الدفتر|رمز الدفتر)$/i;

// Signs Excel can show in place of an ISO code, with the currencies each one can
// stand for. A sign outside its list contradicts the declared currency.
const currencySigns: [RegExp, string[]][] = [
  [
    /\$/,
    // prettier-ignore
    [
      'USD', 'AUD', 'CAD', 'NZD', 'SGD', 'HKD', 'TWD', 'MXN', 'ARS', 'CLP', 'COP', 'BRL', 'UYU', 'DOP',
      'JMD', 'TTD', 'BND', 'FJD', 'NAD', 'BBD', 'BSD', 'BMD', 'BZD', 'KYD', 'GYD', 'LRD', 'SBD', 'SRD', 'XCD',
    ],
  ],
  [/€/, ['EUR']],
  [/£/, ['GBP', 'EGP', 'SDG', 'SSP', 'SYP', 'LBP', 'GIP', 'FKP', 'SHP']],
  [/¥/, ['JPY', 'CNY']],
  [/₹/, ['INR']],
  [/₩/, ['KRW']],
  [/ر\.س/, ['SAR']],
  [/د\.إ/, ['AED']],
  [/د\.ك/, ['KWD']],
  [/ر\.ق/, ['QAR']],
  [/د\.ب/, ['BHD']],
  [/ر\.ع/, ['OMR']],
  [/ج\.م/, ['EGP']],
  [/\u20c1/, ['SAR']],
  [/\ufdfc/, ['SAR', 'QAR', 'OMR', 'YER', 'IRR']],
];

const CONDITION = /^(?:\[[^\]]*\])*\[[<>=]/;
const holdsText = (section: string) =>
  section.replace(/"[^"]*"|\[[^\]]*\]|[_*\\]./gu, '').includes('@');

/** A number format split at the semicolons that Excel splits at: not those in
 * quoted text, after an escape or in a tag. */
function formatSections(format: string) {
  const sections = [''];
  for (const token of format.match(/"[^"]*"|\[[^\]]*\]|\\.|[_*].|./gu) ?? [])
    if (token === ';') sections.push('');
    else sections[sections.length - 1] += token;
  return sections;
}

/** The parts that show numbers: a shorter format can end in the part for
 * text, which no number takes. */
export function numberFormatSections(format: string) {
  const sections = formatSections(format);
  return sections.length > 1 &&
    sections.length < 4 &&
    holdsText(sections.at(-1)!)
    ? sections.slice(0, -1)
    : sections;
}

/** The parts of a number format that can show this value: Excel picks one of up
 * to four by its sign. A condition, or a value not known, leaves all of them. */
export function shownFormatSections(format: string, value: number | undefined) {
  const sections = formatSections(format);
  if (value === undefined || sections.some((s) => CONDITION.test(s)))
    return sections;
  const numbers = numberFormatSections(format).length;
  return [
    sections[
      value < 0 && numbers > 1
        ? 1
        : value === 0 && numbers > 2
          ? 2
          : 0
    ],
  ];
}

/** The part of a number format that shows text: the fourth, or a shorter
 * format's last part when it holds the text sign. Without one text shows as is. */
export function textFormatSection(format: string) {
  const sections = shownFormatSections(format, undefined),
    last = sections[sections.length - 1];
  return sections.length > 3 || holdsText(last) ? last : undefined;
}

// A currency shown in Excel is a constraint, never authority to set or
// convert the amount. Check effective formats, including conditional styles.
export function currencyDisplayConflict(
  sheet: SheetData,
  row: number,
  column: number,
  currency: string,
) {
  const address = row + ':' + (column + 1);
  const cell = sheet.numericCells?.[address];
  const declared = currency.toUpperCase();
  // The effective format is what Excel shows; the cell's own can be unapplied.
  const formats =
    sheet.numericDisplayFormats?.[address] ?? (cell ? [cell.format] : []);
  for (const fmt of formats.flatMap((f) =>
    shownFormatSections(f, cell?.value),
  )) {
    if (!fmt || fmt === 'General') continue;
    // Quoted text, a currency tag, an escaped or repeated character, then
    // padding and colour or condition tags, which show nothing, then any bare
    // character.
    for (const token of fmt.matchAll(
      /"([^"]*)"|\[\$([^\]-]*)(?:-[^\]]*)?\]|[\\*](.)|_.|\[[^\]]*\]|(.)/gu,
    )) {
      const shown = (token[1] ?? token[2] ?? token[3] ?? token[4] ?? '').replace(
        /[\u061c\u200e\u200f]/g,
        '',
      );
      if (
        currencySigns.some(
          ([sign, codes]) => sign.test(shown) && !codes.includes(declared),
        )
      )
        return true;
      for (const value of shown.match(/\b[a-z]{3}\b/gi) ?? []) {
        const code = value.toUpperCase();
        // Do not mistake ordinary words like "Net" in a display suffix for currency.
        if (
          (token[2] !== undefined ||
            currencyPrecision(code) !== undefined ||
            value === code) &&
          code !== declared
        )
          return true;
      }
    }
  }
  return false;
}
