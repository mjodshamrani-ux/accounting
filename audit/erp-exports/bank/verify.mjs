import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const local = (name) => readFileSync(new URL(name, import.meta.url));
const sha = (bytes) => createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
const hashes = Object.fromEntries(
  local("SHA256SUMS")
    .toString()
    .trim()
    .split("\n")
    .map((line) => line.split("  ").reverse()),
);
const frozen = (name) => {
  const bytes = local(name);
  assert.equal(sha(bytes), hashes[name], name);
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
};
const expected = JSON.parse(frozen("expected.json"));
const bank = frozen("statement.csv");
const book = frozen("cashbook.csv");

// Independent, restricted decoder only for the two fixture dialects.
// These files have no embedded CR/LF or literal quotes inside a field.
function lines(csv) {
  assert.ok(csv.endsWith("\r\n"));
  return csv.slice(0, -2).split("\r\n");
}
function money(text) {
  if (!text) return 0;
  assert.match(text, /^\d+\.\d\d$/);
  return Number(text.replace(".", ""));
}
function amount(debit, credit) {
  const a = money(debit),
    b = money(credit);
  assert.notEqual(a > 0, b > 0);
  return [a ? "in" : "out", a || b];
}
function checkBook(csv) {
  assert.equal(csv[0], "\uFEFF");
  const [headers, ...rows] = lines(csv.slice(1)).map((line) => {
    assert.match(line, /^"[^"\r\n]*"(?:,"[^"\r\n]*"){8}$/u);
    return line.slice(1, -1).split('","');
  });
  assert.deepEqual(headers, [
    "Entry No.",
    "Bank Account No.",
    "Posting Date",
    "Document No.",
    "Description",
    "Currency Code",
    "Debit Amount",
    "Credit Amount",
    "External Document No.",
  ]);
  assert.deepEqual(
    rows.map((r) => r[3]),
    ["P-1", "R-1", "R-1", "P-2", "R-2", "P-3", "P-3", "P-4"],
  );
  assert.deepEqual(
    rows.map(([id, account, date, , desc, currency, dr, cr, ref], i) => {
      assert.equal(account, "DEMO");
      assert.equal(currency, "SAR");
      return [id, i + 2, date, desc, ref, ...amount(dr, cr)];
    }),
    expected.cashbook,
  );
}
function checkStatement(csv) {
  const [headers, opening, ...rows] = lines(csv);
  assert.equal(headers, "Date,Value Date,Description,Reference,Withdrawal,Deposit,Balance");
  assert.equal(opening, ",,Opening balance,,,,1000.00");
  let running = 100000;
  assert.deepEqual(
    rows.map((row, i) => {
      const cells = row.split(",");
      assert.equal(cells.length, 7);
      const [date, valueDate, desc, ref, out, incoming, balance] = cells;
      assert.equal(valueDate, date);
      running += money(incoming) - money(out);
      assert.equal(money(balance), running);
      return ["S" + (i + 1), i + 3, date, desc, ref, ...amount(incoming, out), running];
    }),
    expected.statement,
  );
  assert.equal(running, expected.scope.confirmedClosing);
}
const change = (s, a, b) => {
  assert.ok(s.includes(a) && a !== b);
  return s.replace(a, b);
};
checkBook(book);
checkStatement(bank);
for (const [a, b] of [
  ["401", "400"],
  ["دفعة", "دفعات"],
  ['"0.00","32.25"', '"32.25","0.00"'],
  ["SAR", "USD"],
  [lines(book)[8] + "\r\n", ""],
]) {
  assert.throws(() => checkBook(change(book, a, b)), assert.AssertionError);
}
assert.throws(() => checkStatement(change(bank, "1300.50", "1300.49")), assert.AssertionError);

const product = new URL("../../../lib/reconciliation/", import.meta.url);
const load = (name) => import(new URL(name + ".ts", product));
const { readFile } = await load("io");
const {
  chooseCashbookColumns,
  namedCashbookMap,
  serializeCashbookMap,
  parseCashbookMap,
  mapColumns,
} = await load("bank-cashbook-map");
const { replayBankStatement, saveBankStatement, restoreBankStatement } = await load(
  "bank-statement-lifecycle",
);
function file(name, text) {
  const original = new TextEncoder().encode(text).buffer;
  return { name, original, sha256: sha(original) };
}
const source = file("cashbook.csv", book);
const parsed = await readFile(source.name, source.original);
const choice = chooseCashbookColumns(parsed, {
  header: 1,
  columns: { voucher: 1, date: 3, description: 5, reference: 9, receipts: 7, payments: 8 },
});
assert.ok(choice.columns);
const savedMap = serializeCashbookMap(namedCashbookMap("BC synthetic DEMO", choice.columns));
assert.equal(savedMap, local("synthetic-map.json").toString());
const columns = mapColumns(parseCashbookMap(local("synthetic-map.json")));
assert.deepEqual(columns, choice.columns);
const state = (csv = book) => ({
  version: "bank-statement-lifecycle-1",
  files: [file("statement.csv", bank), { ...file("cashbook.csv", csv), columns }],
  scope: structuredClone(expected.scope),
  decisions: [],
});
const noMap = state();
delete noMap.files[1].columns;
await assert.rejects(replayBankStatement(noMap), /BANK_CASHBOOK_HEADER: row 1/);
const input = state();
const before = structuredClone(input);
const { result } = await replayBankStatement(input);
assert.equal(result.status, "needs-review");
assert.deepEqual(result.scope, expected.scope);
assert.deepEqual(
  result.sources.map((s) => s.sha256),
  [hashes["statement.csv"], hashes["cashbook.csv"]],
);
assert.deepEqual(result.sources[1].columns, columns);
assert.deepEqual(result.sources[1].unread, [
  { column: 2, label: "Bank Account No." },
  { column: 4, label: "Document No." },
  { column: 6, label: "Currency Code" },
]);
const { match } = result;
assert.equal(match.held, undefined);
assert.equal(match.statement.completeness, "confirmed-closing");
assert.deepEqual(
  match.cashbook.map((e) => [
    e.id,
    e.row,
    e.date,
    e.description,
    e.reference,
    e.direction,
    e.amount,
  ]),
  expected.cashbook,
);
assert.deepEqual(
  match.movements.map((m) => {
    assert.equal(m.valueDate, m.date);
    assert.equal(m.items.length, 1);
    return [m.id, m.items[0], m.date, m.description, m.reference, m.direction, m.amount, m.balance];
  }),
  expected.statement,
);
for (const [key, value] of Object.entries(expected.outcome))
  assert.deepEqual(match[key], value, key);
assert.deepEqual(result.outstanding, [
  { side: "statement", id: "S7", origin: "unmatched" },
  { side: "cashbook", id: "408", origin: "unmatched" },
]);
const restored = await restoreBankStatement(await saveBankStatement(input));
assert.deepEqual(restored.result, result);
assert.deepEqual(restored.state.files, input.files);
assert.deepEqual(input, before);

const refusals = [
  ["Debit Amount", "Debit Amount (LCY)", "MAP", 1],
  ['"402"', '"401"', "VOUCHER", 3],
  ["2026-09-02", "02/09/2026", "DATE", 2],
  ['"0.00","32.25"', '"1.00","32.25"', "AMOUNT", 2],
  ["32.25", "32.250", "AMOUNT", 2],
];
for (const [a, b, code, row] of refusals) {
  await assert.rejects(
    replayBankStatement(state(change(book, a, b))),
    new RegExp("BANK_CASHBOOK_" + code + ": row " + row + ":"),
  );
}
for (const confirmedClosing of [null, 132199]) {
  const trial = state();
  trial.scope.confirmedClosing = confirmedClosing;
  const { result: held } = await replayBankStatement(trial);
  assert.equal(held.status, "held");
  assert.equal(held.match.held.statement, 7);
  assert.equal(held.match.held.cashbook, 8);
  for (const key of Object.keys(expected.outcome)) assert.deepEqual(held.match[key], []);
}
const changed = state(change(book, "32.25", "32.26"));
changed.files[1].sha256 = source.sha256;
await assert.rejects(replayBankStatement(changed), /SOURCE_HASH/);
const conflict = await replayBankStatement(state(change(book, '"0.00","32.25"', '"32.25","0.00"')));
assert.deepEqual(
  conflict.result.match.review.find((g) => g.reference === "X02"),
  {
    statement: ["S3"],
    cashbook: ["401"],
    reason: "direction-conflict",
    reference: "X02",
  },
);
assert.ok(!conflict.result.match.auto.some((a) => a.reference === "X02"));
// Out-of-scope diagnostic, intentionally separate from the positive checks.
// Record behavior rather than require any unsafe outcome on future versions.
const probes = [];
for (const [column, from, to] of [
  ["Currency Code", "SAR", "USD"],
  ["Bank Account No.", "DEMO", "OTHER"],
]) {
  const csv = change(book, from, to);
  assert.throws(() => checkBook(csv), assert.AssertionError);
  const observation = { column, row: 2, from, to, preflight: "refused" };
  try {
    const { result: trial } = await replayBankStatement(state(csv));
    observation.autoForChangedEntry = trial.match.auto.filter((a) => a.cashbook === "401");
  } catch (error) {
    observation.error = String(error);
  }
  probes.push(observation);
}
console.log(
  JSON.stringify(
    {
      id: expected.id,
      node: process.version,
      candidate: "Dynamics 365 Business Central custom projection, synthetic CSV only",
      hashes,
      status: result.status,
      columns,
      unread: result.sources[1].unread,
      cashbookRows: match.cashbook.length,
      statementMovements: match.movements.length,
      auto: match.auto,
      review: match.review,
      outstanding: result.outstanding,
      sessionReplay: "identical",
      scopeProbesOutsideFixture: probes,
      controls: {
        independentMutations: 6,
        withoutMap: "HEADER",
        mappedRefusals: refusals.map((x) => x[2] + "@" + x[3]),
        heldClosings: 2,
        staleHash: "refused",
        reversedPayment: "direction-conflict",
      },
    },
    null,
    2,
  ),
);
