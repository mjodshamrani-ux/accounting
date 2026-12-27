import { inferMapping } from './core.ts';
import { wholeWords } from './header-abbreviations.ts';
import { headerCellIssues, headerLabels } from './header-view.ts';
import { normalizeHeaderLabel } from './header-labels.ts';
import { numberedColumn } from './numbered-column.ts';
import { amountIssues } from './stored-number.ts';
import { unnamedDateColumn } from './unnamed-date.ts';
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

const supplierDocument =
  /^(?:external|supplier|vendor) (?:document|invoice|bill|reference)(?: number)?$|^bill (?:number|reference)$|^(?:رقم فاتورة المورد|مرجع المورد)$/;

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
    supplierDocument.test(wholeWords(name)) &&
    !headerCellIssues(sheet, mapping.header, column).length
      ? [column]
      : [],
  );
  return columns.length === 1 ? { ...mapping, reference: columns[0] } : mapping;
}

const ownNumber =
  /^(?:document|invoice|bill) number$|^رقم (?:المستند|الفاتورة)$/;
const postingNumber =
  /^(?:ap |gl )?voucher(?: number)?$|^رقم (?:السند|القيد)$|^سند$/;
const otherNumber =
  /\breference\b|\b(?:document|invoice|bill)\b.*\b(?:number|id)\b|مرجع|رقم (?:ال)?(?:مستند|فاتورة)/;

/** Each book numbers its own vouchers, so a voucher number names nothing in the
 * other book; a document number does. Beside a voucher number, the one column
 * of document numbers is the reference when every dated row fills it and no
 * other column could be one. */
function preferDocumentNumber(file: SourceFile, mapping: Mapping): Mapping {
  if (mapping.reference >= 0 || mapping.header < 0 || mapping.date < 0)
    return mapping;
  const sheet = file.sheets[mapping.sheet];
  const names = headerLabels(sheet, mapping.header).map((name) =>
    wholeWords(name),
  );
  const at = (pattern: RegExp) =>
    names.flatMap((name, column) => (pattern.test(name) ? [column] : []));
  const documents = at(ownNumber);
  if (
    documents.length !== 1 ||
    !at(postingNumber).length ||
    at(otherNumber).some((column) => column !== documents[0]) ||
    headerCellIssues(sheet, mapping.header, documents[0]).length
  )
    return mapping;
  const dated = sheet.rows
    .slice(mapping.header + 1)
    .filter((row) => row[mapping.date]?.trim());
  return dated.length && dated.every((row) => row[documents[0]]?.trim())
    ? { ...mapping, reference: documents[0] }
    : mapping;
}

const bareNumber = /^(?:number|document|(?:ال)?رقم|(?:ال)?مستند)$/;
const plainReference =
  /^(?:reference|voucher(?: number)?|(?:ال)?مرجع|(?:رقم )?(?:ال)?سند)$/;

/** "Reference" or "Voucher" beside a column headed only "No." or "Document"
 * that is filled with document numbers: which of them the other party's report
 * shows is the accountant's to say. A heading of two rows often ends that way,
 * with "Document" above "No.". */
function askBesideBareNumber(file: SourceFile, mapping: Mapping): Mapping {
  if (mapping.reference < 0 || mapping.header < 0 || mapping.date < 0)
    return mapping;
  const sheet = file.sheets[mapping.sheet];
  const names = headerLabels(sheet, mapping.header).map((name) =>
    wholeWords(name),
  );
  if (!plainReference.test(names[mapping.reference] ?? '')) return mapping;
  const dated = sheet.rows
    .slice(mapping.header + 1)
    .filter((row) => /\p{Nd}/u.test(row[mapping.date] ?? ''));
  const rival = names.some(
    (name, column) =>
      column !== mapping.reference &&
      bareNumber.test(name) &&
      // A serial beside each row numbers nothing outside this sheet.
      dated.filter((row) =>
        /^(?=.*\p{Nd}{3})[\p{L}\p{N}][\p{L}\p{N}/._-]{3,}$/u.test(
          row[column]?.trim() ?? '',
        ),
      ).length *
        2 >
        dated.length,
  );
  return rival ? { ...mapping, reference: -1 } : mapping;
}

const withNumbered = (file: SourceFile, mapping: Mapping): Mapping =>
  mapping.reference >= 0
    ? mapping
    : {
        ...mapping,
        reference: numberedColumn(file.sheets[mapping.sheet], mapping) ?? -1,
      };

const withUnnamedDate = (file: SourceFile, mapping: Mapping): Mapping =>
  mapping.date >= 0
    ? mapping
    : {
        ...mapping,
        date: unnamedDateColumn(file.sheets[mapping.sheet], mapping),
      };

/** The reading of one sheet, the same whether the file holds one sheet or the
 * accountant picked it among many. */
export function readSheetMapping(
  file: SourceFile,
  side: 'supplier' | 'ledger',
  sheet: number,
  header?: number,
): Mapping {
  return withNumbered(
    file,
    detailsAsNumber(
      file,
      preferDocumentNumber(
        file,
        askBesideBareNumber(
          file,
          preferSupplierNumber(
            file,
            side,
            withUnnamedDate(file, inferMapping(file, sheet, header)),
          ),
        ),
      ),
    ),
  );
}

const statementHeadings =
  /^date transactions details (?:amount payments|debit credit) balance$/i;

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
    !(
      (mapping.mode === 'signed' && mapping.amount === 3) ||
      (mapping.mode === 'split' && mapping.debit === 3 && mapping.credit === 4)
    ) ||
    headerCellIssues(sheet, mapping.header, 2).length
  )
    return mapping;
  const documents = sheet.rows
    .slice(mapping.header + 1)
    .filter(
      (row) =>
        row[0]?.trim() &&
        /\p{Nd}/u.test(row[3] + (mapping.mode === 'split' ? row[4] : '')) &&
        !/^\*+[^*]+\*+$|\bbalance\b/i.test(row[1]?.trim() ?? ''),
    );
  return documents.length &&
    documents.every((row) =>
      /^(?=\S*\d)[\p{L}\p{N}][\p{L}\p{N}/._-]*$/u.test(row[2]?.trim() ?? ''),
    )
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
  // A sheet in view that is too large to read may be the statement itself.
  const large = file.sheets.filter(
    (sheet) => sheet.unread && !sheet.unread.hidden,
  );
  if (large.length)
    return {
      mapping: { ...defaultMapping(), sheet: -1 },
      kind: 'choose-sheet',
      notice: `لم تُقرأ ورقة ${large.map((sheet) => sheet.name).join(' · ')} لأنها أكبر من الحد. اختر ورقة الكشف مما قُرئ. وإن كانت هي الكشف، فانسخ جدولها وحده إلى ملف جديد ثم ارفعه.`,
    };
  if (candidates.length === 1) {
    const mapping = readSheetMapping(file, side, candidates[0].sheet);
    return {
      mapping,
      kind: 'unique-table',
      notice: `قُرئ الملف من ورقة ${file.sheets[mapping.sheet].name}. راجع الأعمدة في بطاقة الملف.`,
    };
  }
  if (file.sheets.length === 1) {
    return {
      mapping: readSheetMapping(file, side, 0),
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
      if (!dataRow(row) || !columns.has(column)) return [];
      const amount =
        column !== mapping.reference + 1 &&
        (mapping.mode === 'signed'
          ? [mapping.amount]
          : [mapping.debit, mapping.credit]
        ).includes(column - 1);
      const kept = amount ? amountIssues(sheet, row, column - 1) : messages;
      return kept.length ? [{ row, column, messages: kept }] : [];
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
