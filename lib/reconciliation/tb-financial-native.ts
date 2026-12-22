import { assertBankNativeDisplay } from './bank-native-display.ts';
import { assertNativeFields } from './native-fields.ts';
import { FINANCIAL_HEADERS } from './tb-financial.ts';
import type { SourceFile } from './types.ts';
const fail = (): never => {
  throw Error('TB_FIN_NATIVE_DISPLAY');
};
// The established display guard supplies fonts/theme/visibility/geometry checks.
// This family adds role-specific literal types and formatting, never a guessed
// accounting interpretation of arbitrary Excel display formats.
export async function assertFinancialNative(
  file: SourceFile,
  source: number,
  decimals: number,
) {
  if (!/\.xlsx$/i.test(file.name)) return;
  if (decimals !== 2 || !(file.original instanceof ArrayBuffer)) fail();
  await assertBankNativeDisplay(file, 'TB_FIN_NATIVE_DISPLAY');
  if (file.sheets.length !== 1) fail();
  const head = file.sheets[0].rows[0] ?? [];
  if (
    head.length !== FINANCIAL_HEADERS[source].length ||
    !FINANCIAL_HEADERS[source].every((h) => head.includes(h))
  )
    fail();
  const money =
    source === 0 ? ['Debit', 'Credit'] : source === 3 ? ['Amount'] : [];
  const dates = [
    'Period start',
    'Period end',
    'As of',
    ...(source === 2 ? ['Valid from', 'Valid to'] : []),
  ];
  await assertNativeFields(file, { money, dates }, fail);
}
