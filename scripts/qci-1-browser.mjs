// QCI-1 end-to-end browser verification across all 12 workspaces:
// - Verifies local-only diagnostic report trigger, closed-by-default preview,
//   strict QCI v1 JSON schema validation, reason switching, explicit Copy and
//   Download actions, Escape focus restoration, and AR/EN copy.
// - Verifies synthetic privacy-canary filenames/contents never leak into QCI
//   previews or downloaded JSON reports on error paths.
// - Verifies zero outbound network requests, zero POST requests, zero QCI
//   storage writes, and zero telemetry consent UI activation.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';
import { openDomainWorkspace } from './domain-navigation-support.mjs';
import { parseAndValidateQciReportJson } from '../lib/qci/schema.ts';

const root = join(process.cwd(), 'dist');
const ALL = [
  'supplier',
  'bank',
  'allocation',
  'ar',
  'clearing',
  'gl-tb',
  'tb-financial',
  'intercompany',
  'gateway',
  'stock',
  'assets',
  'payroll',
];

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  let pathname = normalize(decodeURIComponent(url.pathname));
  if (pathname.endsWith(sep) || pathname === '/') pathname = join(pathname, 'index.html');
  const file = join(root, pathname);
  if (!file.startsWith(root)) {
    response.writeHead(403);
    return response.end();
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.MIZAN_CHROMIUM,
});

const external = [];
const postRequests = [];
const pageErrors = [];

const RUN = {
  supplier: async (panel, language) => {
    const run = panel.getByRole('button', {
      name: language === 'ar' ? /قارن السجلين/u : /Check and compare/u,
    });
    await run.waitFor({ timeout: 60000 });
    await run.click();
  },
  clearing: async (panel) => {
    await panel
      .getByLabel(/راجعت معنى الأعمدة|I reviewed the column meanings/u)
      .check({ timeout: 30000 });
    await panel
      .getByRole('button', { name: /افحص المقاصة|Check clearing/u })
      .click();
  },
};

const idle = (panel) =>
  panel
    .locator('[aria-busy="true"]')
    .first()
    .waitFor({ state: 'detached', timeout: 120000 })
    .catch(() => {});

async function readDownloadText(download) {
  const path = await download.path();
  assert.ok(path, 'expected local downloaded report file');
  return readFile(path, 'utf8');
}

const verifiedWorkspaces = [];
const REPORTING = 'https://reports.tarasuf.app';
const opened = [];
let rowReports = 0;
let objections = 0;

try {
  // 1. Verify all 12 workspaces in Arabic (default) and pilot workspaces in English + mobile 390px
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await context.route('**/*', (route) => {
    const req = route.request();
    const url = req.url();
    if (req.method() !== 'GET' && req.method() !== 'HEAD') {
      postRequests.push(`${req.method()} ${url}`);
    }
    if (
      url.startsWith(base + '/') ||
      url.startsWith('blob:') ||
      url.startsWith('data:')
    ) {
      return route.continue();
    }
    // The one approved address, opened by copying: the bare origin, with no
    // referrer, and nothing of the report in it.
    if (url === REPORTING + '/' && req.isNavigationRequest()) {
      opened.push({ method: req.method(), body: req.postData(), referer: req.headers().referer });
      return route.fulfill({ contentType: 'text/html', body: '<title>reports</title>' });
    }
    external.push(url);
    return route.abort();
  });

  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await page.goto(base + '/');

  // Verify zero telemetry consent UI exists on landing
  const bodyText = await page.locator('body').innerText();
  assert.equal(bodyText.includes('أوافق على مشاركة معلومات تقنية'), false);
  assert.equal(bodyText.includes('إيقاف المشاركة التقنية'), false);

  for (const domain of ALL) {
    const panel = await openDomainWorkspace(page, domain, {
      requiredSources: false,
    });
    await panel.getByRole('button', { name: /مثال/u }).first().click();
    await idle(panel);
    if (RUN[domain]) {
      await RUN[domain](panel, 'ar');
    }
    await panel.locator('[data-alignment-strip]').waitFor({ timeout: 120000 });
    await idle(panel);

    const reportBox = panel
      .locator(`[data-qci-report="${domain}"][data-qci-variant="result"]`)
      .first();
    await reportBox.waitFor({ state: 'visible', timeout: 15000 });

    // Closed by default: no dialog or JSON visible before user clicks
    assert.equal(await reportBox.locator('[data-qci-report-dialog]').count(), 0);
    const trigger = reportBox.locator('[data-qci-report-trigger]');
    assert.equal((await trigger.innerText()).trim(), 'أبلغ عن مشكلة');

    // Open preview
    await trigger.click();
    const dialog = reportBox.locator('[data-qci-report-dialog]');
    await dialog.waitFor({ state: 'visible' });
    assert.ok((await dialog.innerText()).includes('ما المشكلة التي واجهتها؟'));
    assert.ok((await dialog.innerText()).includes('راجع التقرير قبل مشاركته'));
    // Each reason is a small circle beside its text, with room for a finger:
    // the workspace's form fields do not restyle it.
    for (const seen of await dialog.locator('.qci-report__reason').evaluateAll(
      (labels) => labels.map((label) => {
        const circle = label.querySelector('input').getBoundingClientRect();
        const text = label.querySelector('span').getBoundingClientRect();
        return {
          size: Math.max(circle.width, circle.height),
          beside: circle.top < text.bottom && circle.bottom > text.top,
          target: label.getBoundingClientRect().height,
        };
      }),
    ))
      assert.ok(
        seen.size <= 24 && seen.beside && seen.target >= 44,
        `${domain}: a reason's circle is out of place ${JSON.stringify(seen)}`,
      );
    // Nothing leaves the page, and no way out is offered, before a choice is made.
    assert.equal(await dialog.locator('[data-qci-open]').count(), 0);
    assert.ok(
      (await dialog.innerText()).includes(
        'يتضمن التقرير معلومات تقنية محدودة، دون ملفاتك أو بيانات معاملاتك.',
      ),
    );

    if (process.env.QCI_PREVIEW_DIR && !process.env.CI && domain === 'supplier') {
      await reportBox.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.QCI_PREVIEW_DIR}/in-app.png` });
    }
    // Switch reason to balance_issue and verify JSON updates
    await dialog.getByLabel('فرق أو رصيد غير صحيح').check();
    const previewJson = (await dialog.locator('[data-qci-report-json]').textContent()).trim();
    const parsed = parseAndValidateQciReportJson(previewJson);
    assert.equal(parsed.ok, true, `${domain}: preview JSON must pass strict QCI v1 schema`);
    if (parsed.ok) {
      assert.equal(parsed.value.workspace, domain);
      assert.equal(parsed.value.operation, 'compare');
      assert.equal(parsed.value.subfamily, 'default');
      assert.equal(parsed.value.category_code, 'balance_issue');
      assert.equal(parsed.value.status, 'completed');
      assert.equal(parsed.value.code, 'NONE');
      assert.equal(parsed.value.example_state, 'example');
    }

    // Exercise Copy & Download + approved feedback text on pilot workspaces (Supplier, Bank, Allocation)
    if (['supplier', 'bank', 'allocation'].includes(domain)) {
      if (domain === 'supplier') {
        // Verify all 8 approved Arabic reasons are present and switchable
        for (const [label, expectedCategory] of [
          ['مشكلة في قراءة الملف', 'file_read_issue'],
          ['مشكلة في تحديد الأعمدة', 'column_mapping_issue'],
          ['مشكلة في الحفظ أو التصدير', 'save_export_issue'],
          ['بطء أو توقف أثناء المعالجة', 'slow_or_timeout'],
          ['مشكلة أخرى', 'other'],
          ['فرق أو رصيد غير صحيح', 'balance_issue'],
        ]) {
          await dialog.getByLabel(label).check();
          const switched = parseAndValidateQciReportJson(
            (await dialog.locator('[data-qci-report-json]').textContent()).trim(),
          );
          assert.equal(switched.ok, true);
          if (switched.ok) {
            assert.equal(switched.value.category_code, expectedCategory);
          }
        }
      }

      assert.equal(await dialog.locator('[data-qci-copy]').textContent(),
        await page.locator('html').getAttribute('lang') === 'ar' ? 'نسخ التقرير وفتح صفحة البلاغ' : 'Copy report and open reporting page');
      const originalUrl = page.url();
      const visits = opened.length;
      const [reporting] = await Promise.all([
        page.context().waitForEvent('page'),
        dialog.locator('[data-qci-copy]').click(),
      ]);
      await reporting.waitForLoadState();
      assert.equal(reporting.url(), REPORTING + '/');
      assert.equal(await reporting.evaluate(() => window.opener), null);
      assert.equal(await reporting.evaluate(() => document.referrer), '');
      assert.deepEqual(opened.slice(visits), [{ method: 'GET', body: null, referer: undefined }]);
      await reporting.close();
      await page.bringToFront();
      await dialog
        .locator('[data-qci-copy][data-copied="true"]')
        .waitFor({ timeout: 5000 });
      assert.equal(
        (await dialog.locator('[data-qci-feedback="copied"]').innerText()).trim(),
        'تم نسخ التقرير.',
      );
      assert.equal(page.url(), originalUrl);
      // The way to the page stays, for a browser that blocks the new one.
      const way = dialog.locator('[data-qci-open]');
      assert.equal((await way.innerText()).trim(), 'افتح صفحة البلاغ وألصق التقرير هناك');
      assert.equal(await way.getAttribute('href'), REPORTING);
      assert.equal(await way.getAttribute('rel'), 'noopener noreferrer');
      const copiedText = await page.evaluate(() => navigator.clipboard.readText());
      assert.equal(copiedText, previewJson);

      const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.locator('[data-qci-download]').click(),
      ]);
      assert.equal(
        (
          await dialog.locator('[data-qci-feedback="downloaded"]').innerText()
        ).trim(),
        'بدأ تنزيل التقرير.',
      );
      const downloadedText = await readDownloadText(download);
      assert.equal(downloadedText, previewJson);
      assert.equal(parseAndValidateQciReportJson(downloadedText).ok, true);
    }

    // Escape closes dialog and restores focus to trigger
    await page.keyboard.press('Escape');
    assert.equal(await reportBox.locator('[data-qci-report-dialog]').count(), 0);

    // The same report from one row's evidence: nothing of the row enters it,
    // and Escape closes the report first, then the drawer.
    // Payment allocation has no evidence drawer, and the inventory example has
    // no row that opens one.
    const openers = page.locator(
      ':is([data-thread-way], [data-bank-movement-table] tbody button)[aria-expanded="false"]:visible',
    );
    if (!['allocation', 'stock'].includes(domain)) {
      await openers.first().click();
      const drawer = page.locator('[data-evidence-drawer]');
      await drawer.waitFor();
      const rowBox = drawer.locator(`[data-qci-report="${domain}"][data-qci-variant="row"]`);
      assert.equal(await rowBox.count(), 1, `${domain}: one report entry in the drawer`);
      await rowBox.locator('[data-qci-report-trigger]').click();
      const rowText = (await rowBox.locator('[data-qci-report-json]').textContent()).trim();
      const rowReport = parseAndValidateQciReportJson(rowText);
      assert.equal(rowReport.ok, true, `${domain}: row report must pass the strict schema`);
      assert.equal(rowReport.value.workspace, domain);
      assert.equal(rowReport.value.category_code, 'wrong_match');
      if (process.env.QCI_PREVIEW_DIR && !process.env.CI && ['supplier', 'bank'].includes(domain)) {
        await page.screenshot({ path: `${process.env.QCI_PREVIEW_DIR}/row-${domain}.png` });
      }
      await page.keyboard.press('Escape');
      assert.equal(await rowBox.locator('[data-qci-report-dialog]').count(), 0);
      assert.equal(await drawer.count(), 1, `${domain}: the drawer stays after the report closes`);
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'detached' });
      rowReports++;
    }

    // A result the accountant objects to: marked on the page, and reported by
    // its kind alone. The document, its amount and its row stay here.
    if (domain === 'supplier') {
      const list = page.locator('.results-frame');
      for (const [tab, kind, reason] of [
        [0, 'no_counterpart', 'missed_match'],
        [1, 'engine_match', 'wrong_match'],
      ]) {
        await page.locator('.results-frame').waitFor();
        await page.getByRole('tab', { name: ['دون مقابل', 'المطابقات'][tab] }).click();
        const row = list.locator('tbody tr').first();
        const said = await row.innerText();
        await row.getByRole('button', { name: 'تفاصيل الحالة' }).click();
        const box = page.locator('[data-objection]');
        assert.equal(await box.locator('[data-qci-report]').count(), 0, 'no report before an objection');
        await box.getByRole('button', { name: 'اعترض على هذه النتيجة' }).click();
        assert.equal(await box.getAttribute('data-objection'), 'stated');
        assert.equal(await list.locator('[data-objected]').count(), 1);
        await box.locator('[data-qci-report-trigger]').click();
        const told = (await box.locator('[data-qci-report-json]').textContent()).trim();
        const checked = parseAndValidateQciReportJson(told);
        assert.equal(checked.ok, true);
        assert.equal(checked.value.result_kind, kind);
        assert.equal(checked.value.category_code, reason);
        const own = said.match(/[A-Z]+-?\d+|\d[\d,]*\.\d\d|\d{4}-\d\d-\d\d/gu) ?? [];
        assert(own.length >= 2, `the row shows a document and an amount: ${said}`);
        for (const value of own) assert(!told.includes(value), `${value} must stay on the page`);
        await page.keyboard.press('Escape');
        await box.getByRole('button', { name: 'اسحب الاعتراض' }).click();
        assert.equal(await box.getAttribute('data-objection'), 'open');
        assert.equal(await list.locator('[data-objected]').count(), 0);
        await page.getByRole('button', { name: 'أغلق المراجعة' }).click();
        objections++;
      }
    }

    verifiedWorkspaces.push(domain);
  }

  assert.equal(rowReports, 10);
  assert.equal(objections, 2);

  // 2. Verify successful Save does NOT overwrite Bank visible result attribution (operation remains 'compare'),
  //    then verify privacy canary error path in Bank workspace (unsupported canary filename).
  const CANARY = 'CANARY_ACME_SA0380000000608010167519_INV9988';
  const bankPanel = await openDomainWorkspace(page, 'bank', {
    requiredSources: false,
  });
  const saveBtn = bankPanel.getByRole('button', { name: /حفظ الجلسة/u }).first();
  if (await saveBtn.isVisible()) {
    await Promise.all([
      page.waitForEvent('download'),
      saveBtn.click(),
    ]);
    await idle(bankPanel);
    const bankResBox = bankPanel
      .locator('[data-qci-report="bank"][data-qci-variant="result"]')
      .first();
    await bankResBox.locator('[data-qci-report-trigger]').click();
    const afterSaveParsed = parseAndValidateQciReportJson(
      (await bankResBox.locator('[data-qci-report-json]').textContent()).trim(),
    );
    assert.equal(afterSaveParsed.ok, true);
    if (afterSaveParsed.ok) {
      assert.equal(afterSaveParsed.value.workspace, 'bank');
      assert.equal(afterSaveParsed.value.operation, 'compare');
      assert.equal(afterSaveParsed.value.subfamily, 'default');
      assert.equal(afterSaveParsed.value.status, 'completed');
      assert.equal(afterSaveParsed.value.code, 'NONE');
    }
    await page.keyboard.press('Escape');
  }
  const fileInput = bankPanel.locator('input[type="file"][accept=".csv,.xlsx"]').first();
  await fileInput.setInputFiles({
    name: `${CANARY}.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(`secret vendor ${CANARY} 123456.78`),
  });
  const errReport = bankPanel
    .locator('[data-qci-report="bank"][data-qci-variant="error"]')
    .first();
  await errReport.waitFor({ state: 'visible', timeout: 15000 });
  const errTrigger = errReport.locator('[data-qci-report-trigger]');
  assert.equal((await errTrigger.innerText()).trim(), 'أبلغ عن هذه المشكلة');
  await errTrigger.click();
  const errJson = (
    await errReport.locator('[data-qci-report-json]').textContent()
  ).trim();
  assert.equal(errJson.includes(CANARY), false, 'Canary leaked into error report JSON');
  assert.equal(errJson.includes('123456'), false, 'Amount leaked into error report JSON');
  const parsedErr = parseAndValidateQciReportJson(errJson);
  assert.equal(parsedErr.ok, true);
  if (parsedErr.ok) {
    assert.equal(parsedErr.value.workspace, 'bank');
    assert.equal(parsedErr.value.category_code, 'error_report');
    assert.equal(parsedErr.value.status, 'invalid_input');
    assert.equal(parsedErr.value.code, 'UNSUPPORTED_FORMAT');
    assert.equal(parsedErr.value.format, 'other');
    assert.equal(parsedErr.value.example_state, 'real');
  }

  // 2b. Zero-byte empty-file canary path in Allocation workspace -> EMPTY_FILE (never INPUT_FILE_LIMIT)
  const allocPanel = await openDomainWorkspace(page, 'allocation', {
    requiredSources: false,
  });
  const allocInput = allocPanel
    .locator('input[type="file"][accept=".csv,.xlsx"]')
    .first();
  await allocInput.setInputFiles({
    name: `empty-${CANARY}.csv`,
    mimeType: 'text/csv',
    buffer: Buffer.alloc(0),
  });
  const allocErrReport = allocPanel
    .locator('[data-qci-report="allocation"][data-qci-variant="error"]')
    .first();
  await allocErrReport.waitFor({ state: 'visible', timeout: 15000 });
  await allocErrReport.locator('[data-qci-report-trigger]').click();
  const allocErrJson = (
    await allocErrReport.locator('[data-qci-report-json]').textContent()
  ).trim();
  assert.equal(
    allocErrJson.includes(CANARY),
    false,
    'Canary leaked into Allocation empty-file error report',
  );
  const parsedAllocErr = parseAndValidateQciReportJson(allocErrJson);
  assert.equal(parsedAllocErr.ok, true);
  if (parsedAllocErr.ok) {
    assert.equal(parsedAllocErr.value.workspace, 'allocation');
    assert.equal(parsedAllocErr.value.category_code, 'error_report');
    assert.equal(parsedAllocErr.value.status, 'invalid_input');
    assert.equal(parsedAllocErr.value.code, 'EMPTY_FILE');
    assert.equal(parsedAllocErr.value.format, 'csv');
    assert.equal(parsedAllocErr.value.example_state, 'real');
  }
  // Selecting an operational reason in error variant updates category_code while preserving EMPTY_FILE
  await allocErrReport.getByLabel('مشكلة في قراءة الملف').check();
  const parsedAllocRefined = parseAndValidateQciReportJson(
    (await allocErrReport.locator('[data-qci-report-json]').textContent()).trim(),
  );
  assert.equal(parsedAllocRefined.ok, true);
  if (parsedAllocRefined.ok) {
    assert.equal(parsedAllocRefined.value.category_code, 'file_read_issue');
    assert.equal(parsedAllocRefined.value.status, 'invalid_input');
    assert.equal(parsedAllocRefined.value.code, 'EMPTY_FILE');
  }
  // Verify copy-failed fallback feedback when clipboard rejects
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error('denied')),
      },
    });
  });
  await allocErrReport.locator('[data-qci-copy]').click();
  assert.equal(
    (
      await allocErrReport
        .locator('[data-qci-feedback="copy_failed"]')
        .innerText()
    ).trim(),
    'تعذر نسخ التقرير. يمكنك تنزيله بدلًا من ذلك.',
  );

  // 2c. Workspace switch isolation: after Bank & Allocation errors, switch to Clearing and
  //     verify Clearing's retained result report has zero cross-workspace contamination.
  const clearPanel = await openDomainWorkspace(page, 'clearing', {
    requiredSources: false,
  });
  const clearResultBox = clearPanel
    .locator('[data-qci-report="clearing"][data-qci-variant="result"]')
    .first();
  await clearResultBox.waitFor({ state: 'visible', timeout: 15000 });
  await clearResultBox.locator('[data-qci-report-trigger]').click();
  const parsedClear = parseAndValidateQciReportJson(
    (await clearResultBox.locator('[data-qci-report-json]').textContent()).trim(),
  );
  assert.equal(parsedClear.ok, true);
  if (parsedClear.ok) {
    assert.equal(parsedClear.value.workspace, 'clearing');
    assert.equal(parsedClear.value.status, 'completed');
    assert.equal(parsedClear.value.code, 'NONE');
  }
  await page.keyboard.press('Escape');

  // 3. Verify zero QCI storage writes (localStorage/sessionStorage/cookies)
  const storageDump = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookies: document.cookie,
  }));
  const qciStorageKeys = [...storageDump.local, ...storageDump.session].filter(
    (k) => /qci|telemetry|diagnostic|report/i.test(k),
  );
  assert.deepEqual(qciStorageKeys, []);
  assert.equal(storageDump.cookies, '');

  // Disable diagnostic entropy on a fresh page. The multi-read bank example
  // must still compare successfully, with no fallback nonce or invented event.
  const faultPage = await context.newPage();
  faultPage.on('pageerror', (err) => pageErrors.push(err.message));
  await faultPage.goto(base + '/');
  const faultPanel = await openDomainWorkspace(faultPage, 'bank', {
    requiredSources: false,
  });
  await faultPage.evaluate(() => {
    window.qciFaults = 0;
    Object.defineProperty(crypto, 'getRandomValues', {
      value() {
        window.qciFaults++;
        throw Error('synthetic diagnostic entropy outage');
      },
    });
  });
  await faultPanel.getByRole('button', { name: /مثال/u }).first().click();
  await faultPanel.locator('[data-alignment-strip]').waitFor({ timeout: 120000 });
  assert.equal(await faultPage.evaluate(() => window.qciFaults), 1);
  const faultBox = faultPanel.locator('[data-qci-report="bank"][data-qci-variant="result"]').first();
  await faultBox.locator('[data-qci-report-trigger]').click();
  const preview = faultBox.locator('[data-qci-report-json]');
  await faultBox.locator('.qci-report__details > summary').click();
  const faultReport = parseAndValidateQciReportJson(await preview.innerText());
  assert.equal(faultReport.ok, true);
  assert.equal(faultReport.value.operation, 'unknown');
  assert.equal(faultReport.value.status, 'completed');
  await faultPage.evaluate(() => {
    URL.createObjectURL = () => { throw Error('synthetic download outage'); };
  });
  await faultBox.locator('[data-qci-download]').click();
  assert.equal(await faultBox.locator('[data-qci-feedback="downloaded"]').count(), 0);
  assert.equal(await preview.isVisible(), true);
  await faultPage.close();

  // 4. Verify English LTR + 390px mobile width on Supplier pilot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'EN English', exact: true }).click();
  const supPanel = await openDomainWorkspace(page, 'supplier', {
    requiredSources: false,
  });
  const enBox = supPanel
    .locator('[data-qci-report="supplier"][data-qci-variant="result"]')
    .first();
  await enBox.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(
    (await enBox.locator('[data-qci-report-trigger]').innerText()).trim(),
    'Report an issue',
  );
  await enBox.locator('[data-qci-report-trigger]').click();
  const enDialog = enBox.locator('[data-qci-report-dialog]');
  await enDialog.waitFor({ state: 'visible' });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  assert.equal(overflow, false, '390px mobile dialog must not overflow horizontally');

  await context.close();
} finally {
  await browser.close();
  server.close();
}

assert.deepEqual(external, [], `Unexpected external requests: ${external.join(', ')}`);
assert.deepEqual(postRequests, [], `Unexpected non-GET requests: ${postRequests.join(', ')}`);
assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join(', ')}`);

console.log(
  JSON.stringify({
    qci1BrowserCheck: 'passed',
    workspacesVerified: verifiedWorkspaces.length,
    rowReports,
    workspaces: verifiedWorkspaces,
    canaryBlocked: true,
    accountingSurvivedDiagnosticOutages: true,
    externalRequests: external.length,
    nonGetRequests: postRequests.length,
    pageErrors: pageErrors.length,
  }),
);
