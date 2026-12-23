import {
  applyAmountSide,
  amountMarks,
  splitAmountCell,
  splitAmountCurrency,
} from './amount-marks.ts';
import { parseDate, parseMoney, repeatsHeaderRow } from './core.ts';
import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import type { Mapping, SourceFile } from './types.ts';

// Accounting programs print lines among the movements that are not movements:
// the name of the account or the party above its lines, totals named after it,
// a balancing line, signatures. Each is set aside only on proof, never on the
// look of its words. A line that is not proven stays a reading error.
const digits = /\p{Nd}/u;
const closing =
  /^(?:closing balance|balance c\/f|balance carried forward|balance due|amount due|total due|الرصيد الختامي|رصيد ختامي|الرصيد المستحق|المبلغ المستحق|رصيد [أآا]خر المدة)\s*[:：]?$/i;

/** Rows proven not to be movements, with the proof shown for each. */
export function provenNonMovements(
  file: SourceFile,
  mapping: Mapping,
  decimals: number,
): Map<number, string> {
  const proven = new Map<number, string>();
  const sheet = file.sheets[mapping.sheet];
  // A PDF line or an image row can be part of a neighbour; only a table whose
  // rows are the file's own rows can prove that a line stands alone.
  if (!sheet || file.pdf || file.visual || sheet.rowPages) return proven;
  const headers = headerLabels(sheet, mapping.header);
  const columns =
    mapping.mode === 'signed'
      ? [mapping.amount]
      : [mapping.debit, mapping.credit];
  if (mapping.date < 0 || columns.some((column) => column < 0)) return proven;
  const marks = amountMarks(sheet, mapping);
  if (marks.problem) return proven;
  const hidden = new Set(sheet.hiddenRows);
  const cell = (row: string[], column: number) =>
    column < 0 ? '' : (row[column] ?? '').trim();
  const side = (row: string[], column: number) =>
    splitAmountCell(cell(row, column));
  const read = (rn: number, column: number, text: string) => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`];
    return native
      ? parseMoney(String(native.value), 'dot', decimals)
      : parseMoney(
          splitAmountCurrency(text).text,
          mapping.numberFormat,
          decimals,
        );
  };
  /** Amounts by column (debit and credit, or the one signed amount). */
  const amounts = (row: string[], rn: number): bigint[] | undefined => {
    if (columns.every((column) => !side(row, column))) return;
    try {
      if (mapping.mode === 'signed')
        return [
          BigInt(
            applyAmountSide(sheet, mapping, marks, row, rn, (text) =>
              read(rn, mapping.amount, text),
            ),
          ),
        ];
      return columns.map((column) =>
        BigInt(side(row, column) ? read(rn, column, side(row, column)) : 0),
      );
    } catch {
      return;
    }
  };
  const dated = (row: string[]) => {
    try {
      parseDate(cell(row, mapping.date), mapping.dateFormat);
      return true;
    } catch {
      return false;
    }
  };
  type Line = {
    row: string[];
    rn: number;
    amounts?: bigint[];
    movement: boolean;
  };
  const lines: Line[] = sheet.rows.flatMap((row, i) => {
    if (i <= mapping.header || row.every((value) => !value.trim())) return [];
    const values = amounts(row, i + 1);
    return [
      { row, rn: i + 1, amounts: values, movement: !!values && dated(row) },
    ];
  });
  const add = (a: bigint[], b: bigint[]) => a.map((value, i) => value + b[i]);
  const zero = columns.map(() => 0n);
  const size = (value: bigint) => (value < 0n ? -value : value);
  const net = (values: bigint[]) =>
    values.length > 1 ? values[0] - values[1] : values[0];
  // Many programs date the closing balance like a movement. It is one line
  // more than the movements only when it is the last, says nothing else, and
  // equals the net of all the lines before it.
  const final = lines.findLastIndex((line) => line.movement);
  const end = lines[final];
  if (end && !hidden.has(end.rn) && !sheet.rowIssues?.[end.rn]?.length) {
    const before = lines.slice(0, final).filter((line) => line.movement);
    const words = end.row.filter(
      (value, column) => /\p{L}/u.test(value) && column !== mapping.date,
    );
    if (
      before.length > 1 &&
      words.length === 1 &&
      closing.test(normalizeHeaderLabel(words[0])) &&
      !cell(end.row, mapping.reference) &&
      size(net(end.amounts!)) ===
        size(net(before.reduce((sum, line) => add(sum, line.amounts!), zero)))
    ) {
      end.movement = false;
      proven.set(
        end.rn,
        'رصيد ختامي مثبت حسابيًا: يساوي صافي الحركات المقروءة.',
      );
    }
  }
  const first = lines.findIndex((line) => line.movement);
  if (first < 0) return proven;
  const last = lines.findLastIndex((line) => line.movement);
  const all = lines.reduce(
    (sum, line) => (line.movement ? add(sum, line.amounts!) : sum),
    zero,
  );
  const same = (a: bigint[], b: bigint[]) =>
    a.every((value, i) => value === b[i]);
  const preamble = new Set(
    sheet.rows
      .slice(0, mapping.header)
      .map((row) => row.filter((value) => value.trim()))
      .filter((values) => values.length === 1)
      .map((values) => values[0].trim()),
  );
  // A second heading can begin another party's lines. Then none is set aside.
  const heading = (line: Line) => {
    const filled = line.row.flatMap((value, column) =>
      value.trim() ? [column] : [],
    );
    return (
      filled.length === 1 &&
      filled[0] !== mapping.reference &&
      !columns.includes(filled[0]) &&
      (filled[0] !== mapping.date || !digits.test(line.row[filled[0]])) &&
      /\p{L}/u.test(line.row[filled[0]])
    );
  };
  const text = (line: Line) =>
    line.row
      .map((value) => value.trim())
      .filter(Boolean)
      .join(' ');
  const reprinted = (line: Line, at: number) =>
    preamble.has(text(line)) &&
    lines
      .slice(at + 1, at + 8)
      .some(({ row }) => repeatsHeaderRow(row, headers));
  const headings = lines.filter(
    (line, at) => at < last && heading(line) && !reprinted(line, at),
  );

  const movements = lines.filter((line) => line.movement).length;
  let before = zero;
  let count = 0;
  lines.forEach((line, at) => {
    if (line.movement) {
      before = add(before, line.amounts!);
      count++;
      return;
    }
    const { row, rn } = line;
    if (proven.has(rn)) return;
    if (
      hidden.has(rn) ||
      row.slice(headers.length).some((value) => value.trim()) ||
      sheet.rowIssues?.[rn]?.length
    )
      return;
    if (heading(line)) {
      if (reprinted(line, at))
        proven.set(
          rn,
          'سطر من ترويسة الصفحة تكرر حرفيًا قبل صف العناوين المكرر.',
        );
      else if (at < first && headings.length === 1)
        proven.set(
          rn,
          `عنوان وحيد قبل أول حركة، بلا تاريخ ولا مرجع ولا مبلغ: «${text(line)}». تأكد أنه يخص هذا المورد.`,
        );
      else if (at > last)
        proven.set(rn, 'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.');
      return;
    }
    if (digits.test(cell(row, mapping.date)) || cell(row, mapping.reference))
      return;
    if (at > last && !digits.test(row.join(' '))) {
      proven.set(rn, 'سطر نصي بعد آخر حركة، بلا تاريخ ولا مرجع ولا مبلغ.');
      return;
    }
    const labels = row
      .map((value) => value.trim())
      .filter(
        (value, column) => /\p{L}/u.test(value) && !columns.includes(column),
      );
    const isTotal =
      /^(?:total|sub ?total|grand total|sum|الإجمالي|الاجمالي|إجمالي|اجمالي|المجموع|مجموع)(?=$|[\s:：-])/i;
    // An undated movement could equal one earlier amount by chance, so an
    // unnamed line must equal several of them.
    const several = (n: number) =>
      n > 1 || (n === 1 && labels.some((label) => isTotal.test(label)));
    if (
      line.amounts &&
      ((several(count) && same(line.amounts, before)) ||
        (several(movements) && same(line.amounts, all)))
    ) {
      proven.set(rn, 'مجموع مثبت حسابيًا: يساوي مجموع الحركات المقروءة.');
      return;
    }
    if (at < last) return;
    const larger = columns.length > 1 && all[0] < all[1] ? all[1] : all[0];
    const figures = row.flatMap((value, column) =>
      digits.test(value) ? [{ value: value.trim(), column }] : [],
    );
    if (
      columns.length > 1 &&
      !labels.length &&
      line.amounts?.every((value) => value === larger)
    )
      proven.set(
        rn,
        'سطر موازنة مثبت حسابيًا: جانباه يساويان الجانب الأكبر من الحركات.',
      );
    else if (
      figures.length === 1 &&
      row.some((value) => closing.test(normalizeHeaderLabel(value)))
    ) {
      let value: bigint;
      try {
        value = BigInt(read(rn, figures[0].column, figures[0].value));
      } catch {
        return;
      }
      if (size(value) === size(net(all)))
        proven.set(rn, 'رصيد ختامي مثبت حسابيًا: يساوي صافي الحركات المقروءة.');
    }
  });
  return proven;
}
