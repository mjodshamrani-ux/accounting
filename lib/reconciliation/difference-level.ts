/** How large a difference is beside the supplier's own amount. A level only
 * names and colours what the accountant sees: it never matches two rows,
 * accepts a difference or closes a case, whatever the size. */
export type DifferenceLevel = 'near' | 'small' | 'large';

/** The highest share of each level, in thousandths of the supplier's amount:
 * 0.2% and 0.5%, as the owner proposed them. They give a name and a colour, and
 * say which typing slips are close enough to suggest; no match rests on them.
 */
export const DIFFERENCE_LIMITS = { near: 2, small: 5 } as const;

const size = (n: bigint) => (n < 0n ? -n : n);
const parts = (supplier: number, ledger: number) => ({
  gap: size(BigInt(supplier) - BigInt(ledger)),
  base: size(BigInt(supplier)),
});

/** Both amounts are in minor units, so a limit is met to the last halala. */
export function differenceLevel(
  supplier: number,
  ledger: number,
): DifferenceLevel {
  const { gap, base } = parts(supplier, ledger);
  if (gap * 1000n <= base * BigInt(DIFFERENCE_LIMITS.near)) return 'near';
  if (gap * 1000n <= base * BigInt(DIFFERENCE_LIMITS.small)) return 'small';
  return 'large';
}

/** The difference as a percentage of the supplier's amount, rounded up: a
 * difference is never shown as none, nor as within a limit it passes.
 * Nothing is written for a supplier amount of zero. */
export function differencePercent(supplier: number, ledger: number): string {
  const { gap, base } = parts(supplier, ledger);
  if (!base) return '';
  const up = (scale: bigint) => (gap * 100n * scale + base - 1n) / base;
  const digits = gap * 100n < base ? 3 : 2;
  const scaled = up(10n ** BigInt(digits))
    .toString()
    .padStart(digits + 1, '0');
  return `${scaled.slice(0, -digits)}.${scaled.slice(-digits)}%`;
}
