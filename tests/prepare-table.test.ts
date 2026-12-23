import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from '../lib/reconciliation/io.ts';
import {
  AR_PREPARED_HEADERS,
  CLEARING_PREPARED_HEADERS,
} from '../lib/reconciliation/prepare-templates.ts';
import { prepareTableCopy } from '../lib/i18n/prepare-table.ts';
import {
  prepareFields,
  prepareOptions,
  prepareTable,
  preparedCsv,
  suggestPreparation,
  type PrepareChoice,
} from '../lib/reconciliation/prepare-table.ts';
import { BANK_HEADERS, BANK_WD_HEADERS } from '../lib/reconciliation/bank.ts';
import { CASHBOOK_HEADERS } from '../lib/reconciliation/bank-statement-match.ts';
import { STATEMENT_VOCABULARY } from '../lib/reconciliation/bank-statement-native.ts';
import { FINANCIAL_HEADERS } from '../lib/reconciliation/tb-financial.ts';

const read = (text: string) =>
  readFile('report.csv', new TextEncoder().encode(text).buffer as ArrayBuffer);
async function prepared(
  headers: readonly string[],
  text: string,
  change: Partial<PrepareChoice> = {},
) {
  const file = await read(text);
  const choice = suggestPreparation(file, headers);
  return prepareTable(file, headers, {
    ...choice,
    ...change,
    columns: { ...choice.columns, ...change.columns },
  });
}
const codes = (table: { problems: { code: string; row: number }[] }) =>
  table.problems.map((p) => `${p.code}@${p.row}`);
const ledger = 'Entry No.,Date,Details,Ref,Debit,Credit\n';
const cashbook = (rows: string, change: Partial<PrepareChoice> = {}) =>
  prepared(CASHBOOK_HEADERS, ledger + rows, change);

void test('a program report becomes the template, with every left-out row listed', async () => {
  const table = await cashbook(
    [
      'JV-1,03/08/2026,Supplier,PAY-1,,"12,500.00"',
      ',,,,,',
      'Entry No.,Date,Details,Ref,Debit,Credit',
      'RV-2,15/08/2026,Customer,DEP-2,"2,340.75",',
      'Total,,,,"2,340.75","12,500.00"',
    ].join('\n'),
  );
  assert.deepEqual(table.problems, []);
  assert.deepEqual(table.rows, [
    [...CASHBOOK_HEADERS],
    ['2026-08-03', 'JV-1', 'Supplier', 'PAY-1', '', '12500.00'],
    ['2026-08-15', 'RV-2', 'Customer', 'DEP-2', '2340.75', ''],
  ]);
  assert.deepEqual(table.sourceRows, [1, 2, 5]);
  assert.deepEqual(
    table.skipped.map((s) => `${s.reason}@${s.row}`),
    ['blank@3', 'header@4', 'total@6'],
  );
});

void test('a total that does not equal the rows above it is not left out', async () => {
  const table = await cashbook(
    'JV-1,15/08/2026,Supplier,PAY-1,,100.00\nTotal,,,,0.00,101.00',
  );
  assert.ok(codes(table).some((c) => c.endsWith('@3')));
  assert.deepEqual(table.skipped, []);
});

void test('a movement whose text begins with Total is kept', async () => {
  const table = await cashbook(
    'JV-1,15/08/2026,Total Energies,PAY-1,,100.00\nJV-2,16/08/2026,Total Energies,PAY-2,,100.00',
  );
  assert.deepEqual(table.problems, []);
  assert.equal(table.rows.length, 3);
});

void test('dates and numbers readable in two ways are asked, never chosen', async () => {
  const table = await cashbook('JV-1,03/08/2026,Supplier,PAY-1,,"1,250"');
  assert.deepEqual(codes(table), ['DATE_FORMAT@0', 'NUMBER_FORMAT@0']);
  const answered = await cashbook('JV-1,03/08/2026,Supplier,PAY-1,,"1,250"', {
    dateFormat: 'mdy',
    numberFormat: 'dot',
  });
  assert.deepEqual(answered.rows[1].slice(0, 1), ['2026-03-08']);
  assert.equal(answered.rows[1][5], '1250.00');
});

void test('an unreadable amount, two filled sides and an empty row each stop it', async () => {
  const table = await cashbook(
    [
      'JV-1,15/08/2026,A,R1,,12x',
      'JV-2,15/08/2026,B,R2,5.00,5.00',
      'JV-3,15/08/2026,C,R3,,',
      'JV-4,31/02/2026,D,R4,,5.00',
    ].join('\n'),
  );
  assert.deepEqual(codes(table), [
    'AMOUNT@2',
    'BOTH_SIDES@3',
    'EMPTY@4',
    'DATE@5',
  ]);
});

void test('a row is left out by hand only when its number is given', async () => {
  const rows = 'JV-1,15/08/2026,A,R1,,5.00\nPrinted by admin,,,,,';
  assert.notDeepEqual((await cashbook(rows)).problems, []);
  const table = await cashbook(rows, { excluded: [3] });
  assert.deepEqual(table.problems, []);
  assert.deepEqual(
    table.skipped.map((s) => [s.reason, s.row]),
    [['manual', 3]],
  );
});

void test('a missing column needs an answer; an empty answer is one', async () => {
  const text = 'Date,Details,Debit,Credit\n15/08/2026,A,,5.00';
  assert.deepEqual(codes(await prepared(CASHBOOK_HEADERS, text)), [
    'CONSTANT@0',
    'CONSTANT@0',
  ]);
  const table = await prepared(CASHBOOK_HEADERS, text, {
    constants: { Voucher: '', Reference: '' },
  });
  assert.deepEqual(table.rows[1], ['2026-08-15', '', 'A', '', '', '5.00']);
});

const clearing = (columns: string, rows: string, change = {}) =>
  prepared(
    CLEARING_PREPARED_HEADERS,
    `Posting ID,Clearing reference,Posting date,Account,Currency,${columns},Description\n${rows}`,
    change,
  );

void test('one signed column, SAP trailing minus and parentheses fill two sides', async () => {
  const table = await clearing(
    'Amount',
    [
      'P1,C1,2026-08-03,1190,SAR,"12,500.00",a',
      'P2,C1,2026-08-03,1190,SAR,"12,500.00-",b',
      'P3,C2,2026-08-03,1190,SAR,(700.00),c',
    ].join('\n'),
  );
  assert.deepEqual(
    table.rows.slice(1).map((r) => r.slice(5, 7)),
    [
      ['12500.00', '0.00'],
      ['0.00', '12500.00'],
      ['0.00', '700.00'],
    ],
  );
});

void test('a D/C column decides the side, and a row without one stops', async () => {
  const table = await clearing(
    'D/C,Amount',
    'P1,C1,2026-08-03,1190,SAR,D,5.00,a\nP2,C1,2026-08-03,1190,SAR,C,5.00,b\nP3,C1,2026-08-03,1190,SAR,,5.00,c',
  );
  assert.deepEqual(codes(table), ['NO_SIDE@4', 'NO_SIDE@4']);
  assert.deepEqual(
    table.rows.slice(1).map((r) => r.slice(5, 7)),
    [
      ['5.00', '0.00'],
      ['0.00', '5.00'],
    ],
  );
});

void test('the row currency sets the decimals and a foreign one is refused', async () => {
  const table = await clearing(
    'Debit,Credit',
    'P1,C1,2026-08-03,1190,KWD,5.125,,a\nP2,C1,2026-08-03,1190,JPY,500,,b\nP3,C1,2026-08-03,1190,SAR,USD 5.00,,c',
  );
  assert.deepEqual(codes(table), ['CURRENCY@4']);
  assert.deepEqual(
    table.rows.slice(1).map((r) => r.slice(5, 7)),
    [
      ['5.125', '0.000'],
      ['500', '0'],
    ],
  );
});

void test('the bank direction comes from its own word or from the sign', async () => {
  const constants = Object.fromEntries(
    BANK_HEADERS.map((h) => [h, ''] as const),
  );
  const change = {
    constants: {
      ...constants,
      Currency: 'SAR',
      'Period start': '2026-08-01',
      'Period end': '2026-08-31',
    },
  };
  const signed = await prepared(
    BANK_HEADERS,
    'Record ID,Movement date,Value date,Amount\nB1,2026-08-03,2026-08-03,-5.00\nB2,2026-08-03,2026-08-03,7.00',
    { ...change, bySign: true },
  );
  const at = (name: string) => BANK_HEADERS.indexOf(name as never);
  assert.deepEqual(signed.problems, []);
  assert.deepEqual(
    signed.rows.slice(1).map((r) => [r[at('Cash direction')], r[at('Amount')]]),
    [
      ['outflow', '5.00'],
      ['inflow', '7.00'],
    ],
  );
  const word =
    'Record ID,Movement date,Value date,DR/CR,Amount\nB1,2026-08-03,2026-08-03,DR,5.00';
  assert.ok(
    codes(await prepared(BANK_HEADERS, word, change)).includes('VALUE@2'),
  );
  const mapped = await prepared(BANK_HEADERS, word, {
    ...change,
    values: { 'Cash direction': { DR: 'outflow' } },
  });
  assert.deepEqual(
    [mapped.rows[1][at('Cash direction')], mapped.rows[1][at('Amount')]],
    ['outflow', '5.00'],
  );
});

void test('rows of another scope or period are left out and still count in the total', async () => {
  const row = (id: string, date: string, customer: string, amount: string) =>
    `${id},invoice,${id},${date},${amount},E,L,${customer},1200,SAR,,x`;
  const text = [
    AR_PREPARED_HEADERS.join(','),
    row('1', '2026-07-20', 'C1', '10.00'),
    row('2', '2026-08-20', 'C1', '20.00'),
    row('3', '2026-08-20', 'C2', '30.00'),
    'Total,,,,60.00,,,,,,,',
  ].join('\n');
  const table = await prepared(AR_PREPARED_HEADERS, text, {
    only: { Customer: 'C1' },
    period: { field: 'Posting date', from: '2026-08-01', to: '2026-08-31' },
  });
  assert.deepEqual(table.problems, []);
  assert.deepEqual(table.sourceRows, [1, 3]);
  assert.deepEqual(
    table.skipped.map((s) => `${s.reason}@${s.row}`),
    ['period@2', 'scope@4', 'total@5'],
  );
});

void test('a bank statement keeps its balance lines under the template names', async () => {
  const table = await prepared(
    STATEMENT_VOCABULARY.en.headers,
    'التاريخ,تاريخ القيمة,البيان,المرجع,سحب,إيداع,الرصيد\n,,الرصيد الافتتاحي,,,,"1,000.00"\n15/08/2026,15/08/2026,a,R,0.00,5.00,"1,005.00"\n,,الرصيد الختامي,,,,"1,005.00"',
  );
  assert.deepEqual(table.problems, []);
  assert.deepEqual(table.rows.slice(1), [
    ['', '', 'Opening balance', '', '', '', '1000.00'],
    ['2026-08-15', '2026-08-15', 'a', 'R', '', '5.00', '1005.00'],
    ['', '', 'Closing balance', '', '', '', '1005.00'],
  ]);
});

void test('gross totals are netted and zero accounts left out only on request', async () => {
  const headers = FINANCIAL_HEADERS[0];
  const values: Record<string, string> = {
    'Period start': '2026-01-01',
    'Period end': '2026-12-31',
    'As of': '2026-12-31',
    Currency: 'SAR',
    'Currency basis': 'functional',
    'Posting status': 'posted',
  };
  const line = (id: string, debit: string, credit: string) =>
    headers
      .map(
        (h) =>
          ({ 'Account ID': id, Debit: debit, Credit: credit })[h as 'Debit'] ??
          values[h] ??
          prepareOptions(headers, h)?.[0] ??
          'x',
      )
      .join(',');
  const text = [
    headers.join(','),
    line('1', '9.00', '4.00'),
    line('2', '0.00', '0.00'),
  ].join('\n');
  const sides = (rows: string[][]) =>
    rows
      .slice(1)
      .map((r) => [r[headers.indexOf('Debit')], r[headers.indexOf('Credit')]]);
  assert.deepEqual(sides((await prepared(headers, text)).rows), [
    ['9.00', '4.00'],
    ['0.00', '0.00'],
  ]);
  const table = await prepared(headers, text, { net: true, dropZero: true });
  assert.deepEqual(sides(table.rows), [['5.00', '0.00']]);
  assert.deepEqual(
    table.skipped.map((s) => s.reason),
    ['zero'],
  );
});

void test('the prepared file is read back to the same cells', async () => {
  const table = await cashbook(
    'JV-1,15/08/2026,"Quote "" and, comma",0020413,,5.00',
  );
  const back = await read(preparedCsv(table));
  assert.deepEqual(back.sheets[0].rows, table.rows);
  assert.equal(back.sheets[0].rows[1][3], '0020413');
});

void test('preparing a file already on the template changes nothing in it', async () => {
  const constants = BANK_WD_HEADERS.map((h) =>
    /date|start|end/i.test(h)
      ? '2026-08-15'
      : h === 'Currency'
        ? 'SAR'
        : h === 'Withdrawal'
          ? ''
          : h === 'Deposit'
            ? '5.00'
            : (prepareOptions(BANK_WD_HEADERS, h)?.[0] ?? 'x'),
  );
  const text = `${BANK_WD_HEADERS.join(',')}\r\n${constants.join(',')}\r\n`;
  assert.equal(preparedCsv(await prepared(BANK_WD_HEADERS, text)), text);
});

void test('a word the template does not accept is asked about, never kept or turned', async () => {
  const headers = CLEARING_PREPARED_HEADERS;
  assert.equal(prepareOptions(headers, 'Account'), undefined);
  assert.deepEqual(prepareOptions(['Phase', 'Direction'], 'Direction'), [
    'inflow',
    'outflow',
  ]);
  const text = [
    BANK_HEADERS.join(','),
    BANK_HEADERS.map((h) =>
      h === 'Status'
        ? 'draft'
        : h === 'Currency'
          ? 'SAR'
          : h === 'Amount'
            ? '5.00'
            : /date|start|end/i.test(h)
              ? '2026-08-15'
              : (prepareOptions(BANK_HEADERS, h)?.[0] ?? 'x'),
    ).join(','),
  ].join('\n');
  const table = await prepared(BANK_HEADERS, text);
  assert.deepEqual(
    table.problems.map(({ code, field, value }) => [code, field, value]),
    [['VALUE', 'Status', 'draft']],
  );
});

void test('every template field and accepted word reads in Arabic, and none is spare', async () => {
  const lists = await Promise.all(
    [
      'bank',
      'bank-balance',
      'bank-adjustment',
      'bank-statement-match',
      'payment-gateway',
      'payment-gateway-batches',
      'gl-tb',
      'tb-financial',
      'tb-financial-hierarchy',
      'intercompany',
      'intercompany-batch',
      'allocation',
      'fixed-assets',
      'payroll',
      'inventory-register',
      'inventory-movement-bridge',
      'prepare-templates',
    ].map((name) => import(`../lib/reconciliation/${name}.ts`)),
  );
  const templates: string[][] = [[...STATEMENT_VOCABULARY.en.headers]];
  const collect = (value: unknown) => {
    if (Array.isArray(value) && value.every((v) => typeof v === 'string'))
      templates.push(value as string[]);
    else if (value && typeof value === 'object')
      Object.values(value).forEach(collect);
  };
  for (const exported of lists)
    for (const [name, value] of Object.entries(exported as object))
      if (
        /_HEADERS$|^IMB_(?:GL_)?COLUMNS$/.test(name) &&
        !/SCOPE|VALUE/.test(name)
      )
        collect(value);
  assert.ok(templates.length > 40, `${templates.length} templates`);
  const fields = new Set<string>(),
    words = new Set<string>();
  for (const headers of templates)
    for (const { name } of prepareFields(headers)) {
      fields.add(name);
      for (const o of prepareOptions(headers, name) ?? [])
        if (!/^\d$/.test(o)) words.add(o);
    }
  const { ar } = prepareTableCopy;
  const missing = (want: Set<string>, have: object) =>
    [...want].filter((w) => !Object.hasOwn(have, w));
  const spare = (want: Set<string>, have: object) =>
    Object.keys(have).filter((w) => !want.has(w));
  assert.deepEqual(missing(fields, ar.fields), []);
  assert.deepEqual(spare(fields, ar.fields), []);
  assert.deepEqual(missing(words, ar.options), []);
  assert.deepEqual(spare(words, ar.options), []);
});
