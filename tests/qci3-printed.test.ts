import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../lib/reconciliation/io.ts';
import { inferMapping } from '../lib/reconciliation/core.ts';
import { suggestFormats } from '../lib/reconciliation/format-inference.ts';
import { reconcileSupplierStatement } from '../lib/reconciliation/supplier-reconciliation.ts';
import { verifySupplier } from '../lib/reconciliation/verification/supplier.ts';
import {
  provesDate,
  statedSides,
} from '../lib/reconciliation/verification/printed.ts';
import { demoScope } from '../lib/reconciliation/demo.ts';
import type { Mapping } from '../lib/reconciliation/types.ts';

// The same seven documents as programs print them. The verifier must follow
// every print the engine reads, and still refuse one changed figure in it.
type Row = { day: string; ref: string; minor: number };
const rows: Row[] = [
  { day: '2026-08-13', ref: 'INV-20413', minor: 1150000 },
  { day: '2026-08-14', ref: 'INV-20427', minor: 287550 },
  { day: '2026-08-17', ref: 'INV-20431', minor: 1150000 },
  { day: '2026-08-19', ref: 'INV-20458', minor: 99999 },
  { day: '2026-08-23', ref: 'INV-20466', minor: 4600025 },
  { day: '2026-08-24', ref: 'CN-3071', minor: -57500 },
  { day: '2026-08-26', ref: 'INV-20470', minor: 345005 },
];
const figure = (minor: number) => {
  const text = String(Math.abs(minor)).padStart(3, '0');
  return (
    text.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',') + '.' + text.slice(-2)
  );
};
const arabic = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const months = ['Aug', 'August', 'أغسطس', 'آب'];
type Print = {
  head: string[];
  cells: (row: Row) => string[];
  day?: (iso: string) => string;
  read?: Partial<Mapping>;
};
const minus = (m: number) => (m < 0 ? '-' : '');
const one = (amount: (m: number) => string): Print => ({
  head: ['Amount'],
  cells: ({ minor }) => [amount(minor)],
});
const withSide = (head: string, debit: string, credit: string): Print => ({
  head: ['Amount', head],
  cells: ({ minor }) => [figure(minor), minor < 0 ? credit : debit],
});
const two = (empty: string): Print => ({
  head: ['Debit', 'Credit'],
  cells: ({ minor }) =>
    minor < 0 ? [empty, figure(minor)] : [figure(minor), empty],
});
const dated = (day: (iso: string) => string): Print => ({
  ...one((m) => minus(m) + figure(m)),
  day,
});
const prints: Record<string, Print> = {
  'minus before': one((m) => minus(m) + figure(m)),
  'minus after': one((m) => figure(m) + minus(m)),
  'minus after a space': one((m) => figure(m) + (m < 0 ? ' -' : '')),
  brackets: one((m) => (m < 0 ? `(${figure(m)})` : figure(m))),
  'currency before': one((m) => minus(m) + 'SAR' + figure(m)),
  'currency before the sign': one((m) => 'SAR ' + minus(m) + figure(m)),
  'currency after': one((m) => minus(m) + figure(m) + ' SAR'),
  'riyal sign': one((m) => minus(m) + '\u20c1 ' + figure(m)),
  'riyal letters': one((m) => minus(m) + figure(m) + ' ر.س'),
  'arabic digits': one(
    (m) =>
      minus(m) + arabic(figure(m).replaceAll(',', '٬').replace('.', '٫')),
  ),
  'comma decimals': {
    ...one(
      (m) =>
        figure(m).replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) + minus(m),
    ),
    read: { numberFormat: 'comma' },
  },
  'suffix Dr/Cr': one((m) => figure(m) + (m < 0 ? ' Cr' : ' Dr')),
  'suffix Arabic': one((m) => figure(m) + (m < 0 ? ' دائن' : ' مدين')),
  'column D/C': withSide('D/C', 'D', 'C'),
  'column Dr/Cr': withSide('Dr/Cr', 'Dr', 'Cr'),
  'column S and H': withSide('D/C', 'S', 'H'),
  'column Arabic': withSide('مدين/دائن', 'مدين', 'دائن'),
  'column unnamed words': withSide('Side', 'Debit', 'Credit'),
  'column that repeats the sign': {
    head: ['Amount', 'D/C'],
    cells: ({ minor }) => [
      minus(minor) + figure(minor),
      minor < 0 ? 'C' : 'D',
    ],
  },
  'two columns': two(''),
  'two columns with dashes': two('-'),
  'two columns with zeros': two('0.00'),
  'DD-Mon-YYYY': dated((d) => `${d.slice(8)}-Aug-2026`),
  'DD-MON-YY': dated((d) => `${d.slice(8)}-AUG-26`),
  'Month DD, YYYY': dated((d) => `August ${+d.slice(8)}, 2026`),
  'Arabic month': dated((d) => `${+d.slice(8)} أغسطس 2026`),
  'time of day': dated((d) => d + ' 00:00:00'),
  'time with AM': dated(
    (d) => d.split('-').reverse().join('/') + ' 9:05:00 AM',
  ),
};
const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
async function source(print: Print, name: string) {
  const day = print.day ?? ((d: string) => d);
  const table = [
    ['Date', 'Document No', 'Description', ...print.head],
    ...rows.map((r) => [day(r.day), r.ref, name, ...print.cells(r)]),
  ];
  const text = table.map((r) => r.map(quote).join(',')).join('\r\n');
  const file = await readFile(
    name + '.csv',
    new TextEncoder().encode(text).buffer,
  );
  const mapping = inferMapping(file);
  Object.assign(mapping, suggestFormats(file, mapping, 2).patch, print.read);
  return { file, mapping };
}
async function reconcile(print: Print) {
  const a = await source(print, 'statement');
  const b = await source(prints['minus before'], 'ledger');
  const input: Parameters<typeof reconcileSupplierStatement>[0] = {
    files: [a.file, b.file],
    mappings: [a.mapping, b.mapping],
    scope: { ...demoScope, cutoff: '2026-08-31', confirmed: true },
  };
  return { input, result: reconcileSupplierStatement(input).result };
}

for (const [name, print] of Object.entries(prints))
  void test(`the verifier follows ${name} and refuses a changed claim`, async () => {
    const { input, result } = await reconcile(print);
    assert.deepEqual(result.supplier.errors, []);
    assert.deepEqual(
      result.supplier.transactions.map((t) => [t.date, t.amount]),
      rows.map((r) => [r.day, r.minor]),
    );
    assert.equal(result.matches.length, rows.length);
    assert.equal(verifySupplier(input, result), result);

    const changes: ((r: typeof result) => void)[] = [
      // One credit read as a debit, with every total made to agree.
      (r) => {
        const t = r.supplier.transactions[5];
        t.amount = t.amountMinor = -t.amount;
        r.supplier.total += 2 * t.amount;
      },
      // Both sides reversed at once keep every difference at zero.
      (r) => {
        for (const s of [r.supplier, r.ledger]) {
          for (const t of s.transactions) t.amount = t.amountMinor = -t.amount;
          s.total = -s.total;
        }
      },
      (r) => {
        r.supplier.transactions[0].amount += 1;
        r.supplier.transactions[0].amountMinor = r.supplier.transactions[0].amount;
        r.supplier.total += 1;
      },
      // One day earlier on both sides leaves every date gap as it was.
      (r) => {
        for (const side of [r.supplier, r.ledger])
          side.transactions[0].date = '2026-08-12';
      },
    ];
    for (const change of changes) {
      const false_ = structuredClone(result);
      change(false_);
      assert.throws(() => verifySupplier(input, false_), /^Error: QCI3_FAILED$/);
    }
  });

void test('a figure in another currency is never proof of the confirmed one', async () => {
  const { input, result } = await reconcile(prints['currency before']);
  const other = structuredClone(input);
  const cells = other.files[0].sheets[0].rows[1];
  cells[3] = cells[3].replace('SAR', 'USD');
  const claim = structuredClone(result);
  for (const t of claim.supplier.transactions)
    if (t.row === 2) t.originalAmount = cells[3];
  assert.throws(() => verifySupplier(other, claim), /^Error: QCI3_FAILED$/);
});

void test('a side the sheet leaves unclear needs a stated source error', async () => {
  const cases: [string[], string[][]][] = [
    [['Amount', 'Kind'], [['10.00', 'D'], ['4.00', 'C']]],
    [['Amount', 'D/C', 'Dr/Cr'], [['10.00', 'D', 'Dr'], ['4.00', 'C', 'Cr']]],
    [['Amount', 'Balance', 'Dr/Cr'], [['10.00', '10.00', 'Dr'], ['4.00', '6.00', 'Dr']]],
  ];
  for (const [head, body] of cases) {
    const table = [
      ['Date', 'Document No', ...head],
      ...body.map((r, i) => ['2026-08-1' + i, 'INV-20' + i, ...r]),
    ];
    const file = await readFile(
      's.csv',
      new TextEncoder().encode(table.map((r) => r.join(',')).join('\r\n')).buffer,
    );
    const mapping = inferMapping(file);
    assert.equal(statedSides(file.sheets[0], mapping).unclear, true);
    const input: Parameters<typeof reconcileSupplierStatement>[0] = {
      files: [file, file],
      mappings: [mapping, mapping],
      scope: { ...demoScope, cutoff: '2026-08-31', confirmed: true },
    };
    const { result } = reconcileSupplierStatement(input);
    assert.ok(result.supplier.errors.some((e) => e.row === 0));
    verifySupplier(input, result);
    const silent = structuredClone(result);
    silent.supplier.errors = silent.supplier.errors.filter((e) => e.row !== 0);
    assert.throws(() => verifySupplier(input, silent), /^Error: QCI3_FAILED$/);
  }
});

void test('a spelled month, a short year and a time prove one day only', () => {
  for (const month of months)
    assert.equal(provesDate(`5 ${month} 2026`, 'mdy', '2026-08-05'), true);
  for (const [raw, claimed] of [
    ['05-SEP-26', '2026-08-05'],
    ['05-AUG-75', '2075-08-05'],
    ['Aug 5, 26', '2026-08-05'],
    ['2026-08-05T10:00:00Z', '2026-08-05'],
    ['2026-08-05 24:00', '2026-08-05'],
    ['31-Feb-2026', '2026-02-31'],
    ['05/08/2026', '2026-05-08'],
  ])
    assert.equal(provesDate(raw, 'dmy', claimed), false, raw);
});
