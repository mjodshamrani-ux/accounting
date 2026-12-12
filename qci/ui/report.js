import {
  buildQciDiagnosticReport, parseAndValidateQciReportJson, validateQciDiagnosticReport,
} from '/schema.js';
import {
  announce, button, catalogue, code, display, el, field, form, group, isolate, note,
  post, section, text,
} from './i18n.js';

const copy = {
  reports: ['بلاغات تراصف', 'Tarasuf reports'],
  report: ['أبلغ عن مشكلة', 'Report an issue'],
  follow: ['متابعة بلاغ', 'Track a report'],
  intro: ['مشاركتك اختيارية. راجع المعلومات التقنية قبل إرسال البلاغ إلى فريق تراصف.', 'Reporting is optional. Review the technical details before sharing them with the Tarasuf team.'],
  safety: ['لا تُرفق ملفات أو تدخل أسماء أو أرقام معاملات.', 'Do not attach files or enter names or transaction numbers.'],
  privacy: ['يتضمن التقرير معلومات تقنية محدودة، دون ملفاتك أو بيانات معاملاتك.', 'This report includes limited technical information, without your files or transaction data.'],
  retention: ['يُحذف البلاغ وتنتهي المتابعة بعد 90 يومًا من الإرسال أو 30 يومًا من أول إغلاق، أيهما أسبق. يمكنك حذفه قبل ذلك.', 'Reports and tracking expire 90 days after submission or 30 days after first closure, whichever comes first. You can delete earlier.'],
  how: ['انسخ التقرير من تراصف', 'Copy the report from Tarasuf'],
  paste: ['ألصق التقرير هنا', 'Paste the report here'],
  hint: ['نقبل التقرير المنسّق فقط. لن يُرسل شيء عند المعاينة.', 'Only the structured report is accepted. Previewing sends nothing.'],
  preview: ['معاينة البلاغ', 'Preview report'],
  invalid: ['لم نتعرف على التقرير. انسخه كاملًا من الإصدار المدعوم، دون إضافات.', 'Report not recognised. Copy the complete report from the supported version without edits.'],
  manual: ['تعذر تشغيل التطبيق', 'The app did not start'],
  manualHint: ['يمكنك الإبلاغ عن تعذر تشغيل هذا الإصدار دون نسخ تقرير.', 'You can report a startup failure for this version without copying a report.'],
  manualCheck: ['أؤكد أنني لم أتمكن من تشغيل الإصدار', 'I could not start version'],
  back: ['العودة', 'Back'],
  cancel: ['إلغاء', 'Cancel'],
  reviewReport: ['راجع التقرير قبل مشاركته', 'Review before sharing'],
  allDetails: ['عرض كل ما سيُرسل في التقرير', 'Show the complete report to be sent'],
  consent: ['أوافق على مشاركة هذا التقرير فقط لمراجعة المشكلة وإصلاحها.', 'I agree to share this report only to investigate and fix the issue.'],
  send: ['إرسال البلاغ', 'Send report'],
  failed: ['لم يصل التأكيد. احتفظ بالرمز والسر وتحقق من الحالة أو أعد المحاولة هنا بالرمز نفسه.', 'Confirmation did not arrive. Keep both values and check the status or retry here with the same code.'],
  duplicate: ['انتهت مهلة الطلب أو تعذّر تأكيد تطابقه. تحقّق من الحالة بالرمز والسر قبل تقديم بلاغ آخر.', 'The request expired or did not match. Check its status with both values before starting again.'],
  prepareFailed: ['تعذّر إنشاء رمز آمن على هذا الجهاز. لم يُرسل البلاغ.', 'Could not create a secure receipt on this device. Nothing was sent.'],
  before: ['احفظ رمز المتابعة والسر في مكان آمن قبل الإرسال. يمكنك بهما متابعة البلاغ أو حذفه حتى لو انقطع الاتصال.', 'Save the code and secret securely before sending. They allow tracking and deletion even if the connection drops.'],
  retained: ['حفظتُ الرمز والسر في مكان آمن.', 'I saved both values securely.'],
  retry: ['إعادة المحاولة بالرمز نفسه', 'Retry with the same code'],
  received: ['وصل بلاغك', 'Report received'],
  secure: ['استخدم الرمز والسر اللذين حفظتهما لمتابعة البلاغ أو حذفه. لن نتمكن من استعادتهما بعد مغادرة الصفحة.', 'Use your saved code and secret to track or delete this report. They cannot be recovered after leaving this page.'],
  id: ['رمز المتابعة', 'Tracking code'],
  secret: ['سر المتابعة', 'Tracking secret'],
  done: ['انتهيت', 'Done'],
  saved: ['حفظتُ الرمز والسر', 'I have saved both values'],
  credentials: ['أدخل رمز المتابعة والسر اللذين ظهرا عند الإرسال. لا حاجة إلى حساب أو بريد إلكتروني.', 'Enter the tracking code and secret shown after submission. No account or email required.'],
  check: ['عرض الحالة', 'Check status'],
  missing: ['تعذر العثور على بلاغ نشط. تحقق من الرمز والسر ومدة المتابعة.', 'No active report found. Check both values and the tracking period.'],
  current: ['حالة البلاغ', 'Report status'],
  remove: ['حذف البلاغ', 'Delete report'],
  confirm: ['هل تريد حذف البلاغ نهائيًا؟ ستنتهي المتابعة ولا يمكن التراجع.', 'Permanently delete this report? Tracking will end. This cannot be undone.'],
  confirmAction: ['تأكيد الحذف', 'Confirm deletion'],
  deleted: ['حُذف البلاغ وانتهت المتابعة.', 'The report has been deleted and tracking has ended.'],
};
const t = catalogue(copy);

let draft = null;
let admission = null;
let uncertain = false;
let expired = false;
let receipt = null;
let view = 'report';

function clear() {
  draft = admission = receipt = null;
  uncertain = expired = false;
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
    id: 'report', dir: 'ltr', rows: 5, autocomplete: 'off', spellcheck: false,
    autocorrect: 'off', autocapitalize: 'off', 'aria-describedby': 'hint',
  });
  input.value = content;
  return section(
    el('h2', {}, t('how')),
    form(() => {
      const report = parseAndValidateQciReportJson(input.value);
      input.value = '';
      if (!report.ok) return announce(t('invalid'));
      void preview(report.value);
    }, field(t('paste'), input), el('small', { id: 'hint' }, t('hint')),
    group(submit('preview'), button(t('manual'), () => go('manual'), 'quiet'))),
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
  return el('dl', { class: 'credentials' }, ...['id', 'secret'].map(key =>
    el('div', {}, el('dt', {}, t(key)), el('dd', { id: key }, code(receipt[key])))));
}

function review() {
  const send = submit(uncertain ? 'retry' : 'send', true);
  function enable() { send.disabled = expired || !consent.checked || !retained.checked; }
  const check = id => el('input', {
    type: 'checkbox', id, required: true, autocomplete: 'off', change: enable,
  });
  const consent = check('consent');
  const retained = check('retained');
  function deliver() {
    const report = validateQciDiagnosticReport(draft);
    if (expired || !report.ok || !admission || !receipt || !consent.checked || !retained.checked) return;
    function failed(status) {
      uncertain = true;
      expired = status === 409;
      render();
      problem(status, status === 409 ? 'duplicate' : 'failed');
    }
    void post('/api/report', report.value, {
      'X-QCI-Consent': 'report-v1', 'Idempotency-Key': admission.key,
      'X-QCI-Verifier': admission.verifier,
    }, result => {
      if (result?.accepted !== true) return failed(0);
      draft = admission = null;
      view = 'received';
      render();
    }, failed);
  }
  return section(el('h2', {}, t('reviewReport')),
    el('dl', { class: 'facts' }, ...['category_code', 'workspace', 'phase', 'app_version'].map(key =>
      el('div', {}, el('dt', {}, t(key)), el('dd', {}, isolate(t(draft[key])))))),
    el('details', {}, el('summary', {}, t('allDetails')),
      el('pre', { dir: 'ltr' }, JSON.stringify(draft, null, 2))),
    text(t('before')), credentials(),
    expired ? group(button(t('follow'), () => go('follow'), 'primary'),
      button(t('cancel'), () => go('report'), 'quiet')) :
    form(deliver, el('label', { class: 'consent' }, retained, t('retained')),
      el('label', { class: 'consent' }, consent, t('consent')),
      group(send, button(t('cancel'), () => go('report'), 'quiet'),
        uncertain ? button(t('follow'), () => go('follow')) : null)));
}

function received() {
  return section(el('h2', {}, t('received')), text(t('secure')),
    credentials(),
    group(button(t('saved'), () => go('follow'), 'primary')));
}

function follow() {
  const makeInput = (id, size) => el('input', {
    type: id === 'id' ? 'text' : 'password', dir: 'ltr', id,
    pattern: '[A-Za-z0-9_\\-]{' + size + '}', required: true, autocomplete: 'off',
    spellcheck: false, autocapitalize: 'off', autocorrect: 'off',
  });
  const id = makeInput('id', 22);
  const secret = makeInput('secret', 43);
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
  const title = t(tracking ? 'follow' : 'report');
  const intro = t(tracking ? 'credentials' : view === 'preview' ? 'privacy' : 'intro');
  const pasted = document.getElementById('report')?.value ?? '';
  const panels = { report: () => intake(pasted), manual, preview: review, received,
    follow, status: () => statusPanel(status) };
  const navigate = view === 'report' ? button(t('follow'), () => go('follow'))
    : view === 'follow' ? button(t('report'), () => go('report')) : null;
  display(t('reports'), () => render(status), navigate,
    el('div', { class: 'spread' },
      el('div', { class: 'intro' }, el('h1', {}, title), text(intro),
        view === 'report' ? note(t('safety')) : null, note(t('retention'))),
      panels[view]()));
}

window.addEventListener('pagehide', clear);
window.addEventListener('drop', event => event.preventDefault());
window.addEventListener('dragover', event => event.preventDefault());
render();
