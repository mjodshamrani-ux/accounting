import {
  bucketBytes,
  bucketRows,
  classifyFormatFromFilename,
  type QciFormat,
  type QciOperation,
  type QciPhase,
  type QciRowBucket,
  type QciSizeBucket,
  type QciSubfamily,
  type QciWorkspace,
} from './schema.ts';

export type QciActionMeta = Readonly<{
  workspace: QciWorkspace;
  operation: QciOperation;
  phase: QciPhase;
  subfamily: QciSubfamily;
  isControlOnly?: boolean;
}>;

const ACTION_MAP: Readonly<Record<string, QciActionMeta>> = {
  ready: {
    workspace: 'app',
    operation: 'startup',
    phase: 'startup',
    subfamily: 'default',
    isControlOnly: true,
  },
  // Supplier
  read: { workspace: 'supplier', operation: 'read', phase: 'read', subfamily: 'default' },
  normalize: { workspace: 'supplier', operation: 'prepare', phase: 'prepare', subfamily: 'default' },
  compare: { workspace: 'supplier', operation: 'compare', phase: 'compare', subfamily: 'default' },
  reconcile: { workspace: 'supplier', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'save-session': { workspace: 'supplier', operation: 'save', phase: 'save', subfamily: 'default' },
  'restore-session': { workspace: 'supplier', operation: 'restore', phase: 'restore', subfamily: 'default' },
  export: { workspace: 'supplier', operation: 'export', phase: 'export', subfamily: 'default' },
  // Clearing
  'clearing-reconcile': { workspace: 'clearing', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'clearing-save': { workspace: 'clearing', operation: 'save', phase: 'save', subfamily: 'default' },
  'clearing-restore': { workspace: 'clearing', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'clearing-export': { workspace: 'clearing', operation: 'export', phase: 'export', subfamily: 'default' },
  'clearing-groups-reconcile': { workspace: 'clearing', operation: 'compare', phase: 'compare', subfamily: 'clearing-groups' },
  // Customer AR
  'ar-reconcile': { workspace: 'ar', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'ar-save': { workspace: 'ar', operation: 'save', phase: 'save', subfamily: 'default' },
  'ar-restore': { workspace: 'ar', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'ar-export': { workspace: 'ar', operation: 'export', phase: 'export', subfamily: 'default' },
  // GL / TB
  'gl-tb-reconcile': { workspace: 'gl-tb', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'gl-tb-save': { workspace: 'gl-tb', operation: 'save', phase: 'save', subfamily: 'default' },
  'gl-tb-restore': { workspace: 'gl-tb', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'gl-tb-export': { workspace: 'gl-tb', operation: 'export', phase: 'export', subfamily: 'default' },
  'gl-tb-sections-reconcile': { workspace: 'gl-tb', operation: 'compare', phase: 'compare', subfamily: 'gl-tb-sections' },
  // Allocation
  'allocation-reconcile': { workspace: 'allocation', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'allocation-save': { workspace: 'allocation', operation: 'save', phase: 'save', subfamily: 'default' },
  'allocation-restore': { workspace: 'allocation', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'allocation-export': { workspace: 'allocation', operation: 'export', phase: 'export', subfamily: 'default' },
  'allocation-advice-review': { workspace: 'allocation', operation: 'compare', phase: 'compare', subfamily: 'allocation-advice' },
  // Bank
  'bank-reconcile': { workspace: 'bank', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'bank-save': { workspace: 'bank', operation: 'save', phase: 'save', subfamily: 'default' },
  'bank-restore': { workspace: 'bank', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'bank-export': { workspace: 'bank', operation: 'export', phase: 'export', subfamily: 'default' },
  'bank-statement-reconcile': { workspace: 'bank', operation: 'compare', phase: 'compare', subfamily: 'bank-statement-pdf' },
  'bank-statement-save': { workspace: 'bank', operation: 'save', phase: 'save', subfamily: 'bank-statement-pdf' },
  'bank-statement-restore': { workspace: 'bank', operation: 'restore', phase: 'restore', subfamily: 'bank-statement-pdf' },
  'bank-statement-export': { workspace: 'bank', operation: 'export', phase: 'export', subfamily: 'bank-statement-pdf' },
  'bank-adjustment-reconcile': { workspace: 'bank', operation: 'compare', phase: 'compare', subfamily: 'bank-adjustment' },
  'bank-adjustment-save': { workspace: 'bank', operation: 'save', phase: 'save', subfamily: 'bank-adjustment' },
  'bank-adjustment-restore': { workspace: 'bank', operation: 'restore', phase: 'restore', subfamily: 'bank-adjustment' },
  'bank-adjustment-export': { workspace: 'bank', operation: 'export', phase: 'export', subfamily: 'bank-adjustment' },
  // TB / Financial Position
  'tb-financial-reconcile': { workspace: 'tb-financial', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'tb-financial-save': { workspace: 'tb-financial', operation: 'save', phase: 'save', subfamily: 'default' },
  'tb-financial-restore': { workspace: 'tb-financial', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'tb-financial-export': { workspace: 'tb-financial', operation: 'export', phase: 'export', subfamily: 'default' },
  'tb-financial-hierarchy-reconcile': { workspace: 'tb-financial', operation: 'compare', phase: 'compare', subfamily: 'tb-financial-hierarchy' },
  // Intercompany
  'intercompany-read': { workspace: 'intercompany', operation: 'read', phase: 'read', subfamily: 'default' },
  'intercompany-reconcile': { workspace: 'intercompany', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'intercompany-save': { workspace: 'intercompany', operation: 'save', phase: 'save', subfamily: 'default' },
  'intercompany-restore': { workspace: 'intercompany', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'intercompany-export': { workspace: 'intercompany', operation: 'export', phase: 'export', subfamily: 'default' },
  'intercompany-batch-reconcile': { workspace: 'intercompany', operation: 'compare', phase: 'compare', subfamily: 'intercompany-batch' },
  // Payment Gateway
  'gateway-read': { workspace: 'gateway', operation: 'read', phase: 'read', subfamily: 'default' },
  'gateway-reconcile': { workspace: 'gateway', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'gateway-save': { workspace: 'gateway', operation: 'save', phase: 'save', subfamily: 'default' },
  'gateway-restore': { workspace: 'gateway', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'gateway-export': { workspace: 'gateway', operation: 'export', phase: 'export', subfamily: 'default' },
  'payment-gateway-batches-reconcile': { workspace: 'gateway', operation: 'compare', phase: 'compare', subfamily: 'gateway-batches' },
  // Inventory / Stock
  'stock-read': { workspace: 'stock', operation: 'read', phase: 'read', subfamily: 'default' },
  'stock-reconcile': { workspace: 'stock', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'stock-save': { workspace: 'stock', operation: 'save', phase: 'save', subfamily: 'default' },
  'stock-restore': { workspace: 'stock', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'stock-export': { workspace: 'stock', operation: 'export', phase: 'export', subfamily: 'default' },
  'stock-links-export': { workspace: 'stock', operation: 'export', phase: 'export', subfamily: 'stock-links' },
  'stock-pdf-read': { workspace: 'stock', operation: 'read', phase: 'read', subfamily: 'stock-pdf' },
  'stock-pdf-reconcile': { workspace: 'stock', operation: 'compare', phase: 'compare', subfamily: 'stock-pdf' },
  'stock-pdf-save': { workspace: 'stock', operation: 'save', phase: 'save', subfamily: 'stock-pdf' },
  'stock-pdf-restore': { workspace: 'stock', operation: 'restore', phase: 'restore', subfamily: 'stock-pdf' },
  'stock-pdf-export': { workspace: 'stock', operation: 'export', phase: 'export', subfamily: 'stock-pdf' },
  'stock-pdf-ask': { workspace: 'stock', operation: 'assistant', phase: 'assistant', subfamily: 'stock-pdf' },
  'inventory-movement-bridge-reconcile': { workspace: 'stock', operation: 'compare', phase: 'compare', subfamily: 'stock-movement-bridge' },
  // Fixed Assets
  'asset-read': { workspace: 'assets', operation: 'read', phase: 'read', subfamily: 'default' },
  'asset-reconcile': { workspace: 'assets', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'asset-save': { workspace: 'assets', operation: 'save', phase: 'save', subfamily: 'default' },
  'asset-restore': { workspace: 'assets', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'asset-export': { workspace: 'assets', operation: 'export', phase: 'export', subfamily: 'default' },
  'fixed-assets-sections-review': { workspace: 'assets', operation: 'compare', phase: 'compare', subfamily: 'assets-sections' },
  // Payroll
  'payroll-read': { workspace: 'payroll', operation: 'read', phase: 'read', subfamily: 'default' },
  'payroll-reconcile': { workspace: 'payroll', operation: 'compare', phase: 'compare', subfamily: 'default' },
  'payroll-save': { workspace: 'payroll', operation: 'save', phase: 'save', subfamily: 'default' },
  'payroll-restore': { workspace: 'payroll', operation: 'restore', phase: 'restore', subfamily: 'default' },
  'payroll-export': { workspace: 'payroll', operation: 'export', phase: 'export', subfamily: 'default' },
  'payroll-long-register-reconcile': { workspace: 'payroll', operation: 'compare', phase: 'compare', subfamily: 'payroll-long' },
};

const UNKNOWN_ACTION: QciActionMeta = {
  workspace: 'app',
  operation: 'unknown',
  phase: 'unknown',
  subfamily: 'unknown',
};

export function mapWorkerActionToQci(action: string): QciActionMeta {
  return Object.hasOwn(ACTION_MAP, action) ? ACTION_MAP[action] : UNKNOWN_ACTION;
}

export type QciPayloadBuckets = Readonly<{
  format: QciFormat;
  size_bucket: QciSizeBucket;
  row_bucket: QciRowBucket;
}>;

function isObj(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Extracts ONLY quantized size/row buckets and a closed extension-based format
 * token from a worker payload. Never retains names, bytes, rows, or references.
 */
export function extractSafePayloadBuckets(payload: unknown): QciPayloadBuckets {
  let format: QciFormat = 'unknown';
  let totalBytes = 0;
  let hasBytes = false;
  let totalRows = 0;
  let hasRows = false;

  const inspectFileLike = (entry: unknown) => {
    if (!isObj(entry)) return;
    if (format === 'unknown' && typeof entry.name === 'string') {
      format = classifyFormatFromFilename(entry.name);
    }
    if (entry.buffer instanceof ArrayBuffer) {
      totalBytes += entry.buffer.byteLength;
      hasBytes = true;
    } else if (entry.original instanceof ArrayBuffer) {
      totalBytes += entry.original.byteLength;
      hasBytes = true;
    } else if (typeof entry.bytes === 'number' && Number.isFinite(entry.bytes)) {
      totalBytes += entry.bytes;
      hasBytes = true;
    }
    if (Array.isArray(entry.sheets)) {
      for (const sheet of entry.sheets) {
        if (isObj(sheet) && Array.isArray(sheet.rows)) {
          totalRows += sheet.rows.length;
          hasRows = true;
        }
      }
    }
  };

  try {
    if (isObj(payload)) {
      inspectFileLike(payload);
      if (isObj(payload.file)) inspectFileLike(payload.file);
      if (isObj(payload.state)) inspectFileLike(payload.state);
      const fileArrays = [
        payload.files,
        isObj(payload.state) ? payload.state.files : undefined,
        payload.sources,
        isObj(payload.state) ? payload.state.sources : undefined,
      ];
      for (const list of fileArrays) {
        if (Array.isArray(list)) {
          for (const item of list) inspectFileLike(item);
        }
      }
    }
  } catch {
    return { format: 'unknown', size_bucket: 'unknown', row_bucket: 'unknown' };
  }

  return {
    format,
    size_bucket: hasBytes ? bucketBytes(totalBytes) : 'unknown',
    row_bucket: hasRows ? bucketRows(totalRows) : 'unknown',
  };
}
