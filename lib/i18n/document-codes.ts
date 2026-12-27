import type { StatedDocumentType } from '../reconciliation/types.ts';

type Copy = {
  title: string;
  why: string;
  rows: (n: number) => string;
  choose: string;
  usual: (role: string) => string;
  take: string;
  roles: Record<StatedDocumentType, string>;
};
const en: Copy = {
  title: 'What do these document codes mean?',
  why: 'Your program writes a code for the document type. Until you say what a code means, its rows are left for your review and not matched.',
  rows: (n) => (n === 1 ? '1 row' : `${n} rows`),
  choose: 'Choose…',
  usual: (role) => `Usually: ${role}. Check it in your program.`,
  take: 'Use the usual meanings',
  roles: {
    Invoice: 'Invoice',
    'Credit Note': 'Credit note',
    Payment: 'Payment',
    Journal: 'Journal or adjustment',
  },
};
const ar: Copy = {
  title: 'ما معنى رموز المستندات هذه؟',
  why: 'يكتب برنامجك رمزًا لنوع المستند. حتى تحدد معنى الرمز، تبقى صفوفه للمراجعة ولا تُطابق.',
  rows: (n) => `عدد الصفوف: ${n}`,
  choose: 'اختر…',
  usual: (role) => `المعتاد: ${role}. تأكد منه في برنامجك.`,
  take: 'اعتمد المعاني المعتادة',
  roles: {
    Invoice: 'فاتورة',
    'Credit Note': 'إشعار دائن',
    Payment: 'سداد',
    Journal: 'قيد أو تسوية',
  },
};
export const documentCodesCopy = { en, ar };
