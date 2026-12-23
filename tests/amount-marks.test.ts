import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "../lib/reconciliation/io.ts";
import { inferMapping, normalizeSource } from "../lib/reconciliation/core.ts";
import { suggestFormats } from "../lib/reconciliation/format-inference.ts";
import { inferStatementDirection } from "../lib/reconciliation/statement-direction.ts";
import { usesDebitCredit } from "../lib/reconciliation/amount-marks.ts";
import type { Mapping, Scope } from "../lib/reconciliation/types.ts";

// An amount whose debit or credit side stands beside it (a D/C column) or
// after it ("575.00 Cr") has no sign of its own. Reading it as positive turned
// a credit note into an invoice, and could approve it against one.
const scope: Scope = {
  supplier: "Palm Trading",
  entity: "Noor",
  account: "2100",
  currency: "SAR",
  decimals: 2,
  cutoff: "2026-08-31",
  dateWindow: 2,
  confirmed: true,
  coverageConfirmed: false,
};
async function read(csv: string, patch: Partial<Mapping> = {}) {
  const file = await readFile(
    "a.csv",
    new TextEncoder().encode(csv).buffer as ArrayBuffer,
  );
  const mapping = { ...inferMapping(file), ...patch };
  Object.assign(mapping, suggestFormats(file, mapping, 2).patch);
  const result = normalizeSource(file, mapping, scope, "supplier");
  return {
    file,
    mapping,
    result,
    amounts: result.transactions.map((t) => t.amount),
  };
}
const rows = (header: string, a: string, b: string, amountB = "575.00") =>
  `Date,Document No,Description,Amount,${header}\n2026-08-13,INV-1,Pipes,11500.00,${a}\n2026-08-24,CN-1,Return,${amountB},${b}\n`;

void test("a D/C column gives the amount its side", async () => {
  for (const [header, debit, credit] of [
    ["D/C", "D", "C"],
    ["Dr/Cr", "Dr", "Cr"],
    ["DR / CR", "DR.", "CR."],
    ["Debit/Credit", "Debit", "Credit"],
    ["Debit/Credit Indicator", "S", "H"],
    ["مدين/دائن", "مدين", "دائن"],
    ["مدين / دائن", "م", "د"],
    ["Transaction Side", "Debit", "Credit"],
  ]) {
    const { result, amounts, file, mapping } = await read(
      rows(header, debit, credit),
    );
    assert.deepEqual(result.errors, [], header);
    assert.deepEqual(amounts, [1150000, -57500], header);
    assert.equal(usesDebitCredit(file, mapping), true, header);
  }
});

void test("the reading direction still applies to a marked amount", async () => {
  assert.deepEqual(
    (await read(rows("D/C", "C", "D"), { multiplier: -1 })).amounts,
    [1150000, -57500],
  );
});

void test("a side after the amount is read, and its number format is still proven", async () => {
  for (const [a, b] of [
    ['"11,500.00 Dr"', "575.00 Cr"],
    ['"11,500.00DR."', "575.00CR."],
    ['"11,500.00 مدين"', "575.00 دائن"],
  ]) {
    const { result, amounts } = await read(
      `Date,Document No,Amount\n2026-08-13,INV-1,${a}\n2026-08-24,CN-1,${b}\n`,
    );
    assert.deepEqual(result.errors, []);
    assert.deepEqual(amounts, [1150000, -57500]);
  }
});

void test("a missing, unknown or contradictory side is refused, never guessed", async () => {
  for (const csv of [
    rows("D/C", "D", ""),
    rows("D/C", "D", "X"),
    rows("D/C", "D", "D", "-575.00"),
    "Date,Document No,Amount\n2026-08-13,INV-1,11500.00 Dr\n2026-08-24,CN-1,575.00\n",
    "Date,Document No,Amount\n2026-08-13,INV-1,11500.00 Dr\n2026-08-24,CN-1,-575.00 Cr\n",
    "Date,Document No,Amount,D/C\n2026-08-13,INV-1,11500.00 Dr,D\n2026-08-24,CN-1,575.00 Cr,D\n",
  ]) {
    const { result, amounts } = await read(csv);
    assert.deepEqual(
      result.errors.map((e) => e.row),
      [3],
      csv,
    );
    assert.deepEqual(amounts, [1150000], csv);
  }
});

void test("two side columns, or bare letters under another name, stop the source", async () => {
  for (const csv of [
    "Date,Document No,Amount,D/C,Dr/Cr\n2026-08-13,INV-1,11500.00,D,D\n2026-08-24,CN-1,575.00,C,C\n",
    rows("Class", "D", "C"),
    "Date,Document No,Amount,Balance,Dr/Cr\n2026-08-13,INV-1,11500.00,11500.00,Dr\n2026-08-24,CN-1,575.00,10925.00,Dr\n",
  ]) {
    const { result } = await read(csv);
    assert.ok(
      result.errors.some((e) => e.row === 0),
      csv,
    );
  }
});

void test("amounts that already carry a sign agreeing with the column are left alone", async () => {
  for (const [a, b] of [
    ["D", "C"],
    ["C", "D"],
  ]) {
    const { result, amounts, file, mapping } = await read(
      rows("D/C", a, b, "-575.00"),
    );
    assert.deepEqual(result.errors, []);
    assert.deepEqual(amounts, [1150000, -57500]);
    assert.equal(usesDebitCredit(file, mapping), false);
  }
});

void test("ordinary columns are not mistaken for a side", async () => {
  for (const [header, a, b] of [
    ["Class", "D", "D"],
    ["Site", "Riyadh", "Jeddah"],
    ["Class", "D", "E"],
    ["Balance", "11500.00", "12075.00"],
  ]) {
    const { result, amounts, file, mapping } = await read(rows(header, a, b));
    assert.deepEqual(result.errors, [], header);
    assert.deepEqual(amounts, [1150000, 57500], header);
    assert.equal(usesDebitCredit(file, mapping), false, header);
  }
});

void test("a running balance proves the direction of marked amounts", async () => {
  const csv = (one: string, two: string) =>
    `Date,Document No,Description,Amount,D/C,Running Balance\n,,Opening balance,,,1000.00\n2026-08-13,INV-1,Pipes,11500.00,${one},12500.00\n2026-08-24,CN-1,Return,575.00,${two},11925.00\n`;
  for (const [one, two, multiplier] of [
    ["D", "C", 1],
    ["C", "D", -1],
  ] as const) {
    const { file, mapping } = await read(csv(one, two));
    assert.equal(
      inferStatementDirection(file, mapping, 2)?.multiplier,
      multiplier,
    );
  }
  const { file, mapping } = await read(csv("D", "D"));
  assert.equal(inferStatementDirection(file, mapping, 2), undefined);
});

void test("a line without a side does not hide the column that states it", async () => {
  const csv = (header: string, a: string, b: string) =>
    `Date,Document No,Amount,${header}\n2026-08-02,B-0,1000.00,\n2026-08-13,INV-1,11500.00,${a}\n2026-08-24,CN-1,575.00,${b}\n`;
  const words = await read(csv("Transaction Side", "Debit", "Credit"));
  assert.deepEqual(words.amounts, [1150000, -57500]);
  assert.deepEqual(
    words.result.errors.map((e) => e.row),
    [2],
  );
  const bare = await read(csv("Class", "D", "C"));
  assert.ok(bare.result.errors.some((e) => e.row === 0));
});

void test("an opening line takes the side it states, in the reading direction", async () => {
  const csv = (side: string) =>
    `Date,Document No,Description,Amount,D/C\n,,Opening balance,1000.00,${side}\n2026-08-13,INV-1,Pipes,11500.00,D\n2026-08-24,CN-1,Return,575.00,C\n`;
  assert.equal((await read(csv("D"))).result.opening, 100000);
  assert.equal((await read(csv("C"))).result.opening, -100000);
  assert.equal(
    (await read(csv("C"), { multiplier: -1 })).result.opening,
    100000,
  );
  assert.equal((await read(csv(""))).result.opening, null);
});
