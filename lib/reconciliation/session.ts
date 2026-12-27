import { ENGINE_VERSION, MAX_FILE_BYTES } from './types.ts';
import { assertNativeAccountingSource } from './source-boundary.ts';
import { isReviewedVisualSource, VISUAL_SOURCE_SUFFIX, VISUAL_SOURCE_INVALID, assertVisualAccountingReading } from './visual-accounting-source.ts';
import type {
  SourceFile,
  Mapping,
  Scope,
  Decision,
  AuditEvent,
} from './types.ts';
import { readAgain, readFile } from './io.ts';
import { verifyDirectionEvidence } from './source-preparation.ts';
import { reconcileSupplierStatement } from './supplier-verified.ts';
import { InvoiceOverlapReviewLedger, type InvoiceOverlapSession } from './invoice-overlap-review.ts';
export type SupplierOverlapArchive = { revision: string; session: InvoiceOverlapSession };
export type SessionState = {
  files: [SourceFile, SourceFile];
  mappings: [Mapping, Mapping];
  scope: Scope;
  decisions: Decision[];
  rejected: string[];
  events: AuditEvent[];
  review: {
    name: string;
    notes: string;
    checked: boolean;
    /** What last period left open, in minor units (settlement.ts). */
    carried?: number;
  };
  overlapArchive?: SupplierOverlapArchive;
};
const encode = (b: ArrayBuffer) => {
  let s = '';
  for (const byte of new Uint8Array(b)) s += String.fromCharCode(byte);
  return btoa(s);
};
const decode = (s: string) => {
  if (
    s.length > Math.ceil(MAX_FILE_BYTES / 3) * 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(s)
  )
    throw new Error('حجم أو ترميز مصدر الجلسة غير صالح');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
};
const demoBytes = (file: SourceFile) =>
  new TextEncoder().encode(
    file.sheets[0].rows
      .map((row) => row.map((c) => '"' + c.replace(/"/g, '""') + '"').join(','))
      .join('\n'),
  ).buffer;
export async function saveSession(state: SessionState): Promise<ArrayBuffer> {
  state.files.forEach(assertNativeAccountingSource);
  if (state.events.length > 2000)
    throw new Error('سجل الجلسة كبير. صدّر ورقة العمل للاحتفاظ بالنتائج.');
  const verifiedMappings: Mapping[] = [];
  // Only one original parser is live at a time, including for large PDFs.
  const files: {
    name: string;
    sha256: string | undefined;
    data: string;
    pdfCuts?: number[];
    kind?: 'reviewed-visual-source';
  }[] = [];
  for (const [side, f] of state.files.entries()) {
    const original = f.original ?? demoBytes(f);
    const name = f.original ? f.name : f.name.replace(/\.[^.]+$/, '') + '.csv';
    const checked = await readAgain(f, original, name);
    assertVisualAccountingReading(checked,state.mappings[side],state.scope,side===0?'supplier':'ledger');
    verifiedMappings[side] = verifyDirectionEvidence(
      checked,
      state.mappings[side],
      state.scope.decimals,
    );
    files.push({
      ...(f.visual ? {kind: 'reviewed-visual-source' as const} : {}),
      name,
      sha256: checked.sha256,
      data: encode(original),
      ...(f.pdf ? { pdfCuts: f.pdf.cuts } : {}),
    });
  }
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      format: 'mizan-session',
      version: 1,
      engine: ENGINE_VERSION,
      files,
      mappings: verifiedMappings,
      scope: state.scope,
      decisions: state.decisions,
      rejected: state.rejected,
      events: state.events,
      review: state.review,
      ...(state.overlapArchive ? { overlapArchive: state.overlapArchive } : {}),
    }),
  ).buffer;
  if (bytes.byteLength > 30 * 1024 * 1024)
    throw new Error('حجم الجلسة يتجاوز 30 MB');
  // A session must be restorable and independently recomputable before it can be saved.
  await restoreSession(bytes);
  return bytes;
}
export async function restoreSession(bytes: ArrayBuffer) {
  if (bytes.byteLength > 30 * 1024 * 1024)
    throw new Error('حجم الجلسة يتجاوز 30 MB');
  const p = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (
    !p ||
    p.format !== 'mizan-session' ||
    p.version !== 1 ||
    p.engine !== ENGINE_VERSION
  )
    throw new Error('إصدار ملف الجلسة غير متوافق. استخدم ملفات المصدر الأصلية.');
  if (
    !Array.isArray(p.files) ||
    p.files.length !== 2 ||
    !Array.isArray(p.mappings) ||
    p.mappings.length !== 2 ||
    !Array.isArray(p.decisions) ||
    p.decisions.length > 20000 ||
    !Array.isArray(p.rejected) ||
    p.rejected.length > 20000 ||
    !p.rejected.every((x: unknown) => typeof x === 'string') ||
    !Array.isArray(p.events) ||
    p.events.length > 2000
  )
    throw new Error('بنية الجلسة غير صالحة');
  const restoredFiles: SourceFile[] = [];
  for (const f of p.files) {
    const visual = isReviewedVisualSource(f);
    if (visual) {
      if (f.kind !== 'reviewed-visual-source' || typeof f.name !== 'string' || !f.name.toLowerCase().endsWith(VISUAL_SOURCE_SUFFIX)) throw new Error(VISUAL_SOURCE_INVALID);
    } else assertNativeAccountingSource(f);
    if (
      typeof f.name !== 'string' ||
      f.name.length > 255 ||
      typeof f.data !== 'string' ||
      typeof f.sha256 !== 'string'
    )
      throw new Error('مصدر الجلسة غير صالح');
    // Only the supplier reconciliation saves these, and it shows such a sheet.
    const read = await readFile(
      f.name,
      decode(f.data),
      f.pdfCuts,
      false,
      undefined,
      4096,
      true,
    );
    if (visual && !read.visual) throw new Error(VISUAL_SOURCE_INVALID);
    if (read.sha256 !== f.sha256)
      throw new Error('بصمة مصدر الجلسة غير مطابقة');
    restoredFiles.push(read);
  }
  const files = restoredFiles as [SourceFile, SourceFile];
  if (
    !p.review ||
    typeof p.review.name !== 'string' ||
    p.review.name.length > 200 ||
    typeof p.review.notes !== 'string' ||
    p.review.notes.length > 3000 ||
    (p.review.carried !== undefined && !Number.isSafeInteger(p.review.carried))
  )
    throw new Error('مراجعة الجلسة غير صالحة');
  // The sources are re-read here, so they pass the same source boundary as a
  // comparison: formats, then directions, then normalisation. A stored format
  // choice is not a saved approval: the document decides whether a choice is
  // still needed, and the stored one must still match this source, this
  // reading and this precision. A stored direction claim is re-proved.
  const { result, mappings } = reconcileSupplierStatement({
    files,
    mappings: p.mappings,
    scope: p.scope,
    decisions: p.decisions,
    rejected: p.rejected,
  });
  const ids = new Set(
    [...result.supplier.transactions, ...result.ledger.transactions].map(
      (t) => t.id,
    ),
  );
  for (const e of p.events)
    if (
      !e ||
      ![
        'compare',
        'link',
        'unlink',
        'review',
        'accept-difference',
        'withdraw-difference',
        'leave-open',
        'withdraw-open',
        'object',
        'withdraw-objection',
      ].includes(e.action) ||
      typeof e.time !== 'string' ||
      !Number.isFinite(Date.parse(e.time)) ||
      typeof e.note !== 'string' ||
      e.note.length > 1000 ||
      !Array.isArray(e.ids) ||
      !e.ids.every((id: unknown) => typeof id === 'string' && ids.has(id))
    )
      throw new Error('حدث مراجعة غير صالح');
  let overlapArchive: SupplierOverlapArchive | undefined;
  if (p.overlapArchive !== undefined) {
    if (!p.overlapArchive || typeof p.overlapArchive.revision !== 'string' ||
      !p.overlapArchive.revision.trim() || p.overlapArchive.revision.length > 4000 ||
      !p.overlapArchive.session)
      throw new Error('Invalid archived supplier overlap review.');
    const archiveOwner = new InvoiceOverlapReviewLedger();
    const imported = await archiveOwner.reimportSession({ currentSourceFiles: files,
      mappings: p.mappings, scope: p.scope, revision: p.overlapArchive.revision },
    p.overlapArchive.session);
    overlapArchive = { revision: p.overlapArchive.revision, session: imported.archive };
  }
  return {
    files,
    mappings,
    scope: p.scope as Scope,
    decisions: p.decisions as Decision[],
    rejected: p.rejected as string[],
    events: p.events as AuditEvent[],
    review: {
      name: p.review.name,
      notes: p.review.notes,
      checked: false,
      ...(p.review.carried ? { carried: p.review.carried } : {}),
    },
    result,
    ...(overlapArchive ? { overlapArchive } : {}),
  };
}
