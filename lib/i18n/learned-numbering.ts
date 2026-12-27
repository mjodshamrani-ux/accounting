// What the engine learned about the numbering of the two books, in words.
// Arabic is the source; English has the same keys. The panel only tells and
// offers: nothing is linked until the accountant presses the button.
/** 4 مستندات، 11 مستندًا، 100 مستند. */
const documents = (n: number) => {
  const rest = n % 100;
  return `${n} ${rest > 10 ? 'مستندًا' : rest > 2 ? 'مستندات' : 'مستند'}`;
};
const ar = {
  title: 'ما تعلّمه المحرك من ترقيم ملفيك',
  same: 'يكتب الطرفان رقم المستند نفسه بصيغتين مختلفتين.',
  tail: {
    supplier: (n: number) => `يكتب الدفتر آخر ${n} خانات من رقم المورد.`,
    ledger: (n: number) => `يكتب المورد آخر ${n} خانات من رقم الدفتر.`,
  },
  shift: (n: number) =>
    n > 0
      ? `رقم الدفتر أكبر من رقم المورد بمقدار ${n} في كل مرة.`
      : `رقم الدفتر أصغر من رقم المورد بمقدار ${-n} في كل مرة.`,
  example: 'مثال:',
  counted: (proof: number, judged: number) =>
    proof === judged
      ? `ثبت ذلك في ${documents(proof)}، ولم يخالفه أي مستند قورن معها.`
      : `ثبت ذلك في ${proof} من ${documents(judged)} قورنت، ولم يثبت في ${judged - proof}.`,
  waiting: (pairs: number, equal: number) =>
    `أزواج تنتظر قرارك بهذه العلاقة: ${pairs}، منها ${equal} بمبلغ متساوٍ.`,
  none: 'لا يوجد زوج ينتظر قرارك بهذه العلاقة.',
  basis:
    'هذه قراءة من الملفين وليست اعتمادًا. لا يربط المحرك بها أي مستند من نفسه، والقرار لك.',
  list: (n: number) => `اعرض الأزواج المتساوية (${n})`,
  accept: (n: number) => `اعتمد الأزواج المتساوية المعروضة (${n})`,
  acceptHelp:
    'يُسجَّل قرار مستقل لكل زوج، ويمكنك التراجع عن أي زوج وحده. الأزواج التي بينها فرق تبقى لقرارك واحدًا واحدًا.',
  note: 'اعتمده المحاسب ضمن مجموعة متساوية المبلغ بعد عرض علاقة الترقيم.',
  unknown: (compared: number, pairs: number) =>
    `قارن المحرك ترقيم ${documents(compared)} في الطرفين ولم يجد بينها علاقة ثابتة. لذلك تبقى ${pairs} من الأزواج المتساوية المبلغ للمراجعة: المبلغ وحده لا يثبت أنهما مستند واحد.`,
};

const en: typeof ar = {
  title: 'What the engine learned from the numbering in your two files',
  same: 'Both sides write the same document number in two different forms.',
  tail: {
    supplier: (n) =>
      `The ledger writes the last ${n} digits of the supplier's number.`,
    ledger: (n) =>
      `The supplier writes the last ${n} digits of the ledger's number.`,
  },
  shift: (n) =>
    n > 0
      ? `The ledger's number is always ${n} more than the supplier's.`
      : `The ledger's number is always ${-n} less than the supplier's.`,
  example: 'Example:',
  counted: (proof, judged) =>
    proof === judged
      ? `Seen in ${proof} documents, and denied by none of those compared.`
      : `Seen in ${proof} of the ${judged} documents compared, and not in ${judged - proof}.`,
  waiting: (pairs, equal) =>
    `Pairs waiting for your decision under it: ${pairs}, of which ${equal} have equal amounts.`,
  none: 'No pair waits for your decision under it.',
  basis:
    'This is read from the two files; it is not an approval. The engine links no document by it on its own; the decision is yours.',
  list: (n) => `Show the pairs of equal amount (${n})`,
  accept: (n) => `Accept the pairs of equal amount shown (${n})`,
  acceptHelp:
    'Each pair is recorded as a decision of its own, and any one can be undone alone. Pairs with a difference stay for you to decide one by one.',
  note: 'Accepted by the accountant in a group of equal amounts, after the numbering relation was shown.',
  unknown: (compared, pairs) =>
    `The engine compared the numbering of ${compared} documents on both sides and found no steady relation. ${pairs} pairs of equal amount therefore stay for review: an amount alone does not prove they are one document.`,
};

export const learnedNumberingCopy = { ar, en };
