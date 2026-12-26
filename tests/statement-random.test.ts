import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource } from '../lib/reconciliation/core.ts';
import { selectImportMapping } from '../lib/reconciliation/import-selection.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-verified.ts';
import { suggestFormats } from '../lib/reconciliation/format-inference.ts';
import { randomStatement, type Statement } from './helpers/random-statement.ts';
import { reading, scope } from './helpers/statement-file.ts';

/** Doubts that speak of the whole reading, not of single rows. */
const general =
  /لا يتحرك بمقدار المبالغ المقروءة|عمود آخر «|يفصلان بين|يتحرك أيضًا بالعمود|هل هي محسوبة في مبالغها/;

/** What becomes of a statement that nobody has looked at: read right, asked
 * about, read with a doubt that names the fault, or wrong without a word. */
function outcome({
  file,
  lines,
  opening,
}: Statement): 'right' | 'asks' | 'told' | 'wrong' {
  const { mapping } = selectImportMapping(file, 'supplier');
  const own = { ...mapping, ...suggestFormats(file, mapping, 2).patch };
  let found: ReturnType<typeof normalizeSource>;
  try {
    found = normalizeSource(file, own, scope, 'supplier');
  } catch {
    return 'asks';
  }
  const { transactions, errors, warnings } = found;
  if (errors.some(({ row }) => row === 0) || !transactions.length)
    return 'asks';
  const truth = new Map(lines.map(({ row, amount }) => [row, amount]));
  const asked = new Set(errors.map(({ row }) => row));
  const read = new Map(transactions.map(({ row, amount }) => [row, amount]));
  const named = (row: number) =>
    warnings.some((text) =>
      new RegExp(`(?:الصفوف|الصف) (?:\\d+, )*${row}(?!\\d)`).test(text),
    );
  // Which side is counted as positive is asked elsewhere: either will do.
  const faults = [1, -1].map((way) => [
    ...[...read].flatMap(([row, amount]) =>
      amount === way * Math.round((truth.get(row) ?? 0) * 100) ? [] : [row],
    ),
    ...[...truth.keys()].filter((row) => !read.has(row) && !asked.has(row)),
  ]);
  const right = [1, -1].filter((_, i) => !faults[i].length);
  // Nor is the balance brought forward ever another one than the printed.
  if (right.length && found.opening !== null)
    if (
      !right.some(
        (way) => found.opening === way * Math.round((opening ?? 0) * 100),
      )
    )
      return 'wrong';
  if (right.length) return errors.length ? 'asks' : 'right';
  return faults.some((rows) => rows.every(named)) ||
    warnings.some((text) => general.test(text))
    ? 'told'
    : 'wrong';
}

/** The independent check, which must reach the same reading by itself. */
function checked({ file, text }: Statement) {
  const mapping = reading(file);
  try {
    reconcileSupplierStatement({
      files: [file, file],
      mappings: [mapping, mapping],
      scope,
    });
  } catch (error) {
    assert.doesNotMatch((error as Error).message, /^QCI3/, text);
  }
}

for (const [part, from] of [1, 20_001, 40_001].entries())
  void test(`no statement put together at random is read wrong without a word, part ${part + 1}`, () => {
    const counts = { right: 0, asks: 0, told: 0, wrong: 0 };
    for (let seed = from; seed < from + 1500; seed++) {
      const statement = randomStatement(seed);
      const found = outcome(statement);
      counts[found]++;
      if (seed % 3 === 0) checked(statement);
      assert.notEqual(found, 'wrong', `seed ${seed}\n${statement.text}`);
    }
    // A question is safe but costs the accountant time.
    assert.ok(counts.right > 1500 * 0.45, JSON.stringify(counts));
    assert.ok(counts.told < 1500 * 0.05, JSON.stringify(counts));
  });
