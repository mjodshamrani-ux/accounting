import type { QciWorkspace } from '../qci/index.ts';

// The parts that read, prove and print a result load on their own. One first
// asked for after the connection dropped would stop work that needs none, and
// Chromium keeps that failure for the life of the page. So a type that opens
// fetches its proofs in idle time, and the first use of a type fetches all
// the rest. ExcelJS and JSZip wait for that use: opening a type asks for
// neither (UX-9(d)), and the proofs of CSV sources need neither.
type Parts = Partial<Record<QciWorkspace, () => Promise<unknown>[]>>;
const onOpening: Parts = {
  supplier: () => [
    import('./verification/binding.ts'),
    import('./session.ts'),
    import('./supplier-sheet.ts'),
  ],
  clearing: () => [
    import('./verification/binding.ts'),
    import('./clearing-io.ts'),
    import('./clearing-groups-io.ts'),
    import('./clearing-sheet.ts'),
  ],
  allocation: () => [
    import('./verification/binding.ts'),
    import('./allocation-io.ts'),
    import('./allocation-advice-io.ts'),
    import('./allocation-sheet.ts'),
  ],
  'tb-financial': () => [
    import('./verification/binding.ts'),
    import('./tb-financial-io.ts'),
    import('./tb-financial-hierarchy-io.ts'),
    import('./financial-sheet.ts'),
  ],
  intercompany: () => [
    import('./verification/binding.ts'),
    import('./intercompany-io.ts'),
    import('./intercompany-batch-io.ts'),
    import('./intercompany-sheet.ts'),
  ],
  payroll: () => [
    import('./verification/binding.ts'),
    import('./payroll-io.ts'),
    import('./payroll-sheet.ts'),
  ],
};
const onUse: Parts = {
  'gl-tb': () => [
    import('./verification/binding.ts'),
    import('./verification/sections.ts'),
    import('./gl-tb-io.ts'),
    import('./gl-tb-sheet.ts'),
  ],
  ar: () => [
    import('./ar-worker-binding.ts'),
    import('./ar-io.ts'),
    import('./ar-sheet.ts'),
  ],
  bank: () => [
    import('./bank-io.ts'),
    import('./bank-adjustment-io.ts'),
    import('./bank-statement-lifecycle.ts'),
    import('./inventory-register-worker-binding.ts'),
    import('./bank-movements-sheet.ts'),
  ],
  gateway: () => [
    import('./payment-gateway-worker-binding.ts'),
    import('./payment-gateway-io.ts'),
    import('./payment-gateway-source.ts'),
    import('./payment-gateway-batches-io.ts'),
    import('./payment-gateway-sheet.ts'),
  ],
  stock: () => [
    import('./inventory-register-worker-binding.ts'),
    import('./inventory-register-io.ts'),
    import('./inventory-sheet.ts'),
    import('./inventory-pdf-preview.ts'),
    import('./inventory-pdf-assistant.ts'),
    import('../i18n/inventory-pdf-workbook.ts'),
  ],
  assets: () => [
    import('./fixed-assets-io.ts'),
    import('./fixed-assets-sections-io.ts'),
    import('./fixed-assets-sheet.ts'),
  ],
};

const opened = new Set<QciWorkspace>();
const fetched = new Set<unknown>();
let used = false;

// Never delays or fails its caller: the step that needs a part asks for it
// again, and says so if it is missing.
function fetchInIdleTime(load?: () => Promise<unknown>[]) {
  if (!load || fetched.has(load) || typeof window === 'undefined') return;
  // Asking now would only make the failure permanent; the next use asks again.
  if (!navigator.onLine) return;
  fetched.add(load);
  const run = () => void Promise.allSettled(load());
  if ('requestIdleCallback' in window)
    window.requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

const libraries = () => [import('exceljs'), import('jszip')];

/** A type opened: its tools are on the page, nothing has been read yet. */
export function workspaceOpened(workspace: QciWorkspace) {
  opened.add(workspace);
  fetchInIdleTime(onOpening[workspace]);
  if (used) fetchInIdleTime(onUse[workspace]);
}

/** Something is being read or compared. */
export function workspaceUsed() {
  used = true;
  fetchInIdleTime(libraries);
  for (const workspace of opened) fetchInIdleTime(onUse[workspace]);
}
