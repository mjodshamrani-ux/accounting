// What the balance of a statement proves, offered to the accountant. Kept apart
// from the page's own words, for it is loaded only when a file is open.
type Copy = {
  columnsTitle: string;
  columnsWhy: (balance: string, lines: number) => string;
  debit: string;
  credit: string;
  amount: string;
  number: string;
  takeColumns: string;
  formatTitle: string;
  formatWhy: (balance: string, lines: number) => string;
  takeFormat: string;
  linesTitle: (count: number) => string;
  linesWhy: (balance: string, count: number) => string;
  belowWhy: string;
  row: (row: number) => string;
  leaveLines: (count: number) => string;
  /** Kept with each line that is left out, and shown in the reports. */
  reason: string;
  left: (rows: string, count: number) => string;
  undo: string;
};

export const witnessOfferCopy: Record<'ar' | 'en', Copy> = {
  ar: {
    columnsTitle: 'عرفنا أعمدة المبالغ من حساب الرصيد',
    columnsWhy: (balance, lines) =>
      `يتغيّر «${balance}» بمبلغ كل سطر في كل المواضع التي كُتب فيها (${lines})، ولا تنطبق على الكشف قراءة أخرى. راجع الأعمدة قبل اعتمادها.`,
    debit: 'مدين',
    credit: 'دائن',
    amount: 'المبلغ',
    number: 'رقم المستند',
    takeColumns: 'استخدم هذه الأعمدة',
    formatTitle: 'الرصيد يحسم صيغة الأرقام',
    formatWhy: (balance, lines) =>
      `لا يتسلسل «${balance}» بمبالغ الأسطر (${lines}) إلا بصيغة واحدة.`,
    takeFormat: 'استخدم هذه الصيغة',
    linesTitle: (count) =>
      count === 1
        ? 'سطر فيه مبلغ ولا يحسبه الكشف'
        : 'أسطر فيها مبالغ ولا يحسبها الكشف',
    linesWhy: (balance, count) =>
      count === 1
        ? `لم يتغيّر «${balance}» بمبلغه. قد يكون مجموعًا أو ملغى أو معلّقًا أو مكررًا. راجعه، ثم قرّر هل تتركه خارج المطابقة.`
        : `لم يتغيّر «${balance}» بمبالغها. قد تكون مجاميع أو ملغاة أو معلّقة أو مكررة. راجعها، ثم قرّر هل تتركها خارج المطابقة.`,
    belowWhy: 'ومنها ما كُتب تحت آخر رصيد، ونصه يقول إنه لم يُحسب بعد.',
    row: (row) => `الصف ${row}`,
    leaveLines: (count) =>
      count === 1 ? 'اتركه خارج المطابقة' : 'اتركها خارج المطابقة',
    reason: 'لا يحسبه رصيد الكشف',
    left: (rows, count) =>
      count === 1
        ? `تُرك الصف ${rows} خارج المطابقة لأن رصيد الكشف لا يحسبه.`
        : `تُركت الصفوف ${rows} خارج المطابقة لأن رصيد الكشف لا يحسبها.`,
    undo: 'تراجع',
  },
  en: {
    columnsTitle: 'The balance shows which columns hold the amounts',
    columnsWhy: (balance, lines) =>
      `“${balance}” changes by the amount of each line wherever it is printed (${lines}), and no other reading fits the statement. Check the columns before you use them.`,
    debit: 'Debit',
    credit: 'Credit',
    amount: 'Amount',
    number: 'Document number',
    takeColumns: 'Use these columns',
    formatTitle: 'The balance settles the number format',
    formatWhy: (balance, lines) =>
      `“${balance}” follows the amounts of the lines (${lines}) in one format only.`,
    takeFormat: 'Use this format',
    linesTitle: (count) =>
      count === 1
        ? 'A line with an amount that the statement does not count'
        : 'Lines with amounts that the statement does not count',
    linesWhy: (balance, count) =>
      count === 1
        ? `“${balance}” did not change by its amount. It may be a total, cancelled, on hold or repeated. Check it, then decide whether to leave it out.`
        : `“${balance}” did not change by their amounts. They may be totals, cancelled, on hold or repeated. Check them, then decide whether to leave them out.`,
    belowWhy:
      'Some stand below the last balance, and their own words say that they are not counted yet.',
    row: (row) => `Row ${row}`,
    leaveLines: (count) => (count === 1 ? 'Leave it out' : 'Leave them out'),
    reason: 'Not counted in the balance of the statement',
    left: (rows, count) =>
      count === 1
        ? `Row ${rows} is left out, because the balance of the statement does not count it.`
        : `Rows ${rows} are left out, because the balance of the statement does not count them.`,
    undo: 'Undo',
  },
};
