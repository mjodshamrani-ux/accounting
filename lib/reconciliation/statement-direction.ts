import { headerLabels, headerCellIssues } from './header-view.ts';
import {
  nonFinancialFooter,
  parseDate,
  parseMoney,
  structuralSummaryLabel,
} from './core.ts';
import { withConfirmedDays } from './confirmed-readings.ts';
import { chargeColumns } from './charge-columns.ts';
import {
  amountMarks,
  applyAmountSide,
  splitAmountCell,
} from './amount-marks.ts';
import { provenNonMovements } from './non-movement.ts';
import { MAX_ROWS } from './types.ts';
import { headerMatches, normalizeHeaderLabel } from './header-labels.ts';
import { runningColumns } from './balance-column.ts';
import { DOCUMENT_TYPE_HEADER } from './document-codes.ts';
import { figureOf } from './opening-balance.ts';
import { summaryLabel } from './row-labels.ts';
import {
  amountIssues,
  columnLetters,
  numericPrecisionIssue,
} from './stored-number.ts';
import type { Mapping, SourceFile } from './types.ts';

export type StatementDirection = {
  multiplier: 1 | -1;
  balanceColumn: number;
  checkedRows: number;
  reason: string;
};

const balanceHeader =
  /^(?:running(?: ap)? balance|الرصيد الجاري|الرصيد المتحرك|الرصيد التراكمي)(?:\s*\([a-z]{3}\))?$/i;
const openingLabel =
  /^(?:opening balance|balance brought forward|الرصيد ال[اإأ]فتتاحي|رصيد [اإأ]فتتاحي|الرصيد السابق|رصيد سابق|رصيد ما قبله|رصيد [أا]ول المدة)\s*[:：]?$/i;
const closingLabel =
  /^(?:closing (?:ap )?balance|balance carried forward|الرصيد الختامي|رصيد ختامي)\s*[:：]?$/i;

// What the start of a document's number, or its type, says of what is owed.
const raises = /^(?:S?INV|INVOICE|فاتورة)(?!\p{L})/iu;
const lowers =
  /^(?:RTV-)?(?:RINV|RFND|REFUND|CREDIT[ _-]*(?:NOTE|MEMO)|CMR?|CN|CRN|PAY|PMT|PAYMENT|سداد|دفعة|مرتجع)(?!\p{L})/iu;
// "Credit invoice" is a sale on credit and «فاتورة مرتجع» is a return: a name
// that speaks both ways says nothing.
const mixed =
  /return|credit|debit|pay|refund|مرتجع|إرجاع|ارجاع|سداد|دفع|دائن|مدين/iu;
const invoiceSide = (text: string): 1 | -1 | 0 =>
  raises.test(text) ? (mixed.test(text) ? 0 : 1) : lowers.test(text) ? -1 : 0;

/** The same proof for a balance column named only "Balance" or «الرصيد». The
 * name does not say whose balance it is, so the lines have to: every one moves
 * it by its own amount, the same way, and invoices raise it or payments lower
 * it. A line with a total's name where its date belongs moves nothing, and the
 * lines around it still have to meet. A book that
 * prints what is owed as a negative is not proven here, and is asked about. */
function plainBalanceDirection(
  file: SourceFile,
  mapping: Mapping,
  headers: readonly string[],
  decimals: number,
): StatementDirection | undefined {
  const sheet = file.sheets[mapping.sheet];
  const amounts = [mapping.debit, mapping.credit];
  const columns = runningColumns(sheet, mapping, headers);
  const used = [mapping.date, ...amounts, ...columns];
  if (
    columns.length !== 1 ||
    new Set(used).size !== used.length ||
    used.some((column) => column < 0 || column >= headers.length) ||
    sheet.hiddenRows.includes(mapping.header + 1) ||
    used.some(
      (column) => headerCellIssues(sheet, mapping.header, column).length,
    )
  )
    return;
  const balanceColumn = columns[0];
  const figure = figureOf(sheet, mapping, decimals);
  const types = headers.flatMap((header, column) =>
    DOCUMENT_TYPE_HEADER.test(
      header.trim().replace(/[._]/g, '').replace(/\s+/g, ' '),
    )
      ? [column]
      : [],
  );
  // A computed balance still shows which way the program counts.
  const unsafe = (row: number, column: number) =>
    amountIssues(sheet, row, column).some(
      (issue) =>
        column !== balanceColumn ||
        (!issue.startsWith('صيغة Excel في ') &&
          issue !==
            numericPrecisionIssue(`${columnLetters(column + 1)}${row}`)),
    );
  const aside = provenNonMovements(file, mapping, decimals);
  let previous: number | undefined;
  let multiplier: 1 | -1 | undefined;
  let steps = 0,
    agree = 0,
    against = 0;
  for (let i = 0; i < mapping.header; i++) {
    const filled = sheet.rows[i].flatMap((value, column) =>
      value.trim() ? [column] : [],
    );
    if (
      filled.length === 2 &&
      openingLabel.test(normalizeHeaderLabel(sheet.rows[i][filled[0]]))
    )
      previous = figure(i + 1, filled[1]);
  }
  for (let i = mapping.header + 1; i < sheet.rows.length; i++) {
    const row = sheet.rows[i],
      rn = i + 1;
    if (!row.some((value) => value.trim())) continue;
    const texts = amounts.map((column) => (row[column] ?? '').trim());
    const when = (row[mapping.date] ?? '').trim();
    if (
      !when ||
      summaryLabel.test(normalizeHeaderLabel(when)) ||
      !texts.some(Boolean) ||
      aside.has(rn)
    ) {
      // The opening line, a total, with a day or without, or a page heading:
      // only a line moves it.
      const printed = figure(rn, balanceColumn);
      if (previous === undefined && printed !== undefined && printed !== 0)
        previous = printed;
      continue;
    }
    if (
      sheet.hiddenRows.includes(rn) ||
      mapping.excluded[String(rn)]?.trim() ||
      sheet.rowIssues?.[String(rn)]?.length ||
      used.some((column) => unsafe(rn, column))
    )
      return;
    const [debit, credit] = amounts.map((column, side) =>
      splitAmountCell(texts[side]) ? figure(rn, column) : 0,
    );
    const printed = figure(rn, balanceColumn);
    if (
      debit === undefined ||
      credit === undefined ||
      printed === undefined ||
      debit < 0 ||
      credit < 0 ||
      (debit && credit)
    )
      return;
    const net = debit - credit;
    if (previous === undefined || net === 0) {
      if (previous !== undefined && printed !== previous) return;
      previous = printed;
      continue;
    }
    const way =
      printed - previous === net ? 1 : printed - previous === -net ? -1 : 0;
    if (!way || (multiplier !== undefined && way !== multiplier)) return;
    multiplier = way;
    steps++;
    const kind = [
      row[mapping.reference] ?? '',
      ...types.map((column) => row[column] ?? ''),
    ]
      .map((text) => invoiceSide(text.trim()))
      .find(Boolean);
    if (kind)
      if (kind === Math.sign(printed - previous)) agree++;
      else against++;
    previous = printed;
  }
  // A reversal may keep the name of the invoice it reverses.
  if (!multiplier || !agree || against * 4 > agree) return;
  return {
    multiplier,
    balanceColumn,
    checkedRows: steps,
    reason: `اتجاه المدين والدائن متحقق حسابيًا من ${steps} حركة: كل حركة تغيّر عمود «${headers[balanceColumn].trim()}» بمبلغها، وأنواع المستندات توافق هذا الاتجاه. فرق الرصيد = ${multiplier === 1 ? 'المدين − الدائن' : 'الدائن − المدين'}.`,
  };
}

/** Prove the split-column sign convention against every running-balance step.
 * This establishes arithmetic consistency with the source's displayed balance,
 * not the economic meaning of that balance or complete reconciliation. It does
 * not change the mapping, approve the PDF extraction, or exclude source rows.
 */
export function inferStatementDirection(
  source: SourceFile,
  mapping: Mapping,
  decimals = 2,
): StatementDirection | undefined {
  if (
    mapping.reportType !== 'transactions' ||
    ![0, 2, 3].includes(decimals) ||
    !['dot', 'comma'].includes(mapping.numberFormat) ||
    !['ymd', 'dmy', 'mdy'].includes(mapping.dateFormat)
  )
    return;
  const file = withConfirmedDays(source, mapping, decimals);
  const sheet = file.sheets[mapping.sheet];
  if (
    !sheet ||
    !Number.isInteger(mapping.header) ||
    mapping.header < 0 ||
    mapping.header >= sheet.rows.length ||
    sheet.rows.length > MAX_ROWS + 30
  )
    return;
  const marks = amountMarks(sheet, mapping);
  if (mapping.mode !== 'split' && !marks.applies) return;
  const amountColumns =
    mapping.mode === 'split'
      ? [mapping.debit, mapping.credit]
      : [mapping.amount, ...(marks.column < 0 ? [] : [marks.column])];
  const headers = headerLabels(sheet, mapping.header);
  // What was charged raises what is owed and what was paid lowers it: the names
  // say so, and the printed balance moves that way on every line.
  const pair =
    mapping.mode === 'split'
      ? chargeColumns(sheet, mapping.header, headers)
      : undefined;
  if (
    pair?.proven &&
    pair.charges[0] === mapping.debit &&
    pair.payments[0] === mapping.credit &&
    !sheet.hiddenRows.includes(mapping.header + 1) &&
    ![mapping.debit, mapping.credit, pair.proven.balance].some(
      (column) => headerCellIssues(sheet, mapping.header, column).length,
    )
  )
    return {
      multiplier: 1,
      balanceColumn: pair.proven.balance,
      checkedRows: pair.proven.steps,
      reason: `اتجاه المبالغ متحقق من العناوين ومن الرصيد (${pair.proven.steps} حركة): عمود «${headers[mapping.debit].trim()}» يزيد الرصيد، وعمود «${headers[mapping.credit].trim()}» ينقصه.`,
    };
  const candidates = headers.flatMap((header, column) =>
    headerMatches(balanceHeader, header) ? [column] : [],
  );
  if (!candidates.length && mapping.mode === 'split')
    return plainBalanceDirection(file, mapping, headers, decimals);
  if (candidates.length !== 1) return;
  const balanceColumn = candidates[0];
  const selected = [mapping.date, ...amountColumns, balanceColumn];
  if (
    selected.some(
      (column) =>
        !Number.isInteger(column) || column < 0 || column >= headers.length,
    ) ||
    new Set(selected).size !== selected.length
  )
    return;
  const currencyCodes = [...amountColumns, balanceColumn]
    .map((column) =>
      /\(([a-z]{3})\)\s*$/i.exec(headers[column])?.[1]?.toUpperCase(),
    )
    .filter((code) => code !== undefined);
  if (new Set(currencyCodes).size > 1) return;
  const formulas = new Set(sheet.formulaRows);
  const hidden = new Set(sheet.hiddenRows);
  const nonMovements = provenNonMovements(file, mapping, decimals);
  const cellIssue = (row: number, column: number) =>
    column === mapping.reference
      ? Boolean(sheet.cellIssues?.[`${row}:${column + 1}`]?.length)
      : amountIssues(sheet, row, column).length > 0;
  const rowIssue = (row: number) =>
    Boolean(sheet.rowIssues?.[row]?.length) ||
    (!sheet.cellIssues && formulas.has(row));
  const values = (row: string[], column: number) => (row[column] ?? '').trim();
  const amount = (
    row: string[],
    rn: number,
    column: number,
    text = values(row, column),
  ): number => {
    const native = sheet.numericCells?.[`${rn}:${column + 1}`];
    if (native) {
      if (
        typeof native.value !== 'number' ||
        typeof native.format !== 'string' ||
        /%/.test(native.format)
      )
        throw new Error('Unusable native amount');
      return parseMoney(String(native.value), 'dot', decimals);
    }
    return parseMoney(text, mapping.numberFormat, decimals);
  };
  const split = (row: string[], rn: number): bigint => {
    if (mapping.mode === 'signed')
      return BigInt(
        applyAmountSide(sheet, mapping, marks, row, rn, (text) =>
          amount(row, rn, mapping.amount, text),
        ),
      );
    const debit = splitAmountCell(values(row, mapping.debit)),
      credit = splitAmountCell(values(row, mapping.credit));
    if (!debit && !credit) throw new Error('Missing movement');
    const d = debit ? amount(row, rn, mapping.debit) : 0;
    const c = credit ? amount(row, rn, mapping.credit) : 0;
    if (d < 0 || c < 0 || (d !== 0 && c !== 0))
      throw new Error('Unproven split direction');
    return BigInt(d) - BigInt(c);
  };
  // Header semantics are evidence too; a formula/obscured header cannot prove them.
  if (
    hidden.has(mapping.header + 1) ||
    rowIssue(mapping.header + 1) ||
    selected.some(
      (column) => headerCellIssues(sheet, mapping.header, column).length,
    )
  )
    return;

  let previousBalance: number | undefined;
  let openingSplit: bigint | undefined;
  let openingBalance: number | undefined;
  let previousDate: string | undefined;
  let multiplier: 1 | -1 | undefined;
  let checkedRows = 0;
  let nonzeroSteps = 0;
  let leading = true;
  let closed = false;
  try {
    for (let i = mapping.header + 1; i < sheet.rows.length; i++) {
      const row = sheet.rows[i],
        rn = i + 1;
      if (hidden.has(rn)) return;
      const populated = row.some((value) => value.trim());
      if (!populated) {
        if (rowIssue(rn) || selected.some((column) => cellIssue(rn, column)))
          return;
        continue;
      }
      const isLeading = leading;
      leading = false;
      if (row.slice(headers.length).some((value) => value.trim())) return;
      const label = structuralSummaryLabel(row, mapping, headers, isLeading);
      const repeatedHeader =
        row.length === headers.length &&
        row.every((value, column) => value.trim() === headers[column].trim());
      if (label && openingLabel.test(normalizeHeaderLabel(label))) {
        if (
          !isLeading ||
          previousBalance !== undefined ||
          rowIssue(rn) ||
          selected.some((column) => cellIssue(rn, column))
        )
          return;
        const typeColumn = headers.findIndex((header) =>
          /^(type|doc type|document type|النوع|نوع المستند)$/i.test(
            normalizeHeaderLabel(header),
          ),
        );
        if (
          [mapping.reference, typeColumn]
            .filter((column) => column >= 0)
            .some(
              (column) =>
                cellIssue(rn, column) ||
                Boolean(sheet.referenceIssues?.[`${rn}:${column + 1}`]?.length),
            )
        )
          return;
        previousBalance = openingBalance = amount(row, rn, balanceColumn);
        if (amountColumns.some((column) => values(row, column)))
          openingSplit = split(row, rn);
        const dateText = values(row, mapping.date);
        if (dateText && !openingLabel.test(normalizeHeaderLabel(dateText)))
          previousDate = parseDate(dateText, mapping.dateFormat);
        continue;
      }
      if (label || nonFinancialFooter(row) || repeatedHeader) {
        // A summary/footer is not an unchecked transaction. It remains present
        // in SourceFile and is independently handled by normalization. An unsafe
        // structural label cannot be used to bypass malformed movement evidence.
        if (hidden.has(rn)) return;
        if (
          (sheet.rowIssues?.[rn] ?? []).some(
            (issue) => !issue.startsWith('نص يعبر حد عمود؛'),
          )
        )
          return;
        const labelColumns = row.flatMap((value, column) =>
          label
            ? value.trim() === label
              ? [column]
              : []
            : value.trim()
              ? [column]
              : [],
        );
        if (
          labelColumns.some(
            (column) =>
              (sheet.cellIssues?.[`${rn}:${column + 1}`] ?? []).some(
                (issue) => !issue.startsWith('خلية مدمجة في '),
              ) ||
              Boolean(sheet.referenceIssues?.[`${rn}:${column + 1}`]?.length),
          )
        )
          return;
        if (label && closingLabel.test(normalizeHeaderLabel(label))) {
          if (previousBalance === undefined) return;
          const closingText = values(row, balanceColumn);
          if (closingText) {
            if (
              cellIssue(rn, balanceColumn) ||
              (!sheet.cellIssues && formulas.has(rn))
            )
              return;
            if (
              /^[A-Z]{3}$/.test(closingText) &&
              !sheet.numericCells?.[`${rn}:${balanceColumn + 1}`]
            ) {
              // A standalone footer can have different alignment from the body:
              // its currency token may occupy the running-balance column. Check
              // one explicit amount elsewhere; never move or rewrite its cell.
              const footerAmounts: number[] = [];
              for (const [column, raw] of row.entries()) {
                const text = raw.trim();
                if (!text || text === label) continue;
                if (/^[A-Z]{3}$/.test(text)) {
                  if (currencyCodes.length && !currencyCodes.includes(text))
                    return;
                  continue;
                }
                if (cellIssue(rn, column)) return;
                footerAmounts.push(amount(row, rn, column));
              }
              if (
                footerAmounts.length !== 1 ||
                footerAmounts[0] !== previousBalance
              )
                return;
            } else if (amount(row, rn, balanceColumn) !== previousBalance)
              return;
          }
          closed = true;
        }
        continue;
      }
      if (nonMovements.has(rn)) continue;
      // User exclusions cannot fill a gap in the arithmetic proof. A skipped
      // movement (even with zero net value) means the complete chain is unknown.
      if (
        mapping.excluded[String(rn)]?.trim() ||
        closed ||
        previousBalance === undefined
      )
        return;
      if (rowIssue(rn) || selected.some((column) => cellIssue(rn, column)))
        return;
      const date = parseDate(values(row, mapping.date), mapping.dateFormat);
      if (previousDate && date < previousDate) return;
      const currentBalance = amount(row, rn, balanceColumn);
      const net = split(row, rn);
      const delta = BigInt(currentBalance) - BigInt(previousBalance);
      if (net === 0n) {
        if (delta !== 0n) return;
      } else {
        const direction = delta === net ? 1 : delta === -net ? -1 : undefined;
        if (
          direction === undefined ||
          (multiplier !== undefined && direction !== multiplier)
        )
          return;
        multiplier = direction;
        nonzeroSteps++;
      }
      checkedRows++;
      previousBalance = currentBalance;
      previousDate = date;
    }
    if (multiplier === undefined || nonzeroSteps < 2) return;
    if (
      openingSplit !== undefined &&
      openingSplit !== 0n &&
      openingSplit * BigInt(multiplier) !== BigInt(openingBalance!)
    )
      return;
    return {
      multiplier,
      balanceColumn,
      checkedRows,
      reason: `اتجاه المدين والدائن متحقق حسابيًا من الرصيد الافتتاحي وجميع الحركات (${checkedRows} حركة، منها ${nonzeroSteps} غير صفرية) مقابل عمود «${headers[balanceColumn].trim()}»: فرق الرصيد = ${multiplier === 1 ? 'المدين − الدائن' : 'الدائن − المدين'}.`,
    };
  } catch {
    return;
  }
}
