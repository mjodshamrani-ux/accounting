import test from 'node:test';
import assert from 'node:assert/strict';
import { declaredDelimiter } from '../lib/reconciliation/declared-csv-delimiter.ts';
import { gatewayCSV } from '../lib/reconciliation/payment-gateway-csv.ts';
import { stockCSV } from '../lib/reconciliation/inventory-register-csv.ts';
import { assetCSV } from '../lib/reconciliation/fixed-assets-csv.ts';
import { assetSectionsCSV } from '../lib/reconciliation/fixed-assets-sections-io.ts';
import { payrollCSV } from '../lib/reconciliation/payroll-csv.ts';

const readers = [
  {
    name: 'gatewayCSV',
    read: gatewayCSV,
    csvCode: 'PG_CSV',
    limitCode: 'PG_SOURCE_LIMIT',
  },
  {
    name: 'stockCSV',
    read: stockCSV,
    csvCode: 'STOCK_CSV',
    limitCode: 'STOCK_SOURCE_LIMIT',
  },
  {
    name: 'assetCSV',
    read: assetCSV,
    csvCode: 'ASSET_CSV',
    limitCode: 'ASSET_SOURCE_LIMIT',
  },
  {
    name: 'payrollCSV',
    read: payrollCSV,
    csvCode: 'PAYROLL_CSV',
    limitCode: 'PAYROLL_SOURCE_LIMIT',
  },
] as const;

const encode = (text: string): ArrayBuffer =>
  new TextEncoder().encode(text).buffer;

const serialize = (
  rows: string[][],
  delimiter: ',' | ';' | '\t',
  eol: '\n' | '\r\n' = '\n',
): string =>
  rows
    .map((row) =>
      row
        .map((cell) =>
          cell.includes(delimiter) ||
          cell.includes('"') ||
          cell.includes('\n') ||
          cell.includes('\r')
            ? '"' + cell.replaceAll('"', '""') + '"'
            : cell,
        )
        .join(delimiter),
    )
    .join(eol) + eol;

void test('declaredDelimiter inspects only the first record, ignores BOM and never guesses by majority', () => {
  assert.equal(declaredDelimiter('a,b,c\n1;2;3'), ',');
  assert.equal(declaredDelimiter('a;b;c\n1,2,3'), ';');
  assert.equal(declaredDelimiter('a\tb\tc\n1,2;3'), '\t');

  assert.equal(declaredDelimiter(''), ',');
  assert.equal(declaredDelimiter('single\n1;2'), ',');
  assert.equal(declaredDelimiter('single\n1\t2'), ',');
  assert.equal(declaredDelimiter('\na;b'), ',');
  assert.equal(declaredDelimiter('\r\na\tb'), ',');

  assert.equal(declaredDelimiter('a,b;c;d;e'), ',');
  assert.equal(declaredDelimiter('a,b\tc\td\te'), ',');
  assert.equal(declaredDelimiter('a;b;c\td'), ',');
  assert.equal(declaredDelimiter('a,b;c\td'), ',');

  assert.equal(declaredDelimiter('\uFEFFa;b\n1;2'), ';');
  assert.equal(declaredDelimiter('\uFEFF"a,b";c\n1;2'), ';');
  assert.equal(declaredDelimiter('\uFEFF"a;b"\tc\n1\t2'), '\t');
  assert.equal(declaredDelimiter('\uFEFF'), ',');
  assert.equal(declaredDelimiter('\uFEFF\na;b'), ',');

  assert.equal(declaredDelimiter('"a,b";c\n1,2'), ';');
  assert.equal(declaredDelimiter('"a""b,c";d\n1,2'), ';');
  assert.equal(declaredDelimiter('"""";b\n1;2'), ';');
  assert.equal(declaredDelimiter('"";b\n1;2'), ';');
  assert.equal(declaredDelimiter('"line1\nline2";b\n1,2'), ';');
  assert.equal(declaredDelimiter('"line1\r\nline2"\tb\n1,2'), '\t');
  assert.equal(declaredDelimiter('"line1\rline2";b\n1,2'), ';');

  assert.equal(declaredDelimiter('"unclosed;a;b\nc;d'), ',');
});

for (const { name, read, csvCode, limitCode } of readers) {
  void test(`${name}: comma, semicolon and tab forms give identical rows with quoted cells, LF and CRLF`, () => {
    const table = [
      ['ID', 'Header, "A;B"\tX\nLine 2', 'Amount', 'Note'],
      ['R-1', 'alpha, beta; gamma\tdelta', '100.00', 'say "hi"\nnext line'],
      ['R-2', '"quoted"', '25.50', 'line\r\nbreak'],
    ];
    for (const eol of ['\n', '\r\n'] as const) {
      const commaRows = read(encode(serialize(table, ',', eol)));
      const semiRows = read(encode(serialize(table, ';', eol)));
      const tabRows = read(encode(serialize(table, '\t', eol)));
      assert.deepEqual(commaRows, table);
      assert.deepEqual(semiRows, commaRows);
      assert.deepEqual(tabRows, commaRows);
    }
    assert.deepEqual(
      read(encode('\uFEFF' + serialize(table, ';', '\n'))),
      table,
    );
    assert.deepEqual(
      read(encode('\uFEFF' + serialize(table, '\t', '\r\n'))),
      table,
    );
  });

  void test(`${name}: header with two delimiters outside quotes falls back to comma`, () => {
    assert.deepEqual(read(encode('A,B;C;D\n1,2;3;4\n')), [
      ['A', 'B;C;D'],
      ['1', '2;3;4'],
    ]);
    assert.deepEqual(read(encode('A;B\tC\n1;2\t3\n')), [
      ['A;B\tC'],
      ['1;2\t3'],
    ]);
    assert.deepEqual(read(encode('A,B\tC\tD\n1,2\t3\t4\n')), [
      ['A', 'B\tC\tD'],
      ['1', '2\t3\t4'],
    ]);
    assert.deepEqual(read(encode('A,B;C\tD\r\n1,2;3\t4\r\n')), [
      ['A', 'B;C\tD'],
      ['1', '2;3\t4'],
    ]);
  });

  void test(`${name}: comma inside a semicolon file stays unchanged in its cell`, () => {
    assert.deepEqual(
      read(encode('Item;Amount;Note\nA-1;1,50;alpha, beta\n')),
      [
        ['Item', 'Amount', 'Note'],
        ['A-1', '1,50', 'alpha, beta'],
      ],
    );
    assert.deepEqual(
      read(encode('Item\tAmount\tNote\nA-1\t1,50\ta;b,c\n')),
      [
        ['Item', 'Amount', 'Note'],
        ['A-1', '1,50', 'a;b,c'],
      ],
    );
  });

  void test(`${name}: blank physical record stays [] and quoted empty field stays ['']`, () => {
    for (const delimiter of [',', ';', '\t'] as const) {
      for (const eol of ['\n', '\r\n'] as const) {
        const text =
          ['A' + delimiter + 'B', '', '""', '1' + delimiter + '2'].join(eol) +
          eol;
        assert.deepEqual(read(encode(text)), [
          ['A', 'B'],
          [],
          [''],
          ['1', '2'],
        ]);
      }
      assert.deepEqual(
        read(encode('A' + delimiter + 'B\n\n""')),
        [['A', 'B'], [], ['']],
      );
    }
  });

  void test(`${name}: 100-field limit holds for comma, semicolon and tab`, () => {
    const hundred = Array.from({ length: 100 }, (_, i) => 'c' + i);
    const hundredOne = Array.from({ length: 101 }, (_, i) => 'c' + i);
    for (const delimiter of [',', ';', '\t'] as const) {
      assert.deepEqual(read(encode(hundred.join(delimiter) + '\n')), [hundred]);
      assert.throws(
        () => read(encode(hundredOne.join(delimiter) + '\n')),
        { message: limitCode },
      );
      assert.throws(
        () =>
          read(
            encode(
              'a' + delimiter + 'b\n' + hundredOne.join(delimiter) + '\n',
            ),
          ),
        { message: limitCode },
      );
    }
  });

  void test(`${name}: unclosed quote still throws reader error code`, () => {
    for (const delimiter of [',', ';', '\t'] as const) {
      assert.throws(
        () => read(encode('A' + delimiter + 'B\n"unclosed' + delimiter + '2')),
        { message: csvCode },
      );
    }
    assert.throws(() => read(encode('"unclosed;B\n1;2')), { message: csvCode });
    assert.throws(() => read(encode('"unclosed\tB\n1\t2')), {
      message: csvCode,
    });
  });
}

void test('the asset sections family keeps the comma its contract fixes', () => {
  assert.deepEqual(assetSectionsCSV(encode('a;b\n1,2\n')), [
    ['a;b'],
    ['1', '2'],
  ]);
  assert.deepEqual(assetSectionsCSV(encode('a\tb\n"1;2",3\n')), [
    ['a\tb'],
    ['1;2', '3'],
  ]);
});
