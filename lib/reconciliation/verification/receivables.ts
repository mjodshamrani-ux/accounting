import type { ArEvent, ArInput, ArResult, ArStatementFile } from '../ar.ts';
import { currencyPrecision } from '../currency-precision.ts';
import { check, guard } from './gate.ts';
import { digits, minor } from './source-book.ts';

import {
  arPdfGeometry,
  AR_STATEMENT_HEADINGS,
  headingUnits,
  labelled,
  signed,
  type ArStatementReading,
  type ArStatementRole,
} from '../ar-statement-pdf.ts';
import {
  linesOf,
  partsOf,
  textOf,
  statementDate,
  latinDigits,
  squeeze,
} from '../bank-statement-native.ts';
import type { NativePdfWordSource } from '../pdf-native-source.ts';
import { identical } from './evidence.ts';
import { printedCells, printedAmount } from './pdf.ts';

const roleByLabel = new Map(
  Object.entries(AR_STATEMENT_HEADINGS).map(([name, role]) => [
    squeeze(name),
    role,
  ]),
);

// Compare the interpretation with native lines, not a second reconciliation
// of the same interpreted rows. Every printed line must still be present.
export function verifyArPdf(
  source: NativePdfWordSource,
  r: ArStatementReading,
) {
  return guard(r, () => {
    check(source.sha256 === r.sha256);
    const direction = r.layout === 'ar' ? 'rtl' : 'ltr';
    let cursor = 0,
      owner = -1;
    let header: { page: number; line: number } | undefined;
    let fields: Record<string, string> = {};
    let closed = false;

    let geometry: ReturnType<typeof arPdfGeometry> | undefined;
    let roles: (ArStatementRole | undefined)[] = [];
    for (const page of source.pages) {
      for (const [i, raw] of linesOf(page.tokens).entries()) {
        const line = r.lines[cursor++];
        check(line?.page === page.page && line.line === i + 1);
        identical(
          line.items,
          raw.tokens.map((t) => t.item).sort((a, b) => a - b),
        );
        const words = raw.tokens.flatMap(partsOf);
        check(line.text === textOf(words, direction));
        // Incomplete sections stay in the source-error inventory. For a
        // usable print, bind scope to the literal labels above the table.
        if (!r.errors.length && line.kind !== 'detail') {
          const label = labelled(line.text, direction === 'rtl');
          if (line.kind === 'section-header') {
            check(!!label);
            header ??= { page: page.page, line: i + 1 };
            fields[label.field] = label.value;
          } else if (line.kind === 'document-header') {
            if (label)
              check(
                (label.field === 'entity' || label.field === 'ledger') &&
                  r.document[label.field] === label.value,
              );
            else
              check(
                ['Statementofaccount', 'كشفحساب'].includes(squeeze(line.text)),
              );
          } else if (line.kind === 'section-total') {
            check(label?.field === 'total');
            closed = true;
          } else if (line.kind === 'page-footer')
            check(
              /^(?:Page \d+ of \d+|صفحة \d+ من \d+)$/u.test(
                latinDigits(line.text),
              ),
            );
          else check(line.kind === 'column-headings');
        }
        if (line.kind === 'column-headings') {
          if (header) {
            const next = r.sections[owner + 1]?.header;
            if (next?.page === header.page && next.line === header.line)
              owner++;
            const s = r.sections[owner];
            const dates = (fields.period ?? '').split(/\s+(?:to|إلى)\s+/u);
            check(
              !!s?.scope &&
                s.scope.customer === fields.customer &&
                s.scope.account === latinDigits(fields.account) &&
                s.scope.currency === fields.currency &&
                s.name === (fields.name ?? '') &&
                dates.length === 2 &&
                s.scope.start === statementDate([dates[0]], r.layout) &&
                s.scope.end === statementDate([dates[1]], r.layout),
            );
            closed = false;
            header = undefined;
            fields = {};
          }
          const units = headingUnits(words, direction);
          check(!!units);
          geometry = arPdfGeometry(units, direction);
          // The interpretation may itself have exchanged the two amount
          // roles. Resolve each heading from its native words here.
          roles = units.map(({ pieces }) =>
            roleByLabel.get(squeeze(textOf(pieces, direction))),
          );
        }
        if (line.kind !== 'detail') continue;
        const d = line.detail;
        const section = r.sections[line.section!];
        check(!!d && !!geometry && !!section?.scope);
        if (!r.errors.length)
          check(!closed && !header && line.section === owner);
        const precision = currencyPrecision(section.scope.currency);
        check(precision !== undefined);
        const { text, date } = printedCells(raw.tokens, geometry, signed);
        const index = (role: (typeof roles)[number]) => roles.indexOf(role);
        const original = text(index('original'));
        const type = text(index('type'));
        check(
          d.kind ===
            (type === 'فاتورة'
              ? 'invoice'
              : type === 'قبض'
                ? 'receipt'
                : type === 'إشعار دائن'
                  ? 'credit-note'
                  : type),
        );
        check(
          original === d.originalText &&
            text(index('document')) === d.document &&
            text(index('related')) === d.related &&
            text(index('open')) === d.openText &&
            date(index('date')) === d.date,
        );
        printedAmount(original, precision, d.amount);
      }
    }
    check(cursor === r.lines.length);
    if (!r.errors.length) check(owner + 1 === r.sections.length && !header);
  });
}

// Walk the physical inventory first. Consume each movement once by its original
// address and a second time by its case owner. A hash or matching sum alone
// would permit a swap between two invoices for the same amount.
export function verifyAr(input: ArInput, result: ArResult) {
  return guard(result, () => {
    const { scope, rows, inventory, cases } = result;
    const blocked =
      !!result.sourceIssues?.length ||
      inventory.some((i) => i.kind === 'error');
    check(JSON.stringify(scope) === JSON.stringify(input.scope));
    check(JSON.stringify(result.readings) === JSON.stringify(input.readings));
    if (!blocked)
      check(
        scope.confirmed &&
          result.decimals === currencyPrecision(scope.currency),
      );
    const remaining = new Map(rows.map((row) => [row.id, row]));
    const count = new Map<string, number>();
    const owner = new Map<string, ArEvent>();
    for (const event of input.events) {
      check(event.context === result.context && event.ids.length === 2);
      for (const id of event.ids) {
        check(remaining.has(id));
        owner.set(id, event);
      }
    }
    let cursor = 0,
      movement = 0,
      automatic = true;
    for (const side of [0, 1] as const) {
      const file = input.files[side];
      const mapping = input.readings[side];
      const pdf =
        (file as unknown as ArStatementFile).kind === 'ar-statement-pdf'
          ? (file as unknown as ArStatementFile).reading
          : undefined;
      const sheet = pdf
        ? undefined
        : (file.sheets[mapping.sheet] ?? file.sheets[0]);
      const length = pdf?.lines.length ?? sheet!.rows.length;
      check(
        result.sources[side].hash === file.sha256 &&
          result.sources[side].name === file.name,
      );
      if (pdf && !blocked) {
        check(
          !pdf.errors.length &&
            pdf.document.entity === scope.entity &&
            pdf.document.ledger === scope.ledger,
        );
        const matches = pdf.sections.filter(
          ({ scope: s }) =>
            s?.customer === scope.customer &&
            s.account === scope.account &&
            s.currency === scope.currency &&
            s.start === scope.start &&
            s.end === scope.end,
        );
        check(
          matches.length === 1 &&
            result.statement?.compared === pdf.sections.indexOf(matches[0]),
        );
      }
      if (!pdf && !('family' in mapping) && !blocked) {
        automatic &&= /^(Own document number|رقم المستند الأصلي)$/i.test(
          sheet!.rows[0][mapping.document].trim(),
        );
      }
      let sum = 0n;
      const postings = new Set<string>();
      for (let i = 0; i < length; i++) {
        const item = inventory[cursor++];
        const line = pdf?.lines[i];
        const values = line ? [line.text] : sheet!.rows[i];
        check(
          item?.side === side &&
            item.row === i + 1 &&
            item.values.length === values.length &&
            values.every((v, j) => item.values[j] === v),
        );
        if (line) {
          check(
            item.pdf?.page === line.page &&
              item.pdf.line === line.line &&
              item.pdf.kind === line.kind &&
              item.pdf.section === line.section,
          );
          identical(item.pdf.items, line.items);
          if (!blocked && line.kind === 'detail')
            check(
              item.kind ===
                (line.section === result.statement?.compared
                  ? 'movement'
                  : 'out-of-scope'),
            );
        }
        if (item.kind !== 'movement') {
          if (!blocked && !pdf && !('family' in mapping) && i > 0)
            check(!values.some((v) => v.trim()));
          continue;
        }
        const row = rows[movement++];
        check(
          row?.side === side && row.row === i + 1 && !postings.has(row.posting),
        );
        postings.add(row.posting);
        check(
          row.date >= scope.start &&
            row.date <= scope.end &&
            Number.isSafeInteger(row.amount),
        );
        check(row.kind === 'invoice' ? row.amount > 0 : row.amount < 0);
        if (line && pdf) {
          const d = line.detail;
          const chosen = pdf.sections[line.section!]?.scope;
          check(
            d?.document === row.document &&
              d.kind === row.kind &&
              d.date === row.date &&
              d.amount === row.amount &&
              d.related === row.related &&
              row.originalRaw === d.originalText &&
              row.openBalanceRaw === (d.openText || undefined) &&
              row.openBalanceRole ===
                (d.openText ? 'descriptive-unverified' : undefined),
          );
          check(
            row.id ===
              '1:' + file.sha256 + ':pdf:' + line.page + ':' + line.line &&
              row.pdf?.page === line.page &&
              row.pdf.line === line.line,
          );
          identical(row.pdf.items, line.items);
          identical(row.relatedEvidence, d.related ? [d.related] : []);
          check(
            chosen?.currency === scope.currency &&
              chosen.customer === scope.customer &&
              chosen.account === scope.account &&
              chosen.start === scope.start &&
              chosen.end === scope.end,
          );
        } else {
          check(
            row.id ===
              side + ':' + file.sha256 + ':' + mapping.sheet + ':' + row.row,
          );
          const kind = values[mapping.kind].trim().toLowerCase();
          check(
            row.kind ===
              (kind === 'فاتورة'
                ? 'invoice'
                : kind === 'إشعار دائن'
                  ? 'credit-note'
                  : kind === 'قبض'
                    ? 'receipt'
                    : kind),
          );
          check(
            values[mapping.posting].trim() === row.posting &&
              values[mapping.document].trim() === row.document &&
              digits(values[mapping.date].trim()) === row.date &&
              minor(values[mapping.amount].trim(), result.decimals) ===
                row.amount,
          );
          if ('family' in mapping) {
            check(
              row.originalRaw === values[mapping.amount] &&
                row.parentScopeId === values[mapping.parent].trim() &&
                row.openBalanceRole === 'descriptive-unverified',
            );
          }
          for (const field of [
            'entity',
            'ledger',
            'account',
            'customer',
            'currency',
          ] as const) {
            if ('family' in mapping) {
              const cell = row.inheritedSourceCells?.[field];
              check(
                cell?.hash === file.sha256 &&
                  cell?.detailRow === row.row &&
                  cell.raw.trim() === scope[field] &&
                  sheet!.rows[cell.row - 1][cell.column - 1] === cell.raw,
              );
            } else check(values[mapping[field]].trim() === scope[field]);
          }
        }
        sum += BigInt(row.amount);
        const key = row.kind + ':' + row.document;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const total = result.totals[side];
      check(total === null ? blocked : BigInt(total) === sum);
    }
    check(
      cursor === inventory.length &&
        movement === rows.length &&
        remaining.size === rows.length,
    );
    for (const c of cases) {
      const a = remaining.get(c.ids[0]),
        b = remaining.get(c.ids[1]);
      for (const id of c.ids) {
        const row = remaining.get(id);
        check(
          row?.document === c.document &&
            row.kind === c.kind &&
            remaining.delete(id),
        );
      }
      const last = owner.get(c.ids[0]);
      if (last)
        check(
          c.ids.length === 2 &&
            last === owner.get(c.ids[1]) &&
            last.note === c.note &&
            (last.action === 'accept') === (c.status === 'matched'),
        );
      if (c.status === 'review') {
        check(c.basis === 'none');
        continue;
      }
      check(
        c.status === 'matched' &&
          !blocked &&
          c.ids.length === 2 &&
          a?.side === 0 &&
          b?.side === 1 &&
          count.get(c.kind + ':' + c.document) === 2 &&
          a.amount === b.amount &&
          a.date === b.date &&
          new Set([...a.relatedEvidence, ...b.relatedEvidence]).size <= 1,
      );
      check(
        last
          ? c.basis === 'human-confirmation' &&
              c.reason === 'human-confirmation'
          : automatic &&
              c.basis === 'own-document' &&
              c.reason === 'exact-own-document',
      );
    }
    check(remaining.size === 0);
    if (result.status !== undefined) {
      check(
        result.financialCompletenessAsserted === false &&
          !result.receiptAllocations?.length,
      );
      check(
        result.status ===
          (blocked
            ? 'source-error'
            : cases.some((c) => c.status === 'review')
              ? 'review'
              : 'matched'),
      );
    }
  });
}
