import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { demoFiles, demoScope } from '../lib/reconciliation/demo.ts';
import { stageActNames } from '../lib/i18n/stage-acts.ts';
import { openDomainWorkspace } from './domain-navigation-support.mjs';
import { stripGap } from './alignment-strip-read.mjs';
import { copyFile } from 'node:fs/promises';
import { supplierSheetSaysScreen } from './reconciliation-sheet-browser.mjs';
import { verifyDisplayTypography } from './brand-browser-cases.mjs';

const ARABIC = /[\u0600-\u06FF]/;
// The records the stage's first act draws on its synthetic papers and quotes
// in its sentence (UX-7(c)): each paper's header and reference, data in the
// paper's own words in both languages. They are removed whole.
const stageRecords = Object.values(stageActNames).flatMap((paper) => [
  paper.head,
  paper.reference,
]);
// Arabic that stays Arabic in English mode: the sample documents' own text
// (user data), the stage's records, the brand wordmark, the Arabic language
// option and one digit example.
const allowedArabic = [
  ...stageRecords,
  ...demoFiles.flatMap((file) =>
    file.sheets.flatMap((sheet) => [sheet.name, ...sheet.rows.flat()]),
  ),
  demoScope.supplier,
  demoScope.entity,
  demoScope.account,
  'تَـراصُـف',
  'العربية',
  // An example of the Arabic-Indic digits the image reader is weak on.
  '١٢٣',
]
  .filter((text) => ARABIC.test(text))
  .sort((a, b) => b.length - a.length);
// Text with its data removed: source row IDs (supplier:0:2) and the stage's
// records. Each record goes whole, so a stray "No" elsewhere is still copy.
const withoutData = (text) =>
  stageRecords.reduce(
    (rest, record) => rest.split(record).join(''),
    text.replace(/\b(?:supplier|ledger):\d+:\d+\b/g, ''),
  );
// Latin words the Arabic interface uses as they are: formats, units, codes.
const allowedLatin = new Set(
  'PDF Excel CSV XLSX TXT PNG JPEG MB SAR KWD Diagnostics AR EN English Shift Enter Escape TARASUF'.split(
    ' ',
  ),
);
// FIFO is the approved accounting acronym in this exact inventory limitation,
// not a general exception for English anywhere in the Arabic interface.
const stockNotice =
  'لا يحسب تراصف تكلفة المخزون أو يطبق طريقة الوارد أولًا صادر أولًا، ولا يثبت ملكية المخزون.';
const stockNoticeSelector = '.directory-selected-scope > div > p:first-of-type';

async function visibleText(page, approvedStockNotice) {
  return page.evaluate(
    ({ approvedStockNotice, stockNoticeSelector }) => {
      const out = [];
      const rendered = (element) => {
        if (!element || element.closest('script, style, template'))
          return false;
        if (element instanceof HTMLOptionElement) {
          const select = element.closest('select');
          return element.selected && select && rendered(select);
        }
        for (
          let ancestor = element;
          ancestor;
          ancestor = ancestor.parentElement
        ) {
          if (ancestor.hasAttribute('hidden')) return false;
          const style = getComputedStyle(ancestor);
          if (
            style.display === 'none' ||
            ['hidden', 'collapse'].includes(style.visibility)
          )
            return false;
          if (ancestor instanceof HTMLDetailsElement && !ancestor.open) {
            const summary = ancestor.querySelector(':scope > summary');
            if (!summary?.contains(element)) return false;
          }
        }
        return [...element.getClientRects()].some(
          (rect) => rect.width > 0 && rect.height > 0,
        );
      };
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const element = node.parentElement;
        if (!rendered(element)) continue;
        let text = node.textContent.trim();
        if (
          approvedStockNotice &&
          element.matches(stockNoticeSelector) &&
          text === approvedStockNotice
        )
          text = text.replace(/\bFIFO\b/g, '');
        if (text) out.push(text);
      }
      for (const element of document.querySelectorAll(
        '[aria-label], [placeholder], [alt], [title]',
      )) {
        if (!rendered(element)) continue;
        for (const name of ['aria-label', 'placeholder', 'alt', 'title']) {
          const value = element.getAttribute(name);
          if (value?.trim()) out.push(value.trim());
        }
      }
      return out;
    },
    { approvedStockNotice, stockNoticeSelector },
  );
}

async function assertNoArabic(page, where) {
  const left = (await visibleText(page))
    .map((text) =>
      allowedArabic.reduce((value, data) => value.split(data).join(''), text),
    )
    .filter((text) => ARABIC.test(text));
  assert.deepEqual(left, [], `untranslated Arabic in English mode (${where})`);
}

async function assertNoStrayEnglish(page, where) {
  const originalDomain = await page
    .locator('select[data-reconciliation-type-select]')
    .inputValue();
  await openDomainWorkspace(page, 'stock', {
    advanced: false,
    requiredSources: false,
  });
  const stockLimit = page.locator(stockNoticeSelector);
  assert.equal(
    await stockLimit.count(),
    1,
    'one inventory-directory limitation',
  );
  const stockSummary = page.locator('.directory-selected-scope > summary');
  assert.equal(
    await stockLimit.isVisible(),
    false,
    'inventory scope starts collapsed',
  );
  const directory = page.locator('[data-domain-navigation]');
  const compactHeight = await directory.evaluate((node) => node.offsetHeight);
  assert.equal(await stockSummary.getAttribute('aria-label'), 'حدود التسوية');
  assert.equal(
    (await stockSummary.innerText()).trim(),
    '',
    'icon-only trigger',
  );
  await stockSummary.focus();
  await page.keyboard.press('Space');
  assert.equal(await stockLimit.isVisible(), true, 'keyboard opens limits');
  assert.equal(
    await directory.evaluate((node) => node.offsetHeight),
    compactHeight,
    'opening limits does not displace the workspace',
  );
  await page.keyboard.press('Escape');
  assert.equal(await stockLimit.isVisible(), false, 'Escape closes limits');
  assert.equal(
    await stockSummary.evaluate((node) => node === document.activeElement),
    true,
    'focus stays on the disclosure after Escape',
  );
  await stockSummary.click();
  try {
    assert.equal(
      await stockLimit.isVisible(),
      true,
      'inventory scope opens on demand',
    );
    assert.equal(
      await stockLimit.innerText(),
      stockNotice,
      'the exact approved Arabic inventory boundary remains visible',
    );
    const words = (await visibleText(page, stockNotice))
      // Source row IDs (supplier:0:2) and the sample's own Latin data are data,
      // not interface copy.
      .map(withoutData)
      .flatMap((text) => text.match(/[A-Za-z]{2,}/g) ?? [])
      .filter((word) => !allowedLatin.has(word));
    const sampleLatin = new Set(
      demoFiles.flatMap((file) =>
        file.sheets.flatMap((sheet) =>
          [sheet.name, ...sheet.rows.flat()].flatMap(
            (text) => text.match(/[A-Za-z]{2,}/g) ?? [],
          ),
        ),
      ),
    );
    assert.deepEqual(
      [...new Set(words.filter((word) => !sampleLatin.has(word)))],
      [],
      `English words in Arabic mode (${where})`,
    );
  } finally {
    await stockSummary.click();
    assert.equal(
      await stockLimit.isVisible(),
      false,
      'inventory scope closes again',
    );
    await openDomainWorkspace(page, originalDomain, {
      advanced: false,
      requiredSources: false,
    });
  }
  // Also inspect the original live supplier/review view after returning; its
  // session and selected tab must survive the stock boundary inspection.
  const originalWords = (await visibleText(page))
    .map(withoutData)
    .flatMap((text) => text.match(/[A-Za-z]{2,}/g) ?? []);
  const sampleLatin = new Set(
    demoFiles.flatMap((file) =>
      file.sheets.flatMap((sheet) =>
        [sheet.name, ...sheet.rows.flat()].flatMap(
          (text) => text.match(/[A-Za-z]{2,}/g) ?? [],
        ),
      ),
    ),
  );
  assert.deepEqual(
    [
      ...new Set(
        originalWords.filter(
          (word) => !allowedLatin.has(word) && !sampleLatin.has(word),
        ),
      ),
    ],
    [],
    `English words in original Arabic mode (${where})`,
  );
}

async function documentLanguage(page) {
  return page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    stored: localStorage.getItem('tarasuf.lang'),
    title: document.title,
  }));
}

async function metrics(page) {
  return [
    ...(await page.locator('.metric strong').allInnerTexts()),
    // The balance difference, which the alignment strip says as its gap and
    // the figure grid no longer repeats (UX-4).
    await stripGap(page.locator(':has(> .metric-grid)')),
  ];
}

async function switchTo(page, code) {
  await page
    .getByRole('group', {
      name: code === 'en' ? 'لغة الواجهة' : 'Interface language',
    })
    .getByRole('button', { name: new RegExp(`^${code.toUpperCase()}\\b`) })
    .click();
  await page.waitForFunction(
    (lang) => document.documentElement.lang === lang,
    code,
  );
}

export async function verifyLanguages(page, url) {
  await page.goto(url);
  await page.evaluate(() => localStorage.removeItem('tarasuf.lang'));
  await page.reload();
  await page.getByRole('button', { name: 'جرّب المثال', exact: true }).waitFor();
  await page.waitForFunction(
    () => !document.body.innerText.includes('جارٍ تجهيز أداة المقارنة'),
  );
  // Arabic is the default, right to left, with the switcher in the header.
  assert.deepEqual(
    { ...(await documentLanguage(page)), title: undefined },
    { lang: 'ar', dir: 'rtl', stored: null, title: undefined },
  );
  const group = page.getByRole('group', { name: 'لغة الواجهة' });
  assert.equal(
    await group.getByRole('button', { pressed: true }).getAttribute('lang'),
    'ar',
  );
  await assertNoStrayEnglish(page, 'Arabic landing');

  // Reach the review workspace in Arabic, with an assistant answer on screen.
  await page.getByRole('button', { name: 'جرّب المثال', exact: true }).click();
  await page.getByRole('button', { name: 'قارن السجلين', exact: true }).click();
  await page.getByRole('heading', { name: 'مساحة المراجعة' }).waitFor();
  await page
    .getByRole('button', { name: 'مساعد فهم النتيجة', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'لماذا يوجد فرق في الأرصدة؟', exact: true })
    .click();
  await page.getByText('فرق الأرصدة الفعلي', { exact: false }).waitFor();
  await page
    .getByRole('tab', { name: 'يحتاج مراجعة (2)', exact: true })
    .click();
  const arabicMetrics = await metrics(page);
  const arabicRows = await page.locator('tbody tr').count();
  await assertNoStrayEnglish(page, 'Arabic review');

  // Switching keeps the session exactly where it was.
  await switchTo(page, 'en');
  const english = await documentLanguage(page);
  assert.deepEqual(
    { lang: english.lang, dir: english.dir, stored: english.stored },
    { lang: 'en', dir: 'ltr', stored: 'en' },
  );
  assert.equal(english.title, 'Tarasuf | Accounting reconciliation');
  await page.getByRole('heading', { name: 'Review workspace' }).waitFor();
  // The English display headings of the shared first page, in the Latin
  // display face at its one weight, unclipped at 320, 390 and 1440 (UX-8).
  await verifyDisplayTypography(page);
  assert.deepEqual(
    await metrics(page),
    arabicMetrics,
    'same result in English',
  );
  assert.equal(await page.locator('tbody tr').count(), arabicRows);
  assert.equal(
    await page
      .getByRole('tab', { name: 'Needs Review (2)', exact: true })
      .getAttribute('aria-selected'),
    'true',
    'the selected tab survives the switch',
  );
  const answer = await page
    .locator('[aria-live="polite"][aria-relevant="additions"]:visible')
    .innerText();
  assert.ok(
    answer.includes('Why is there a difference in the balances?'),
    answer,
  );
  assert.ok(answer.includes('Actual balance difference'), answer);
  assert.ok(answer.includes('3,500.00'), answer);
  await assertNoArabic(page, 'review');
  await page.screenshot({ path: 'work/qa/english-review.png', fullPage: true });
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      ),
      false,
      `English review overflows at ${width}px`,
    );
  }
  await page.setViewportSize({ width: 1440, height: 1050 });

  // Case details and the workpaper flow work in English.
  await page
    .getByRole('button', { name: 'Case details', exact: true })
    .first()
    .click();
  await page.getByRole('region', { name: 'Transaction review' }).waitFor();
  await assertNoArabic(page, 'case details');
  await page.getByRole('button', { name: 'Prepare the workpaper' }).click();
  await page
    .getByRole('textbox', { name: 'Review notes', exact: true })
    .fill('Synthetic test — English');
  await assertNoArabic(page, 'workpaper');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Excel draft' }).click();
  const workbook = new ExcelJS.Workbook();
  const englishDraft = await (await downloadEvent).path();
  await workbook.xlsx.readFile(englishDraft);
  // The workpaper is the same audit record in either language, after the
  // reconciliation sheet in the interface's language (UX-6(b)).
  assert.equal(workbook.worksheets[0].name, 'Reconciliation sheet');
  assert.equal(workbook.worksheets[1].name, 'Summary');
  assert.equal(workbook.getWorksheet('Matches').rowCount, 3);
  await page
    .getByRole('status')
    .filter({ hasText: 'The workpaper is ready' })
    .waitFor();
  // The sheet says what the page says; nothing was decided in this run. The
  // checker reads the same download in CI.
  await copyFile(englishDraft, 'work/qa/supplier-draft-en.xlsx');
  await supplierSheetSaysScreen(page, {
    file: 'work/qa/supplier-draft-en.xlsx',
    lang: 'en',
    result: page,
    decisions: [],
  });

  // Right to left again, with the notes and step intact.
  await switchTo(page, 'ar');
  assert.equal((await documentLanguage(page)).dir, 'rtl');
  assert.equal(
    await page
      .getByRole('textbox', { name: 'ملاحظات المراجعة', exact: true })
      .inputValue(),
    'Synthetic test — English',
  );
  await page
    .getByRole('status')
    .filter({ hasText: 'ورقة العمل جاهزة' })
    .waitFor();

  // The choice is remembered, and the landing reads fully in English.
  await switchTo(page, 'en');
  page.once('dialog', (dialog) => dialog.accept());
  await page.reload();
  await page
    .getByRole('button', { name: 'Try the sample', exact: true })
    .waitFor();
  assert.deepEqual(
    { ...(await documentLanguage(page)), title: undefined },
    { lang: 'en', dir: 'ltr', stored: 'en', title: undefined },
  );
  await assertNoArabic(page, 'landing');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2,
      ),
      false,
      `English layout overflows at ${width}px`,
    );
    await page.screenshot({
      path: `work/qa/english-landing-${width}.png`,
      fullPage: width === 390,
    });
  }
  await page.evaluate(() => localStorage.removeItem('tarasuf.lang'));
}
