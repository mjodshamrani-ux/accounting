// Two questions a file can leave open. The rows are always named, so that the
// accountant answers about lines they can look at.
type Question = {
  title: string;
  why: (rows: string, count: number) => string;
  yes: string;
  done: (rows: string, count: number) => string;
};
type Copy = { datesAbove: Question; lowers: Question; undo: string };
const en: Copy = {
  datesAbove: {
    title: 'Is each date printed once for all its rows?',
    why: (rows, count) =>
      count === 1
        ? `Row ${rows} has an amount and no date, below a row that has one. Until you answer, it is not compared.`
        : `Rows ${rows} have an amount and no date, below a row that has one. Until you answer, they are not compared.`,
    yes: 'Yes, use the date above',
    done: (rows, count) =>
      `The date above is used for ${count === 1 ? 'row' : 'rows'} ${rows}, as you confirmed.`,
  },
  lowers: {
    title: 'Do these payments reduce what is owed?',
    why: (rows, count) =>
      count === 1
        ? `Every amount in the file is positive, and row ${rows} is a payment or credit note by type. Until you answer, no sign is assumed.`
        : `Every amount in the file is positive, and rows ${rows} are payments or credit notes by type. Until you answer, no sign is assumed.`,
    yes: 'Yes, subtract them',
    done: (rows, count) =>
      count === 1
        ? `Row ${rows} is subtracted, as you confirmed.`
        : `Rows ${rows} are subtracted, as you confirmed.`,
  },
  undo: 'Undo',
};
const ar: Copy = {
  datesAbove: {
    title: 'هل كُتب التاريخ مرة واحدة لكل ما تحته؟',
    why: (rows, count) =>
      count === 1
        ? `الصف ${rows} له مبلغ وليس له تاريخ، وفوقه صف له تاريخ. حتى تجيب، لا يدخل في المقارنة.`
        : `الصفوف ${rows} لها مبلغ وليس لها تاريخ، وفوقها صف له تاريخ. حتى تجيب، لا تدخل في المقارنة.`,
    yes: 'نعم، خذ التاريخ المكتوب فوقه',
    done: (rows, count) =>
      count === 1
        ? `أخذ الصف ${rows} التاريخ المكتوب فوقه بتأكيدك.`
        : `أخذت الصفوف ${rows} التاريخ المكتوب فوقها بتأكيدك.`,
  },
  lowers: {
    title: 'هل يُطرح السداد من المستحق؟',
    why: (rows, count) =>
      count === 1
        ? `كل مبالغ الملف موجبة، والصف ${rows} سداد أو إشعار دائن حسب نوعه. حتى تجيب، لا تُفترض إشارة.`
        : `كل مبالغ الملف موجبة، والصفوف ${rows} سداد أو إشعارات دائنة حسب نوعها. حتى تجيب، لا تُفترض إشارة.`,
    yes: 'نعم، يُطرح',
    done: (rows, count) =>
      count === 1
        ? `طُرح الصف ${rows} بتأكيدك.`
        : `طُرحت الصفوف ${rows} بتأكيدك.`,
  },
  undo: 'تراجع',
};
export const confirmedReadingsCopy = { en, ar };
