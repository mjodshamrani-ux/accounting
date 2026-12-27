// Verify claims from the physical sheet and the submitted scope, not by
// repeating the match search or replaying compare(). No inferred new match.
import type { SupplierReconciliationInput } from '../supplier-reconciliation.ts';
import type {
  Comparison,
  SourceResult,
  Transaction,
  Scope,
  Match,
} from '../types.ts';
import { check, guard } from './gate.ts';
import { verifyNumbering } from './numbering.ts';
import {
  balanceSteps,
  negativeLines,
  closingHolds,
  joinHolds,
  openingHolds,
  lowersByKind,
  withDays,
  printedMinor as minor,
  provesDate,
  sidedAmount,
  statedSides,
  withoutCurrency,
} from './printed.ts';

function sum(x: number, y: number) {
  const total = x + y;
  check(
    Number.isSafeInteger(x) &&
      Number.isSafeInteger(y) &&
      Number.isSafeInteger(total),
  );
  return total;
}

// Uniqueness is a claim about the printed identities. A cached key
// can make a second occurrence disappear from the candidate count.
function referenceKey(text: string) {
  if (/^[A-Z0-9/-]+$/.test(text)) return text.replace(/[-/]/g, '');
  return text
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15))
    .replace(/[\u200e\u200f\u061c]/g, '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s/-]/g, '');
}

const iso = /^\d{4}-\d{2}-\d{2}$/;

// A pair may keep two different amounts only by a decision that names both.
const TAKEN = 'ACCOUNTANT_ACCEPTED_DIFFERENCE_V1';
const differs = (
  named: { supplier: number; ledger: number },
  x: number,
  y: number,
) =>
  named.supplier === x &&
  named.ledger === y &&
  x !== y &&
  ((x > 0 && y > 0) || (x < 0 && y < 0));

function source(
  input: SupplierReconciliationInput,
  i: 0 | 1,
  reading: SourceResult,
  rows: Map<string, Transaction>,
  frequency: Map<string, number>,
) {
  const file = input.files[i];
  const mapping = input.mappings[i];
  const side = i === 0 ? 'supplier' : 'ledger';
  const { scope } = input;
  const sheet = file.sheets[mapping.sheet];
  check(reading.sourceName === file.name && reading.sourceHash === file.sha256);
  if (file.visual)
    check(
      reading.sourceOrigin ===
        'visual-pixels:' + file.visual.table.image.pixelSha256 + '#1',
    );
  else if (file.sha256)
    check(reading.sourceOrigin === file.sha256 + '#' + mapping.sheet);
  for (const key of [
    'sheet',
    'header',
    'date',
    'reference',
    'description',
    'amount',
    'currencyColumn',
    'debit',
    'credit',
    'mode',
    'multiplier',
    'dateFormat',
    'numberFormat',
    'reportType',
    'periodStart',
    'opening',
    'closing',
  ] as const)
    check(reading.mapping[key] === mapping[key]);
  // The accountant's own answer about each document code, and no other one.
  check(
    JSON.stringify(reading.mapping.documentTypes) ===
      JSON.stringify(mapping.documentTypes),
  );
  // Nor any other answer about its rows.
  check(
    JSON.stringify(reading.mapping.confirmed) ===
      JSON.stringify(mapping.confirmed),
  );
  check(reading.rowCount === sheet.rows.length - mapping.header - 1);
  const exclusions = Object.keys(mapping.excluded);
  check(
    Object.keys(reading.mapping.excluded).length === exclusions.length &&
      exclusions.every(
        (key) => reading.mapping.excluded[key] === mapping.excluded[key],
      ),
  );
  const seen = new Uint8Array(sheet.rows.length);
  function claim(row: number) {
    check(Number.isInteger(row) && seen[row - 1] === 0);
    seen[row - 1] = 1;
    return sheet.rows[row - 1];
  }
  let complete = reading.errors.length === 0;
  for (const error of reading.errors) {
    if (error.row !== 0) claim(error.row);
    check(error.message.length > 0);
  }
  for (const excluded of reading.excluded) {
    const original = claim(excluded.row);
    if (
      excluded.row > mapping.header + 1 &&
      Object.hasOwn(mapping.excluded, excluded.row)
    )
      check(excluded.reason === mapping.excluded[excluded.row]);
    check(
      excluded.reason.length > 0 &&
        excluded.values.length === original.length &&
        original.every((text, k) => text === excluded.values[k]),
    );
    if (
      excluded.kind === 'manual' ||
      (!excluded.kind && original.some((s) => s.trim()))
    )
      complete = false;
  }
  const under = new Set(mapping.confirmed?.datesAbove);
  const dated = withDays(
    sheet,
    mapping,
    reading.transactions.map((t) => t.row).filter((row) => under.has(row)),
  );
  const lowered = new Set(mapping.confirmed?.lowers);
  const sides = statedSides(dated, mapping);
  // A print that supports no reading must stop the source, not pass unsigned.
  const stopped = reading.errors.some((error) => error.row === 0);
  if (sides.unclear) check(stopped);
  // Amounts without a sign that the balance beside them moves both ways are read
  // by the balance, or not at all. One row may have no balance before it.
  const steps =
    mapping.mode === 'signed' &&
    !sides.applies &&
    sides.column < 0 &&
    !sides.unclear
      ? balanceSteps(dated, mapping, scope.currency)
      : undefined;
  // In a source that is stopped for another reason either sign may stand.
  const moved = steps?.both ? steps : undefined;
  if (moved && !stopped) check(moved.silent.length <= 1);
  let negatives: ReturnType<typeof negativeLines> | undefined;
  let total = 0;
  for (const t of reading.transactions) {
    const row = claim(t.row);
    check(
      t.side === side &&
        t.row > mapping.header + 1 &&
        !Object.hasOwn(mapping.excluded, t.row) &&
        t.sheet === sheet.name &&
        t.sourcePage === sheet.rowPages?.[String(t.row)] &&
        t.id === side + ':' + mapping.sheet + ':' + t.row,
    );
    check(
      t.amount === t.amountMinor &&
        t.currency === scope.currency &&
        iso.test(t.date),
    );
    if (iso.test(scope.cutoff)) check(t.date <= scope.cutoff);
    if (mapping.reportType === 'transactions' && iso.test(mapping.periodStart))
      check(t.date >= mapping.periodStart);
    const text = (n: number) => (row[n] ?? '').trim();
    if (mapping.currencyColumn >= 0)
      check(text(mapping.currencyColumn).toUpperCase() === scope.currency);
    check(
      provesDate(
        dated.rows[t.row - 1][mapping.date] ?? '',
        mapping.dateFormat,
        t.date,
      ),
    );
    const amount = (n: number) => {
      const native = sheet.numericCells?.[t.row + ':' + (n + 1)];
      return (figure: string) =>
        native
          ? minor(String(native.value), scope.decimals, 'dot')
          : minor(
              withoutCurrency(figure, scope.currency),
              scope.decimals,
              mapping.numberFormat,
            );
    };
    if (mapping.mode === 'signed') {
      const stated = sides.column < 0 ? '' : text(sides.column);
      check(
        t.originalAmount ===
          [text(mapping.amount), stated].filter(Boolean).join(' '),
      );
      const printed = sidedAmount(
        text(mapping.amount),
        stated,
        sides,
        amount(mapping.amount),
      );
      if (moved) {
        const side = stopped ? undefined : moved.side.get(t.row);
        check(
          side
            ? t.amount === printed * side * mapping.multiplier
            : Math.abs(t.amount) === Math.abs(printed),
        );
      } else if (lowered.has(t.row) && !stopped) {
        // Only by the accountant's answer, and only where the line says so.
        check(printed >= 0 && lowersByKind(row));
        check(t.amount === -printed * mapping.multiplier);
      } else check(t.amount === printed * mapping.multiplier);
    } else {
      check(
        t.originalAmount === text(mapping.debit) + ' | ' + text(mapping.credit),
      );
      // A lone dash is how a program prints an empty side.
      const side = (n: number) => {
        const printed = /^[-–—−]$/.test(text(n)) ? '' : text(n);
        return printed ? amount(n)(printed) : undefined;
      };
      const d = side(mapping.debit);
      const c = side(mapping.credit);
      check(d !== undefined || c !== undefined);
      const negative = (d ?? 0) < 0 || (c ?? 0) < 0;
      if (negative) negatives ??= negativeLines(dated, mapping, scope.currency);
      // Its own sign says too little: the balance must say which way it went.
      const way = negative ? negatives!.get(t.row) : undefined;
      check(
        (!d || !c) &&
          (negative
            ? way !== undefined &&
              t.amount ===
                way * Math.abs((d ?? 0) + (c ?? 0)) * mapping.multiplier
            : t.amount === ((d ?? 0) - (c ?? 0)) * mapping.multiplier),
      );
    }
    const selected = text(mapping.reference);
    check((t.chosenReference ?? '') === selected);
    if (t.chosenReferenceEvidence)
      check(
        !!selected &&
          t.chosenReferenceEvidence.column === mapping.reference + 1,
      );
    // An explicit document or payment ID may legitimately supersede the
    // chosen column. Either way its text must appear on this physical row.
    check(
      t.primaryReference === t.reference &&
        (!t.reference ||
          t.reference === selected ||
          ((t.documentType === 'Journal' ||
            t.reference === t.documentReference ||
            t.reference === t.voucherReference ||
            t.reference === t.poReference ||
            t.reference === t.bankReference ||
            t.reference === t.receiptReference) &&
            row.some((cell) => cell.trim() === t.reference))),
    );
    if (t.documentNumberEvidence)
      check(text(t.documentNumberEvidence.column - 1) === t.documentReference);
    total = sum(total, t.amount);
    rows.set(t.id, t);
    check(t.normalizedReference === referenceKey(t.reference));
    frequency.set(
      t.normalizedReference,
      (frequency.get(t.normalizedReference) ?? 0) + 1,
    );
    const printed = printedName(t.reference);
    if (printed)
      frequency.set(
        printedKey(printed.name),
        (frequency.get(printedKey(printed.name)) ?? 0) + 1,
      );
  }
  check(!seen.includes(0) && total === reading.total);
  if (file.visual) {
    check(
      reading.opening === null &&
        reading.closing === null &&
        !reading.balanceValid &&
        reading.balanceArithmeticStatus === 'BALANCE_ROW_NOT_FOUND',
    );
  } else if (!reading.errors.some((error) => error.scope === 'balance')) {
    const brought = reading.metadata?.balanceRowReference.opening;
    if (brought?.method === 'running-opening' && !mapping.opening.trim())
      check(
        openingHolds(
          sheet,
          mapping,
          scope,
          brought,
          reading.opening,
          reading.transactions,
        ),
      );
    const last = reading.metadata?.balanceRowReference.closing;
    if (
      (brought?.method === 'joined' && !mapping.opening.trim()) ||
      (last?.method === 'joined' && !mapping.closing.trim())
    )
      check(joinHolds(sheet, mapping, scope, reading));
    if (last?.method === 'running-closing' && !mapping.closing.trim())
      check(
        closingHolds(sheet, mapping, scope, last, reading, reading.transactions),
      );
    // A common shift in all balances cancels out of every net difference.
    for (const k of ['opening', 'closing'] as const) {
      const expected = mapping[k].trim()
        ? minor(mapping[k].trim(), scope.decimals, mapping.numberFormat)
        : k === 'opening'
          ? reading.metadata?.openingBalance
          : reading.metadata?.closingBalance;
      check(reading[k] === expected);
    }
  }
  if (reading.balanceValid)
    check(
      complete &&
        scope.coverageConfirmed &&
        reading.balanceArithmeticStatus === 'BALANCE_ARITHMETIC_VERIFIED',
    );
  if (reading.balanceArithmeticStatus === 'BALANCE_ARITHMETIC_VERIFIED') {
    check(reading.closing !== null);
    if (mapping.reportType === 'open-items') check(total === reading.closing);
    else
      check(
        reading.opening !== null &&
          sum(reading.opening, total) === reading.closing,
      );
  }
  return complete;
}

const PRINTED = 'PRINTED_DOCUMENT_NUMBER_SIGNED_AMOUNT_UNIQUE_V1';
/** The verifier's own reading of a number printed as letters, year and
 * serial, by its pieces: what the reference begins with, and whether anything
 * but a note in brackets follows it. */
function printedName(reference: string) {
  const head = reference.normalize('NFKC').toUpperCase().split('(')[0].trim();
  const marks: string[] = head.match(/[^A-Z0-9]/g) ?? [];
  const words: (string | undefined)[] = head.split(/[^A-Z0-9]/);
  const letters = (word: string | undefined, most: number) =>
    !!word && /^[A-Z]+$/.test(word) && word.length > 1 && word.length <= most;
  if (letters(words[0], 5) && letters(words[1], 6) && marks[0] === '-') {
    words.shift();
    marks.shift();
  }
  const [kind, year, ...rest] = words;
  if (!letters(kind, 6) || !/^(?:19|20)[0-9][0-9]$/.test(year ?? '')) return;
  const month =
    rest.length > 1 && /^(?:0[1-9]|1[0-2])$/.test(rest[0] ?? '')
      ? rest.shift()
      : undefined;
  const serial = /^[0-9]*/.exec(rest[0] ?? '')![0];
  if (serial.length < 3 || serial.length > 10) return;
  return {
    name: [kind, year, ...(month ? [month] : []), serial].join('/'),
    whole:
      rest.length === 1 &&
      rest[0] === serial &&
      '/_-'.includes(marks[0]) &&
      marks.every((mark) => mark === marks[0]),
  };
}
const printedKey = (name: string) => `\u0000printed ${name}`;

function automatic(
  a: Transaction[],
  b: Transaction[],
  match: Match,
  rule: string,
  scope: Scope,
  references: Map<string, number>[],
  rejected: Set<string>,
) {
  const first = a[0];
  const members = [...a, ...b];
  check(
    first.amount !== 0 &&
      members.every(
        (t) =>
          !t.referenceEvidenceIssues?.length &&
          Math.sign(t.amount) === Math.sign(first.amount),
      ),
  );
  check(a.length <= 100 && b.length <= 100);
  if (rejected.size)
    for (const x of a)
      for (const y of b) check(!rejected.has(x.id + '|' + y.id));
  const explicitPayment = rule === 'EXPLICIT_PAYMENT_COMPLETE_GROUP_TOTAL_V2';
  if (rule === PRINTED) {
    // Two spellings, one number: whole on both rows, and once in each book.
    const [x, y] = [printedName(first.reference), printedName(b[0].reference)];
    check(
      a.length === 1 &&
        b.length === 1 &&
        !!x?.whole &&
        !!y?.whole &&
        x.name === y.name &&
        first.reference.trim() !== b[0].reference.trim() &&
        references.every((seen) => seen.get(printedKey(x.name)) === 1),
    );
  } else if (!explicitPayment)
    check(
      !!first.reference.trim() &&
        members.every((t) => t.reference.trim() === first.reference.trim()),
    );
  if (a.length === 1 && b.length === 1) {
    const e = match.evidence;
    const gap =
      Math.abs(Date.parse(first.date) - Date.parse(b[0].date)) / 86400000;
    check(
      !!e &&
        e.supplierRow === first.row &&
        e.ledgerRow === b[0].row &&
        e.amount === first.amount &&
        e.rule === rule &&
        e.reference === first.reference &&
        gap === e.dateGap &&
        gap <= scope.dateWindow,
    );
    if (rule === 'EXACT_DOCUMENT_CHOSEN_REFERENCE_UNIQUE_V1') {
      check(
        !!e.discriminator?.value &&
          members.every(
            (t) =>
              t.chosenReference === e.discriminator?.value &&
              t.chosenReferenceEvidence?.role === 'document-reference',
          ),
      );
    } else {
      const key = first.normalizedReference;
      const mixed = /[0-9]/.test(key) && /\p{L}/u.test(key);
      const document = () =>
        members.every(
          (t) =>
            (t.documentType === 'Invoice' ||
              t.documentType === 'Credit Note') &&
            t.documentType === first.documentType &&
            t.documentReference === t.reference,
        );
      if (rule === 'EXPLICIT_SHORT_DOCUMENT_EXACT_DATE_V1') {
        check(
          gap === 0 &&
            mixed &&
            key.length <= 3 &&
            document() &&
            members.every(
              (t) =>
                t.documentNumberEvidence?.role === 'document-number' ||
                (t.documentType === 'Invoice' &&
                  t.documentNumberEvidence?.role === 'invoice-number'),
            ),
        );
      } else {
        check(
          (rule === 'EXACT_REFERENCE_SIGNED_AMOUNT_UNIQUE_V2' ||
            rule === PRINTED) &&
            key.length >= 4 &&
            (mixed || (/^[0-9]+$/.test(key) && document())),
        );
      }
      check(
        references[0].get(first.normalizedReference) === 1 &&
          references[1].get(b[0].normalizedReference) === 1,
      );
    }
    return;
  }
  const single = a.length === 1 ? first : b[0];
  const parts = a.length === 1 ? b : a;
  if (
    explicitPayment ||
    rule === 'EXPLICIT_PAYMENT_IDENTITY_GROUP_DATE_SPAN_V1' ||
    rule === 'EXPLICIT_PAYMENT_IDENTITY_GROUP_TOTAL_V1'
  ) {
    check(
      (['bankReference', 'receiptReference'] as const).some(
        (key) =>
          !!first[key] &&
          members.every(
            (t) =>
              t.documentType === 'Payment' &&
              t.paymentIdentityFields?.includes(key) === true &&
              t[key] === first[key],
          ),
      ),
    );
  } else {
    check(
      rule === 'EXACT_DOCUMENT_REFERENCE_SUBGROUP_TOTAL_V1' ||
        rule === 'EXACT_REFERENCE_GROUP_TOTAL_V1',
    );
    check(
      parts.every(
        (t) =>
          t.date === parts[0].date && t.documentType === single.documentType,
      ),
    );
    check(
      (!!single.poReference &&
        parts.every((t) => t.poReference === single.poReference)) ||
        (!!parts[0].voucherReference &&
          parts.every((t) => t.voucherReference === parts[0].voucherReference)),
    );
  }
  const times = members.map((t) => Date.parse(t.date));
  check(Math.max(...times) - Math.min(...times) <= scope.dateWindow * 86400000);
}

export function verifySupplier(
  input: SupplierReconciliationInput,
  result: Comparison,
) {
  return guard(result, () => {
    const { supplier, ledger, scope } = result;
    for (const key of [
      'supplier',
      'entity',
      'account',
      'currency',
      'decimals',
      'cutoff',
      'dateWindow',
      'confirmed',
      'coverageConfirmed',
    ] as const)
      check(scope[key] === input.scope[key]);
    check(
      scope.confirmed === true &&
        supplier.mapping.reportType === ledger.mapping.reportType,
    );
    const remaining = new Map<string, Transaction>();
    const references = [new Map<string, number>(), new Map<string, number>()];
    const fullA = source(input, 0, supplier, remaining, references[0]);
    const fullB = source(input, 1, ledger, remaining, references[1]);
    const diagnostic =
      !!supplier.sourceOrigin &&
      supplier.sourceOrigin === ledger.sourceOrigin &&
      (supplier.sourceOrigin.startsWith('visual-pixels:') ||
        supplier.transactions.some((t) =>
          remaining.has('ledger:' + ledger.mapping.sheet + ':' + t.row),
        ));
    check(
      diagnostic ===
        result.diagnostics.some((d) => d.code === 'SAME_SOURCE_BOTH_SIDES'),
    );
    const decisions = new Map(input.decisions?.map((d) => [d.supplierId, d]));
    check(decisions.size === (input.decisions?.length ?? 0));
    const rejected = new Set(input.rejected);
    check(
      result.rejectedPairs.length === (input.rejected?.length ?? 0) &&
        result.rejectedPairs.every((pair, i) => pair === input.rejected?.[i]),
    );
    const ids = new Set<string>();
    let auto = 0,
      manual = 0,
      matched = 0,
      review = 0,
      waiting = 0,
      denied = 0,
      unmatched = 0,
      left = 0,
      right = 0;
    for (const c of result.cases) {
      const a = c.supplierMembers,
        b = c.ledgerMembers;
      const n = a.length + b.length;
      check(
        n > 0 && c.sourceTrace.length === n && !!c.caseId && !ids.has(c.caseId),
      );
      ids.add(c.caseId);
      check(c.reviewRequired === (c.status !== 'Matched'));
      let traceIndex = 0;
      function consume(members: Transaction[], side: Transaction['side']) {
        let total = 0;
        for (const t of members) {
          const trace = c.sourceTrace[traceIndex++];
          // Structured clone preserves aliases. A detached replacement has no authority.
          check(
            t.side === side &&
              remaining.get(t.id) === t &&
              trace.sourceRowId === t.id &&
              trace.side === side &&
              trace.row === t.row &&
              trace.sheet === t.sheet &&
              trace.page === t.sourcePage,
          );
          remaining.delete(t.id);
          total = sum(total, t.amount);
        }
        return total;
      }
      const x = consume(a, 'supplier'),
        y = consume(b, 'ledger');
      check(
        c.supplierTotal === x &&
          c.ledgerTotal === y &&
          c.variance === sum(x, -y) &&
          c.bridgeEffect === -c.variance,
      );
      if (c.reviewerDecision === 'Accepted') {
        // Comparing the same rows on both sides demotes even a manual link.
        // Preserve its reason while requiring the diagnostic-only status.
        const d = decisions.get(a[0]?.id);
        check(
          !!d &&
            !!d.note.trim() &&
            a.length === 1 &&
            b.length === 1 &&
            d.ledgerId === b[0].id &&
            c.reviewerReason === d.note &&
            (d.accepted === undefined
              ? x === y && c.matchingRule === 'MANUAL_REVIEW'
              : differs(d.accepted, x, y) && c.matchingRule === TAKEN) &&
            c.status === (diagnostic ? 'Needs Review' : 'Matched'),
        );
        decisions.delete(d.supplierId);
      }
      if (c.status === 'Matched') {
        check(!diagnostic);
        const m = result.matches[auto + manual];
        // Only a decision that names these two amounts may keep them apart.
        const taken = c.matchingRule === TAKEN;
        check(
          (taken
            ? x !== y && m?.kind === 'manual' && a.length === 1 && b.length === 1
            : x === y) &&
            a.length > 0 &&
            b.length > 0 &&
            c.evidence.length > 0 &&
            c.classification ===
              (a.length === 1
                ? b.length === 1
                  ? taken
                    ? 'AMOUNT_VARIANCE'
                    : 'EXACT_1_TO_1'
                  : 'EXACT_1_TO_MANY'
                : b.length === 1
                  ? 'EXACT_MANY_TO_1'
                  : 'EXACT_MANY_TO_MANY'),
        );
        check(
          !!m &&
            m.caseId === c.caseId &&
            m.supplierId === a[0].id &&
            m.ledgerId === b[0].id &&
            m.supplierIds?.length === a.length &&
            m.ledgerIds?.length === b.length &&
            a.every((t, i) => t.id === m.supplierIds?.[i]) &&
            b.every((t, i) => t.id === m.ledgerIds?.[i]),
        );
        if (m.kind === 'manual') {
          check(
            c.reviewerDecision === 'Accepted' && m.note === c.reviewerReason,
          );
          manual++;
        } else {
          check(
            m.kind === 'auto' &&
              !c.reviewerDecision &&
              !decisions.has(m.supplierId),
          );
          automatic(a, b, m, c.matchingRule, scope, references, rejected);
          auto++;
        }
        matched += n;
      } else if (c.status === 'Needs Review') {
        review++;
        waiting += n;
      } else if (c.status === 'Rejected') {
        check(
          c.reviewerDecision === 'Rejected' &&
            a.length === 1 &&
            b.length === 1 &&
            rejected.has(a[0].id + '|' + b[0].id),
        );
        denied++;
      } else {
        check(
          c.status === 'Unmatched' &&
            a.every((t) => result.supplierOnly[left++] === t) &&
            b.every((t) => result.ledgerOnly[right++] === t),
        );
        unmatched++;
      }
    }
    const counts = result.caseCounts;
    check(
      !remaining.size &&
        !decisions.size &&
        result.matches.length === auto + manual &&
        counts.autoMatchedCases === auto &&
        counts.manualMatches === manual &&
        counts.matchedSourceRows === matched &&
        counts.needsReviewCases === review &&
        counts.needsReviewSourceRows === waiting &&
        counts.rejectedCandidates === denied &&
        counts.unmatchedCases === unmatched &&
        counts.unmatchedSourceRows === left + right &&
        left === result.supplierOnly.length &&
        right === result.ledgerOnly.length,
    );
    verifyNumbering(result, input.decisions ?? [], rejected);
    const bridge = result.bridge;
    check(
      result.balanceComparable ===
        (!!bridge && supplier.balanceValid && ledger.balanceValid),
    );
    if (bridge) {
      const start = (s: SourceResult) =>
        s.mapping.periodStart || s.metadata?.periodStart;
      check(
        fullA &&
          fullB &&
          supplier.closing !== null &&
          ledger.closing !== null &&
          [supplier, ledger].every(
            (s) => s.balanceArithmeticStatus === 'BALANCE_ARITHMETIC_VERIFIED',
          ),
      );
      if (supplier.mapping.reportType === 'transactions') {
        check(
          !!start(supplier) &&
            start(supplier) === start(ledger) &&
            [supplier, ledger].every(
              (s) => (s.metadata?.periodEnd || scope.cutoff) === scope.cutoff,
            ),
        );
        check(
          ledger.opening !== null &&
            supplier.opening !== null &&
            bridge.openingAdjustment === sum(ledger.opening, -supplier.opening),
        );
      } else check(bridge.openingAdjustment === 0);
      check(
        bridge.delta === sum(supplier.closing, -ledger.closing) &&
          bridge.itemAdjustment === sum(ledger.total, -supplier.total) &&
          bridge.adjusted === ledger.closing &&
          bridge.residual === 0,
      );
    }
  });
}

export function verifySupplierReply(
  action: string,
  payload: unknown,
  value: unknown,
) {
  const reply = value as {
    result: Comparison;
    a: SourceResult;
    b: SourceResult;
  } & SupplierReconciliationInput;
  const result = action === 'compare' ? (value as Comparison) : reply?.result;
  if (action === 'reconcile')
    guard(result, () => {
      check(reply.a === result.supplier && reply.b === result.ledger);
    });
  verifySupplier(
    action === 'restore-session'
      ? reply
      : (payload as SupplierReconciliationInput),
    result,
  );
}
