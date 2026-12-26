import { replayStockPdfOriginals } from './inventory-register.ts';
import { saveStockPdf, restoreStockPdf } from './inventory-pdf-lifecycle.ts';
import { exportStockPdfWorkpaper, exportStockWorkpaper } from './inventory-sheet.ts';
import { readStockPdf } from './inventory-pdf-preview.ts';
import { askStockPdf } from './inventory-pdf-assistant.ts';
import { snapshotStockPdfRequest } from './inventory-pdf-request.ts';
import {readPayrollFile,replayPayroll,savePayroll,restorePayroll} from './payroll-io.ts';
import {readAssetFile,replayAsset,saveAsset,restoreAsset} from './fixed-assets-io.ts';
import { exportAssetWorkpaper } from './fixed-assets-sheet.ts';
import { exportPayrollWorkpaper } from './payroll-sheet.ts';
import { readStockFile, replayStock, saveStock, restoreStock, exportStockLinks } from './inventory-register-io.ts';
import { replayGateway, saveGateway, restoreGateway } from './payment-gateway-io.ts';
import { readGatewayFile } from './payment-gateway-source.ts';
import { replayIntercompany, saveIntercompany, restoreIntercompany } from './intercompany-io.ts';
import { exportIntercompanyWorkpaper } from './intercompany-sheet.ts';
import { exportGatewayWorkpaper } from './payment-gateway-sheet.ts';
import { readIntercompanyFile } from './intercompany-source.ts';
import { replayIntercompanyBatches } from './intercompany-batch-io.ts';
import { replayGlTbSections } from './gl-tb-sections-io.ts';
import { replayFinancialHierarchy } from './tb-financial-hierarchy-io.ts';
import { replayLongRegister } from './payroll-long-register-io.ts';
import { replayMovementBridge } from './inventory-movement-bridge-io.ts';
import { replayClearingGroups } from './clearing-groups-io.ts';
import { replayFinancialPosition, saveFinancialPosition, restoreFinancialPosition } from './tb-financial-io.ts';
import { exportFinancialWorkpaper } from './financial-sheet.ts';
import {
  replayBankAdjustments,
  saveBankAdjustments,
  restoreBankAdjustments,
  exportBankAdjustments,
} from './bank-adjustment-io.ts';
import { replayBank, saveBank, restoreBank } from './bank-io.ts';
import { exportBankWorkpaper } from './bank-movements-sheet.ts';
import {
  replayAnyStatement,
  saveAnyStatement,
  restoreAnyStatement,
  exportAnyStatement,
} from './bank-statement-lifecycle.ts';
import { snapshotBankStatementRequest } from './bank-statement-request.ts';
import {
  replayAllocation,
  saveAllocation,
  restoreAllocation,
} from './allocation-io.ts';
import { exportAllocationWorkpaper } from './allocation-sheet.ts';
import { replayAllocationAdvice } from './allocation-advice-io.ts';
import { replayVerifiedGatewayBatches } from './payment-gateway-batches-io.ts';
import { replayAssetSections } from './fixed-assets-sections-io.ts';
import { replayGlTb, saveGlTb, restoreGlTb } from './gl-tb-io.ts';
import { exportGlTbWorkpaper } from './gl-tb-sheet.ts';
import { replayAr, saveAr, restoreAr } from './ar-io.ts';
import { exportArWorkpaper } from './ar-sheet.ts';
import { snapshotArRequest } from './ar-worker-binding.ts';
import { assertInputFormats } from './input-readiness.ts';
import { saveSession, restoreSession } from './session.ts';
import { readFile, replayNativeHeaderSource } from './io.ts';
import { exportSupplierWorkpaper } from './supplier-sheet.ts';
import { sheetLanguage } from './reconciliation-sheet.ts';
import { normalizeSource } from './core.ts';
import { reconcileSupplierStatement } from './supplier-verified.ts';
import { ENGINE_VERSION } from './types.ts';
import { WORKER_CHANNEL, isRequest } from './protocol.ts';
import { ImportDiagnosticError } from './import-diagnostics.ts';
import { isInputReadinessRejection } from './input-readiness.ts';
import { replayReviewedVisualSource } from './visual-accounting-source.ts';
import {
  replayClearing,
  saveClearing,
  restoreClearing,
} from './clearing-io.ts';
import { exportClearingWorkpaper } from './clearing-sheet.ts';
import { reconcileClearing, type ClearingInput } from './clearing.ts';
import { verifyClearing } from './verification/clearing.ts';
import type { SourceFile } from './types.ts';

// The Worker alone owns the original read. postMessage gives the page a
// separate copy. Never retain a file for reuse or accept a page's sheets.
// An intervening action, collection or any discrepancy forces normal replay.
let latestRequest: symbol;
let lastWorkbook: WeakRef<SourceFile> | undefined;
function clearingAfterRead(input: ClearingInput, file?: SourceFile) {
  const sent = input?.file;
  if (
    !file?.original || !sent || sent.kind !== undefined ||
    sent.name !== file.name || sent.sha256 !== file.sha256 ||
    !(sent.original instanceof ArrayBuffer) ||
    sent.original.byteLength !== file.original.byteLength
  ) return replayClearing(input);
  const bytes = new Uint8Array(sent.original);
  if (new Uint8Array(file.original).some((b, i) => b !== bytes[i]))
    return replayClearing(input);
  const { scope, reading, events } = input;
  const state = { file, reading, scope, events };
  return { state, result: verifyClearing(state, reconcileClearing(state)) };
}

self.onmessage = async (event: MessageEvent) => {
  const input: unknown = event.data;
  if (!isRequest(input)) return;
  const request = (latestRequest = Symbol());
  const { id, action } = event.data;
  const prior = lastWorkbook;
  lastWorkbook = undefined;
  let { payload } = event.data;
  const reply = { channel: WORKER_CHANNEL, id, action };
  // Durations only: no source content, persistence, or network telemetry.
  const timings: Record<string, number> = {};
  let started = performance.now();
  const measured = (stage: string) => {
    const now = performance.now();
    timings[stage] = now - started;
    started = now;
  };
  try {
    if (action.startsWith('ar-')) payload = snapshotArRequest(action, payload);
    if (action.startsWith('stock-pdf-')) payload = snapshotStockPdfRequest(action, payload);
    if (action.startsWith('bank-statement-'))
      payload = snapshotBankStatementRequest(action, payload);
    let value: unknown;
    if (action === 'ready') value = { ready: true, engine: ENGINE_VERSION };
    else if (action === 'bank-adjustment-reconcile')
      value = await replayBankAdjustments(payload);
    else if (action === 'bank-adjustment-save')
      value = await saveBankAdjustments(payload);
    else if (action === 'bank-adjustment-restore')
      value = await restoreBankAdjustments(payload.buffer);
    else if (action === 'bank-adjustment-export')
      value = await exportBankAdjustments(payload.state, payload.result);
    else if (action === 'bank-reconcile') value = await replayBank(payload);
    else if (action === 'bank-save') value = await saveBank(payload);
    else if (action === 'bank-restore')
      value = await restoreBank(payload.buffer);
    else if (action === 'bank-export')
      value = await exportBankWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'bank-statement-reconcile')
      value = await replayAnyStatement(payload);
    else if (action === 'bank-statement-save')
      value = await saveAnyStatement(payload);
    else if (action === 'bank-statement-restore')
      value = await restoreAnyStatement(payload.buffer);
    else if (action === 'bank-statement-export')
      value = await exportAnyStatement(payload.state, payload.result);
    else if (action === 'allocation-reconcile')
      value = await replayAllocation(payload);
    else if (action === 'allocation-save')
      value = await saveAllocation(payload);
    else if (action === 'allocation-restore')
      value = await restoreAllocation(payload.buffer);
    else if (action === 'allocation-export')
      value = await exportAllocationWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'allocation-advice-review')
      value = await replayAllocationAdvice(payload);
    else if (action === 'payment-gateway-batches-reconcile')
      value = await replayVerifiedGatewayBatches(payload);
    else if (action === 'fixed-assets-sections-review')
      value = await replayAssetSections(payload);
    else if (action === 'gateway-read') value = await readGatewayFile(payload.name,payload.buffer);
    else if (action === 'payroll-read') value = await readPayrollFile(payload.name,payload.buffer);
    else if (action === 'payroll-reconcile') value = await replayPayroll(payload);
    else if (action === 'payroll-save') value = await savePayroll(payload);
    else if (action === 'payroll-restore') value = await restorePayroll(payload.buffer);
    else if (action === 'payroll-export') value = await exportPayrollWorkpaper(payload.state, payload.result, payload.lang);
    else if (action === 'asset-read') value = await readAssetFile(payload.name,payload.buffer);
    else if (action === 'asset-reconcile') value = await replayAsset(payload);
    else if (action === 'asset-save') value = await saveAsset(payload);
    else if (action === 'asset-restore') value = await restoreAsset(payload.buffer);
    else if (action === 'asset-export') value = await exportAssetWorkpaper(payload.state, payload.result, payload.lang);
    else if (action === 'stock-pdf-reconcile') value = await replayStockPdfOriginals(payload);
    else if (action === 'stock-pdf-save') value = await saveStockPdf(payload);
    else if (action === 'stock-pdf-restore') value = await restoreStockPdf(payload.buffer);
    else if (action === 'stock-pdf-export') value = await exportStockPdfWorkpaper(payload);
    else if (action === 'stock-pdf-read') value = await readStockPdf(payload);
    else if (action === 'stock-pdf-ask') value = await askStockPdf(payload);
    else if (action === 'stock-read') value = await readStockFile(payload.name,payload.buffer);
    else if (action === 'stock-reconcile') value = await replayStock(payload);
    else if (action === 'stock-save') value = await saveStock(payload);
    else if (action === 'stock-restore') value = await restoreStock(payload.buffer);
    else if (action === 'stock-export') value = await exportStockWorkpaper(payload.state, payload.result, payload.lang);
    else if (action === 'stock-links-export') value = await exportStockLinks(payload.state,payload.result);
    else if (action === 'gateway-reconcile') value = await replayGateway(payload);
    else if (action === 'gateway-save') value = await saveGateway(payload);
    else if (action === 'gateway-restore') value = await restoreGateway(payload.buffer);
    else if (action === 'gateway-export') value = await exportGatewayWorkpaper(payload.state, payload.result, payload.lang);
    else if (action === 'intercompany-read') value = await readIntercompanyFile(payload.name, payload.buffer);
    else if (action === 'intercompany-reconcile') value = await replayIntercompany(payload);
    else if (action === 'intercompany-save') value = await saveIntercompany(payload);
    else if (action === 'intercompany-restore') value = await restoreIntercompany(payload.buffer);
    else if (action === 'intercompany-export') value = await exportIntercompanyWorkpaper(payload.state, payload.result, payload.lang);
    else if (action === 'intercompany-batch-reconcile') value = await replayIntercompanyBatches(payload);
    else if (action === 'gl-tb-sections-reconcile') value = await replayGlTbSections(payload);
    else if (action === 'tb-financial-hierarchy-reconcile') value = await replayFinancialHierarchy(payload);
    else if (action === 'payroll-long-register-reconcile') value = await replayLongRegister(payload);
    else if (action === 'inventory-movement-bridge-reconcile') value = await replayMovementBridge(payload);
    else if (action === 'clearing-groups-reconcile') value = await replayClearingGroups(payload);
    else if (action === 'tb-financial-reconcile') value = await replayFinancialPosition(payload);
    else if (action === 'tb-financial-save') value = await saveFinancialPosition(payload);
    else if (action === 'tb-financial-restore') value = await restoreFinancialPosition(payload.buffer);
    else if (action === 'tb-financial-export')
      value = await exportFinancialWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'gl-tb-reconcile') value = await replayGlTb(payload);
    else if (action === 'gl-tb-save') value = await saveGlTb(payload);
    else if (action === 'gl-tb-restore')
      value = await restoreGlTb(payload.buffer);
    else if (action === 'gl-tb-export')
      value = await exportGlTbWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'ar-reconcile') value = await replayAr(payload);
    else if (action === 'ar-save') value = await saveAr(payload);
    else if (action === 'ar-restore') value = await restoreAr(payload.buffer);
    else if (action === 'ar-export')
      value = await exportArWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'clearing-reconcile')
      value = await clearingAfterRead(payload, prior?.deref());
    else if (action === 'clearing-save') value = await saveClearing(payload);
    else if (action === 'clearing-restore')
      value = await restoreClearing(payload.buffer);
    else if (action === 'clearing-export')
      value = await exportClearingWorkpaper(
        payload.state,
        payload.result,
        payload.lang,
      );
    else if (action === 'save-session') {
      payload.files = [
        await replayReviewedVisualSource(payload.files[0]),
        await replayReviewedVisualSource(payload.files[1]),
      ];
      value = await saveSession(payload);
    } else if (action === 'restore-session')
      value = await restoreSession(payload.buffer);
    else if (action === 'read') {
      const source = await readFile(
        payload.name,
        payload.buffer,
        payload.pdfCuts,
        payload.autoPdfColumns === true,
        (progress) =>
          self.postMessage({ ...reply, kind: 'progress', progress }),
        undefined,
        payload.setLargeSheetsAside === true,
      );
      if (
        request === latestRequest &&
        !source.sheets.some((sheet) => sheet.unread) &&
        typeof WeakRef === 'function' &&
        /\.xlsx$/i.test(source.name) &&
        source.name.length <= 255
      )
        lastWorkbook = new WeakRef(source);
      value = source;
    } else if (action === 'reconcile') {
      payload.files = [
        await replayNativeHeaderSource(payload.files[0]),
        await replayNativeHeaderSource(payload.files[1]),
      ];
      // The shared source boundary checks formats and directions first.
      const { a, b, result } = reconcileSupplierStatement(payload, measured);
      value = { a, b, result };
    } else if (action === 'compare') {
      payload.files = [
        await replayNativeHeaderSource(payload.files[0]),
        await replayNativeHeaderSource(payload.files[1]),
      ];
      value = reconcileSupplierStatement(payload).result;
    } else if (action === 'normalize')
      value = normalizeSource(
        await replayNativeHeaderSource(payload.file),
        payload.mapping,
        payload.scope,
        payload.side,
      );
    else if (action === 'export') {
      // The language first: a request without one is refused before any work.
      const lang = sheetLanguage(payload.lang);
      payload.files = [
        await replayReviewedVisualSource(payload.files[0]),
        await replayReviewedVisualSource(payload.files[1]),
      ];
      assertInputFormats(
        payload.files,
        [payload.result.supplier.mapping, payload.result.ledger.mapping],
        payload.result.scope,
      );
      value = await exportSupplierWorkpaper(
        payload.result,
        payload.files,
        payload.review,
        lang,
        (stage, milliseconds) => {
          timings[stage] = milliseconds;
        },
      );
    } else throw new Error('عملية غير معروفة');
    if (value instanceof ArrayBuffer)
      self.postMessage(
        { ...reply, ok: true, value, timings },
        { transfer: [value] },
      );
    else self.postMessage({ ...reply, ok: true, value, timings });
  } catch (error) {
    self.postMessage({
      ...reply,
      ok: false,
      error:
        error instanceof Error && error.message.trim()
          ? error.message
          : 'تعذر إكمال العملية محليًا',
      ...(error instanceof ImportDiagnosticError
        ? { diagnosis: error.diagnosis }
        : {}),
      // The refusal reason crosses the boundary, so a caller can tell a guarded
      // stop from a crash without parsing a message.
      ...(isInputReadinessRejection(error)
        ? { readiness: error.readiness }
        : {}),
    });
  }
};
