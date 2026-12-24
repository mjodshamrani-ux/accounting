import type { StatementScope } from '../bank-statement-request.ts';
import type { StatementMatchResult } from '../bank-statement-match.ts';
import { check, guard } from './gate.ts';
import { distinct, identical } from './evidence.ts';

import {
  type BankStatementReading,
  STATEMENT_VOCABULARY,
  debitMarked,
  findHeader,
  linesOf,
  columnOf,
  fitted,
  latinDigits,
  normal,
  textOf,
  squeeze,
  pieceOf,
} from '../bank-statement-native.ts';
import type { NativePdfWordSource } from '../pdf-native-source.ts';
import { printedAmount, printedCells } from './pdf.ts';

// A verified print must cover the table body exactly once. Descriptions may
// span lines, but each movement takes its fields from its own first line.
export function verifyStatementPdf(
  source: NativePdfWordSource,
  r: BankStatementReading,
) {
  return guard(r, () => {
    check(r.sha256 === source.sha256 && r.pages.length === source.pages.length);
    const vocabulary = STATEMENT_VOCABULARY[r.layout];
    let cursor = 0;
    for (const page of source.pages) {
      const lines = linesOf(page.tokens);
      const header = findHeader(lines, vocabulary);
      check(!!header);
      const footer = vocabulary.page.exec(
        latinDigits(
          textOf(lines.at(-1)!.tokens.map(pieceOf), vocabulary.direction),
        ),
      );
      const declared = r.pages[page.page - 1];
      check(
        !!footer &&
          declared?.page === page.page &&
          declared.number === Number(footer[1]) &&
          declared.of === Number(footer[2]),
      );
      if (r.status === 'verified')
        check(
          declared.number === page.page && declared.of === source.pages.length,
        );
      let i = header.last + 1;
      while (i < lines.length - 1) {
        const record = r.lines[cursor++];
        check(record?.page === page.page);
        const first = lines[i];
        let item = 0;
        do {
          check(i < lines.length - 1);
          const raw = lines[i++];
          if (raw !== first || record.kind === 'continuation') {
            check(record.kind === 'movement' || record.kind === 'continuation');
            for (const t of raw.tokens)
              for (const piece of fitted(header.columns, t))
                check(columnOf(header.columns, piece) === 2);
          }
          const ids = raw.tokens.map((t) => t.item).sort((a, b) => a - b);
          for (const id of ids) check(record.items[item++] === id);
        } while (item < record.items.length);
        if (record.kind === 'continuation') continue;
        if (record.kind !== 'movement') {
          const columns = header.columns;
          const label = [];
          const amounts = new Map<number, string>();
          for (const piece of debitMarked(
            first.tokens.flatMap((t) => fitted(columns, t)),
            columns,
          )) {
            const col = columnOf(columns, piece);
            const raw = latinDigits(normal(piece.text));
            if (
              col !== undefined &&
              col >= 4 &&
              /^[\d.,]+(?: DR)?$/.test(raw)
            ) {
              check(!amounts.has(col));
              amounts.set(col, raw);
            } else label.push(piece);
          }
          check(
            squeeze(textOf(label, vocabulary.direction)) ===
              squeeze(vocabulary.labels[record.kind]),
          );
          if (record.kind === 'totals' || record.kind === 'page-totals') {
            printedAmount(
              amounts.get(4) ?? '0',
              r.decimals,
              record.withdrawal!,
            );
            printedAmount(amounts.get(5) ?? '0', r.decimals, record.deposit!);
          } else {
            check(amounts.has(6));
            printedAmount(amounts.get(6)!, r.decimals, record.balance!);
          }
          continue;
        }
        const { text, date } = printedCells(
          first.tokens,
          header.columns,
          debitMarked,
        );
        check(
          record.reference === text(3) &&
            record.date === date(0) &&
            record.valueDate === date(1),
        );
        printedAmount(text(4) || '0', r.decimals, record.withdrawal!);
        printedAmount(text(5) || '0', r.decimals, record.deposit!);
        printedAmount(text(6), r.decimals, record.balance!);
      }
    }
    check(cursor === r.lines.length);
  });
}

// Only the initial match, before any withheld or manually reviewed pairs.
export function verifyStatement(
  reading: BankStatementReading,
  scope: StatementScope,
  r: StatementMatchResult,
) {
  return guard(r, () => {
    const lines = reading.lines.filter((t) => t.kind === 'movement');
    check(lines.length === r.movements.length);
    let running = reading.opening;
    let withdrawals = 0n,
      deposits = 0n;
    for (const [i, line] of lines.entries()) {
      const m = r.movements[i];
      check(
        m.page === line.page &&
          m.reference === (line.reference ?? '') &&
          m.date === line.date &&
          m.amount === (line.withdrawal || line.deposit) &&
          m.direction === (line.withdrawal ? 'out' : 'in') &&
          m.balance === line.balance,
      );
      identical(m.items, line.items);
      if (!r.held && running !== null)
        check(
          running + (line.deposit ?? 0) - (line.withdrawal ?? 0) === m.balance,
        );
      withdrawals += BigInt(line.withdrawal ?? 0);
      deposits += BigInt(line.deposit ?? 0);
      running = m.balance;
    }
    if (r.held) {
      check(!r.auto.length);
      return;
    }
    if (reading.format === 'pdf') {
      const totals = reading.lines.find((l) => l.kind === 'totals');
      check(
        reading.opening === reading.lines[0]?.balance &&
          reading.closing === running &&
          reading.lines.find((l) => l.kind === 'closing')?.balance ===
            running &&
          !!totals &&
          totals.deposit === reading.deposits &&
          totals.withdrawal === reading.withdrawals &&
          deposits === BigInt(reading.deposits) &&
          withdrawals === BigInt(reading.withdrawals),
      );
    }
    check(
      r.statement.completeness !== 'unproven' &&
        !!r.statement.period &&
        (reading.status === 'verified' ||
          (scope.confirmedClosing !== null &&
            scope.confirmedClosing === running)),
    );
    const a = distinct(r.movements, (t) => t.id),
      b = distinct(r.cashbook, (t) => t.id);
    const counts = new Map<string, number>();
    for (const t of [...a.values(), ...b.values()]) {
      const key = t.reference.trim();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const m of r.auto) {
      const x = a.get(m.statement),
        y = b.get(m.cashbook);
      check(
        !!x &&
          !!y &&
          !!m.reference &&
          counts.get(m.reference) === 2 &&
          m.reference === x.reference.trim() &&
          m.reference === y.reference.trim() &&
          x.amount === y.amount &&
          x.direction === y.direction &&
          Math.abs(Date.parse(x.date) - Date.parse(y.date)) <=
            r.policy.dateWindowDays * 86400000,
      );
      a.delete(x.id);
      b.delete(y.id);
    }
    for (const g of r.review) {
      for (const id of g.statement) check(a.delete(id));
      for (const id of g.cashbook) check(b.delete(id));
    }
    for (const id of r.statementOnly) check(a.delete(id));
    for (const id of r.cashbookOnly) check(b.delete(id));
    check(!a.size && !b.size);
  });
}
