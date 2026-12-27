type Copy = {
  title: string;
  lead: string;
  gap: string;
  before: string;
  carried: string;
  inDocuments: (n: number) => string;
  final: string;
  open: Record<
    'supplierRaises' | 'supplierLowers' | 'ledgerRaises' | 'ledgerLowers',
    (n: number) => string
  >;
  supplierHigher: string;
  ledgerHigher: string;
  waiting: (n: number) => string;
  summed: Record<'supplier' | 'ledger', string>;
  older: (n: number, open: number) => string;
  olderHelp: string;
  sides: Record<'supplier' | 'ledger', string>;
  stillOpen: (reference: string) => string;
  markedNote: string;
  unmarkedNote: string;
  carriedLabel: string;
  carriedHelp: string;
  carriedInvalid: string;
  yours: string;
};
const en: Copy = {
  title: 'Overall difference',
  lead: 'What stays between the two balances once each side records what it lacks.',
  gap: 'Difference between the closing balances',
  before: 'Carried from before the statements begin',
  carried: 'Open since last period, in neither statement',
  inDocuments: (n) => `Differences inside documents both sides hold (${n})`,
  final: 'Overall difference',
  open: {
    supplierRaises: (n) => `Supplier invoices not in the ledger (${n})`,
    supplierLowers: (n) =>
      `Supplier returns and payments not in the ledger (${n})`,
    ledgerRaises: (n) => `Ledger invoices not in the statement (${n})`,
    ledgerLowers: (n) =>
      `Ledger returns and payments not in the statement (${n})`,
  },
  supplierHigher: 'The supplier balance is higher.',
  ledgerHigher: 'The ledger balance is higher.',
  waiting: (n) =>
    `The figure counts ${n} suggestions you have not decided on as if they were right. Leaving one open changes it.`,
  summed: {
    supplier:
      'The supplier file states no balance, so the sum of its lines stands for it. That holds only if it lists everything still open.',
    ledger:
      'The ledger file states no balance, so the sum of its lines stands for it. That holds only if it lists everything still open.',
  },
  older: (n, open) =>
    `Rows older than the other statement: ${n}, marked open: ${open}`,
  olderHelp:
    'They are counted inside the other side’s opening balance. Tick any row the other side has never recorded.',
  sides: { supplier: 'Supplier', ledger: 'Ledger' },
  stillOpen: (reference) => `${reference} is still open`,
  markedNote: 'Older row still open on the other side',
  unmarkedNote: 'Older row counted in the other side’s opening balance',
  carriedLabel: 'Open since last period and in neither statement',
  carriedHelp:
    'From last period’s list: supplier items less ledger items. Leave it empty if there are none.',
  carriedInvalid: 'Enter an amount, such as 1250.50 or -80.',
  yours: 'Whether it is acceptable is your decision.',
};
const ar: Copy = {
  title: 'الفارق الإجمالي',
  lead: 'ما يبقى بين الرصيدين بعد أن يسجّل كل طرف ما ينقصه.',
  gap: 'الفرق بين الرصيدين الختاميين',
  before: 'فرق مرحّل من قبل بداية الكشفين',
  carried: 'مفتوح من فترة سابقة ولا يظهر في الكشفين',
  inDocuments: (n) => `فروقات داخل مستندات موجودة عند الطرفين (${n})`,
  final: 'الفارق الإجمالي',
  open: {
    supplierRaises: (n) => `فواتير عند المورد ليست في الدفتر (${n})`,
    supplierLowers: (n) => `مرتجعات ودفعات عند المورد ليست في الدفتر (${n})`,
    ledgerRaises: (n) => `فواتير في الدفتر ليست عند المورد (${n})`,
    ledgerLowers: (n) => `مرتجعات ودفعات في الدفتر ليست عند المورد (${n})`,
  },
  supplierHigher: 'رصيد المورد أعلى.',
  ledgerHigher: 'رصيد الدفتر أعلى.',
  waiting: (n) =>
    `يحسب هذا الرقم اقتراحات لم تقرر فيها بعد (${n}) كأنها صحيحة. إذا تركت أحدها مفتوحًا تغيّر الرقم.`,
  summed: {
    supplier:
      'لا يذكر ملف المورد رصيدًا، فاحتُسب مجموع صفوفه رصيدًا له. يصح هذا فقط إذا كان الملف قائمة بكل ما بقي مفتوحًا.',
    ledger:
      'لا يذكر ملف الدفتر رصيدًا، فاحتُسب مجموع صفوفه رصيدًا له. يصح هذا فقط إذا كان الملف قائمة بكل ما بقي مفتوحًا.',
  },
  older: (n, open) =>
    `حركات أقدم من كشف الطرف الآخر: ${n}، والمعلّم منها مفتوحًا: ${open}`,
  olderHelp:
    'حُسبت ضمن الرصيد الافتتاحي للطرف الآخر. علّم أي حركة لم يسجلها الطرف الآخر أصلًا.',
  sides: { supplier: 'المورد', ledger: 'الدفتر' },
  stillOpen: (reference) => `${reference} ما زالت مفتوحة`,
  markedNote: 'حركة أقدم ما زالت مفتوحة عند الطرف الآخر',
  unmarkedNote: 'حركة أقدم محسوبة ضمن الرصيد الافتتاحي للطرف الآخر',
  carriedLabel: 'مفتوح من فترة سابقة ولا يظهر في الكشفين',
  carriedHelp:
    'من قائمة الفترة السابقة: بنود المورد ناقص بنود الدفتر. اتركه فارغًا إذا لم يوجد.',
  carriedInvalid: 'اكتب مبلغًا، مثل 1250.50 أو -80.',
  yours: 'قبول الفارق أو رفضه قرارك.',
};
export const settlementCopy = { ar, en };
