import { headerLabels, headerCellIssues } from './header-view.ts';
import type { Mapping, SheetData, Transaction } from './types.ts';
import {
  DOCUMENT_TYPE_HEADER,
  labelledDocumentType,
  statedDocumentType,
} from './document-codes.ts';
import { headerMatches, normalizeHeaderLabel } from './header-labels.ts';
import { summaryLabel } from './row-labels.ts';

// Text that resembles executable spreadsheet syntax or a whole-cell error is
// untrusted identity evidence, even in CSV. Keep the literal value for review;
// never evaluate it or silently turn it into an identifier. Prefixes can be
// legitimate issuer text, so this is a review gate, not a claim of corruption.
export function isUnsafeReferenceText(value: string): boolean {
  const label = value
    .normalize('NFKC')
    .trim()
    .replace(/^[\u200e\u200f\u061c]+/u, '')
    .trim();
  return (
    /^[=+\-−@]/u.test(label) ||
    /^#(?:NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|GETTING_DATA|SPILL!|CALC!|BLOCKED!|UNKNOWN!|FIELD!|CONNECT!|BUSY!)$/i.test(
      label,
    )
  );
}
export function hasUnsafeReferenceText(t: Transaction): boolean {
  return [
    t.reference,
    t.primaryReference,
    t.documentReference,
    t.relatedInvoiceReference,
    t.chosenReference,
    t.statedReference,
    t.voucherReference,
    t.poReference,
    t.bankReference,
    t.receiptReference,
  ].some((value) => typeof value === 'string' && isUnsafeReferenceText(value));
}

export function chosenRelatedInvoice(t: Transaction): boolean {
  return (
    t.chosenReferenceEvidence?.role === 'related-invoice' &&
    !!t.relatedInvoiceEvidence &&
    t.chosenReferenceEvidence.column === t.relatedInvoiceEvidence.column &&
    t.chosenReferenceEvidence.header === t.relatedInvoiceEvidence.header &&
    !!t.relatedInvoiceReference &&
    t.chosenReference === t.relatedInvoiceReference
  );
}

export const SHORT_DOCUMENT_RULE = 'EXPLICIT_SHORT_DOCUMENT_EXACT_DATE_V1';

/** A narrow 1:1 exception, never positive authority for a group or payment.
 * The native row must explicitly state BOTH its document number and its type.
 * A prefix, description, selected generic Reference, or AI label is insufficient.
 * Canonical AP signs are positive for invoices and negative for credit notes. */
export function shortDocumentCandidate(t: Transaction): boolean {
  const ref = t.normalizedReference;
  const numberRole =
    t.documentNumberEvidence?.role === 'document-number' ||
    (t.documentType === 'Invoice' &&
      t.documentNumberEvidence?.role === 'invoice-number');
  return (
    numberRole &&
    (t.documentType === 'Invoice' || t.documentType === 'Credit Note') &&
    t.documentReference === t.reference &&
    t.primaryReference === t.documentReference &&
    (!t.chosenReference ||
      t.chosenReference === t.documentReference ||
      chosenRelatedInvoice(t)) &&
    ref.length >= 2 &&
    ref.length <= 3 &&
    /\p{L}/u.test(ref) &&
    /[0-9]/.test(ref) &&
    (t.documentType === 'Invoice' ? t.amount > 0 : t.amount < 0) &&
    !t.referenceEvidenceIssues?.length &&
    !hasUnsafeReferenceText(t)
  );
}

export function exactShortDocumentPair(
  a: Transaction,
  b: Transaction,
): boolean {
  return (
    shortDocumentCandidate(a) &&
    shortDocumentCandidate(b) &&
    a.documentType === b.documentType &&
    a.reference.trim() === b.reference.trim() &&
    a.normalizedReference === b.normalizedReference &&
    a.date === b.date
  );
}

/** Headers that say the number belongs to the other party's document. */
const externalNumberPattern =
  /^(?:external (?:document|doc|invoice) (?:no|number|ref(?:erence)?)|(?:supplier|vendor) (?:invoice|inv|bill|document|doc) (?:no|number)|(?:رقم )?فاتورة المورد|رقم مستند المورد)$/i;

// Secondary evidence is read only from explicit, unique headers and safe cells.
// The original parsed row remains available even when a field is not usable.
export function transactionReferences(
  sheet: SheetData,
  mapping: Mapping,
  row: string[],
  rn: number,
  verifiedBalances?: ReadonlySet<number>,
  side?: 'supplier' | 'ledger',
  internalNumbers = false,
) {
  return createReferenceReader(sheet, mapping)(row, rn, verifiedBalances, side, internalNumbers);
}

export function createReferenceReader(sheet: SheetData, mapping: Mapping) {
  const rawHeaders = headerLabels(sheet, mapping.header).slice();
  const headers = rawHeaders.map((h) =>
    h.trim().toLowerCase().replace(/[._]/g, '').replace(/\s+/g, ' '),
  );
  const normalizedHeaders = headers.map(normalizeHeaderLabel);
  const matches = new Map<string, readonly number[]>();
  const matchingColumns = (pattern: RegExp) => {
    const key = `${pattern.flags}:${pattern.source}`;
    let columns = matches.get(key);
    if (!columns) {
      columns = normalizedHeaders.flatMap((h, i) =>
        headerMatches(pattern, h) ? [i] : [],
      );
      matches.set(key, columns);
    }
    return columns;
  };
  return (
    row: string[],
    rn: number,
    verifiedBalances?: ReadonlySet<number>,
    side?: 'supplier' | 'ledger',
    internalNumbers = false,
  ) =>
    readReferences(
      sheet, mapping, row, rn, rawHeaders, headers, matchingColumns,
      verifiedBalances, side, internalNumbers,
    );
}

function readReferences(
  sheet: SheetData,
  mapping: Mapping,
  row: string[],
  rn: number,
  rawHeaders: readonly string[],
  headers: readonly string[],
  matchingColumns: (pattern: RegExp) => readonly number[],
  verifiedBalances: ReadonlySet<number> | undefined,
  side: 'supplier' | 'ledger' | undefined,
  internalNumbers: boolean,
) {
  const referenceEvidenceIssues: string[] = [];
  // A PDF is read as lines, not rows. A wrapped cell leaves the rest of its
  // text on a line of its own, with nothing in the date or amount cells. That
  // text may finish this row's reference or begin a neighbour's; geometry
  // cannot say which. Nothing is joined, and the reference read is not
  // matching evidence for either row. Only a line the PDF reader placed on a
  // page qualifies: a reviewed image table is rows, not lines. A whole-cell
  // total or balance label is the statement's own line, never the rest of a
  // document number (an Arabic opening balance can stand in that column).
  const money =
    mapping.mode === 'split' ? [mapping.debit, mapping.credit] : [mapping.amount];
  for (const line of [rn - 1, rn + 1]) {
    const cells = sheet.rows[line - 1] ?? [];
    const rest = (cells[mapping.reference] ?? '').trim();
    if (
      sheet.rowPages?.[String(line)] &&
      !verifiedBalances?.has(line) &&
      rest &&
      !summaryLabel.test(normalizeHeaderLabel(rest)) &&
      [mapping.date, ...money].every((column) => !(cells[column] ?? '').trim())
    )
      referenceEvidenceIssues.push(
        `قد يكون مرجع الصف ${rn} ملتفًا: السطر ${line} من PDF يحمل «${rest}» في عمود المرجع بلا تاريخ ولا مبلغ، وقد يكون بقية هذا المرجع أو مرجع الصف المجاور. لم يُضم النص، ولم يُعتمد المرجع دليلًا للمطابقة؛ راجعه في الملف الأصلي.`,
      );
  }
  const field = (pattern: RegExp) => {
    const columns = matchingColumns(pattern);
    if (columns.length !== 1) {
      if (columns.length > 1)
        referenceEvidenceIssues.push(
          'عنوان دليل مرجعي مكرر: ' +
            columns.map((c) => headers[c]).join(' / '),
        );
      return '';
    }
    const col = columns[0],
      key = `${rn}:${col + 1}`;
    if (
      sheet.cellIssues?.[key]?.length ||
      sheet.referenceIssues?.[key]?.length ||
      headerCellIssues(sheet, mapping.header, col).length ||
      sheet.hiddenRows.includes(rn)
    ) {
      referenceEvidenceIssues.push(
        `دليل غير مقروء بثقة: ${headers[col]}، صف ${rn}`,
      );
      return '';
    }
    const value = (row[col] ?? '').trim();
    if (isUnsafeReferenceText(value))
      referenceEvidenceIssues.push(
        `قيمة مرجعية تحتاج مراجعة: ${rawHeaders[col]}، صف ${rn}. تشبه صيغة أو خطأ جدول بيانات؛ احتُفظ بنصها ولم تُعتمد دليلًا للمطابقة.`,
      );
    return value;
  };
  const rawType = field(DOCUMENT_TYPE_HEADER);
  // PDF fonts may emit Arabic presentation forms. Normalize the category label
  // only; never rewrite references, source cells or financial tokens.
  // Whole-label vocabularies only. A qualifier names who issued the document
  // or its tax status, never a different role; anything else stays Unknown.
  // A program's own code takes the role the accountant stated for it, under
  // this heading only; without an answer it stays Unknown.
  const typeColumn = headers.findIndex((h) =>
    headerMatches(DOCUMENT_TYPE_HEADER, h),
  );
  const documentType: NonNullable<Transaction['documentType']> =
    labelledDocumentType(rawType) ??
    statedDocumentType(mapping, rawHeaders[typeColumn] ?? '', rawType) ??
    'Unknown';
  if (rawType && documentType === 'Unknown')
    referenceEvidenceIssues.push(`نوع مستند غير متحقق: ${rawType}`);
  // A credit note/payment/journal can refer to an original invoice. That
  // invoice number never identifies the new document, even if both amounts
  // and dates agree. Roles come from explicit native headers AND row type.
  const invoiceIsRelated = ['Credit Note', 'Payment', 'Journal'].includes(
    documentType,
  );
  const genericDocumentPattern =
    /^(?:supplier ref(?:erence)?|document (?:no|number|ref(?:erence)?)|رقم المستند|مرجع المورد)$/i;
  const invoicePattern =
    /^(?:invoice (?:no|number|ref(?:erence)?)|رقم الفاتورة)$/i;
  const creditNumberPattern =
    /^(?:credit (?:note|memo) (?:no|number)|رقم الإشعار الدائن|رقم الاشعار الدائن)$/i;
  // A populated explicit credit-number column contradicts interpreting an
  // untyped Invoice No as a proved own identity. Do not infer a credit-note
  // type: retain the native cue for audit and require review. Empty template
  // columns do not penalize an otherwise ordinary invoice.
  const unverifiedCreditNumber =
    documentType === 'Unknown' ? field(creditNumberPattern) : '';
  if (unverifiedCreditNumber)
    referenceEvidenceIssues.push(
      `يوجد رقم إشعار دائن «${unverifiedCreditNumber}» ولم يتضح نوع المستند. راجع دور الأرقام قبل المطابقة.`,
    );
  const explicitlyRelatedPattern =
    /^(?:(?:original|related) invoice (?:no|number|ref(?:erence)?)|رقم الفاتورة الأصلية|رقم الفاتورة الاصلية|رقم الفاتورة المرتبطة)$/i;
  const ownPattern = new RegExp(
    [
      genericDocumentPattern.source,
      ...(!invoiceIsRelated ? [invoicePattern.source] : []),
      ...(documentType === 'Credit Note' ? [creditNumberPattern.source] : []),
    ].join('|'),
    'i',
  );
  const relatedPattern = new RegExp(
    [
      explicitlyRelatedPattern.source,
      ...(invoiceIsRelated ? [invoicePattern.source] : []),
    ].join('|'),
    'i',
  );
  // A ledger numbers each posting for itself ("Document No. PPI-0091") and
  // keeps the supplier's number in a column that says so. When the accountant
  // chose that column, it names the document across both books.
  const chosenHeader = headers[mapping.reference] ?? '';
  const externalChosen =
    side === 'ledger' &&
    (internalNumbers || headerMatches(externalNumberPattern, chosenHeader));
  const ownNumber = field(ownPattern);
  const documentReference =
    externalChosen && (row[mapping.reference] ?? '').trim() ? '' : ownNumber;
  const relatedInvoiceReference = field(relatedPattern);
  const relatedColumns = matchingColumns(relatedPattern);
  const relatedColumn =
    relatedColumns.length === 1 ? relatedColumns[0] : undefined;
  const relatedInvoiceEvidence: Transaction['relatedInvoiceEvidence'] =
    relatedColumn !== undefined &&
    relatedInvoiceReference &&
    !referenceEvidenceIssues.length
      ? {
          header: String(rawHeaders[relatedColumn]).trim(),
          column: relatedColumn + 1,
        }
      : undefined;
  const documentColumns = matchingColumns(/^(?:document (?:no|number)|رقم المستند)$/i);
  const creditColumns = documentType === 'Credit Note' ? matchingColumns(creditNumberPattern) : [];
  const invoiceColumns = !invoiceIsRelated ? matchingColumns(/^(?:invoice (?:no|number)|رقم الفاتورة)$/i) : [];
  const documentNumberColumns = [...new Set([...documentColumns, ...creditColumns, ...invoiceColumns])];
  const numberOrigin =
    documentNumberColumns.length === 1
      ? {
          column: documentNumberColumns[0],
          role: documentColumns.includes(documentNumberColumns[0]) || creditColumns.includes(documentNumberColumns[0])
            ? ('document-number' as const)
            : ('invoice-number' as const),
        }
      : undefined;
  const documentNumberEvidence: Transaction['documentNumberEvidence'] =
    numberOrigin &&
    documentReference &&
    !referenceEvidenceIssues.length &&
    (row[numberOrigin.column] ?? '').trim() === documentReference
      ? {
          role: numberOrigin.role,
          header: String(rawHeaders[numberOrigin.column]).trim(),
          column: numberOrigin.column + 1,
        }
      : undefined;
  const voucherReference = field(
    /^(?:(?:ap |payment )?voucher(?: (?:no|number|ref(?:erence)?))?|رقم القيد|مرجع القيد|سند)$/i,
  );
  const combined = field(/^(?:po \/ bank ref|po\/bank ref)$/i);
  const customerReference = field(/^customer ref \/ po$/i);
  const poReference =
    field(
      /^(?:po|po (?:no|number|ref(?:erence)?)|purchase order|أمر الشراء|امر الشراء)$/i,
    ) || (documentType !== 'Payment' ? combined || customerReference : '');
  const explicitBankReference = field(
    /^(?:bank ref(?:erence)?|مرجع البنك|المرجع البنكي)$/i,
  );
  const bankReference =
    explicitBankReference ||
    (documentType === 'Payment' ? combined || customerReference : '');
  const explicitReceiptReference = field(
    /^(?:receipt(?: (?:no|number|ref(?:erence)?))?|رقم الإيصال|رقم الايصال)$/i,
  );
  const receiptReference =
    explicitReceiptReference ||
    (documentType === 'Payment' &&
    /(?:^|[- /])(?:RCPT|RECEIPT|PAY|PYM)(?:[- /]|$)/i.test(documentReference)
      ? documentReference
      : '');
  const batchPattern =
    /^(?:batch(?: ref(?:erence)?| number| no)?|مرجع الدفعة)$/i;
  const batch = field(batchPattern);
  const mapped =
    mapping.reference < 0 ? '' : (row[mapping.reference] ?? '').trim();
  if (isUnsafeReferenceText(mapped))
    referenceEvidenceIssues.push(
      `قيمة مرجعية تحتاج مراجعة: ${rawHeaders[mapping.reference]}، صف ${rn}. تشبه صيغة أو خطأ جدول بيانات؛ احتُفظ بنصها ولم تُعتمد دليلًا للمطابقة.`,
    );
  // A document number may leave Reference unselected in an ambiguous reading.
  // Its values are still explicit source evidence: preserve them, and let a
  // conflict stop an automatic document match. They never become an identity
  // or change the accountant's reading. The usual unique-header and safe-cell
  // checks apply even though this column was not selected.
  const statedReferencePattern = /^(?:reference|ref|المرجع)$/i;
  const statedReference = field(statedReferencePattern);
  const mappedRelated =
    mapping.reference >= 0 &&
    relatedColumns.includes(mapping.reference);
  const chosenReferenceEvidence: Transaction['chosenReferenceEvidence'] =
    mappedRelated &&
    relatedInvoiceEvidence &&
    mapped === relatedInvoiceReference
      ? { ...relatedInvoiceEvidence, role: 'related-invoice' }
      : mapped &&
          statedReference === mapped &&
          headerMatches(
            statedReferencePattern,
            headers[mapping.reference] ?? '',
          ) &&
          !referenceEvidenceIssues.length
        ? {
            role: 'document-reference',
            header: String(rawHeaders[mapping.reference]).trim(),
            column: mapping.reference + 1,
          }
        : undefined;
  // Without a chosen reference column only an explicit document number, bank
  // reference or receipt number identifies a row across the two books. A
  // voucher, batch or order number is kept by each book for itself, so a row
  // identified by one of them alone is never approved automatically.
  if (
    (mapping.reference < 0 || mappedRelated) &&
    !documentReference &&
    !(
      documentType === 'Payment' &&
      (explicitBankReference || explicitReceiptReference)
    )
  )
    referenceEvidenceIssues.push(
      mappedRelated
        ? 'رقم الفاتورة المرتبطة لا يثبت هوية هذا المستند. يلزم رقم المستند أو مرجع دفعة صريح.'
        : 'لم يُختر عمود المرجع، ولا يحمل الصف رقم مستند أو مرجعًا بنكيًا أو رقم إيصال صريحًا؛ لا تُعتمد مطابقة آلية.',
    );
  // A batch groups postings; it does not name a document.
  if (mapped && batch && mapped === batch)
    referenceEvidenceIssues.push(
      'العمود المختار مرجعًا هو رقم دفعة (Batch)، ولا يثبت هوية المستند.',
    );
  // Keep the selected related value for audit, but never fall back to it
  // as an identity. A missing native document identity stays reviewable.
  const mappedIdentity = mappedRelated ? '' : mapped;
  const primaryReference =
    documentType === 'Payment'
      ? bankReference ||
        receiptReference ||
        voucherReference ||
        documentReference ||
        mappedIdentity
      : documentType === 'Journal'
        ? voucherReference || batch || documentReference || mappedIdentity
        : // A voucher is numbered by each book for itself. For a document, the
          // explicit document number, then the reference the accountant chose,
          // name it across both books; the voucher only when neither exists.
          documentReference ||
          mappedIdentity ||
          voucherReference ||
          poReference;
  // An order can legitimately have several invoices of the same amount. Keep
  // an order-only identity visible, but never present it as proof of a document.
  // A document number that is the order number itself is the order again.
  if (
    poReference &&
    primaryReference === poReference &&
    (!mapped || mapped === poReference)
  )
    referenceEvidenceIssues.push('أمر الشراء وحده لا يثبت هوية الفاتورة');
  // Evidence the row states but no other field keeps: the chosen reference
  // when another identity takes precedence, the batch, and the type label as
  // written. It is shown and exported, and never used to accept a match.
  const headerOf = (pattern: RegExp) =>
    (rawHeaders[matchingColumns(pattern)[0]] ?? '')
      .toString()
      .trim();
  const kept = [
    documentReference,
    voucherReference,
    poReference,
    bankReference,
    receiptReference,
    primaryReference,
  ];
  const retainedEvidence: NonNullable<Transaction['retainedEvidence']> = [
    ...(unverifiedCreditNumber
      ? [
          {
            field: 'unverifiedCreditNoteNumber' as const,
            header: headerOf(creditNumberPattern),
            value: unverifiedCreditNumber,
          },
        ]
      : []),
    ...(statedReference &&
    statedReference !== mapped &&
    !kept.includes(statedReference)
      ? [
          {
            field: 'statedReference' as const,
            header: headerOf(statedReferencePattern),
            value: statedReference,
          },
        ]
      : []),
    ...(mapped && !kept.includes(mapped)
      ? [
          {
            field: 'mappedReference' as const,
            header: String(rawHeaders[mapping.reference] ?? '').trim(),
            value: mapped,
          },
        ]
      : []),
    ...(ownNumber && !kept.includes(ownNumber)
      ? [
          {
            field: 'internalDocumentNumber' as const,
            header: headerOf(ownPattern),
            value: ownNumber,
          },
        ]
      : []),
    ...(batch && !kept.includes(batch)
      ? [
          {
            field: 'batch' as const,
            header: headerOf(batchPattern),
            value: batch,
          },
        ]
      : []),
    ...(rawType && rawType !== documentType
      ? [
          {
            field: 'documentTypeLabel' as const,
            header: headerOf(DOCUMENT_TYPE_HEADER),
            value: rawType,
          },
        ]
      : []),
  ];
  return {
    ...(retainedEvidence.length ? { retainedEvidence } : {}),
    // The value in the column the accountant chose, kept to check that two
    // rows matched on another identity do not name different documents there.
    ...(mapped ? { chosenReference: mapped } : {}),
    ...(chosenReferenceEvidence ? { chosenReferenceEvidence } : {}),
    ...(statedReference ? { statedReference } : {}),
    primaryReference,
    documentReference,
    ...(relatedInvoiceReference ? { relatedInvoiceReference } : {}),
    ...(relatedInvoiceEvidence ? { relatedInvoiceEvidence } : {}),
    ...(documentNumberEvidence ? { documentNumberEvidence } : {}),
    voucherReference,
    poReference,
    bankReference,
    receiptReference,
    paymentIdentityFields: [
      ...(explicitBankReference ? ['bankReference' as const] : []),
      ...(explicitReceiptReference ? ['receiptReference' as const] : []),
    ],
    documentType,
    referenceEvidenceIssues: [...new Set(referenceEvidenceIssues)],
  };
}
