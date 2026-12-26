import {
  buildQciDiagnosticReport, parseAndValidateQciReportJson, validateQciDiagnosticReport,
} from '/schema.js';
import {
  announce, button, catalogue, code, display, el, field, form, group, isolate, note,
  post, section, text,
} from './i18n.js';
import { privacy } from './privacy.js';

const copy = {
  reports: ['بلاغات تراصف', 'Tarasuf reports'],
  report: ['أبلغ عن مشكلة', 'Report an issue'],
  follow: ['متابعة بلاغ', 'Track a report'],
  intro: ['الإبلاغ اختياري. ألصق التقرير المنسوخ من تراصف لمعاينته دون إرسال.', 'Reporting is optional. Paste the report copied from Tarasuf to preview it without sending.'],
  privacy: ['يتضمن التقرير معلومات تقنية محدودة، دون ملفاتك أو بيانات معاملاتك.', 'This report includes limited technical information, without your files or transaction data.'],
  retention: ['يُحذف البلاغ وتنتهي المتابعة بعد 90 يومًا من الإرسال أو 30 يومًا من أول إغلاق، أيهما أسبق. يمكنك حذفه قبل ذلك.', 'Reports and tracking expire 90 days after submission or 30 days after first closure, whichever comes first. You can delete earlier.'],
  paste: ['تقرير تراصف', 'Tarasuf report'],
  pasteAction: ['ألصق التقرير', 'Paste report'],
  pasteBlocked: ['لم يسمح المتصفح باللصق. ألصق التقرير في الحقل.', 'The browser did not allow pasting. Paste the report into the field.'],
  hint: ['لا تُدخل أسماء أو بيانات مالية.', 'Do not enter names or financial data.'],
  preview: ['معاينة البلاغ', 'Preview report'],
  invalid: ['لم نتعرف على التقرير. انسخه كاملًا من الإصدار المدعوم، دون إضافات.', 'Report not recognised. Copy the complete report from the supported version without edits.'],
  manual: ['تعذر تشغيل التطبيق', 'The app did not start'],
  manualHint: ['يمكنك الإبلاغ عن تعذر تشغيل هذا الإصدار دون نسخ تقرير.', 'You can report a startup failure for this version without copying a report.'],
  manualCheck: ['أؤكد أنني لم أتمكن من تشغيل الإصدار', 'I could not start version'],
  back: ['العودة', 'Back'],
  cancel: ['إلغاء', 'Cancel'],
  reviewReport: ['راجع التقرير قبل مشاركته', 'Review before sharing'],
  allDetails: ['اعرض كل ما سيُرسل في التقرير', 'Show the complete report to be sent'],
  consent: ['بالضغط على الزر توافق على مشاركة هذا التقرير فقط لمراجعة المشكلة وإصلاحها.', 'By pressing the button you agree to share this report only to investigate and fix the issue.'],
  send: ['أوافق وأرسل البلاغ', 'Agree and send'],
  failed: ['لم يصل التأكيد. تحقّق من الحالة أو أعد المحاولة بالرمز نفسه.', 'No confirmation. Check the status or retry with the same code.'],
  duplicate: ['تعذّر تأكيد الطلب. تحقق من حالة البلاغ قبل إعادة الإرسال.', 'Request not confirmed. Check report status before resubmitting.'],
  prepareFailed: ['تعذّر إنشاء رمز آمن على هذا الجهاز. لم يُرسل البلاغ.', 'Could not create a secure receipt on this device. Nothing was sent.'],
  protect: ['من يملك الرمزين يستطيع متابعة البلاغ وحذفه.', 'Anyone with both codes can track and delete the report.'],
  copyReceipt: ['نسخ بيانات المتابعة', 'Copy receipt'],
  downloadReceipt: ['تنزيل ملف نصي', 'Download text file'],
  copied: ['نُسخت البيانات. احفظها في مكان آمن.', 'Receipt copied. Save it securely.'],
  downloading: ['طُلب التنزيل. تحقّق من حفظ الملف.', 'Download requested. Check that the file was saved.'],
  saveFailed: ['تعذّر ذلك. احفظ الرمزين يدويًا.', 'Action unavailable. Save both codes manually.'],
  retry: ['إعادة المحاولة بالرمز نفسه', 'Retry with the same code'],
  received: ['وصل بلاغك', 'Report received'],
  secure: ['شكرًا لك. إن أردت متابعة البلاغ أو حذفه لاحقًا فاحفظ الرمزين الآن. لا يمكن استعادتهما بعد مغادرة الصفحة.', 'Thank you. To track or delete the report later, save both codes now. They cannot be recovered after you leave.'],
  id: ['رمز المتابعة', 'Tracking code'],
  secret: ['رمز الأمان', 'Security code'],
  done: ['انتهيت', 'Done'],
  credentials: ['ألصق بيانات المتابعة في الحقل الأول أو أدخل الرمزين.', 'Paste the receipt into the first field or enter both codes.'],
  check: ['عرض الحالة', 'Check status'],
  missing: ['تعذر العثور على بلاغ نشط. تحقق من الرمزين ومدة المتابعة.', 'No active report found. Check both values and the tracking period.'],
  current: ['حالة البلاغ', 'Report status'],
  remove: ['حذف البلاغ', 'Delete report'],
  confirm: ['هل تريد حذف البلاغ نهائيًا؟ ستنتهي المتابعة ولا يمكن التراجع.', 'Permanently delete this report? Tracking will end. This cannot be undone.'],
  confirmAction: ['تأكيد الحذف', 'Confirm deletion'],
  deleted: ['حُذف البلاغ وانتهت المتابعة.', 'The report has been deleted and tracking has ended.'],
};
const t = catalogue(copy);

let draft = null;
let admission = null;
let warning = null;
let expired = false;
let receipt = null;
let view = 'report';

function clear() {
  draft = admission = receipt = null;
  warning = null;
  expired = false;
}

function go(next) {
  clear();
  view = next;
  render();
}

function submit(label, disabled = false, kind = 'primary') {
  return el('button', { type: 'submit', disabled, class: kind }, t(label));
}

const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
const url64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const hash = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));

async function preview(report) {
  const checked = validateQciDiagnosticReport(report);
  if (!checked.ok) return announce(t('invalid'));
  const candidate = checked.value;
  draft = candidate;
  try {
    const key = 'v2.' + Math.floor(Date.now() / 86400000) + '.' + hex(crypto.getRandomValues(new Uint8Array(16)));
    const secret = url64(crypto.getRandomValues(new Uint8Array(32)));
    const id = url64((await hash('receipt-v2\0' + key)).subarray(0, 16));
    const verifier = hex(await hash('followup\0' + id + '\0' + secret));
    if (draft !== candidate) return; // a newer preview, navigation or pagehide won
    receipt = { id, secret };
    admission = { key, verifier };
    view = 'preview';
    render();
  } catch {
    if (draft === candidate) {
      clear();
      announce(t('prepareFailed'));
    }
  }
}

function intake(content) {
  const input = el('textarea', {
    input: event => {
      // Only preview the complete, validated value. Pasting never grants consent.
      draft = null;
      if (event.inputType !== 'insertFromPaste') return;
      const parsed = parseAndValidateQciReportJson(input.value);
      if (parsed.ok) {
        input.value = '';
        void preview(parsed.value);
      }
    },
    id: 'report', dir: 'ltr', rows: 5, autocomplete: 'off', spellcheck: false,
    autocorrect: 'off', autocapitalize: 'off', 'aria-describedby': 'hint',
  });
  input.value = content;
  // One explicit press reads the clipboard once. Only a complete, valid report
  // is kept. Reading it opens the local review and never sends anything.
  const paste = button(t('pasteAction'), async () => {
    let raw;
    try { raw = await navigator.clipboard.readText(); } catch {
      if (!input.isConnected) return;
      announce(t('pasteBlocked'));
      input.focus();
      return;
    }
    if (!input.isConnected) return;
    const parsed = parseAndValidateQciReportJson(raw);
    if (!parsed.ok) return announce(t('invalid'));
    void preview(parsed.value);
  }, 'primary');
  paste.id = 'pasteReport';
  return section(paste,
    form(() => {
      const report = parseAndValidateQciReportJson(input.value);
      input.value = '';
      if (!report.ok) return announce(t('invalid'));
      void preview(report.value);
    }, field(t('paste'), input), el('small', { id: 'hint' }, t('hint')),
    group(submit('preview', false, ''), button(t('manual'), () => go('manual'), 'quiet'))),
  );
}

function manual() {
  const report = buildQciDiagnosticReport({
    workspace: 'app', category_code: 'error_report', operation: 'startup',
    phase: 'startup', engine_version: 'unknown',
  });
  const next = submit('preview', true);
  const confirm = el('input', { type: 'checkbox', required: true, autocomplete: 'off',
    change: e => { next.disabled = !e.target.checked; } });
  return section(el('h2', {}, t('manual')), text(t('manualHint')),
    form(() => { if (confirm.checked) void preview(report); },
      el('label', { class: 'consent' }, confirm,
        el('span', {}, t('manualCheck'), ' ', code(report.app_version))),
      group(next, button(t('back'), () => go('report'), 'quiet'))));
}

function problem(status, fallback = 'unavailable') {
  announce(t(status === 429 ? 'limited' : status === 503 ? 'unavailable' : fallback));
}

function credentials() {
  const values = receipt;
  const feedback = el('small', { role: 'status' });
  const content = () => values.id + '\n' + values.secret;
  const copyButton = button(t('copyReceipt'), async () => {
    copyButton.disabled = true;
    try {
      await navigator.clipboard.writeText(content());
      feedback.textContent = t('copied');
    } catch {
      feedback.textContent = t('saveFailed');
    } finally {
      copyButton.disabled = false;
    }
  });
  copyButton.id = 'copyReceipt';
  const download = button(t('downloadReceipt'), () => {
    let url;
    try {
      url = URL.createObjectURL(new Blob([content()], { type: 'text/plain;charset=utf-8' }));
      const link = el('a', { href: url, download: 'tarasuf-receipt.txt' });
      link.click();
      feedback.textContent = t('downloading');
    } catch {
      feedback.textContent = t('saveFailed');
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  download.id = 'downloadReceipt';
  return el('div', { class: 'receipt' },
    el('dl', { class: 'credentials' }, ...['id', 'secret'].map(key =>
      el('div', {}, el('dt', {}, t(key)), el('dd', { id: key }, code(values[key]))))),
    group(copyButton, download), feedback);
}

// The receipt exists before the first request so that a lost reply can be
// confirmed with the same code. It is shown once it matters: after delivery, or
// beside the retry when no confirmation arrived.
function review() {
  function deliver() {
    const report = validateQciDiagnosticReport(draft);
    if (expired || !report.ok || !admission || !receipt) return;
    function failed(status) {
      expired = status === 409;
      warning = expired ? 'duplicate' : status === 429 ? 'limited' : status === 503 ? 'unavailable' : 'failed';
      render();
    }
    void post('/api/report', report.value, {
      'X-QCI-Consent': 'report-v1', 'Idempotency-Key': admission.key,
      'X-QCI-Verifier': admission.verifier,
    }, result => {
      if (result?.accepted !== true) return failed(0);
      draft = admission = warning = null;
      view = 'received';
      render();
    }, failed);
  }
  if (expired) {
    return section(note(t('protect')), credentials(),
      group(button(t('follow'), () => go('follow'), 'primary'),
        button(t('cancel'), () => go('report'), 'quiet')));
  }
  return section(form(deliver, text(t('consent')),
    group(submit(warning ? 'retry' : 'send'), button(t('cancel'), () => go('report'), 'quiet'))),
  warning ? el('div', { class: 'receipt' }, note(t('protect')), credentials(),
    group(button(t('follow'), () => go('follow')))) : null);
}

function reportDetails() {
  return el('div', { class: 'reportDetails' },
    el('dl', { class: 'facts' }, ...['category_code', 'result_kind', 'workspace', 'phase', 'app_version'].filter(key => draft[key]).map(key =>
      el('div', {}, el('dt', {}, t(key)), el('dd', {}, isolate(t(draft[key])))))),
    el('details', {}, el('summary', {}, t('allDetails')),
      el('pre', { dir: 'ltr' }, JSON.stringify(draft, null, 2))));
}

function received() {
  return section(el('h2', {}, t('received')), text(t('secure')), credentials(), note(t('protect')),
    group(button(t('done'), () => go('report'), 'primary'),
      button(t('follow'), () => go('follow'), 'quiet')));
}

function follow() {
  const makeInput = (id, size) => el('input', {
    type: id === 'id' ? 'text' : 'password', dir: 'ltr', id,
    pattern: '[A-Za-z0-9_\\-]{' + size + '}', required: true, autocomplete: 'off',
    spellcheck: false, autocapitalize: 'off', autocorrect: 'off',
  });
  const id = makeInput('id', 22);
  const secret = makeInput('secret', 43);
  id.addEventListener('paste', event => {
    const pair = /^([A-Za-z0-9_-]{22})\r?\n([A-Za-z0-9_-]{43})$/.exec(
      event.clipboardData?.getData('text/plain') ?? '');
    if (!pair) return;
    event.preventDefault();
    id.value = pair[1];
    secret.value = pair[2];
  });
  function read() {
    if (!id.reportValidity() || !secret.reportValidity()) return null;
    const credentials = { id: id.value, secret: secret.value };
    id.value = secret.value = '';
    return credentials;
  }
  return section(form(() => {
    receipt = read();
    if (!receipt) return;
    void post('/api/track', receipt, {}, ({ status }) => {
      view = 'status';
      render(status);
    }, status => {
      clear();
      problem(status, status === 404 ? 'missing' : 'unavailable');
    });
  }, field(t('id'), id), field(t('secret'), secret), group(submit('check')),
  removal(read)));
}

function removal(credentials) {
  const remove = el('details', {},
    el('summary', { class: 'danger' }, t('remove')), text(t('confirm')),
    group(button(t('confirmAction'), () => {
      const values = credentials();
      if (!values) return;
      void post('/api/delete', values, {}, result => {
        go('report');
        announce(t(result.deleted === true ? 'deleted' : 'unavailable'));
      }, failed => problem(failed, failed === 404 ? 'missing' : 'unavailable'));
    }, 'danger'), button(t('cancel'), () => { remove.open = false; })));
  return remove;
}

function statusPanel(status) {
  return section(el('h2', {}, t('current')), text(t(status)),
    button(t('done'), () => go('report'), 'primary'), removal(() => receipt));
}

function render(status) {
  const tracking = ['follow', 'status'].includes(view);
  const title = t(view === 'preview' ? 'reviewReport' : tracking ? 'follow' : 'report');
  const intro = { report: 'intro', preview: 'privacy', follow: 'credentials' }[view];
  const pasted = document.getElementById('report')?.value ?? '';
  const panels = { report: () => intake(pasted), manual, preview: review, received,
    follow, status: () => statusPanel(status) };
  const navigate = view === 'report' ? button(t('follow'), () => go('follow'))
    : view === 'follow' ? button(t('report'), () => go('report')) : null;
  display(t('reports'), () => render(status), navigate,
    el('div', { class: 'spread' },
      el('div', { class: 'intro' }, el('h1', {}, title), intro ? text(t(intro)) : null,
        note(t('retention')), ...privacy(), view === 'preview' ? reportDetails() : null),
      panels[view]()));
  if (warning) announce(t(warning));
}

window.addEventListener('pagehide', clear);
window.addEventListener('drop', event => event.preventDefault());
window.addEventListener('dragover', event => event.preventDefault());
render();
