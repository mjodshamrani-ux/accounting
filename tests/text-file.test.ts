import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from '../lib/reconciliation/io.ts';
import { inferMapping } from '../lib/reconciliation/core.ts';

const buffer = (bytes: Uint8Array | Buffer) =>
  new Uint8Array(bytes).buffer as ArrayBuffer;
// windows-1256 bytes, written out so the test does not trust the decoder.
const code: Record<string, number> = {
  ا: 0xc7,
  ل: 0xe1,
  ت: 0xca,
  ر: 0xd1,
  ي: 0xed,
  خ: 0xce,
  م: 0xe3,
  ب: 0xc8,
  غ: 0xdb,
  ج: 0xcc,
  ع: 0xda,
  ص: 0xd5,
  ن: 0xe4,
  ف: 0xdd,
};
const cp1256 = (text: string) =>
  Buffer.from(text.split('').map((c) => code[c] ?? c.charCodeAt(0)));

void test('an Arabic windows-1256 export is read when its own header proves it', async () => {
  const f = await readFile(
    'ledger.csv',
    buffer(cp1256('التاريخ,المرجع,المبلغ\r\n2026-08-03,INV-1,100.00\r\n')),
  );
  assert.deepEqual(f.sheets[0].rows[0], ['التاريخ', 'المرجع', 'المبلغ']);
  assert.equal(f.sheets[0].rows[1][2], '100.00');
});

void test('bytes that are not UTF-8 stay refused without that proof', async () => {
  for (const text of [
    'Date,Reference,Amount\r\n2026-08-03,منتج,100.00\r\n',
    'التاريخ,منتج\r\n2026-08-03,1\r\n',
  ])
    await assert.rejects(readFile('x.csv', buffer(cp1256(text))), /UTF-8/);
  await assert.rejects(
    readFile('x.csv', buffer(Buffer.from([0x44, 0x61, 0xff, 0x2c, 0xc3]))),
    /UTF-8/,
  );
});

void test('Excel Unicode text (UTF-16 with a byte order mark, tabs) is read', async () => {
  const text = 'Date\tReference\tAmount\r\n2026-08-03\tفاتورة-1\t100.00\r\n';
  const le = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from(text, 'utf16le'),
  ]);
  const be = Buffer.from(le).swap16();
  for (const bytes of [le, be]) {
    const f = await readFile('ledger.txt', buffer(bytes));
    assert.deepEqual(f.sheets[0].rows[1], ['2026-08-03', 'فاتورة-1', '100.00']);
  }
  // Without the mark nothing proves the encoding.
  await assert.rejects(readFile('ledger.txt', buffer(le.subarray(2))));
});

void test('a list saved with drawn borders keeps its cells and line numbers', async () => {
  const text = [
    'Vendor line items',
    '----------------------------------',
    '|Doc. Date |Reference|  Amount   |',
    '----------------------------------',
    '|13.08.2026|INV-1    |  1.150,00-|',
    '|14.08.2026|INV-2    |     20,00-|',
    '----------------------------------',
  ].join('\r\n');
  const f = await readFile('fbl1n.txt', buffer(Buffer.from(text)));
  const rows = f.sheets[0].rows;
  assert.equal(rows.length, 7);
  assert.deepEqual(rows[2], ['Doc. Date', 'Reference', 'Amount']);
  assert.deepEqual(rows[4], ['13.08.2026', 'INV-1', '1.150,00-']);
  assert.equal(inferMapping(f).header, 2);
});
