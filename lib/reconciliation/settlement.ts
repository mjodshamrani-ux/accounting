import { leftOpenRows } from './accepted-difference.ts';
import { safeSum } from './core.ts';
import { unverifiedExclusions } from './localized-read-errors.ts';
import { beginsOn, namedReturns } from './lone-rows.ts';
import { statesNoBalance } from './opening-balance.ts';
import type {
  AuditEvent,
  Comparison,
  SourceResult,
  Transaction,
} from './types.ts';

export type SettlementLine = { count: number; amount: number };

/** What the accountant has said that this figure rests on. */
export type SettlementInput = {
  /** Rows left open: pairs that are not taken as one document, and older rows
   * the other side never recorded. */
  events?: readonly AuditEvent[];
  /** What was already open before both statements and stands in neither, as
   * last period's list has it: supplier's balance less ours. */
  carried?: number;
};

/** Where the difference between two closing balances comes from. Every row of
 * both books is in exactly one part, so the parts always add up to it. */
export type Settlement = {
  supplierClosing: number;
  ledgerClosing: number;
  /** Sides whose file states no balance: the sum of its lines stands for it. */
  summed: Transaction['side'][];
  /** Supplier closing minus ledger closing. */
  gap: number;
  /** What the opening balances leave between them, once the rows that are
   * older than the other statement are taken to be inside its opening. */
  before: number;
  earlier: SettlementLine;
  /** What the accountant carried from last period's list. */
  carried: number;
  /** Documents both books hold with two amounts, with the returns that name
   * them. */
  inDocuments: SettlementLine;
  /** What only one book holds, by the way it moves that book's balance. */
  open: Record<
    'supplierRaises' | 'supplierLowers' | 'ledgerRaises' | 'ledgerLowers',
    SettlementLine
  >;
  /** The gap without the open rows: what stays between the two balances when
   * each book has recorded what it lacks. */
  final: number;
  /** Pairs in that figure the accountant has not decided on. */
  waiting: number;
  /** Older rows, whether they count inside the other opening or were said to
   * be open still. */
  older: { row: Transaction; open: boolean }[];
  /** Every row that no pair holds, under the part it is in. */
  rows: Record<'earlier' | 'returns' | 'open', Transaction[]>;
};

/** The two balances of a file, or of a list that states none: its lines are
 * then all that is owed. Nothing where the reading is not complete. */
function balancesOf(
  source: SourceResult,
): { opening: number; closing: number; summed: boolean } | undefined {
  if (source.errors.length || unverifiedExclusions(source).length) return;
  const total = safeSum(source.transactions.map((t) => t.amount));
  if (source.opening === null && source.closing === null)
    // Lines left out for their date are owed all the same.
    return statesNoBalance(source) &&
      !source.excluded.some((row) => row.kind === 'outside-period')
      ? { opening: 0, closing: total, summed: true }
      : undefined;
  if (
    source.opening === null ||
    source.closing === null ||
    safeSum([source.opening, total]) !== source.closing
  )
    return;
  return { opening: source.opening, closing: source.closing, summed: false };
}

/** The whole difference between the two balances, part by part. It matches
 * nothing and accepts nothing: a pair the accountant left open is open in both
 * books, and one that still waits is counted as suggested and said so. */
export function settlementOf(
  result: Pick<Comparison, 'cases' | 'supplier' | 'ledger'>,
  { events = [], carried = 0 }: SettlementInput = {},
): Settlement | undefined {
  const s = balancesOf(result.supplier),
    l = balancesOf(result.ledger);
  // Two lists of movements that state no balance have none to compare.
  if (!s || !l || (s.summed && l.summed)) return;
  const left = leftOpenRows(events);
  const signed = (t: Transaction) =>
    t.side === 'supplier' ? t.amount : -t.amount;
  const line = (rows: readonly Transaction[], by = signed): SettlementLine => ({
    count: rows.length,
    amount: safeSum(rows.map(by)),
  });
  const members = (c: Comparison['cases'][number]) => [
    ...c.supplierMembers,
    ...c.ledgerMembers,
  ];
  const together = new Set(
    result.cases.filter(
      (c) =>
        c.supplierMembers.length &&
        c.ledgerMembers.length &&
        c.status !== 'Rejected' &&
        (c.status === 'Matched' || !members(c).some((t) => left.has(t.id))),
    ),
  );
  const returns = [...namedReturns(result.cases, true)]
    .filter(([c]) => together.has(c))
    .flatMap(([, { rows }]) => rows);
  const counted = new Set(returns.map((t) => t.id));
  const lone = result.cases
    .filter((c) => !together.has(c))
    .flatMap((c) =>
      members(c).map((row) => ({ row, paired: members(c).length > 1 })),
    )
    .filter(({ row }) => !counted.has(row.id));
  // Only a balance that is stated can hold what came before it, and a row of
  // a pair is a document the other book knows.
  const begins = {
    supplier: l.summed ? undefined : beginsOn(result.ledger),
    ledger: s.summed ? undefined : beginsOn(result.supplier),
  };
  const isOlder = ({ row, paired }: (typeof lone)[number]) =>
    !paired && !!begins[row.side] && row.date < begins[row.side]!;
  const older = lone
    .filter(isOlder)
    .map(({ row }) => ({ row, open: left.has(row.id) }));
  const early = older.filter((o) => !o.open).map((o) => o.row);
  const inside = new Set(early.map((t) => t.id));
  const open = lone.map((o) => o.row).filter((t) => !inside.has(t.id));
  const part = (side: Transaction['side'], raises: boolean) =>
    line(
      open.filter((t) => t.side === side && t.amount > 0 === raises),
      (t) => t.amount,
    );
  const apart = [...together].filter((c) => c.variance !== 0);
  const inDocuments = {
    count: apart.length,
    amount: safeSum([...apart.map((c) => c.variance), ...returns.map(signed)]),
  };
  const earlier = line(early);
  const before = safeSum([s.opening, -l.opening, earlier.amount, -carried]);
  const gap = safeSum([s.closing, -l.closing]);
  const final = safeSum([before, inDocuments.amount]);
  // Two ways to the same figure, or none is shown.
  if (safeSum([final, line(open).amount, carried]) !== gap) return;
  return {
    supplierClosing: s.closing,
    ledgerClosing: l.closing,
    summed: [
      ...(s.summed ? (['supplier'] as const) : []),
      ...(l.summed ? (['ledger'] as const) : []),
    ],
    gap,
    before,
    earlier,
    carried,
    inDocuments,
    open: {
      supplierRaises: part('supplier', true),
      supplierLowers: part('supplier', false),
      ledgerRaises: part('ledger', true),
      ledgerLowers: part('ledger', false),
    },
    final,
    waiting: [...together].filter((c) => c.status === 'Needs Review').length,
    older,
    rows: { earlier: early, returns, open },
  };
}
