import {
  columnOf,
  fitted,
  statementDate,
  textOf,
  type Columns,
  type Piece,
  type Token,
} from '../bank-statement-native.ts';
import { digits } from './evidence.ts';
import { check } from './gate.ts';

// G1/A1 still own glyphs, mixed-direction text and geometric placement.
// Inspect the native pieces by physical column before trusting a reader's
// choice of amount, reference or document. Never re-open the PDF here.
export function printedCells(
  tokens: Token[],
  columns: Columns,
  join: (pieces: Piece[], columns: Columns) => Piece[],
) {
  const cells: Piece[][] = columns.start.map(() => []);
  for (const piece of join(
    tokens.flatMap((t) => fitted(columns, t)),
    columns,
  )) {
    const i = columnOf(columns, piece);
    check(i !== undefined);
    cells[i].push(piece);
  }
  const text = (i: number) => textOf(cells[i] ?? [], columns.direction);
  const date = (i: number) =>
    statementDate(
      cells[i]?.length === 1
        ? cells[i][0].readings
        : [text(i).replace(/\s/gu, '')],
      columns.direction === 'rtl' ? 'ar' : 'en',
    );
  return { text, date };
}

export function printedAmount(raw: string, decimals: number, expected: number) {
  const text = raw.replace(/[,٬]/gu, '').replace(/^(.+) DR$/u, '-$1');
  digits(text, decimals, expected);
}
