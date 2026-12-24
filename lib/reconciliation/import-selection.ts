import { inferMapping } from './core.ts';
import { headerCellIssues, headerLabels } from './header-view.ts';
import { headerMatches, normalizeHeaderLabel } from './header-labels.ts';
import { defaultMapping } from './types.ts';
import { assertSourceFile } from './protocol.ts';
import type { Mapping, SheetData, SourceFile } from './types.ts';

export type ImportSelection = {
  mapping: Mapping;
  kind: 'workpaper' | 'unique-table' | 'single-sheet' | 'choose-sheet';
  notice: string;
};

const sameHeader = (sheet: SheetData | undefined, values: string[]) =>
  !!sheet &&
  sheet.rows[0]?.length === values.length &&
  values.every((value, i) => sheet.rows[0][i] === value);

function sourceCopy(sheet: SheetData | undefined): boolean {
  const header = sheet?.rows[0];
  return (
    !!header &&
    header.length > 1 &&
    header[0] === 'صف المصدر' &&
    header.slice(1).every((value, i) => value === `عمود ${i + 1}`)
  );
}

// These signatures identify a useful layout, not the authenticity of a workbook.
// Suggestions never restore exported approvals, balances, or review decisions.
function workpaperSources(file: SourceFile): [number, number] | null {
  const get = (name: string) =>
    file.sheets.find(
      (sheet) => sheet.name.toLowerCase() === name.toLowerCase(),
    );
  const settings = get('Run settings');
  const supplierSource =
    get('Parsed Supplier Source') ?? get('Supplier source');
  const ledgerSource = get('Parsed Ledger Source') ?? get('Ledger source');
  if (
    !sameHeader(get('Diagnostics'), ['الرمز', 'التفسير', 'حركات المصدر']) ||
    !sameHeader(settings, ['الحقل', 'القيمة']) ||
    !['Scope', 'Supplier mapping', 'Ledger mapping'].every((key) =>
      settings?.rows.slice(1).some((row) => row[0] === key),
    ) ||
    !sourceCopy(supplierSource) ||
    !sourceCopy(ledgerSource)
  )
    return null;
  return [
    file.sheets.indexOf(supplierSource!),
    file.sheets.indexOf(ledgerSource!),
  ];
}

function hasTable(mapping: Mapping, sheet: SheetData): boolean {
  return (
    mapping.date >= 0 &&
    (mapping.mode === 'signed'
      ? mapping.amount >= 0
      : mapping.debit >= 0 && mapping.credit >= 0) &&
    sheet.rows
      .slice(mapping.header + 1)
      .some((row) => row.some((cell) => cell.trim()))
  );
}

/** In a ledger, the column that names the other party's document identifies it
 * across both books; the program's own posting number does not. */
function preferSupplierNumber(
  file: SourceFile,
  side: 'supplier' | 'ledger',
  mapping: Mapping,
): Mapping {
  if (side !== 'ledger') return mapping;
  const sheet = file.sheets[mapping.sheet];
  const columns = headerLabels(sheet, mapping.header).flatMap((name, column) =>
    headerMatches(/^external (?:document|invoice) (?:no\.?|number)$/i, name) &&
    !headerCellIssues(sheet, mapping.header, column).length
      ? [column]
      : [],
  );
  return columns.length === 1 ? { ...mapping, reference: columns[0] } : mapping;
}

const statementHeadings =
  /^(?:date transactions details amount payments balance)$/i;

/** One statement prints its document numbers under "Details", a name that is a
 * description everywhere else. All six of its headings are needed, and one
 * number and nothing more beside every amount; otherwise the person chooses. */
function detailsAsNumber(file: SourceFile, mapping: Mapping): Mapping {
  const sheet = file.sheets[mapping.sheet];
  const names = headerLabels(sheet, mapping.header).map(normalizeHeaderLabel);
  while (names.length && !names[names.length - 1]) names.pop();
  if (
    mapping.reference >= 0 ||
    names.length !== 6 ||
    !statementHeadings.test(names.join(' ')) ||
    mapping.date !== 0 ||
    mapping.amount !== 3 ||
    mapping.mode !== 'signed' ||
    headerCellIssues(sheet, mapping.header, 2).length
  )
    return mapping;
  const documents = sheet.rows
    .slice(mapping.header + 1)
    .filter((row) => row[0]?.trim() && row[3]?.trim() && !/^\*+[^*]+\*+$/.test(row[1]?.trim() ?? ''));
  return documents.length &&
    documents.every((row) => /^(?=\S*\d)[\p{L}\p{N}][\p{L}\p{N}/._-]*$/u.test(row[2]?.trim() ?? ''))
    ? { ...mapping, reference: 2, description: -1 }
    : mapping;
}

export function selectImportMapping(
  file: SourceFile,
  side: 'supplier' | 'ledger',
): ImportSelection {
  assertSourceFile(file);
  const sources = workpaperSources(file);
  if (sources) {
    const sheet = sources[side === 'supplier' ? 0 : 1];
    return {
      mapping: inferMapping(file, sheet),
      kind: 'workpaper',
      notice: `هذا ملف عمل مصدَّر من تراصف. اخترنا ورقة ${file.sheets[sheet].name}. لم تُستعد قرارات المطابقة ولا الأرصدة ولا تأكيدات النطاق السابقة.`,
    };
  }
  const candidates = file.sheets.flatMap((sheet, index) => {
    const mapping = inferMapping(file, index);
    return hasTable(mapping, sheet) ? [mapping] : [];
  });
  if (candidates.length === 1) {
    const mapping = detailsAsNumber(file, preferSupplierNumber(file, side, candidates[0]));
    return {
      mapping,
      kind: 'unique-table',
      notice: `قُرئ الملف من ورقة ${file.sheets[mapping.sheet].name}. راجع الأعمدة في بطاقة الملف.`,
    };
  }
  if (file.sheets.length === 1) {
    return {
      mapping: detailsAsNumber(file, preferSupplierNumber(file, side, inferMapping(file, 0))),
      kind: 'single-sheet',
      notice: 'قُرئ الملف. راجع صف العناوين والأعمدة في بطاقة الملف.',
    };
  }
  return {
    mapping: { ...defaultMapping(), sheet: -1 },
    kind: 'choose-sheet',
    notice:
      candidates.length > 1
        ? 'توجد جداول محتملة في أكثر من ورقة. اختر ورقة المصدر المقصودة.'
        : 'لم نجد جدولًا واضحًا. اختر ورقة المصدر ثم صف العناوين.',
  };
}

export function getMappedImportIssues(
  file: SourceFile,
  mapping: Mapping,
): { row: number; column?: number; messages: string[] }[] {
  const sheet = file.sheets[mapping.sheet];
  if (!sheet) return [];
  const columns = new Set(
    [
      mapping.date,
      mapping.reference,
      mapping.description,
      mapping.currencyColumn,
      ...(mapping.mode === 'signed'
        ? [mapping.amount]
        : [mapping.debit, mapping.credit]),
    ]
      .filter((column) => column >= 0)
      .map((column) => column + 1),
  );
  const dataRow = (row: number) =>
    Number.isInteger(row) &&
    row > mapping.header + 1 &&
    row <= sheet.rows.length &&
    !mapping.excluded[String(row)]?.trim();
  const issues: { row: number; column?: number; messages: string[] }[] = [
    ...Object.entries(sheet.rowIssues ?? {}).flatMap(([key, messages]) => {
      const row = Number(key);
      return dataRow(row) ? [{ row, messages }] : [];
    }),
    ...Object.entries(sheet.cellIssues ?? {}).flatMap(([key, messages]) => {
      const [row, column] = key.split(':').map(Number);
      return dataRow(row) && columns.has(column)
        ? [{ row, column, messages }]
        : [];
    }),
    ...Object.entries(sheet.referenceIssues ?? {}).flatMap(
      ([key, messages]) => {
        const [row, column] = key.split(':').map(Number);
        return dataRow(row) &&
          mapping.reference >= 0 &&
          column === mapping.reference + 1
          ? [{ row, column, messages }]
          : [];
      },
    ),
  ];
  return issues.sort(
    (a, b) => a.row - b.row || (a.column ?? 0) - (b.column ?? 0),
  );
}
