import type { SourceFile } from '../../lib/reconciliation/types.ts';

// Statements put together at random from the names, orders and habits that
// accountants' files show. Everything in them is invented.
export type Line = { row: number; amount: number };
export type Statement = {
  file: SourceFile;
  lines: Line[];
  /** The balance brought forward, where the statement prints it. */
  opening?: number;
  text: string;
};

/** The same numbers for the same seed, on every machine. */
export function chances(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (from: number, to: number) =>
    from + Math.floor(next() * (to - from + 1));
  return {
    int,
    chance: (part: number) => next() < part,
    pick: <T>(from: readonly T[]) => from[int(0, from.length - 1)],
  };
}

const PAIRS = [
  ['مدين', 'دائن'],
  ['Debit', 'Credit'],
  ['Debit (SAR)', 'Credit (SAR)'],
  ['عليه', 'له'],
  ['لنا', 'علينا'],
  ['زيادة', 'نقص'],
  ['وارد', 'صادر'],
  ['صادر', 'وارد'],
  ['In', 'Out'],
  ['مبيعات', 'تحصيل'],
  ['مبيعات', 'مرتجع وسداد'],
  ['Charges', 'Payments'],
  ['المبلغ', 'المسدد'],
  ['Amount', 'Payments'],
  ['بضاعة', 'نقدية'],
  ['Increase', 'Decrease'],
  ['+', '-'],
] as const;
const SINGLES = [
  'المبلغ',
  'Amount',
  'صافي الحركة',
  '+/-',
  '',
  'Movement',
  'المبلغ (SAR)',
  'القيمة',
];
/** Columns that are not the movement, whatever they are called. */
const OTHERS = {
  foreign: ['المبلغ (USD)', 'Foreign Amount', 'Amount', 'المبلغ'],
  net: ['قبل الضريبة', 'Net', 'الصافي', 'Amount'],
  vat: ['الضريبة 15%', 'VAT'],
  whole: ['قيمة المستند', 'Invoice Amount', 'المبلغ'],
  left: ['المتبقي', 'Outstanding'],
  count: ['م', '#'],
  order: ['أمر الشراء', 'PO No'],
  kind: ['النوع', 'Type'],
} as const;
type Other = keyof typeof OTHERS;

const money = (value: number) => {
  const [whole, part] = Math.abs(value).toFixed(2).split('.');
  const grouped = `${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${part}`;
  return value < 0 ? `-${grouped}` : grouped;
};
const round = (value: number) => Math.round(value * 100) / 100;

export function randomStatement(seed: number): Statement {
  const { int, chance, pick } = chances(seed);
  const balance = chance(0.75);
  const daily = balance && chance(0.15);
  // Some programs print the balance without saying on which side it is.
  const bare = balance && chance(0.12);
  const newest = chance(0.15);
  const two = chance(0.7);
  const signs = pick(['minus', 'brackets', 'none']);
  const zero = pick(['', '0.00', '-']);
  const rate = pick([1, 3.75]);
  const deducts = two && chance(0.1);
  const turns = two && chance(0.12);
  const others = (Object.keys(OTHERS) as Other[]).filter(() => chance(0.18));
  const before = others.filter(() => chance(0.6));
  const shape = [
    'date',
    'number',
    'words',
    ...before,
    ...(two ? (chance(0.85) ? ['up', 'down'] : ['down', 'up']) : ['one']),
    ...(deducts ? ['cut'] : []),
    ...(balance ? ['balance'] : []),
    ...others.filter((name) => !before.includes(name)),
  ];
  if (chance(0.15)) shape.reverse();
  const [up, down] = pick(PAIRS);
  const heading: Record<string, string> = {
    date: pick(['التاريخ', 'Date', 'تاريخ الحركة']),
    number: pick(['رقم المستند', 'Reference', 'رقم السند']),
    words: pick(['البيان', 'Description']),
    up,
    down,
    one: pick(SINGLES),
    cut: pick(['خصم', 'Discount', 'WHT Deducted', 'ضريبة مستقطعة']),
    balance: pick(['الرصيد', 'Balance', 'الرصيد (SAR)']),
  };
  for (const name of others) heading[name] = pick(OTHERS[name]);
  const put = (cells: Record<string, string>) =>
    shape.map((name) => cells[name] ?? '');

  let running = chance(0.7) ? int(0, 60) * 500 : 0;
  const opening = running;
  let day = int(1, 4);
  const count = int(4, 11);
  const moves = Array.from({ length: count }, (_, i) => {
    const raises = i === 0 || chance(0.55);
    const size = int(2, 90) * 250 + (chance(0.3) ? int(1, 99) / 100 : 0);
    const back = turns && i > 0 && chance(0.2);
    const amount = (raises ? size : -size) * (back ? -1 : 1);
    const cut =
      deducts && !raises && !back && chance(0.6) ? round(size * 0.05) : 0;
    running = round(running + amount);
    day = Math.min(28, day + (daily && i % 2 ? 0 : int(1, 3)));
    const date = `${String(day).padStart(2, '0')}/05/2031`;
    return { raises, size, back, amount, cut, date, balance: running, i };
  });
  const row = (move: (typeof moves)[number]) => {
    const { raises, size, back, amount, cut } = move;
    const side = money((back ? -1 : 1) * round(size - cut));
    const shown = !daily || moves[move.i + 1]?.date !== move.date;
    return put({
      date: move.date,
      number: `${raises ? 'INV' : 'PAY'}-${1000 + move.i * 7}`,
      words: raises ? pick(['توريد مواد', 'Supply']) : pick(['سداد', 'تحويل']),
      up: raises ? side : zero,
      down: raises ? zero : side,
      one:
        signs === 'none' || amount > 0
          ? money(size)
          : signs === 'minus'
            ? money(amount)
            : `(${money(size)})`,
      cut: cut ? money(cut) : zero,
      balance: shown ? money(bare ? Math.abs(move.balance) : move.balance) : '',
      foreign: money(size / rate),
      net: money(size / 1.15),
      vat: money(size - size / 1.15),
      whole: money(raises ? size : size + pick([0, 500, 1500])),
      left: raises ? money(pick([0, size, size / 2])) : '0.00',
      count: String(move.i + 1),
      order: `PO-${int(100, 999)}`,
      kind: raises ? 'فاتورة' : 'سند قبض',
    });
  };

  const rows: string[][] = chance(0.5)
    ? [put({ [shape[0]]: 'شركة مخترعة للتجارة' })]
    : [];
  const title = put(heading);
  rows.push(title);
  const lines: Line[] = [];
  const first = put({
    date: chance(0.5) ? '01/05/2031' : '',
    words: pick(['رصيد افتتاحي', 'رصيد سابق', 'Opening Balance']),
    balance: money(opening),
    up: zero,
    down: zero,
    one: '0.00',
  });
  // A few leave out the balance that the first line begins from.
  const opened = opening !== 0 ? chance(0.93) : chance(0.3);
  if (opened && !newest) rows.push(first);
  const [again, note] = [int(2, count * 5), int(1, count * 7)];
  const order = newest ? [...moves].reverse() : moves;
  for (const [at, move] of order.entries()) {
    if (at === again)
      rows.push(put({ ...heading, date: 'تاريخ العملية', words: 'التفاصيل' }));
    if (at === note) rows.push(put({ words: 'ملاحظة: يرجى المطابقة' }));
    rows.push(row(move));
    lines.push({ row: rows.length, amount: move.amount });
  }
  if (opened && newest) rows.push(first);
  if (chance(0.6)) {
    const sum = (raises: boolean) =>
      money(
        round(
          moves
            .filter((move) => move.raises === raises)
            .reduce(
              (so, move) =>
                so + Math.abs(move.amount) * (move.back ? -1 : 1) - move.cut,
              0,
            ),
        ),
      );
    rows.push(
      put({
        words: pick(['الإجمالي', 'Total', 'المجموع']),
        up: sum(true),
        down: sum(false),
        balance: money(bare ? Math.abs(running) : running),
      }),
    );
  }
  return {
    file: {
      name: 'x.csv',
      sheets: [{ name: 'S', rows, formulaRows: [], hiddenRows: [] }],
    },
    lines,
    // Without a balance column its line holds no figure.
    ...(opened ? { opening: balance ? opening : 0 } : {}),
    text: rows.map((cells) => cells.join(' | ')).join('\n'),
  };
}
