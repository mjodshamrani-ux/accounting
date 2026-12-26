import { headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { isHiddenSheet } from './sheet-visibility.ts';
import { MAX_ROWS, MAX_SHEETS } from './types.ts';
import type { Mapping, SourceFile } from './types.ts';

const columns = [
  'sheet',
  'header',
  'date',
  'reference',
  'description',
  'amount',
  'debit',
  'credit',
  'currencyColumn',
] as const;
type ColumnLayout = Pick<Mapping, (typeof columns)[number] | 'mode'>;
export type MappingTemplate = {
  format: 'tarasuf-column-template';
  version: 2;
  columns: ColumnLayout;
  /** A short mark of the whole heading row, so the same report is known again
   * without keeping its words. Templates saved before it have none. */
  heading?: string;
};

/** The mark of a heading row, or none where it names too little to be known. */
export function headingMark(labels: readonly string[]): string | undefined {
  const names = labels.map(normalizeHeaderLabel);
  while (names.length && !names[names.length - 1]) names.pop();
  if (names.filter(Boolean).length < 3) return undefined;
  const text = JSON.stringify(names);
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Templates carry positions only. Dates, signs, balances and source proofs
 * belong to the current document and must never be inherited from another. */
export function mappingTemplate(value: unknown): MappingTemplate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (input.format !== undefined && input.format !== 'tarasuf-column-template')
    return null;
  const source =
    input.format === 'tarasuf-column-template'
      ? input.version === 2
        ? input.columns
        : undefined
      : input;
  if (!source || typeof source !== 'object' || Array.isArray(source))
    return null;
  const fields = source as Record<string, unknown>;
  if (fields.mode !== 'signed' && fields.mode !== 'split') return null;
  const layout: Record<string, unknown> = { mode: fields.mode };
  for (const key of columns) {
    const value = fields[key];
    const minimum = key === 'sheet' || key === 'header' ? 0 : -1;
    const maximum =
      key === 'sheet' ? MAX_SHEETS - 1 : key === 'header' ? MAX_ROWS + 29 : 99;
    if (
      !Number.isInteger(value) ||
      (value as number) < minimum ||
      (value as number) > maximum
    )
      return null;
    layout[key] = value;
  }
  return {
    format: 'tarasuf-column-template',
    version: 2,
    columns: layout as ColumnLayout,
    ...(input.format === 'tarasuf-column-template' &&
    typeof input.heading === 'string' &&
    /^[0-9a-f]{16}$/.test(input.heading)
      ? { heading: input.heading }
      : {}),
  };
}

/** What is kept when the accountant saves the columns of this file. */
export function templateOf(
  file: SourceFile,
  mapping: Mapping,
): MappingTemplate | null {
  const template = mappingTemplate(mapping);
  const sheet = file.sheets[mapping.sheet];
  const heading = sheet && headingMark(headerLabels(sheet, mapping.header));
  return template && heading ? { ...template, heading } : template;
}

/** The saved columns, where one sheet in view of this file has exactly the
 * saved heading row. A column added, renamed or moved is another report. */
export function recognisedTemplate(
  file: SourceFile,
  template: MappingTemplate | null,
): Partial<Mapping> | null {
  if (!template?.heading) return null;
  const found = file.sheets.flatMap((sheet, index) => {
    if (sheet.unread || isHiddenSheet(sheet)) return [];
    const header = sheet.rows
      .slice(0, 100)
      .findIndex(
        (_, row) => headingMark(headerLabels(sheet, row)) === template.heading,
      );
    return header >= 0 ? [{ sheet: index, header }] : [];
  });
  return found.length === 1 ? { ...templatePatch(template), ...found[0] } : null;
}

/** Whether two readings take the same cells for the same fields. */
export const sameColumns = (
  a: Partial<Mapping>,
  b: Partial<Mapping>,
): boolean =>
  a.mode === b.mode &&
  columns.every(
    (key) =>
      (a.mode === 'split' ? key === 'amount' : key === 'debit' || key === 'credit') ||
      a[key] === b[key],
  );

export function readMappingTemplate(
  raw: string | null,
): MappingTemplate | null {
  if (!raw || raw.length > 100_000) return null;
  try {
    return mappingTemplate(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** Only extraction positions are restored. Existing source-specific approvals
 * are invalidated; the UI re-infers formats/sign evidence from the current file. */
export function templatePatch(template: MappingTemplate): Partial<Mapping> {
  const checked = mappingTemplate(template);
  if (!checked) throw new Error('قالب الأعمدة غير صالح');
  return {
    ...checked.columns,
    directionEvidence: undefined,
    opening: '',
    closing: '',
    periodStart: '',
    excluded: {},
    pdfReviewed: false,
    // A choice answers one document's ambiguity. A template carries positions
    // between documents, so it must never carry that answer with them.
    formatChoice: undefined,
    documentTypes: undefined,
    confirmed: undefined,
  };
}

type TemplateStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** Every template the application keeps in this browser: the supplier's two
 * sides, and the bank cashbook's column maps (CASHBOOK_MAP_STORAGE_KEY, named
 * here so that opening the page does not load the bank's reader). */
export const SAVED_TEMPLATE_KEYS = [
  'mizan.mapping.0.v1',
  'mizan.mapping.1.v1',
  'tarasuf.column-maps.v1',
] as const;
/** Said on the window once they are cleared, so an open workspace does not
 * write back the maps it still holds. */
export const TEMPLATES_CLEARED = 'tarasuf:templates-cleared';
export function clearSavedTemplates(
  storage: Pick<Storage, 'removeItem'>,
): void {
  for (const key of SAVED_TEMPLATE_KEYS) storage.removeItem(key);
}
export function migrateMappingTemplates(storage: TemplateStorage): void {
  for (const side of [0, 1]) {
    const key = `mizan.mapping.${side}.v1`;
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const safe = readMappingTemplate(raw);
    if (!safe) storage.removeItem(key);
    else if (raw !== JSON.stringify(safe))
      storage.setItem(key, JSON.stringify(safe));
  }
}
