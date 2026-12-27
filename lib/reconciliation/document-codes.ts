import { headerLabels } from './header-view.ts';
import { DOCUMENT_LABELS } from './document-labels.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { opensLine } from './non-movement.ts';
import { summaryLabel } from './row-labels.ts';
import type { Mapping, SourceFile, StatedDocumentType } from './types.ts';

// Accounting programs print a code for the kind of a document: SAP writes KR,
// Sage writes PI. A code means what its own installation says it means, so the
// engine never guesses it. It asks the accountant once per file, and the answer
// is bound to the column it was given for.

export const DOCUMENT_TYPE_HEADER =
  /^(?:type|doc type|document type|transaction type|نوع المستند|نوع الحركة|النوع)$/i;
const wholeLabel = Object.entries(DOCUMENT_LABELS).map(
  ([role, source]) =>
    [role as StatedDocumentType, new RegExp(`^${source}$`, 'i')] as const,
);
export const STATED_DOCUMENT_TYPES: readonly StatedDocumentType[] = [
  'Invoice',
  'Credit Note',
  'Payment',
  'Journal',
];
const plain = (value: string) => value.normalize('NFKC').replace(/\s+/g, ' ');

/** The role a whole label names in the product's own closed vocabulary. */
export const labelledDocumentType = (value: string) =>
  wholeLabel.find(([, pattern]) => pattern.test(plain(value)))?.[0];

/** The role the accountant gave this exact code under this exact heading. */
export function statedDocumentType(
  mapping: Pick<Mapping, 'documentTypes'>,
  header: string,
  value: string,
): StatedDocumentType | undefined {
  const stated = mapping.documentTypes;
  if (
    !value ||
    typeof stated?.header !== 'string' ||
    stated.header !== header ||
    !stated.meanings ||
    typeof stated.meanings !== 'object' ||
    !Object.hasOwn(stated.meanings, value)
  )
    return;
  const role = stated.meanings[value];
  return STATED_DOCUMENT_TYPES.includes(role) ? role : undefined;
}

/** What the code usually stands for in the programs that ship with it. Shown
 * beside the question, never applied: an installation can redefine it. */
const usual: Record<string, StatedDocumentType> = {
  KR: 'Invoice',
  RE: 'Invoice',
  RN: 'Invoice',
  KG: 'Credit Note',
  KZ: 'Payment',
  ZP: 'Payment',
  SA: 'Journal',
  PI: 'Invoice',
  PC: 'Credit Note',
  PP: 'Payment',
  // Odoo's own journals, and the codes most ledgers print.
  INV: 'Invoice',
  BILL: 'Invoice',
  RINV: 'Credit Note',
  RBILL: 'Credit Note',
  BNK1: 'Payment',
  CSH1: 'Payment',
  MISC: 'Journal',
  EXCH: 'Journal',
  CM: 'Credit Note',
  CN: 'Credit Note',
  CRN: 'Credit Note',
  PAY: 'Payment',
  PMT: 'Payment',
  JV: 'Journal',
  DZ: 'Payment',
  AB: 'Journal',
};

export type DocumentCode = {
  code: string;
  rows: number;
  usual?: StatedDocumentType;
};
/** Codes in the type column that the vocabulary does not know. */
export function documentCodes(
  file: SourceFile,
  mapping: Mapping,
): { header: string; codes: DocumentCode[] } | undefined {
  const sheet = file.sheets[mapping.sheet];
  if (!sheet || mapping.header < 0 || mapping.date < 0) return;
  const labels = headerLabels(sheet, mapping.header);
  const columns = labels.flatMap((label, i) =>
    DOCUMENT_TYPE_HEADER.test(
      label.trim().replace(/[._]/g, '').replace(/\s+/g, ' '),
    )
      ? [i]
      : [],
  );
  if (columns.length !== 1) return;
  const rows = new Map<string, number>();
  for (let i = mapping.header + 1; i < sheet.rows.length; i++) {
    const row = sheet.rows[i],
      code = (row[columns[0]] ?? '').trim();
    if (!code || !(row[mapping.date] ?? '').trim()) continue;
    // A balance or a total named in the type column is not a kind of document.
    if (summaryLabel.test(normalizeHeaderLabel(code))) continue;
    if (opensLine(row, mapping)) continue;
    if (code !== labels[columns[0]].trim() && !labelledDocumentType(code))
      rows.set(code, (rows.get(code) ?? 0) + 1);
    // More kinds than a type column has: this column is something else.
    if (rows.size > 20) return;
  }
  if (!rows.size) return;
  return {
    header: labels[columns[0]],
    codes: [...rows].map(([code, count]) => ({
      code,
      rows: count,
      ...(Object.hasOwn(usual, code) ? { usual: usual[code] } : {}),
    })),
  };
}
