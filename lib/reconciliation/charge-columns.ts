import { balanceColumns, figure } from './balance-column.ts';
import { statesDay } from './header-abbreviations.ts';
import { headerMatches } from './header-labels.ts';
import type { SheetData } from './types.ts';

// A statement may print what was charged and what was paid in two columns that
// are never called debit and credit: "Amount | Payments | Balance". Read by the
// first of them alone, every payment would be nothing.
const currency = String.raw`(?:\s*\([a-z]{3}\))?`;
const charged = new RegExp(
  `^(?:amount|invoice amount|amount invoiced|amount charged|invoices?|invoiced|charges?|billed|المبلغ|مبلغ الفاتورة|الفواتير|فواتير|المطالبات|المستحق|مستحق له)${currency}$`,
  'i',
);
const paid = new RegExp(
  `^(?:payments?|paid|paid amount|payment amount|amount paid|amount received|payments? received|payments?/credits?|receipts?|received|المدفوع|المدفوعات|مدفوعات|المسدد|المبلغ المسدد|المبلغ المدفوع|السداد|سداد|السدادات|الدفعات|دفعات|المقبوضات|مسدد له)${currency}$`,
  'i',
);

export type ChargeColumns = {
  charges: number[];
  payments: number[];
  /** The running balance that proves them, and how many lines it proves. */
  proven?: { balance: number; steps: number };
};

/** The two columns, when the printed balance moves on every dated line by what
 * was charged less what was paid. Where payments are printed and the balance
 * does not prove it, nothing is `proven`: neither column alone is the
 * movement. */
export function chargeColumns(
  sheet: Pick<SheetData, 'rows' | 'numericCells'>,
  header: number,
  names: readonly string[],
): ChargeColumns | undefined {
  const at = (name: RegExp) =>
    names.flatMap((label, i) => (headerMatches(name, label) ? [i] : []));
  const [charges, payments] = [at(charged), at(paid)];
  if (!charges.length || !payments.length) return;
  const read = (i: number, n: number) => {
    const native = sheet.numericCells?.[`${i + 1}:${n + 1}`]?.value;
    return typeof native === 'number'
      ? Math.round(native * 100)
      : figure(sheet.rows[i][n] ?? '');
  };
  const below = sheet.rows.flatMap((_, i) => (i > header ? [i] : []));
  if (!below.some((i) => payments.some((n) => read(i, n)))) return;
  const balances = balanceColumns(names, [...charges, ...payments]);
  if (charges.length > 1 || payments.length > 1 || balances.length !== 1)
    return { charges, payments };
  const proves = (order: readonly number[]): number => {
    let from: number | undefined;
    let steps = 0;
    let settled = 0;
    for (const i of order) {
      const to = read(i, balances[0]);
      const charge = read(i, charges[0]);
      const payment = read(i, payments[0]);
      const net = (charge ?? 0) - (payment ?? 0);
      const follows =
        from !== undefined && to !== undefined && to - from === net;
      if (statesDay(sheet.rows[i]) && (charge || payment)) {
        if (to === undefined || (from !== undefined && !follows)) return 0;
        if (follows) {
          steps++;
          if (payment) settled++;
        }
      }
      // A day may be printed once for all its lines. One without a day that the
      // balance follows is such a line; a total does not move the balance.
      else if (net && follows) {
        steps++;
        if (payment) settled++;
      }
      from = to ?? from;
    }
    return steps > 1 && settled > 0 ? steps : 0;
  };
  // The newest line may be printed first.
  const steps = proves(below) || proves([...below].reverse());
  return {
    charges,
    payments,
    ...(steps ? { proven: { balance: balances[0], steps } } : {}),
  };
}
