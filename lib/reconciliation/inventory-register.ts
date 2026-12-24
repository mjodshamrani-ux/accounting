import { verifyStock, verifyStockPdf } from './verification/registers.ts';
import {
  snapshotStockPdfState,
  STOCK_PDF_LIFECYCLE_VERSION,
  type StockPdfState,
} from './inventory-pdf-request.ts';
import { stockCSV } from './inventory-register-csv.ts';
import { STOCK_PDF_FAMILY } from './inventory-pdf-register.ts';
import {
  readInventoryPdfAccounting,
  type InventoryPdfAccounting,
} from './inventory-pdf-accounting.ts';
import {
  STOCK_COLUMN_FAMILY,
  parseInventoryColumnHierarchy,
  type StockColumnEvidence,
  type ColumnRowKind,
} from './inventory-column-hierarchy.ts';
export { STOCK_COLUMN_FAMILY } from './inventory-column-hierarchy.ts';
import {
  parseInventoryHierarchy,
  STOCK_HIERARCHY_FAMILY,
  type StockHierarchyEvidence,
  type HierarchyRowKind,
} from './inventory-hierarchy-sections.ts';
export { STOCK_HIERARCHY_FAMILY } from './inventory-hierarchy-sections.ts';
import { currencyPrecision } from './currency-precision.ts';
import { assertSourceFile } from './protocol.ts';
import { MAX_ROWS, MAX_FILE_BYTES, type SourceFile } from './types.ts';
import {
  parseInventorySectionComponents,
  STOCK_SECTION_FAMILY,
  type StockSectionEvidence,
  type StockSectionRowKind,
} from './inventory-section-components.ts';
export { STOCK_SECTION_FAMILY } from './inventory-section-components.ts';
import {
  assertInventoryMatrixLogicalBudget,
  parseInventoryTransposedRegister,
  STOCK_MATRIX_FAMILY,
  type StockMatrixEvidence,
  type StockMatrixRowKind,
} from './inventory-transposed-register.ts';
export { STOCK_MATRIX_FAMILY } from './inventory-transposed-register.ts';

// Compare supplied posted values under declared source families; no valuation,
// financial posting or completeness opinion is inferred by this pure engine.
export const STOCK_VERSION = 'inventory-posted-register-gl-1';
export const STOCK_ROLES = [
  'register',
  'mapping',
  'policy-evidence',
  'gl',
] as const;
export const STOCK_FIELDS = [
  'entity',
  'inventoryLedger',
  'glLedger',
  'currency',
  'currencyBasis',
  'postingStatus',
  'postingLayer',
  'asOf',
  'chartVersion',
  'mapVersion',
  'valuationPolicyVersion',
  'inventoryAccountSetVersion',
] as const;
export const STOCK_SCOPE_HEADERS = [
  'Entity',
  'Inventory ledger',
  'GL ledger',
  'Currency',
  'Currency basis',
  'Posting status',
  'Posting layer',
  'As of',
  'Chart version',
  'Map version',
  'Valuation policy version',
  'Inventory account set version',
];
export const STOCK_VALUES = [
  [
    'Item ID',
    'Item dimensions',
    'Quantity',
    'Unit',
    'Quantity precision',
    'Posted value',
    'Valuation reference',
  ],
  [
    'Mapping ID',
    'Item ID',
    'Item dimensions',
    'GL account',
    'GL dimensions',
    'Evidence ID',
  ],
  [
    'Evidence ID',
    'Item ID',
    'Item dimensions',
    'Unit',
    'Quantity precision',
    'Valuation reference',
    'GL account',
    'GL dimensions',
    'Account class',
    'Sign',
    'Value basis',
    'Valid from',
    'Valid to',
    'Reference',
  ],
  ['GL account', 'GL dimensions', 'Account class', 'Debit', 'Credit'],
];
export const STOCK_HEADERS = STOCK_VALUES.map((v) => [
  ...v,
  ...STOCK_SCOPE_HEADERS,
]);
export type StockScope = Record<(typeof STOCK_FIELDS)[number], string> & {
  confirmed: boolean;
};
export type StockReading = {
  sheet: number;
  role: (typeof STOCK_ROLES)[number];
  family:
    | typeof STOCK_VERSION
    | typeof STOCK_SECTION_FAMILY
    | typeof STOCK_MATRIX_FAMILY
    | typeof STOCK_HIERARCHY_FAMILY
    | typeof STOCK_COLUMN_FAMILY
    | typeof STOCK_PDF_FAMILY;
  confirmed: boolean;
};
export type StockEvent = {
  id: string;
  type: 'accept' | 'reject' | 'undo';
  memberIds: string[];
  context: string;
  at: string;
  reference: string;
  note: string;
};
export type StockInput = {
  files: [SourceFile, SourceFile, SourceFile, SourceFile];
  readings: [StockReading, StockReading, StockReading, StockReading];
  scope: StockScope;
  completeness: { confirmed: boolean; reference: string; note: string };
  events: StockEvent[];
};
type RecordRow = {
  id: string;
  source: number;
  row: number;
  column?: number;
  page?: number;
  values: (string | number)[];
};
// INV-3: for every register record, what the family's own linking rule looked
// at and why it did not link. Evidence beside the decision, never part of it.
export const STOCK_LINKS_VERSION = 'inventory-register-links-1';
export const STOCK_LINK_REASONS = [
  'NO_MAPPING',
  'MAPPINGS',
  'NO_EVIDENCE',
  'EVIDENCES',
  'EVIDENCE_ITEM',
  'EVIDENCE_DIMENSIONS',
  'EVIDENCE_UNIT',
  'EVIDENCE_PRECISION',
  'EVIDENCE_VALUATION',
  'EVIDENCE_ACCOUNT',
  'EVIDENCE_ACCOUNT_DIMENSIONS',
] as const;
export const STOCK_UNLINKED_REASONS = [
  'NO_REGISTER',
  'NO_MAPPING',
  'NO_LINKED_REGISTER',
  'NO_GL_RECORD',
] as const;
// The evidence fields compared, in the order of the rule's expected values.
const EVIDENCE_FIELDS = STOCK_LINK_REASONS.slice(4);
export type StockRecordRef = {
  id: string;
  row: number;
  column?: number;
  page?: number;
};
export type StockLink = StockRecordRef & {
  item: string;
  dimensions: string;
  status: 'linked' | 'unlinked';
  reasons: (typeof STOCK_LINK_REASONS)[number][];
  mappings: (StockRecordRef & { key: string })[];
  evidence: (StockRecordRef & { key: string })[];
  account: { account: string; dimensions: string } | null;
  gl: StockRecordRef[];
};
export type StockUnlinked = {
  role: 'mapping' | 'evidence' | 'gl' | 'account';
  record: StockRecordRef | null;
  key: string[];
  reason: (typeof STOCK_UNLINKED_REASONS)[number];
};
type Comparison = {
  account: string;
  dimensions: string;
  registerMinor: number | null;
  debitMinor: number | null;
  creditMinor: number | null;
  glMinor: number | null;
  differenceMinor: number | null;
};
export type StockResult = {
  version: typeof STOCK_VERSION;
  context: string;
  scope: StockScope;
  readings: StockInput['readings'];
  completeness: StockInput['completeness'];
  decimals: number;
  records: RecordRow[][];
  issues: {
    source: number;
    row: number;
    column?: number;
    page?: number;
    code: string;
  }[];
  missing: string[];
  links: StockLink[];
  unlinked: StockUnlinked[];
  comparisons: Comparison[];
  totals: { registerMinor: number; glMinor: number } | null;
  inventory: {
    source: number;
    row: number;
    kind:
      | 'header'
      | 'blank'
      | 'data'
      | StockSectionRowKind
      | StockMatrixRowKind
      | HierarchyRowKind
      | ColumnRowKind;
  }[];
  cells: {
    source: number;
    row: number;
    column: number;
    field: string;
    text: string;
  }[];
  memberIds: string[];
  sectionEvidence?: StockSectionEvidence;
  matrixEvidence?: StockMatrixEvidence;
  hierarchyEvidence?: StockHierarchyEvidence;
  columnEvidence?: StockColumnEvidence;
  pdfEvidence?: InventoryPdfAccounting & {
    links: {
      registerId: string;
      mappingIds: string[];
      policyIds: string[];
      glIds: string[];
      account: string[] | null;
      supported: boolean;
    }[];
  };
  events: StockEvent[];
  financial: 'source-error' | 'missing' | 'difference' | 'ready';
  review: 'needs-review' | 'accepted' | 'rejected';
  status:
    | 'source-error'
    | 'missing'
    | 'difference'
    | 'needs-review'
    | 'consistent-with-evidence';
};
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v: object, expected: string[]) =>
  Object.keys(v).sort().join('|') === [...expected].sort().join('|');
function fail(code: string): never {
  throw Error('STOCK_' + code);
}
function text(value: unknown, max = 500): string {
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value.length > max ||
    /[\p{Cc}\p{Cf}]/u.test(value) ||
    /^[=+@-]|^#(?:REF!|VALUE!|N\/A|DIV\/0!)/i.test(value)
  )
    fail('IDENTITY');
  return value;
}
function day(value: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value.slice(0, 4) === '0000' ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    fail('VALIDITY');
  return value;
}
function scaled(value: string, precision: number) {
  if (!/^[0-9]+(?:\.[0-9]+)?$/.test(value)) fail('NUMBER');
  const [integer, fraction = ''] = value.split('.');
  if (fraction.length > precision) fail('PRECISION');
  const n = BigInt(integer + fraction.padEnd(precision, '0'));
  if (n > 100000000000000n) fail('BOUND');
  return Number(n);
}
function bounded(n: bigint) {
  if (n > 100000000000000n || n < -100000000000000n) fail('TOTAL_BOUND');
  return Number(n);
}
function denseStockList(value: unknown[]) {
  const ownKeys = Object.keys(value);
  return (
    ownKeys.length === value.length &&
    ownKeys.every((key, index) => key === String(index))
  );
}
export function assertStockEventBudget(events: unknown) {
  if (!Array.isArray(events) || events.length > 1000 || !denseStockList(events))
    fail('EVENT_CAPACITY');
  let total = 0;
  for (const e of events) {
    if (
      !plain(e) ||
      !Array.isArray(e.memberIds) ||
      e.memberIds.length > MAX_ROWS ||
      !denseStockList(e.memberIds)
    )
      fail('EVENT_CAPACITY');
    total += e.memberIds.length;
    if (total > 100000) fail('EVENT_CAPACITY');
  }
}
export function reconcileStock(input: StockInput): StockResult {
  return reconcileStockInternal(input);
}

export type StockPdfOriginalRequest = {
  files: [
    { name: string; original: ArrayBuffer },
    { name: string; original: ArrayBuffer },
    { name: string; original: ArrayBuffer },
    { name: string; original: ArrayBuffer },
  ];
  scope: StockScope;
};
export type StockPdfComparison = {
  version: 'inventory-pdf-original-comparison-1';
  sources: { name: string; original: ArrayBuffer; sha256: string }[];
  result: StockResult;
};
/** Experimental G3 accounting entry point, not a Worker/session/UI action.
 * All four originals and scope are owned before any async work. No cache,
 * declared hash, approval event, synthetic CSV or caller geometry is accepted.
 */
export async function compareInventoryPdfSources(
  request: StockPdfOriginalRequest,
): Promise<StockPdfComparison> {
  if (
    !plain(request) ||
    !keys(request, ['files', 'scope']) ||
    !Array.isArray(request.files) ||
    request.files.length !== 4 ||
    !plain(request.scope) ||
    !keys(request.scope, [...STOCK_FIELDS, 'confirmed'])
  )
    fail('PDF_REQUEST');
  const scope = { ...request.scope };
  const originals = request.files.map((f, i) => {
    if (
      !plain(f) ||
      !keys(f, ['name', 'original']) ||
      typeof f.name !== 'string' ||
      !(i === 0 ? /\.pdf$/i : /\.csv$/i).test(f.name) ||
      !(f.original instanceof ArrayBuffer) ||
      !f.original.byteLength ||
      f.original.byteLength > MAX_FILE_BYTES
    )
      fail('PDF_REQUEST');
    text(f.name, 255);
    return { name: f.name, original: f.original.slice(0) };
  });
  if (
    scope.confirmed !== true ||
    !STOCK_FIELDS.every((k) => text(scope[k]) === scope[k])
  )
    fail('SCOPE');
  return compareOwnedInventoryPdf(originals, scope);
}
export type StockPdfReplay = {
  version: typeof STOCK_PDF_LIFECYCLE_VERSION;
  state: StockPdfState;
  result: StockResult;
};
/** G4 authority always starts with captured originals, never a G3 certificate. */
export async function replayStockPdfOriginals(
  request: StockPdfState,
): Promise<StockPdfReplay> {
  const captured = snapshotStockPdfState(request);
  const fresh = await compareOwnedInventoryPdf(
    captured.files,
    captured.scope,
    captured,
  );
  return {
    version: STOCK_PDF_LIFECYCLE_VERSION,
    state: captured,
    result: fresh.result,
  };
}
async function compareOwnedInventoryPdf(
  originals: { name: string; original: ArrayBuffer }[],
  scope: StockScope,
  lifecycle?: StockPdfState,
): Promise<StockPdfComparison> {
  const decimals = currencyPrecision(scope.currency);
  if (decimals === undefined || !['SAR', 'JPY', 'KWD'].includes(scope.currency))
    fail('CURRENCY');
  const pdf = await readInventoryPdfAccounting(
    originals[0].original,
    scope,
    STOCK_SCOPE_HEADERS,
    STOCK_FIELDS,
    decimals,
    scaled,
    bounded,
  );
  const files: SourceFile[] = [];
  for (const [index, original] of originals.entries()) {
    const sha256 = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', original.original)),
      (n) => n.toString(16).padStart(2, '0'),
    ).join('');
    if (lifecycle && sha256 !== lifecycle.files[index].sha256)
      fail('SOURCE_HASH');
    // The PDF sheet is a physical text inventory, never a disguised CSV source.
    const tokenPages =
      index === 0
        ? pdf.reading.source.pages.map(
            (p) => new Map(p.tokens.map((t) => [t.item, t.text])),
          )
        : [];
    const rows =
      index === 0
        ? pdf.reading.inventory.map((line) =>
            line.items.map((item) => tokenPages[line.page - 1].get(item)!),
          )
        : stockCSV(original.original);
    files.push({
      ...original,
      sha256,
      sheets: [
        {
          name: index === 0 ? 'PDF physical lines' : 'CSV',
          rows,
          formulaRows: [],
          hiddenRows: [],
        },
      ],
    });
  }
  if (files[0].sha256 !== pdf.reading.source.sha256) fail('SOURCE_HASH');
  const result = reconcileStockInternal(
    {
      files: files as StockInput['files'],
      readings: STOCK_ROLES.map((role, i) => ({
        sheet: 0,
        role,
        family: i === 0 ? STOCK_PDF_FAMILY : STOCK_VERSION,
        confirmed: true,
      })) as StockInput['readings'],
      scope,
      completeness: lifecycle?.completeness ?? {
        confirmed: false,
        reference: '',
        note: '',
      },
      events: lifecycle?.events ?? [],
    },
    pdf,
    lifecycle ? STOCK_PDF_LIFECYCLE_VERSION : STOCK_VERSION,
  );
  return {
    version: 'inventory-pdf-original-comparison-1',
    sources: files.map((f) => ({
      name: f.name,
      original: f.original!,
      sha256: f.sha256!,
    })),
    result,
  };
}
function reconcileStockInternal(
  input: StockInput,
  pdf?: InventoryPdfAccounting,
  contextVersion: string = STOCK_VERSION,
): StockResult {
  if (
    !plain(input) ||
    !keys(input, ['files', 'readings', 'scope', 'completeness', 'events']) ||
    !Array.isArray(input.files) ||
    input.files.length !== 4 ||
    !Array.isArray(input.readings) ||
    input.readings.length !== 4
  )
    fail('INPUT');
  assertStockEventBudget(input.events);
  const s = input.scope;
  if (
    !plain(s) ||
    !keys(s, [...STOCK_FIELDS, 'confirmed']) ||
    s.confirmed !== true ||
    !STOCK_FIELDS.every((k) => text(s[k]) === s[k])
  )
    fail('SCOPE');
  const decimals = currencyPrecision(s.currency);
  if (decimals === undefined || !['SAR', 'JPY', 'KWD'].includes(s.currency))
    fail('CURRENCY');
  if (s.currencyBasis !== 'functional' || s.postingStatus !== 'posted')
    fail('SCOPE');
  day(s.asOf);
  const c = input.completeness;
  if (
    !plain(c) ||
    !keys(c, ['confirmed', 'reference', 'note']) ||
    typeof c.confirmed !== 'boolean' ||
    typeof c.reference !== 'string' ||
    typeof c.note !== 'string'
  )
    fail('COMPLETENESS');
  if (c.confirmed || c.reference) text(c.reference, 2000);
  if (c.confirmed || c.note) text(c.note, 2000);
  input.readings.forEach((r, i) => {
    if (
      !plain(r) ||
      !keys(r, ['sheet', 'role', 'family', 'confirmed']) ||
      r.sheet !== 0 ||
      r.role !== STOCK_ROLES[i] ||
      (r.family !== STOCK_VERSION &&
        !(
          i === 0 &&
          (r.family === STOCK_SECTION_FAMILY ||
            r.family === STOCK_MATRIX_FAMILY ||
            r.family === STOCK_HIERARCHY_FAMILY ||
            r.family === STOCK_COLUMN_FAMILY ||
            (r.family === STOCK_PDF_FAMILY && pdf !== undefined))
        )) ||
      r.confirmed !== true
    )
      fail('READING');
  });
  input.files.forEach((f, source) => {
    const nativePdf =
      source === 0 &&
      pdf !== undefined &&
      input.readings[0].family === STOCK_PDF_FAMILY;
    const sections =
      source === 0 &&
      (input.readings[source].family === STOCK_SECTION_FAMILY ||
        input.readings[source].family === STOCK_MATRIX_FAMILY ||
        input.readings[source].family === STOCK_HIERARCHY_FAMILY ||
        input.readings[source].family === STOCK_COLUMN_FAMILY);
    assertSourceFile(f);
    const native = sections && /\.xlsx$/i.test(f.name);
    text(f.name, 255);
    if (
      f.kind !== undefined ||
      !(nativePdf
        ? /\.pdf$/i.test(f.name)
        : sections
          ? /\.(?:csv|xlsx)$/i.test(f.name)
          : /\.csv$/i.test(f.name)) ||
      f.sheets.length !== 1 ||
      !(f.original instanceof ArrayBuffer) ||
      !f.original.byteLength ||
      f.original.byteLength > MAX_FILE_BYTES ||
      !/^[a-f0-9]{64}$/.test(f.sha256 ?? '')
    )
      fail('SOURCE');
    const sh = f.sheets[0];
    if (
      sh.rows.length > MAX_ROWS + 1 ||
      sh.rows.some((r) => r.length > 100 || r.some((v) => v.length > 32767))
    )
      fail('SOURCE_CAPACITY');
    if (
      sh.rows.reduce((n, row) => n + row.reduce((a, v) => a + v.length, 0), 0) >
      (native || nativePdf ? MAX_FILE_BYTES : f.original.byteLength)
    )
      fail('SOURCE_CAPACITY');
    const allowedMetadata = native
      ? [
          'name',
          'rows',
          'formulaRows',
          'hiddenRows',
          'numericCells',
          'numericDisplayFormats',
          'formulaCells',
          'rowIssues',
          'cellIssues',
          'cellNotes',
          'referenceIssues',
          'xlsxHeaders',
        ]
      : ['name', 'rows', 'formulaRows', 'hiddenRows'];
    if (
      (!sections && (sh.hiddenRows.length || sh.formulaRows.length)) ||
      Object.keys(sh).some((k) => !allowedMetadata.includes(k)) ||
      (native &&
        (!sh.xlsxHeaders ||
          sh.xlsxHeaders.sourceHash !== f.sha256 ||
          sh.xlsxHeaders.sheetName !== sh.name ||
          sh.xlsxHeaders.sheetIndex !== 0))
    )
      fail('SOURCE_METADATA');
  });
  if (new Set(input.files.map((f) => f.sha256)).size !== 4)
    fail('INDEPENDENT_SOURCES');
  if (
    input.files.reduce(
      (n, f) => n + Math.max(0, f.sheets[0].rows.length - 1),
      0,
    ) > MAX_ROWS
  )
    fail('ROWS');
  const matrixBudget =
    MAX_ROWS -
    input.files
      .slice(1)
      .reduce(
        (sum, file) =>
          sum +
          file.sheets[0].rows
            .slice(1)
            .filter((row) => row.some((value) => value.trim())).length,
        0,
      );
  if (
    input.readings[0].family === STOCK_MATRIX_FAMILY ||
    input.readings[0].family === STOCK_COLUMN_FAMILY
  )
    assertInventoryMatrixLogicalBudget(input.files[0], matrixBudget);
  const scope = {
      ...Object.fromEntries(STOCK_FIELDS.map((k) => [k, s[k]])),
      confirmed: true,
    } as StockScope,
    readings = input.readings.map((r) => ({ ...r })) as StockInput['readings'],
    completeness = { ...c };
  const context = JSON.stringify([
    contextVersion,
    input.files.map((f) => f.sha256),
    readings,
    scope,
    completeness,
  ]);
  const result: StockResult = {
    version: STOCK_VERSION,
    context,
    scope,
    readings,
    completeness,
    decimals,
    records: [[], [], [], []],
    issues: [],
    missing: [],
    links: [],
    unlinked: [],
    comparisons: [],
    totals: null,
    inventory: [],
    cells: [],
    memberIds: [],
    events: [],
    financial: 'ready',
    review: 'needs-review',
    status: 'needs-review',
  };
  const problem = (
    source: number,
    row: number,
    code: string,
    column?: number,
  ) =>
    result.issues.push({
      source,
      row,
      ...(column === undefined ? {} : { column }),
      code,
    });
  const absent = (key: string) => {
    if (!result.missing.includes(key)) result.missing.push(key);
  };
  const interpretValues = (
    source: number,
    get: (key: string) => string,
    onFailure?: (field: string) => void,
  ) => {
    const v: (string | number)[] = STOCK_VALUES[source].map(get);
    let field = '';
    try {
      STOCK_VALUES[source].forEach((key, i) => {
        if (
          ![
            'Quantity',
            'Posted value',
            'Debit',
            'Credit',
            'Quantity precision',
          ].includes(key)
        ) {
          field = key;
          text(
            v[i],
            ['Valuation reference', 'Reference'].includes(key) ? 2000 : 500,
          );
        }
      });
      if (source === 0 || source === 2) {
        field = 'Quantity precision';
        if (!/^[0-6]$/.test(v[4] as string)) fail('QUANTITY_PRECISION');
        v[4] = Number(v[4]);
      }
      if (source === 0) {
        field = 'Quantity';
        v[2] = scaled(v[2] as string, v[4] as number);
        field = 'Posted value';
        v[5] = scaled(v[5] as string, decimals);
      }
      if (source === 2) {
        if (
          v[8] !== 'inventory' ||
          v[9] !== 'debit-positive' ||
          v[10] !== 'provided-posted-carrying-value'
        )
          fail('POLICY');
        if (day(v[11] as string) > s.asOf || day(v[12] as string) < s.asOf)
          fail('VALIDITY');
      }
      if (source === 3) {
        if (v[2] !== 'inventory') fail('ACCOUNT_CLASS');
        field = 'Debit';
        v[3] = scaled(v[3] as string, decimals);
        field = 'Credit';
        v[4] = scaled(v[4] as string, decimals);
      }
      return v;
    } catch (e) {
      if (e instanceof Error && e.message.startsWith('STOCK_'))
        onFailure?.(field);
      throw e;
    }
  };
  input.files.forEach((f, source) => {
    if (source === 0 && readings[source].family === STOCK_PDF_FAMILY && pdf) {
      result.pdfEvidence = { ...pdf, links: [] };
      const offsets = new Map<number, number>();
      let offset = 0;
      for (const page of pdf.reading.source.pages) {
        offsets.set(page.page, offset);
        offset += pdf.reading.inventory.filter(
          (r) => r.page === page.page,
        ).length;
      }
      for (const line of pdf.reading.inventory) {
        const row = offsets.get(line.page)! + line.line;
        result.inventory.push({
          source,
          row,
          kind:
            line.kind === 'record'
              ? 'data'
              : line.kind === 'unresolved'
                ? 'error'
                : line.kind === 'header'
                  ? 'header'
                  : 'control',
        });
        if (line.kind === 'record' || line.kind === 'unresolved')
          result.memberIds.push(
            JSON.stringify([
              STOCK_PDF_FAMILY,
              source,
              f.sha256,
              line.page,
              line.line,
            ]),
          );
      }
      for (const issue of pdf.issues)
        result.issues.push({
          source,
          row: (offsets.get(issue.page) ?? 0) + issue.line,
          page: issue.page,
          code: issue.code,
        });
      for (const record of pdf.records)
        try {
          const values = interpretValues(source, (k) => record.raw[k]);
          result.records[0].push({
            id: record.id,
            source,
            row: record.row,
            page: record.page,
            values,
          });
        } catch (e) {
          if (!(e instanceof Error) || !e.message.startsWith('STOCK_')) throw e;
          result.issues.push({
            source,
            row: record.row,
            page: record.page,
            code: e.message.slice(6),
          });
        }
      if (!result.records[source].length) absent('source:' + source);
      return;
    }
    if (source === 0 && readings[source].family === STOCK_COLUMN_FAMILY) {
      const parsed = parseInventoryColumnHierarchy(
        f,
        scope,
        decimals,
        scaled,
        matrixBudget,
      );
      const physicalId = (row: number) =>
        JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row]);
      const id = (row: number, column: number) =>
        JSON.stringify([STOCK_COLUMN_FAMILY, source, f.sha256, 0, row, column]);
      result.inventory.push(...parsed.inventory.map((v) => ({ source, ...v })));
      result.cells.push(...parsed.cells.map((v) => ({ source, ...v })));
      result.memberIds.push(...parsed.memberRows.map(physicalId));
      for (const issue of parsed.issues)
        problem(source, issue.row, issue.code, issue.column);
      result.columnEvidence = parsed.evidence;
      for (const record of parsed.records) {
        record.evidence.recordId = id(record.row, record.column);
        let field = '';
        try {
          const values = interpretValues(
            source,
            (k) => record.raw[k],
            (k) => {
              field = k;
            },
          );
          result.records[source].push({
            id: id(record.row, record.column),
            source,
            row: record.row,
            column: record.column,
            values,
          });
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith('STOCK_'))
            throw error;
          const c = record.evidence.fields[field]?.value;
          problem(
            source,
            c?.row ?? record.row,
            error.message.slice(6),
            c?.column ?? record.column,
          );
        }
      }
      if (!result.records[source].length) absent('source:' + source);
      return;
    }
    if (source === 0 && readings[source].family === STOCK_HIERARCHY_FAMILY) {
      const parsed = parseInventoryHierarchy(f, scope, decimals, scaled);
      const id = (row: number) =>
        JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row]);
      result.inventory.push(...parsed.inventory.map((v) => ({ source, ...v })));
      result.cells.push(...parsed.cells.map((v) => ({ source, ...v })));
      for (const issue of parsed.issues)
        problem(source, issue.row, issue.code, issue.column);
      result.memberIds.push(...parsed.memberRows.map(id));
      result.hierarchyEvidence = parsed.evidence;
      for (const record of parsed.records) {
        record.evidence.recordId = id(record.row);
        let field = '';
        try {
          const values = interpretValues(
            source,
            (k) => record.raw[k],
            (k) => {
              field = k;
            },
          );
          result.records[source].push({
            id: id(record.row),
            source,
            row: record.row,
            values,
          });
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith('STOCK_'))
            throw error;
          const cite = record.evidence.fields[field];
          problem(
            source,
            cite?.row ?? record.row,
            error.message.slice(6),
            cite?.column,
          );
        }
      }
      if (!result.records[source].length) absent('source:' + source);
      return;
    }
    if (source === 0 && readings[source].family === STOCK_MATRIX_FAMILY) {
      const parsed = parseInventoryTransposedRegister(
        f,
        scope,
        decimals,
        scaled,
        matrixBudget,
      );
      const physicalId = (row: number) =>
        JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row]);
      const id = (row: number, column: number) =>
        JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row, column]);
      for (const row of parsed.inventory)
        result.inventory.push({ source, ...row });
      for (const cell of parsed.cells) result.cells.push({ source, ...cell });
      const matrixIssueKeys = new Set(
        parsed.issues.map((issue) =>
          JSON.stringify([issue.row, issue.column, issue.code]),
        ),
      );
      for (const issue of parsed.issues)
        problem(source, issue.row, issue.code, issue.column);
      result.memberIds.push(...parsed.memberRows.map(physicalId));
      result.matrixEvidence = {
        ...parsed.evidence,
        bands: parsed.evidence.bands.map((band, index) => ({
          ...band,
          records: parsed.records
            .filter((record) => record.band === index)
            .map((record) => ({
              recordId: id(record.row, record.column),
              column: record.column,
              anchor: record.anchor,
              axis: record.axis,
              fields: record.fields,
            })),
        })),
      };
      for (const record of parsed.records) {
        let failureRow = record.row,
          failureColumn = record.column;
        try {
          const values = interpretValues(
            source,
            (key) => record.raw[key],
            (field) => {
              failureRow = record.fields[field]?.value.row ?? record.row;
              failureColumn =
                record.fields[field]?.value.column ?? record.column;
            },
          );
          result.records[source].push({
            id: id(record.row, record.column),
            source,
            row: record.row,
            column: record.column,
            values,
          });
        } catch (error) {
          if (!(error instanceof Error) || !error.message.startsWith('STOCK_'))
            throw error;
          const code = error.message.slice(6),
            key = JSON.stringify([failureRow, failureColumn, code]);
          if (!matrixIssueKeys.has(key)) {
            problem(source, failureRow, code, failureColumn);
            matrixIssueKeys.add(key);
          }
        }
      }
      if (!result.records[source].length) absent('source:' + source);
      return;
    }
    if (source === 0 && readings[source].family === STOCK_SECTION_FAMILY) {
      const parsed = parseInventorySectionComponents(
        f,
        scope,
        decimals,
        scaled,
      );
      const id = (row: number) =>
        JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row]);
      for (const row of parsed.inventory)
        result.inventory.push({ source, ...row });
      for (const cell of parsed.cells) result.cells.push({ source, ...cell });
      const sectionIssueKeys = new Set(
        parsed.issues.map((issue) => JSON.stringify([issue.row, issue.code])),
      );
      for (const issue of parsed.issues) problem(source, issue.row, issue.code);
      result.memberIds.push(...parsed.memberRows.map(id));
      result.sectionEvidence = {
        family: STOCK_SECTION_FAMILY,
        source: 0,
        sheet: 0,
        sheetName: f.sheets[0].name,
        sourceHash: f.sha256!,
        format: parsed.format,
        scope: parsed.scope,
        ...(parsed.reportTotal ? { reportTotal: parsed.reportTotal } : {}),
        sections: parsed.records.map((record) => ({
          recordId: id(record.row),
          startRow: record.row,
          endRow: record.endRow,
          fields: record.fields,
          ...(record.subtotal ? { subtotal: record.subtotal } : {}),
          boundaries: {
            start: {
              sourceHash: f.sha256!,
              sheet: 0,
              sheetName: f.sheets[0].name,
              row: record.row,
              column: 1,
              raw: f.sheets[0].rows[record.row - 1][0],
            },
            end: {
              sourceHash: f.sha256!,
              sheet: 0,
              sheetName: f.sheets[0].name,
              row: record.endRow,
              column: 1,
              raw: f.sheets[0].rows[record.endRow - 1][0],
            },
          },
        })),
      };
      for (const record of parsed.records) {
        let failureRow = record.row;
        try {
          const values = interpretValues(
            source,
            (key) => record.raw[key],
            (field) => {
              failureRow = record.fields[field]?.row ?? record.row;
            },
          );
          result.records[source].push({
            id: id(record.row),
            source,
            row: record.row,
            values,
          });
        } catch (e) {
          if (!(e instanceof Error) || !e.message.startsWith('STOCK_')) throw e;
          const code = e.message.slice(6);
          const key = JSON.stringify([failureRow, code]);
          if (!sectionIssueKeys.has(key)) {
            problem(source, failureRow, code);
            sectionIssueKeys.add(key);
          }
        }
      }
      if (!result.records[source].length) absent('source:' + source);
      return;
    }
    const rows = f.sheets[0].rows,
      header = rows[0] ?? [],
      desired = STOCK_HEADERS[source];
    const good =
      header.length === desired.length &&
      new Set(header).size === desired.length &&
      desired.every((h) => header.includes(h));
    const positions = Object.fromEntries(header.map((h, i) => [h, i]));
    if (!rows.length) problem(source, 1, 'COLUMNS');
    rows.forEach((raw, index) => {
      const row = index + 1,
        blank = raw.every((v) => !v.trim());
      result.inventory.push({
        source,
        row,
        kind: index === 0 ? 'header' : blank ? 'blank' : 'data',
      });
      raw.forEach((v, column) =>
        result.cells.push({
          source,
          row,
          column: column + 1,
          field: header[column] ?? '',
          text: v,
        }),
      );
      const id = JSON.stringify([STOCK_VERSION, source, f.sha256, 0, row]);
      if (index > 0 && !blank) result.memberIds.push(id);
      if (!good) {
        problem(source, row, 'COLUMNS');
        return;
      }
      if (index === 0 || blank) return;
      try {
        if (raw.length !== header.length) fail('COLUMNS');
        const get = (key: string) => raw[positions[key]];
        if (
          STOCK_FIELDS.some((k, i) => get(STOCK_SCOPE_HEADERS[i]) !== scope[k])
        )
          fail('ROW_SCOPE');
        const v = interpretValues(source, get);
        result.records[source].push({ id, source, row, values: v });
      } catch (e) {
        if (!(e instanceof Error) || !e.message.startsWith('STOCK_')) throw e;
        problem(source, row, e.message.slice(6));
      }
    });
    if (good) {
      const detect = (fields: string[], code: string) => {
        const groups = new Map<string, number[]>();
        rows.slice(1).forEach((raw, i) => {
          const key = fields.map((k) => raw[positions[k]] ?? '');
          if (key.every(Boolean)) {
            const identity = JSON.stringify(key);
            const group = groups.get(identity) ?? [];
            group.push(i + 2);
            groups.set(identity, group);
          }
        });
        for (const group of groups.values())
          if (group.length > 1)
            for (const row of group) problem(source, row, code);
      };
      detect(
        source === 0 || source === 3
          ? STOCK_VALUES[source].slice(0, 2)
          : [STOCK_VALUES[source][0]],
        'DUPLICATE',
      );
      if (source === 1)
        detect(['Item ID', 'Item dimensions'], 'DUPLICATE_MAPPING');
    }
    if (!result.records[source].length) absent('source:' + source);
  });
  const compound = (parts: (string | number)[]) => JSON.stringify(parts);
  const itemKey = (v: (string | number)[]) => compound(v.slice(0, 2));
  const supported = new Map<string, bigint>();
  const mappingIndex = new Map<string, RecordRow[]>(),
    evidenceIndex = new Map<string | number, RecordRow[]>();
  for (const row of result.records[1]) {
    const key = compound(row.values.slice(1, 3));
    const group = mappingIndex.get(key) ?? [];
    group.push(row);
    mappingIndex.set(key, group);
  }
  for (const row of result.records[2]) {
    const key = row.values[0];
    const group = evidenceIndex.get(key) ?? [];
    group.push(row);
    evidenceIndex.set(key, group);
  }
  const glIndex = new Map<string, RecordRow[]>();
  for (const gl of result.records[3]) {
    const key = itemKey(gl.values);
    const group = glIndex.get(key) ?? [];
    group.push(gl);
    glIndex.set(key, group);
  }
  const recordRef = (r: RecordRow): StockRecordRef => ({
    id: r.id,
    row: r.row,
    ...(r.column === undefined ? {} : { column: r.column }),
    ...(r.page === undefined ? {} : { page: r.page }),
  });
  const keyed = (r: RecordRow) => ({
    ...recordRef(r),
    key: r.values[0] as string,
  });
  for (const item of result.records[0]) {
    const v = item.values,
      key = itemKey(v),
      mapping = mappingIndex.get(key) ?? [];
    const link = result.pdfEvidence
      ? {
          registerId: item.id,
          mappingIds: mapping.map((m) => m.id),
          policyIds: [] as string[],
          glIds: [] as string[],
          account: null as string[] | null,
          supported: false,
        }
      : undefined;
    if (link) result.pdfEvidence!.links.push(link);
    const linked: StockLink = {
      ...recordRef(item),
      item: v[0] as string,
      dimensions: v[1] as string,
      status: 'linked',
      reasons: [],
      mappings: mapping.map(keyed),
      evidence: [],
      account: null,
      gl: [],
    };
    result.links.push(linked);
    if (mapping.length !== 1) {
      linked.status = 'unlinked';
      linked.reasons = [mapping.length ? 'MAPPINGS' : 'NO_MAPPING'];
      absent('mapping:' + key);
      continue;
    }
    const m = mapping[0].values,
      evidence = evidenceIndex.get(m[5]) ?? [];
    linked.evidence = evidence.map(keyed);
    linked.account = { account: m[3] as string, dimensions: m[4] as string };
    linked.gl = (glIndex.get(compound(m.slice(3, 5))) ?? []).map(recordRef);
    if (link) {
      link.policyIds = evidence.map((e) => e.id);
      link.account = m.slice(3, 5) as string[];
      link.glIds = (glIndex.get(compound(m.slice(3, 5))) ?? []).map(
        (g) => g.id,
      );
    }
    const expected = [v[0], v[1], v[3], v[4], v[6], m[3], m[4]];
    if (
      evidence.length !== 1 ||
      compound(evidence[0].values.slice(1, 8)) !== compound(expected)
    ) {
      linked.status = 'unlinked';
      linked.reasons =
        evidence.length !== 1
          ? [evidence.length ? 'EVIDENCES' : 'NO_EVIDENCE']
          : EVIDENCE_FIELDS.filter(
              (_, i) => evidence[0].values[i + 1] !== expected[i],
            );
      absent('evidence:' + key);
      continue;
    }
    if (link) link.supported = true;
    const account = compound(m.slice(3, 5));
    supported.set(account, (supported.get(account) ?? 0n) + BigInt(v[5]));
  }
  const itemKeys = new Set(result.records[0].map((r) => itemKey(r.values))),
    evidenceKeys = new Set(result.records[1].map((r) => r.values[5]));
  const unlinkedGl: StockUnlinked[] = [],
    unlinkedAccounts: StockUnlinked[] = [];
  for (const r of result.records[1])
    if (!itemKeys.has(compound(r.values.slice(1, 3)))) {
      absent('orphan-mapping:' + r.values[0]);
      result.unlinked.push({
        role: 'mapping',
        record: recordRef(r),
        key: [r.values[0] as string],
        reason: 'NO_REGISTER',
      });
    }
  for (const r of result.records[2])
    if (!evidenceKeys.has(r.values[0])) {
      absent('orphan-evidence:' + r.values[0]);
      result.unlinked.push({
        role: 'evidence',
        record: recordRef(r),
        key: [r.values[0] as string],
        reason: 'NO_MAPPING',
      });
    }
  const glKeys = new Set(result.records[3].map((r) => itemKey(r.values)));
  for (const k of supported.keys())
    if (!glKeys.has(k)) {
      absent('gl:' + k);
      unlinkedAccounts.push({
        role: 'account',
        record: null,
        key: JSON.parse(k) as string[],
        reason: 'NO_GL_RECORD',
      });
    }
  let glTotal = 0n;
  for (const gl of result.records[3]) {
    const v = gl.values,
      key = itemKey(v),
      amount = supported.get(key) ?? 0n,
      net = BigInt(v[3]) - BigInt(v[4]);
    if (!supported.has(key)) {
      absent('account:' + key);
      unlinkedGl.push({
        role: 'gl',
        record: recordRef(gl),
        key: [v[0] as string, v[1] as string],
        reason: 'NO_LINKED_REGISTER',
      });
    }
    glTotal += net;
    try {
      bounded(glTotal);
    } catch (e) {
      if (!(e instanceof Error) || e.message !== 'STOCK_TOTAL_BOUND') throw e;
      problem(3, gl.row, 'TOTAL_BOUND');
    }
    const comparison: Comparison = {
      account: v[0] as string,
      dimensions: v[1] as string,
      registerMinor: null,
      debitMinor: null,
      creditMinor: null,
      glMinor: null,
      differenceMinor: null,
    };
    try {
      Object.assign(comparison, {
        registerMinor: bounded(amount),
        debitMinor: v[3],
        creditMinor: v[4],
        glMinor: bounded(net),
        differenceMinor: bounded(amount - net),
      });
    } catch (e) {
      if (!(e instanceof Error) || e.message !== 'STOCK_TOTAL_BOUND') throw e;
      problem(3, gl.row, 'TOTAL_BOUND');
    }
    result.comparisons.push(comparison);
  }
  result.unlinked.push(...unlinkedGl, ...unlinkedAccounts);
  try {
    result.totals = {
      registerMinor: bounded(
        [...supported.values()].reduce((a, b) => a + b, 0n),
      ),
      glMinor: bounded(glTotal),
    };
  } catch (e) {
    if (!(e instanceof Error) || e.message !== 'STOCK_TOTAL_BOUND') throw e;
    problem(-1, 0, 'TOTAL_BOUND');
  }
  if (result.issues.length) {
    result.totals = null;
    for (const row of result.comparisons)
      Object.assign(row, {
        registerMinor: null,
        debitMinor: null,
        creditMinor: null,
        glMinor: null,
        differenceMinor: null,
      });
  }
  result.financial = result.issues.length
    ? 'source-error'
    : result.missing.length
      ? 'missing'
      : result.comparisons.some((r) => r.differenceMinor !== 0)
        ? 'difference'
        : 'ready';
  const ids = new Set<string>();
  const physicalIds = new Set(result.memberIds);
  let active: 'accept' | 'reject' | null = null,
    at = '';
  for (const event of input.events) {
    if (
      !plain(event) ||
      !keys(event, [
        'id',
        'type',
        'memberIds',
        'context',
        'at',
        'reference',
        'note',
      ])
    )
      fail('EVENT');
    text(event.id);
    text(event.reference, 2000);
    text(event.note, 2000);
    if (
      ids.has(event.id) ||
      !['accept', 'reject', 'undo'].includes(event.type) ||
      event.context !== context ||
      typeof event.at !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(event.at) ||
      !Number.isFinite(Date.parse(event.at)) ||
      new Date(event.at).toISOString() !== event.at ||
      event.at.slice(0, 4) === '0000' ||
      event.at < at
    )
      fail('EVENT');
    if (
      event.memberIds.length !== result.memberIds.length ||
      !result.memberIds.length ||
      new Set(event.memberIds).size !== event.memberIds.length ||
      !event.memberIds.every((id) => physicalIds.has(id))
    )
      fail('EVENT_MEMBERS');
    if (event.type === 'undo') {
      if (active === null) fail('EVENT_SEQUENCE');
      active = null;
    } else {
      if (active !== null) fail('EVENT_SEQUENCE');
      if (
        event.type === 'accept' &&
        (result.financial !== 'ready' || !completeness.confirmed)
      )
        fail('EVENT_ACCEPT');
      active = event.type;
    }
    ids.add(event.id);
    at = event.at;
    result.events.push({ ...event, memberIds: [...event.memberIds] });
  }
  result.review =
    active === 'accept'
      ? 'accepted'
      : active === 'reject'
        ? 'rejected'
        : 'needs-review';
  result.status =
    result.financial !== 'ready'
      ? result.financial
      : result.review === 'accepted'
        ? 'consistent-with-evidence'
        : 'needs-review';
  // G3 is the pure experimental calculation. G4 always rebuilds from the
  // captured originals. Its public lifecycle must prove the result here.
  // CSV originals cross the separate inventory-register-io.ts boundary.
  return pdf && contextVersion === STOCK_PDF_LIFECYCLE_VERSION
    ? verifyStock(input, verifyStockPdf(input.files[0].sha256!, result))
    : result;
}
