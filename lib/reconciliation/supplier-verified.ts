// Production entry point for compare, reconciliation, session replay and
// workpaper proof. Keep the calculation independently testable against its
// frozen oracles. No caller-controlled switch can omit the assertion gate.
import {
  reconcileSupplierStatement as calculate,
  type SupplierReconciliationInput,
  type SupplierReconciliationStage,
} from './supplier-reconciliation.ts';
import { verifySupplier } from './verification/supplier.ts';

export function reconcileSupplierStatement(
  input: SupplierReconciliationInput,
  observe?: (stage: SupplierReconciliationStage) => void,
) {
  const output = calculate(input, observe);
  verifySupplier(input, output.result);
  return output;
}
