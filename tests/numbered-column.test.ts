import test from 'node:test';
import assert from 'node:assert/strict';
import {
  knownByContent,
  numberedColumn,
} from '../lib/reconciliation/numbered-column.ts';
import { read, reading, sheetOf, type Cell } from './helpers/statement-file.ts';

// Every name and figure here is invented.
const numbers = ['INV-1', 'PAY-1', 'INV-2', 'INV-3', 'PAY-2', 'INV-4'];
const book = (heading: string, values: Cell[], ...more: [string, Cell[]][]) =>
  sheetOf([
    [
      'Date',
      heading,
      'Description',
      'Debit',
      'Credit',
      ...more.map(([h]) => h),
    ],
    ...values.map((value, i): Cell[] => [
      `2031-08-${String(i + 3).padStart(2, '0')}`,
      value,
      i % 2 ? 'Transfer' : 'Goods',
      i % 2 ? 100 + i : 0,
      i % 2 ? 0 : 500 + i,
      ...more.map(([, cells]) => cells[i]),
    ]),
  ]);
const chosen = async (...of: Parameters<typeof book>) =>
  reading(await book(...of)).reference;

void test('the one column that holds document numbers is found under any heading', async () => {
  for (const heading of ['Transaction', 'رقم الإذن', 'Inv/Pay Ref', 'الرقم'])
    assert.equal(await chosen(heading, numbers), 1, heading);
  // The balances around the lines carry a word of the program's.
  const lined = await sheetOf([
    ['Date', 'Transaction', 'Description', 'Debit', 'Credit'],
    ['2031-08-01', 'OPEN', 'Opening Balance', 0, 1000],
    ...numbers.map((value, i): Cell[] => [
      `2031-08-${String(i + 3).padStart(2, '0')}`,
      value,
      'Goods',
      0,
      500 + i,
    ]),
  ]);
  assert.equal(reading(lined).reference, 1);
  // A balance beside it, or a party's account, is no second number.
  assert.equal(
    await chosen('Transaction', numbers, [
      'O/S Bal',
      [7501, 7400, 7902, 8405, 8301, 8805],
    ]),
    1,
  );
  assert.equal(
    await chosen('Transaction', numbers, [
      'Customer No',
      ['C-101', 'C-102', 'C-103', 'C-104', 'C-105', 'C-106'],
    ]),
    1,
  );
});

void test('where it could be something else the accountant chooses', async () => {
  const codes = numbers.map((n) => `X${n}`);
  assert.equal(await chosen('Transaction', numbers, ['Extra', codes]), -1);
  for (const heading of ['PO', 'Entry', 'رقم القيد', 'Order', 'Branch'])
    assert.equal(await chosen(heading, numbers), -1, heading);
  // A column that leaves some lines out may be the document's all the same.
  const some = ['D-1', '', 'D-2', 'D-3', '', 'D-4'];
  assert.equal(await chosen('Transaction', numbers, ['Source', some]), -1);
  assert.equal(await chosen('Transaction', numbers, ['Cheque', some]), 1);
  assert.equal(await chosen('Cheque', numbers, ['Source', some]), -1);
  assert.equal(await chosen('Cheque', numbers), -1);
  // An order is a rival only where each line has its own.
  assert.equal(
    await chosen('Transaction', numbers, [
      'PO Number',
      numbers.map((_, i) => `P-${i}`),
    ]),
    -1,
  );
  assert.equal(
    await chosen('Transaction', numbers, [
      'PO Number',
      numbers.map((_, i) => `P-${i % 3}`),
    ]),
    1,
  );
  // One line without a number, words, few lines, or the same number again.
  assert.equal(await chosen('Transaction', numbers.with(3, '')), -1);
  assert.equal(await chosen('Transaction', numbers.with(3, 'Cash paid')), -1);
  assert.equal(await chosen('Transaction', numbers.slice(0, 4)), -1);
  assert.equal(
    await chosen('Transaction', numbers.with(1, 'INV-1').with(2, 'INV-1')),
    -1,
  );
  assert.equal(await chosen('Transaction', [1, 2, 3, 4, 5, 6]), -1);
  assert.equal(await chosen('', numbers), -1);
});

void test('the accountant is told of a column known only by what it holds', async () => {
  const told = /عمود رقم المستند «Transaction» عُرف من محتواه/;
  assert.match(read(await book('Transaction', numbers)).warnings, told);
  assert.doesNotMatch(
    read(await book('رقم الإذن', numbers)).warnings,
    /من محتواه/,
  );
  const file = await book('Reference', numbers);
  const mapping = reading(file);
  assert.equal(mapping.reference, 1);
  assert.equal(knownByContent(file.sheets[0], mapping), false);
  assert.equal(
    numberedColumn(file.sheets[0], { ...mapping, header: -1 }),
    undefined,
  );
});
