/** Canonicalize labels only. Source values and references are never rewritten.
 * U+0640 only stretches an Arabic word: "مـديـن" is the label "مدين". */
export const normalizeHeaderLabel = (value: string): string =>
  value.normalize('NFKC').replace(/\u0640/g, '').trim().replace(/\s+/g, ' ');

/** One spelling for a word people write several ways: «إفتتاحي» and «افتتاحي»,
 * «مرحّل» and «مرحل». Only labels are compared this way, never a document number. */
const alef = String.fromCodePoint(0x627);
export const plainArabic = (value: string): string =>
  normalizeHeaderLabel(value)
    .replace(/[\u064b-\u0652\u0670]/g, '')
    .replace(/[أإآ]/g, alef);

export function headerMatches(pattern: RegExp, value: string): boolean {
  const label = normalizeHeaderLabel(value);
  if (pattern.test(label)) return true;
  // A bilingual label is explicit only when every part names the same field.
  // E.g. Amount / المبلغ is safe; Amount / Quantity and SAR / USD are not.
  const both = twoLanguages(label);
  if (both) return both.every((part) => pattern.test(part));
  const parts = label.split(/\s+\/\s+|\s*\|\s*/);
  if (parts.length < 2 || parts.some((part) => !pattern.test(part)))
    return false;
  const currencies = new Set(
    [...label.matchAll(/\(([A-Z]{3})\)/gi)].map((m) => m[1].toUpperCase()),
  );
  return currencies.size <= 1;
}

// Only marks that name one currency: "ريال" and "دينار" alone name several.
const currencyMarks: readonly (readonly [RegExp, string])[] = [
  [/^رس$/, 'SAR'],
  [/^دك$/, 'KWD'],
  [/^دإ$/, 'AED'],
  [/^دأ$/, 'JOD'],
  [/^دب$/, 'BHD'],
  [/^رع$/, 'OMR'],
  [/^رق$/, 'QAR'],
  [/^جم$/, 'EGP'],
];
const currencyTail =
  /^(.*[^\s_(])(?:[\s_]*\(\s*([^()]{2,6})\s*\)|[\s_]+([a-z]{3}|\p{L}\s?\.\s?\p{L}\.?))$/iu;
const currencyCode =
  /^(?:SAR|AED|KWD|BHD|OMR|QAR|EGP|JOD|USD|EUR|GBP|MAD|INR|IQD|LBP|YER)$/;

/** The one currency a mark such as "ر.س" stands for. */
export const markedCurrency = (value: string): string | undefined => {
  const mark = normalizeHeaderLabel(value).replace(/[\s.]/g, '');
  return /^sr$/i.test(mark)
    ? 'SAR'
    : currencyMarks.find(([sign]) => sign.test(mark))?.[1];
};

/** A currency written after a column's name, and the name without it:
 * "Amount KWD", "debit_sar", "المبلغ (ر.س)". */
export function headingCurrency(
  value: string,
): { name: string; code: string } | undefined {
  const tail = currencyTail.exec(normalizeHeaderLabel(value));
  if (!tail) return;
  const mark = (tail[2] ?? tail[3]).replace(/[\s.]/g, '');
  const code = currencyCode.test(mark.toUpperCase())
    ? mark.toUpperCase()
    : currencyMarks.find(([sign]) => sign.test(mark))?.[1];
  return code ? { name: tail[1], code } : undefined;
}

/** Every currency a heading states: "Amount (OMR)", "المبلغ (ر.ع.)",
 * "Debit SAR / مدين (ر.س)". */
export const headingCurrencies = (value: string): string[] => [
  ...[...normalizeHeaderLabel(value).matchAll(/\(([a-z]{3})\)/gi)].map((match) =>
    match[1].toUpperCase(),
  ),
  ...value
    .split(/\s*[/|]\s*/)
    .flatMap((part) => headingCurrency(part)?.code ?? []),
  ...withoutCurrencies(value).codes,
];

/** A currency written anywhere in a heading, not only at its end: in brackets,
 * as its code in capitals, or as its dotted mark. */
const anyCurrency =
  /\(\s*([^()]{2,6})\s*\)|(?<![\p{L}\p{N}])([A-Z]{3}|\p{Script=Arabic}\s?\.\s?\p{Script=Arabic}\.?)(?![\p{L}\p{N}])/gu;
function withoutCurrencies(value: string): { text: string; codes: string[] } {
  const codes: string[] = [];
  const text = normalizeHeaderLabel(value).replace(
    anyCurrency,
    (whole, inside?: string, bare?: string) => {
      const code = headingCurrency(`x (${(inside ?? bare)!.trim()})`)?.code;
      if (code) codes.push(code);
      return code ? ' ' : whole;
    },
  );
  return { text: normalizeHeaderLabel(text), codes };
}

const arabic = /\p{Script=Arabic}/u;
const latin = /[a-z]/i;
/** The two parts of a heading written in Arabic and in English, whatever stands
 * between them: a mark, brackets, a line or only a space. A currency is part of
 * neither. Undefined unless each language is written once, in one piece, and
 * both name one currency at most. */
export function twoLanguages(value: string): [string, string] | undefined {
  if (!arabic.test(value) || !latin.test(value)) return;
  const { text, codes } = withoutCurrencies(value);
  if (new Set(codes).size > 1) return;
  const parts = text
    .replace(
      /(\p{Script=Arabic}[.)]?)[\s/|\\\-–—:(]*(?=[a-z])|([a-z](?:\s?[.)#])?)[\s/|\\\-–—:(]*(?=\p{Script=Arabic})/giu,
      '$1$2\n',
    )
    .split('\n')
    .map((part) => {
      const bare = part.replace(/^[\s/|\\\-–—:]+|[\s/|\\\-–—:]+$/g, '');
      return bare.includes('(') ? bare : bare.replace(/\)$/, '');
    });
  if (parts.length !== 2 || !parts.every(Boolean)) return;
  return [parts[0], parts[1]];
}
