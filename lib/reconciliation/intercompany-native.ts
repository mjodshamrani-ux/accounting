import { assertBankNativeDisplay } from './bank-native-display.ts';
import { assertNativeFields } from './native-fields.ts';
import { IC_HEADERS } from './intercompany.ts';
import type { SourceFile } from './types.ts';
const fail = (): never => {
  throw Error('IC_NATIVE_DISPLAY');
};
// The established display guard supplies fonts/theme/visibility/geometry checks.
// This family adds role-specific literal types and formatting, never a guessed
// accounting interpretation of arbitrary Excel display formats.
export async function assertIntercompanyNative(
  file: SourceFile,
  source?: number,
  decimals = 2,
) {
  if (!/\.xlsx$/i.test(file.name)) return;
  if (decimals !== 2 || !(file.original instanceof ArrayBuffer)) fail();
  await assertBankNativeDisplay(file);
  if (file.sheets.length !== 1) fail();
  const head = file.sheets[0].rows[0] ?? [];
  source ??= IC_HEADERS.findIndex(
    (h) => head.length === h.length && h.every((v) => head.includes(v)),
  );
  if (source < 0 || source > 3) fail();
  if (
    head.length !== IC_HEADERS[source].length ||
    !IC_HEADERS[source].every((h) => head.includes(h))
  )
    fail();
  const money =
    source < 2
      ? ['Debit', 'Credit']
      : source === 3
        ? ['Expected counterparty amount']
        : [];
  const dates = [
    'Period start',
    'Period end',
    'As of',
    'Posting date',
    'Left posting date',
    'Right posting date',
    'Counterparty posting date',
    'Valid from',
    'Valid to',
  ];
  await assertNativeFields(file, { money, dates }, fail);
}
