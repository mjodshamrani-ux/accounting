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
  failed: ['تعذر تأكيد إرسال البلاغ. لم يتأثر عملك. يمكنك المحاولة مرة أخرى.', 'Could not confirm delivery. Your work is unaffected. You can retry.'],
  duplicate: ['سُجّل طلب بهذا الرمز من قبل. لا تكرر الإرسال.', 'A request with this key was already recorded. Do not resubmit.'],
  received: ['وصل بلاغك', 'Report received'],
  secure: ['احفظ الرمز والسر الآن في مكان آمن. يظهران مرة واحدة ويتيحان متابعة البلاغ وحذفه.', 'Save both values securely now. Shown only once, they grant access to track and delete your report.'],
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
let nonce = null;
let receipt = null;
let view = 'report';

function clear() {
  draft = nonce = receipt = null;
}

function go(next) {
  clear();
  view = next;
  render();
}

function submit(label, disabled = false, kind = 'primary') {
  return el('button', { type: 'submit', disabled, class: kind }, t(label));
}

function preview(report) {
  const checked = validateQciDiagnosticReport(report);
  if (!checked.ok) return announce(t('invalid'));
  draft = checked.value;
  nonce = crypto.randomUUID().replaceAll('-', '');
  view = 'preview';
  render();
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
      preview(report.value);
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
    form(() => { if (confirm.checked) preview(report); },
      el('label', { class: 'consent' }, confirm,
        el('span', {}, t('manualCheck'), ' ', code(report.app_version))),
      group(next, button(t('back'), () => go('report'), 'quiet'))));
}

function problem(status, fallback = 'unavailable') {
  announce(t(status === 429 ? 'limited' : status === 503 ? 'unavailable' : fallback));
}

function review() {
  const send = submit('send', true);
  const consent = el('input', {
    type: 'checkbox', id: 'consent', required: true, autocomplete: 'off',
    change: e => { send.disabled = !e.target.checked; },
  });
  function deliver() {
    const report = validateQciDiagnosticReport(draft);
    if (!report.ok || !nonce || !consent.checked) return;
    void post('/api/report', report.value, {
      'X-QCI-Consent': 'report-v1', 'Idempotency-Key': nonce,
    }, result => {
      clear();
      receipt = result;
      view = 'received';
      render();
    }, status => {
      if (status === 409) {
        go('report');
        return announce(t('duplicate'));
      }
      consent.checked = false;
      send.disabled = true;
      problem(status, 'failed');
    });
  }
  return section(el('h2', {}, t('reviewReport')),
    el('dl', { class: 'facts' }, ...['category_code', 'workspace', 'phase', 'app_version'].map(key =>
      el('div', {}, el('dt', {}, t(key)), el('dd', {}, isolate(t(draft[key])))))),
    el('details', {}, el('summary', {}, t('allDetails')),
      el('pre', { dir: 'ltr' }, JSON.stringify(draft, null, 2))),
    form(deliver, el('label', { class: 'consent' }, consent, t('consent')),
      group(send, button(t('cancel'), () => go('report'), 'quiet'))));
}

function received() {
  return section(el('h2', {}, t('received')), text(t('secure')),
    el('dl', { class: 'credentials' }, ...['id', 'secret'].map(key =>
      el('div', {}, el('dt', {}, t(key)), el('dd', { id: key }, code(receipt[key]))))),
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
