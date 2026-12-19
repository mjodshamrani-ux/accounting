import { typeStageRoles } from './type-stage.ts';

/**
 * Three obstacles of supplier reconciliation, acted on the two papers of the
 * intro when the chosen type is suppliers (UX-7(c)). Each act has three
 * moments: the obstacle as the accountant meets it, the movement that shows
 * the relation, and the state Tarasuf actually shows. Every sentence describes
 * what the supplier engine does with the synthetic records drawn, and the
 * honesty test holds the words: no "automatic", no "confirmed", "for review"
 * on the two acts the engine leaves for review, and the sources named as the
 * supplier workspace names its inputs.
 *
 * The illustration's details button opens these examples on demand.
 * The selected example stays still while the reader is in the dialog.
 */
export type StageActId = 'names' | 'lines' | 'payments';
export type StageAct = {
  id: StageActId;
  /** The button's words, read together as the three obstacles. */
  title: string;
  /** What the stage shows at the end of the act. */
  state: string;
  /** The engine's own reason, where it writes one. */
  reason?: string;
  /** The explanation of this example in the dialog. */
  line: string;
};

/** The records of the first act as the two papers draw them: each paper's
 * header for the reference and its reference. They are data in the papers'
 * own words, the same in both languages; the honesty test reads them back
 * through the supplier engine's reader. */
export const stageActNames = {
  statement: { head: 'Invoice No', reference: 'INV-001' },
  report: { head: 'رقم الفاتورة', reference: 'INV001' },
} as const;
const { statement, report } = stageActNames;

const [arStatement, arReport] = typeStageRoles.ar.supplier.map(
  (role) => role.name,
);
const [enStatement, enReport] = typeStageRoles.en.supplier.map(
  (role) => role.name,
);

export const stageActsCopy = {
  ar: {
    title: 'أمثلة على تحديات التسوية',
    mark: 'بيانات افتراضية للتوضيح',
    details: 'تفاصيل المثال',
    sources: 'مصادر التسوية',
    group: 'أمثلة على تحديات التسوية',
    relation: 'المرجع',
    acts: [
      {
        id: 'names',
        title: 'مسميان لمرجع واحد',
        state: 'بمصدر كل سطر',
        line: `يقترح تراصف «${statement.head}» في ${arStatement} و«${report.head}» في ${arReport} للمرجع. بعد تأكيدك، يقرأ ${statement.reference} و${report.reference} كمرجع واحد ويعرض السطرين بمصدر كل منهما.`,
      },
      {
        id: 'lines',
        title: 'فاتورة وأسطرها',
        state: 'للمراجعة',
        line: `تظهر فاتورة ${arReport} في ${arStatement} على ثلاثة أسطر بالمرجع نفسه. يجمعها تراصف تحتها للمراجعة. تساوي المبالغ وحده لا يثبت أن الأسطر تخص الفاتورة.`,
      },
      {
        id: 'payments',
        title: 'حوالة ودفعاتها',
        state: 'للمراجعة',
        reason: 'لم تثبت هوية دفعة واحدة',
        line: `حوالة واحدة في ${arStatement} وثلاث دفعات في ${arReport}: تلتقي عندها وتظهر معًا للمراجعة، وسببها مكتوب: لم تثبت هوية دفعة واحدة.`,
      },
    ] satisfies StageAct[],
  },
  en: {
    title: 'Examples of reconciliation challenges',
    mark: 'Illustrative sample data',
    details: 'Example details',
    sources: 'Reconciliation sources',
    group: 'Examples of reconciliation challenges',
    relation: 'Reference',
    acts: [
      {
        id: 'names',
        title: 'Two names for one reference',
        state: "with each line's source",
        line: `Tarasuf suggests “${statement.head}” in the ${enStatement.toLowerCase()} and “${report.head}” in the ${enReport.toLowerCase()} as reference columns for you to confirm. It then reads ${statement.reference} and ${report.reference} as one reference and shows each line with its source.`,
      },
      {
        id: 'lines',
        title: 'One invoice and its lines',
        state: 'for review',
        line: `One invoice in the ${enReport.toLowerCase()} appears as three lines with the same reference in the ${enStatement.toLowerCase()}. Tarasuf groups them with their evidence. An equal total alone cannot prove the group is correct, so it stays for review.`,
      },
      {
        id: 'payments',
        title: 'One transfer and its payments',
        state: 'for review',
        reason: 'No single payment identity is established',
        line: `One transfer in the ${enStatement.toLowerCase()} and three payments in the ${enReport.toLowerCase()}: they meet at the transfer and appear together for review, with the reason written: no single payment identity is established.`,
      },
    ] satisfies StageAct[],
  },
} as const;
