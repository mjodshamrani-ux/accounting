import { namesField } from './header-abbreviations.ts';
import { markedCurrency } from './header-labels.ts';

export const normalizeLabel = (text: string) =>
  text
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[:：]$/, '')
    .toLowerCase();

// Full names that belong to one currency only; "riyal" alone does not.
const currencyNames: [RegExp, string][] = [
  [/^(?:ر\.س\.?|(?:ال)?ريال (?:ال)?سعودي|saudi (?:arabian )?riyals?)$/i, 'SAR'],
  [/^(?:(?:ال)?درهم (?:ال)?[إا]ماراتي|uae dirhams?)$/i, 'AED'],
  [/^(?:(?:ال)?ريال (?:ال)?قطري|qatari riyals?)$/i, 'QAR'],
  [/^(?:(?:ال)?ريال (?:ال)?عماني|omani rials?)$/i, 'OMR'],
  [/^(?:(?:ال)?دينار (?:ال)?كويتي|kuwaiti dinars?)$/i, 'KWD'],
  [/^(?:(?:ال)?دينار (?:ال)?بحريني|bahraini dinars?)$/i, 'BHD'],
  [/^(?:(?:ال)?جنيه (?:ال)?مصري|egyptian pounds?)$/i, 'EGP'],
  [/^(?:(?:ال)?دولار (?:ال)?[أا]مريكي|us dollars?)$/i, 'USD'],
  [/^(?:(?:ال)?يورو|euros?)$/i, 'EUR'],
];
// A name that several currencies share says which family, not which one.
const currencyFamilies: [RegExp, string[]][] = [
  [/^(?:(?:ال)?ريال(?:ات)?|riyals?|rials?)$/i, ['SAR', 'QAR', 'OMR', 'YER']],
  [/^(?:(?:ال)?دينار|dinars?)$/i, ['KWD', 'BHD', 'JOD', 'IQD']],
  [/^(?:(?:ال)?درهم|dirhams?)$/i, ['AED', 'MAD']],
  [/^(?:(?:ال)?جنيه|pounds?)$/i, ['EGP', 'GBP', 'SDG', 'LBP']],
  [/^(?:(?:ال)?دولار|dollars?|\$)$/i, ['USD', 'CAD', 'AUD']],
];
/** The currencies a stated value can mean. "ريال سعودي (SAR)" says one twice;
 * parts that disagree, or that are not known, mean none. */
export function statedCurrencies(value: string): string[] {
  const parts = value
    .split(/[()|/]|\s[-–—]\s/)
    .map((part) => normalizeLabel(part))
    .filter(Boolean);
  const read = (part: string): string[] => {
    if (/^[a-z]{3}$/.test(part)) return [part.toUpperCase()];
    const one =
      currencyNames.find(([name]) => name.test(part))?.[1] ??
      markedCurrency(part);
    if (one) return [one];
    return currencyFamilies.find(([name]) => name.test(part))?.[1] ?? [];
  };
  return parts
    .map(read)
    .reduce(
      (all, next) => all.filter((code) => next.includes(code)),
      parts[0] ? read(parts[0]) : [],
    );
}

const someoneElse =
  /\b(?:user|by|clerk|branch|site|store|type|status|state|dep(?:artmen)?t|project|cost|cent(?:er|re))\b|مستخدم|بواسطة|موظف|فرع|نوع|حالة|مركز|مشروع|قسم/i;
/** The currencies a cell of a line names. Three letters are one unless they are
 * the name of a user or a branch: "SYS", "ALI". Under a heading of currencies
 * they always are, known or not. */
export function currenciesOfCell(heading: string, value: string): string[] {
  const codes = statedCurrencies(value);
  return namesField('currencyColumn', heading) ||
    (!someoneElse.test(heading) &&
      (!/^[a-z]{3}$/i.test(value.trim()) ||
        typeof Intl.supportedValuesOf !== 'function' ||
        Intl.supportedValuesOf('currency').includes(codes[0])))
    ? codes
    : [];
}
