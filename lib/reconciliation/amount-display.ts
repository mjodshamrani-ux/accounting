import { shownFormatSections } from './scope-labels.ts';
import type { SheetData } from './types.ts';

/** The decimals a fixed number format prints for a value, or undefined when it
 * prints what the value has. */
function shownDecimals(format: string, value: number) {
  const places = shownFormatSections(format, value).flatMap((shown) => {
    const section = shown.replace(/"[^"]*"|\[[^\]]*\]|[_*\\]./gu, '').trim();
    return !section || /general/i.test(section)
      ? []
      : [/\.([0#?]+)/.exec(section)?.[1].length ?? 0];
  });
  return places.length ? Math.min(...places) : undefined;
}

/** Whether Excel shows a number rounded, so the reader of the file saw another
 * amount than the one stored. */
export function numberShownRounded(format: string, value: number) {
  const places = shownDecimals(format, value);
  return places !== undefined && Number(value.toFixed(places)) !== value;
}

/** The same for an amount already read in minor units. The column is 0-based. */
export function roundedAmountDisplay(
  sheet: SheetData,
  row: number,
  column: number,
  minor: number,
  decimals: number,
) {
  const address = `${row}:${column + 1}`,
    native = sheet.numericCells?.[address];
  if (!native) return false;
  return (sheet.numericDisplayFormats?.[address] ?? [native.format]).some(
    (format) => {
      const places = shownDecimals(format, native.value);
      return (
        places !== undefined &&
        places < decimals &&
        minor % 10 ** (decimals - places) !== 0
      );
    },
  );
}

/** A number format that shows a whole Gregorian day: day, month and year and
 * nothing else. A time, a missing part or another calendar is not one. */
export function dayFormat(format: string) {
  const [first, ...rest] = format.split(';');
  if (rest.length > 1 || (rest.length && rest[0].trim() !== '@')) return false;
  const section = first
    // A locale tag names a language; a longer code also picks a calendar, and
    // F400 and F800 show the system's own time or long date instead.
    .replace(/^\[\$-(?:(?!f[48]00)[0-9a-f]{1,4}|en-[a-z]{2})\]/i, '')
    .replace(/"[ ,،/.-]*"|\\[ ,،/.-]/g, ' ')
    .toLowerCase();
  return (
    /^[dmy ,،/.-]+$/.test(section) &&
    ['d', 'm', 'y'].every(
      (part) => section.match(new RegExp(`${part}+`, 'g'))?.length === 1,
    ) &&
    !/m{5}|y{5}|d{3}/.test(section)
  );
}
