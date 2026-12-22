import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { readFile, parseCSV } from '../lib/reconciliation/io.ts';
import {
  compare,
  normalizeSource,
  inferMapping,
} from '../lib/reconciliation/core.ts';
import { defaultMapping } from '../lib/reconciliation/types.ts';
import { reconcileClearing } from '../lib/reconciliation/clearing.ts';
import { inferScopeSuggestions } from '../lib/reconciliation/scope-inference.ts';

const scope = {
  supplier: '',
  entity: '',
  account: '',
  currency: 'SAR',
  decimals: 2,
  dateWindow: 2,
  cutoff: '2026-08-31',
  coverageConfirmed: false,
  confirmed: true,
};
const csv = (text: string) =>
  readFile('case.csv', new TextEncoder().encode(text).buffer);
const src = async (
  label: string,
  value: string,
  side: 'supplier' | 'ledger',
) => {
  const file = await csv(
    `Date,Document No,Amount,${label}\n2026-08-15,INV-007391,${side === 'supplier' ? '117' : '117.00'},${value}`,
  );
  return normalizeSource(file, inferMapping(file), scope, side);
};
for (const [a, b, x, y] of [
  ['Currency', 'Currency Code', 'SAR', 'USD'],
  ['Currency', 'Currency/العملة', 'SAR', 'USD'],
  ['Currency', 'رمز العملة', 'SAR', 'USD'],
  ['Currency', 'ISO Currency Code', 'SAR', 'USD'],
  ['Currency', 'عملة المستند', 'SAR', 'USD'],
  ['Supplier', 'Partner', 'Alpha', 'Beta'],
  ['اسم المورد', 'اسم المورّد', 'النخيل', 'الصحراء'],
  ['Supplier Name', 'Vendor Legal Name', 'Alpha', 'Beta'],
  ['Company Code', 'Company Code', 'A1', 'B2'],
  ['Supplier ID', 'Supplier ID', 'A1', 'B2'],
  ['Vendor Account', 'Vendor Account', '015', '15'],
  ['LEDGER_ID', 'Ledger ID', '01', '02'],
]) {
  void test('conflicting scope cannot approve ' + b, async () => {
    const s = await src(a, x, 'supplier');
    const compatible = await src(b, x, 'ledger');
    assert.equal(compare(s, compatible, scope).matches.length, 1);
    const incompatible = await src(b, y, 'ledger');
    let matches;
    try {
      matches = compare(s, incompatible, scope).matches.length;
    } catch (e) {
      assert.match(
        String(e),
        /تعارض هوية نطاق الملفين|لا توجد حركات كافية|عملة إحدى الحركات/,
      );
      return;
    }
    assert.equal(matches, 0);
  });
}
void test('a second currency label blocks the proposal too', async () => {
  const files = await Promise.all(
    ['Currency', 'Currency Code'].map((k, i) =>
      csv(
        'Date,Document No,Amount,' +
          k +
          '\n2026-08-15,INV-001,117,' +
          (i ? 'USD' : 'SAR'),
      ),
    ),
  );
  const inferred = inferScopeSuggestions(
    [files[0], files[1]],
    [inferMapping(files[0]), inferMapping(files[1])],
  );
  assert.equal(inferred.fields.currency.status, 'conflict');
});
for (const fmt of ['0.00" USD"', '[$USD-409]0.00', '0.00" EUR"']) {
  void test('conflicting native currency ' + fmt, async () => {
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('AP');
    ws.addRows([
      ['Date', 'Document No', 'Amount', 'Currency'],
      ['2026-08-15', 'INV-007391', 117, 'SAR'],
    ]);
    for (const [format, n] of [
      ['0.00" SAR"', 1],
      [fmt, 0],
    ] as const) {
      ws.getCell('C2').numFmt = format;
      const file = await readFile(
        'ap.xlsx',
        Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()))
          .buffer,
      );
      const map = inferMapping(file);
      const proposal = inferScopeSuggestions(
        [file, null],
        [map, defaultMapping()],
      );
      assert.equal(
        proposal.fields.currency.status,
        n ? 'suggested' : 'conflict',
      );
      const s = normalizeSource(file, map, scope, 'supplier');
      assert.equal(s.transactions.length, n);
      if (!n) assert.match(s.errors[0].message, /عملة/);
    }
  });
}
for (const label of ['Company Code', 'LEDGER_ID']) {
  void test('same clearing key across ' + label, async () => {
    for (const value of ['A', 'B']) {
      const file = await csv(
        'ID,Clearing Document,Date,Account,Currency,Amount,' +
          label +
          '\nP1,G01,2026-08-10,2150,SAR,100,A\nP2,G01,2026-08-12,2150,SAR,-100,' +
          value,
      );
      const r = reconcileClearing({
        file,
        reading: {
          sheet: 0,
          header: 0,
          posting: 0,
          reference: 1,
          date: 2,
          account: 3,
          currency: 4,
          amount: 5,
          mode: 'signed',
          description: -1,
          debit: -1,
          credit: -1,
        },
        scope: {
          entity: 'A',
          ledger: 'A',
          account: '2150',
          currency: 'SAR',
          start: '2026-08-01',
          end: '2026-08-31',
          confirmed: true,
        },
        events: [],
      });
      assert.equal(
        r.cases.filter((c) => c.status === 'cleared').length,
        value === 'A' ? 1 : 0,
      );
      assert.equal(r.inventory.length, 3);
    }
  });
}
void test('isolated PDF closing amount is not a wrapped reference, invalid balances still block', async () => {
  const map = { ...defaultMapping(), date: 1, reference: 0, amount: 2 };
  const ledger = await src('Currency', 'SAR', 'ledger');
  for (const [line, n] of [
    ['Closing balance: 117.00', 1],
    ['Closing balance: 117.001', 0],
    ['Closing balance: 117.00 USD', 0],
    ['Closing balance: INV-117', 0],
    ['-017', 0],
  ] as const) {
    const sheet = {
      name: 'PDF',
      rows: [
        ['Document No', 'Date', 'Amount'],
        ['INV-007391', '2026-08-15', '117'],
        [line, '', ''],
      ],
      rowPages: { '1': 1, '2': 1, '3': 1 },
      formulaRows: [],
      hiddenRows: [],
    };
    const s = normalizeSource(
      { name: 'report.pdf', sheets: [sheet] },
      map,
      scope,
      'supplier',
    );
    assert.equal(compare(s, ledger, scope).matches.length, n, line);
  }
});
void test('CSV after a long cover, quoted body or locale separators', () => {
  for (const title of ['Print', 'Riyadh, KSA']) {
    const text =
      (title + '\n').repeat(25) + 'Date;ID;Amount\n2026-08-15;INV-009;117.01';
    // A refusal here is the defect itself, so it must fail as an assertion.
    let rows: string[][] = [];
    assert.doesNotThrow(() => {
      rows = parseCSV(text);
    }, title);
    assert.deepEqual(rows.at(-1), ['2026-08-15', 'INV-009', '117.01']);
  }
  assert.throws(() => parseCSV('X,Y;Z\na,b;c'));
});

for (const title of ['Running Balance', 'Amount']) {
  void test('clearing refuses wrong money role ' + title, async () => {
    const file = await csv(
      'ID,Clearing Document,Date,Account,Source Currency Code,' +
        title +
        ',Source Currency Amount\nP1,G01,2026-08-10,2150,SAR,10,100\nP2,G01,2026-08-12,2150,SAR,-10,-100',
    );
    const scope = {
      entity: 'A',
      ledger: 'A',
      account: '2150',
      currency: 'SAR',
      start: '2026-08-01',
      end: '2026-08-31',
      confirmed: true,
    };
    const reading = {
      sheet: 0,
      header: 0,
      posting: 0,
      reference: 1,
      date: 2,
      account: 3,
      currency: 4,
      amount: 6,
      mode: 'signed' as const,
      description: -1,
      debit: -1,
      credit: -1,
    };
    const result = reconcileClearing({ file, scope, reading, events: [] });
    assert.deepEqual(
      result.rows.map((x) => x.amount),
      [10000, -10000],
    );
    assert.throws(
      () =>
        reconcileClearing({
          file,
          scope,
          reading: { ...reading, amount: 5 },
          events: [],
        }),
      /CLEARING_COLUMNS/,
    );
  });
}

void test('unselected foreign code still constrains an explicit SAR column', async () => {
  const file = await csv(
    'Date,Document No,Amount,Currency,Document Currency\n2026-08-15,INV-007391,117,SAR,USD',
  );
  const map = { ...inferMapping(file), currencyColumn: 3 };
  const a = normalizeSource(file, map, scope, 'supplier');
  const b = await src('Currency', 'SAR', 'ledger');
  assert(a.errors.some((e) => e.row === 0));
  assert.equal(compare(a, b, scope).matches.length, 0);
});
