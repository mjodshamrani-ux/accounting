import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "../lib/reconciliation/io.ts";
import {
  inferMapping,
  normalizeSource,
  parseDate,
  parseMoney,
} from "../lib/reconciliation/core.ts";
import { suggestFormats } from "../lib/reconciliation/format-inference.ts";

// Shapes that accounting programs print and that have one reading only.
void test("a minus after the amount is the same minus", () => {
  assert.equal(parseMoney("1,234.50-"), -123450);
  assert.equal(parseMoney("11.500,00-", "comma"), -1150000);
  assert.equal(parseMoney("٥٧٥٫٠٠-"), -57500);
  assert.equal(parseMoney("575.00 −"), -57500);
  for (const bad of [
    "-575.00-",
    "(575.00-)",
    "(575.00)-",
    "575.00--",
    "-",
    "575.00+",
    "+575.00-",
  ])
    assert.throws(() => parseMoney(bad), bad);
});

void test("a written month is read in every usual order", () => {
  for (const text of [
    "13-Aug-2026",
    "13 Aug 2026",
    "13/Aug/2026",
    "13-Aug-26",
    "13 AUG 26",
    "Aug 13, 2026",
    "August 13 2026",
    "13. August 2026",
    "13 أغسطس 2026",
    "١٣ أغسطس ٢٠٢٦",
    "13 آب 2026",
    "13 Aug, 2026",
  ])
    for (const format of ["ymd", "dmy", "mdy"] as const)
      assert.equal(parseDate(text, format), "2026-08-13", text);
  assert.equal(parseDate("1 كانون الثاني 2026", "dmy"), "2026-01-01");
  for (const bad of [
    "31 Feb 2026",
    "13 Aux 2026",
    "13 Aug",
    "Aug 2026",
    "13 Aug 226",
    "13-Aug-85",
    "01/01/26",
    "Total Aug 13 2026",
  ])
    assert.throws(() => parseDate(bad, "dmy"), bad);
});

void test("a time printed after the date does not change the day", () => {
  assert.equal(parseDate("2026-08-13 00:00:00", "ymd"), "2026-08-13");
  assert.equal(parseDate("2026-08-13T14:05:00", "ymd"), "2026-08-13");
  assert.equal(parseDate("13/08/2026 02:05 PM", "dmy"), "2026-08-13");
  for (const bad of [
    "2026-08-13T14:05:00Z",
    "2026-08-13 25:00",
    "2026-08-13 10",
    "14:05",
  ])
    assert.throws(() => parseDate(bad, "ymd"), bad);
});

const scope = {
  supplier: "Palm Trading",
  entity: "Noor",
  account: "2100",
  currency: "SAR",
  decimals: 2 as const,
  cutoff: "2026-08-31",
  dateWindow: 2,
  confirmed: true,
  coverageConfirmed: false,
};
async function read(amounts: string[]) {
  const csv =
    "Date,Invoice No,Amount\n" +
    amounts.map((a, i) => `2026-08-1${i},INV-${i},"${a}"`).join("\n") +
    "\n";
  const file = await readFile(
    "a.csv",
    new TextEncoder().encode(csv).buffer as ArrayBuffer,
  );
  const mapping = inferMapping(file);
  const formats = suggestFormats(file, mapping, 2);
  Object.assign(mapping, formats.patch);
  return { formats, result: normalizeSource(file, mapping, scope, "supplier") };
}
void test("the confirmed currency printed beside an amount is accepted", async () => {
  const { formats, result } = await read([
    "SAR11,500.00",
    "-SAR575.00",
    "SAR -575.00",
    "(SAR 575.00)",
    "575.00 SAR",
    "ر.س 575.00",
    "575.00 ر.س",
    "575.00- SAR",
  ]);
  assert.deepEqual(result.errors, []);
  assert.equal(formats.numberFormat.status, "proven");
  assert.deepEqual(
    result.transactions.map((t) => t.amount),
    [1150000, -57500, -57500, -57500, 57500, 57500, 57500, -57500],
  );
});
void test("another currency beside an amount refuses that amount", async () => {
  const { result } = await read([
    "SAR11,500.00",
    "USD575.00",
    "575.00 EUR",
    "575.00 ABC",
    "SAR 575.00 SAR",
  ]);
  assert.deepEqual(
    result.transactions.map((t) => t.amount),
    [1150000],
  );
  assert.deepEqual(
    result.errors.map((e) => e.row),
    [3, 4, 5, 6],
  );
});
