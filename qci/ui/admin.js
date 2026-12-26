import {
  QCI_WORKSPACES, QCI_PHASES, QCI_SUBFAMILIES, QCI_FORMATS, QCI_EXAMPLE_STATES,
  QCI_REPORT_RELEASES_V1,
} from '/schema.js';
import {
  announce, button, catalogue, choices, code, display, el, field, form, group, host,
  isolate, note, post, section, text,
} from './i18n.js';
import { reliabilityPanel } from './technical.js';

const copy = {
  founder: ['المؤسس', 'Founder'],
  dashboard: ['لوحة الجودة', 'Quality dashboard'],
  signIn: ['دخول المؤسس', 'Founder sign-in'],
  private: ['هذه اللوحة خاصة بالمؤسس. تنتهي الجلسة بعد 15 دقيقة.', 'Private founder dashboard. This session expires after 15 minutes.'],
  key: ['رمز الدخول لمرة واحدة', 'One-time code'],
  keyHint: ['استخدم رمز المعاينة المحلية خلال خمس دقائق من التشغيل. للحصول على رمز جديد، أعد تشغيل المعاينة.', 'Use the local preview code within five minutes of startup. Restart the preview for a new code.'],
  login: ['دخول', 'Sign in'],
  logout: ['تسجيل الخروج', 'Sign out'],
  expired: ['انتهت صلاحية الدخول. أعد تشغيل المعاينة لرمز جديد.', 'Access expired. Restart the preview for a new code.'],
  hostedPrivate: ['هذه اللوحة خاصة بالمؤسس.', 'Private founder dashboard.'],
  hostedExpired: ['انتهت صلاحية الدخول. سجّل الدخول من جديد.', 'Access expired. Sign in again.'],
  denied: ['تعذر الدخول. تحقق من صلاحية الرمز.', 'Sign-in failed. Check the code and its expiry.'],
  stale: ['تغيّرت الحالة أو لم تعد هذه الخطوة متاحة. راجع آخر تحديث قبل المتابعة.', 'The issue changed or this step is unavailable. Review the latest state before continuing.'],
  uncertain: ['تعذر تأكيد التحديث. تحقّق من البيانات قبل المحاولة مجددًا.', 'Update not confirmed. Check the latest data before retrying.'],
  empty: ['لا توجد بلاغات ضمن هذا النطاق.', 'No reports for this selection.'],
  offline: ['تعذر عرض البيانات', 'Data unavailable'],
  refresh: ['تحديث', 'Refresh'],
  apply: ['تطبيق', 'Apply'],
  reset: ['مسح المرشحات', 'Clear filters'],
  filters: ['مرشحات إضافية', 'More filters'],
  filter: ['تصفية', 'Filter'],
  all: ['الكل', 'All'],
  days: ['الفترة', 'Period'],
  7: ['آخر 7 أيام', 'Last 7 days'],
  30: ['آخر 30 يومًا', 'Last 30 days'],
  90: ['آخر 90 يومًا', 'Last 90 days'],
  priorities: ['أولويات الإصلاح', 'Repair priorities'],
  sample: ['تعرض اللوحة البلاغات الواردة فقط، ولا تمثل جميع المستخدمين.', 'Reports received only. They do not represent all users.'],
  service: ['حالة الخدمة', 'Service status'],
  intake: ['استقبال البلاغات', 'Intake'],
  tracking: ['عرض حالة البلاغ', 'Tracking'],
  active: ['متاح', 'On'],
  paused: ['متوقف', 'Off'],
  budget: ['الحصة المستخدمة اليوم', 'Daily quota used'],
  readonly: ['القراءة فقط', 'Read-only'],
  overview: ['كل القضايا المحفوظة قبل التصفية', 'All retained issues before filtering'],
  openP0: ['قضايا P0 المفتوحة', 'Open P0 issues'],
  newIssues: ['قضايا جديدة', 'New issues'],
  recurring: ['قضايا عادت بعد الإصلاح', 'Issues with recurrences'],
  today: ['بلاغات اليوم (UTC)', 'Today’s reports (UTC)'],
  overdue: ['قضايا بلا رد منذ 3 أيام أو أكثر', 'Issues unanswered for 3 days or more'],
  outcomes: ['ماذا حدث للبلاغات', 'What became of the reports'],
  answerDays: ['زمن أول رد بالأيام (الوسيط)', 'Days to the first answer (median)'],
  fixDays: ['زمن نشر الإصلاح بالأيام (الوسيط)', 'Days to a released fix (median)'],
  errors: ['قضايا صنّفتها خطأً في تراصف', 'Issues you classified as a Tarasuf error'],
  basis: ['القضايا المحسوبة', 'Issues counted'],
  none: ['لا يوجد بعد', 'None yet'],
  outcomesNote: ['تُحسب من القضايا المحفوظة الآن فقط. تُحذف بلاغات القضية المغلقة بعد 30 يومًا، فلا تمثل هذه الأرقام كل ما مضى. لا تدخل القضايا المكررة أو التي لم تصنّفها في عدد الأخطاء.', 'Counted from the issues retained now only. Reports of a closed issue are deleted after 30 days, so these figures are not a full history. Duplicate and unclassified issues are left out of the error count.'],
  metadata: ['تفاصيل تقنية إضافية', 'More technical details'],
  progress: ['مسار الإصلاح', 'Repair progress'],
  available: ['الخطوات المتاحة', 'Available transitions'],
  prior: ['مراجع الدورة السابقة', 'Previous cycle references'],
  showUrgent: ['عرض قضايا P0 المفتوحة', 'Show open P0 issues'],
  recentMembers: ['يعرض الاختيار أحدث 50 بلاغًا مطابقًا. استخدم المرشحات لتضييق النطاق.', 'The selector lists the latest 50 matching reports. Use filters to narrow the results.'],
  urgent: ['راجع حالات الخطر فورًا. اعزل المسار المتأثر بالتنسيق مع المالك.', 'Review critical risks immediately. Coordinate isolation of the affected workflow with the owner.'],
  scopeInfo: ['العدد وآخر ظهور يخصّان البلاغات المطابقة. تعرض كل مجموعة أحدث بلاغ مطابق لها.', 'Counts and dates reflect matching reports. Each group shows its latest matching report.'],
  technical: ['جودة التشغيل التقنية', 'Technical reliability'],
  observability: ['تُعرض محاولات المعالجة في صفحة مستقلة عن البلاغات.', 'Processing attempts appear separately from reports.'],
  accounting: ['الدليل المحاسبي المستقل', 'Independent accounting evidence'],
  noEvidence: ['اختبارات الإصدار منفصلة. لا تثبت البلاغات صحة النتائج المحاسبية.', 'Release tests are separate. Reports cannot establish accounting accuracy.'],
  priority: ['الأولوية', 'Priority'],
  reason: ['المشكلة والثقة', 'Issue and confidence'],
  area: ['المجال والإصدار', 'Area and version'],
  reports: ['البلاغات', 'Reports'],
  count: ['بلاغات فريدة', 'Distinct reports'],
  lastDay: ['آخر ظهور', 'Last seen'],
  firstDay: ['أول ظهور', 'First seen'],
  impact: ['الأثر', 'Impact'],
  state: ['الحالة والأثر', 'Status and impact'],
  status: ['الحالة', 'Status'],
  assurance: ['العقد والاختبار', 'Contract and test'],
  references: ['تواريخ القضية ومراجع الإصلاح', 'Issue dates and repair references'],
  owner: ['المسؤول', 'Owner'],
  action: ['الإجراء', 'Action'],
  inspect: ['مراجعة', 'Review'],
  previous: ['السابق', 'Previous'],
  next: ['التالي', 'Next'],
  reported: ['بلاغ غير مثبت', 'Unconfirmed report'],
  reproduced: ['تمت إعادة إنتاج المشكلة', 'Reproduced'],
  verified: ['تحقّق المؤسس', 'Founder verified'],
  recurrences: ['عودة بعد الإصلاح', 'Recurrence after repair'],
  financial: ['مالي', 'Financial'],
  availability: ['إتاحة الخدمة', 'Availability'],
  usability: ['سهولة الاستخدام', 'Usability'],
  unassigned: ['لم يُعيّن', 'Unassigned'],
  scope: ['فجوة في النطاق', 'Scope gap'],
  reader: ['قارئ الملف', 'File reader'],
  engine: ['المحرك', 'Engine'],
  harness: ['أداة الاختبار', 'Test harness'],
  ux: ['تجربة الاستخدام', 'User experience'],
  privacy: ['الخصوصية', 'Privacy'],
  unsupported: ['غير مدعوم', 'Unsupported'],
  duplicate: ['مكرر', 'Duplicate'],
  classification: ['تصنيف السبب', 'Classification'],
  decision: ['قرار المعالجة', 'Repair decision'],
  choose: ['اختر', 'Choose'],
  nextStep: ['الخطوة التالية', 'Next step'],
  advance: ['تسجيل الخطوة', 'Record step'],
  classify: ['حفظ التصنيف', 'Save classification'],
  assign: ['عيّن المؤسس قبل إعادة الإنتاج وحدد التصنيف قبل تسجيل السبب.', 'Assign the founder before reproduction and classify the issue before recording a root cause.'],
  manualEvidence: ['هذه مراجع يسجلها المؤسس يدويًا. لا تنفّذ أي اختبار أو نشر.', 'These are manual founder records. They do not trigger tests or a deployment.'],
  insufficient: ['الأدلة الميدانية غير كافية للحكم على اختفاء المشكلة.', 'Insufficient field evidence to claim the issue is gone.'],
  testRef: ['مرجع الاختبار', 'Test reference'],
  fixCommit: ['معرّف التعديل (Commit)', 'Fix commit'],
  verificationRef: ['مرجع التحقق', 'Verification reference'],
  fixedVersion: ['الإصدار المنشور', 'Released version'],
  diagnostic: ['تفاصيل آخر بلاغ ضمن التصفية', 'Latest matching report'],
  operation: ['العملية', 'Operation'],
  report_status: ['حالة العملية عند الإبلاغ', 'Reported operation status'],
  size_bucket: ['حجم الملف التقريبي', 'File size range'],
  row_bucket: ['عدد الصفوف التقريبي', 'Row count range'],
  duration_bucket: ['مدة العملية التقريبية', 'Duration range'],
  v: ['إصدار بنية البلاغ', 'Report schema version'],
  purpose: ['الغرض', 'Purpose'],
  report: ['بلاغ اختياري', 'Voluntary report'],
  '<=100KiB': ['حتى 100 KiB', 'Up to 100 KiB'],
  '100KiB-1MiB': ['من 100 KiB إلى 1 MiB', '100 KiB to 1 MiB'],
  '1-4MiB': ['من 1 إلى 4 MiB', '1 to 4 MiB'],
  '4-8MiB': ['من 4 إلى 8 MiB', '4 to 8 MiB'],
  size_over: ['أكثر من 8 MiB', 'Over 8 MiB'],
  '<=100': ['حتى 100 صف', 'Up to 100 rows'],
  '101-1000': ['من 101 إلى 1,000 صف', '101 to 1,000 rows'],
  '1001-5000': ['من 1,001 إلى 5,000 صف', '1,001 to 5,000 rows'],
  '5001-20000': ['من 5,001 إلى 20,000 صف', '5,001 to 20,000 rows'],
  row_over: ['أكثر من 20,000 صف', 'Over 20,000 rows'],
  '<1s': ['أقل من ثانية', 'Under a second'],
  '1-5s': ['من ثانية إلى 5 ثوانٍ', '1 to 5 seconds'],
  '5-15s': ['من 5 إلى 15 ثانية', '5 to 15 seconds'],
  '15-45s': ['من 15 إلى 45 ثانية', '15 to 45 seconds'],
  '45-180s': ['من 45 إلى 180 ثانية', '45 to 180 seconds'],
  duration_over: ['أكثر من 180 ثانية', 'Over 180 seconds'],
  completed: ['اكتملت العملية', 'Completed'],
  blocked_by_contract: ['أوقفها أحد ضوابط التحقق', 'Blocked by a contract check'],
  invalid_input: ['مدخل غير صالح', 'Invalid input'],
  cancelled: ['أُلغيت العملية', 'Cancelled'],
  timeout: ['انتهت مهلة المعالجة', 'Timed out'],
  worker_fault: ['تعطّل عامل المعالجة', 'Worker fault'],
  validation_failed: ['لم تجتز التحقق', 'Validation failed'],
  internal_fault: ['خطأ داخلي', 'Internal fault'],
  history: ['آخر عشرة إجراءات', 'Last ten actions'],
  recurrence: ['تكرار', 'Recurrence'],
  noHistory: ['لا توجد إجراءات مسجّلة.', 'No actions recorded.'],
  grouping: ['إدارة المجموعة', 'Group management'],
  whole: ['تنطبق التغييرات على المجموعة كاملة، بما فيها البلاغات خارج المرشحات.', 'Changes apply to the entire group, including reports outside the filters.'],
  recheck: ['يعيد الدمج أو الفصل الحالة إلى الفرز ويستدعي تحققًا جديدًا.', 'Merging or splitting returns the issue to triage and requires fresh verification.'],
  target: ['المجموعة المستقبلة من هذه الصفحة', 'Destination group on this page'],
  merge: ['تأكيد الدمج', 'Confirm merge'],
  member: ['البلاغ المراد فصله من أحدث 50 بلاغًا مطابقًا', 'Report to split from the latest 50 matches'],
  split: ['تأكيد الفصل', 'Confirm split'],
  back: ['العودة إلى الجدول', 'Back to table'],
  saved: ['حُفظ التحديث.', 'Update saved.'],
};
const t = catalogue(copy);
const defaults = () => ({ days: 30, offset: 0 });
let session = null;
let expires = 0;
let timeout;
let filters = defaults();
let snapshot = null;
let selected = null;
let technical = null;

function clearSession() {
  clearTimeout(timeout);
  expires = 0;
  session = snapshot = selected = technical = null;
  filters = defaults();
}
function lock(message) {
  clearSession();
  login();
  announce(t(message));
}
function timedOut() {
  if (!session || Date.now() >= expires) {
    lock('expired');
    return true;
  }
  return false;
}
// The hosted page has no code or session of its own: Access signs the founder
// in before any file is served, and its cookie travels with each request.
function hosted(action, body, receive, failure) {
  void post('/api/' + action, body, {}, receive, status => {
    // A lapsed sign-in is refused, or redirected to a page this one cannot read.
    // Never claim that of a lost update: it may have been saved.
    if (status === 403 || (status === 0 && action === 'issues')) {
      clearSession();
      login();
      announce(t('hostedExpired'));
    } else failure(status);
  });
}
function authenticated(action, body, receive, failure) {
  if (host !== undefined) return hosted(action, body, receive, failure);
  if (timedOut()) return;
  void post('/api/' + action, body, {
    Authorization: 'Bearer ' + session.token, 'X-QCI-CSRF': session.csrf,
  }, data => {
    if (!timedOut()) receive(data);
  }, status => {
    if (status === 401 || !session) lock('expired');
    else failure(status);
  });
}

function submit(label, kind = 'primary') {
  return el('button', { type: 'submit', class: kind }, t(label));
}

function login() {
  if (host !== undefined) {
    return display(t('signIn'), login, null, section(el('h1', {}, t('dashboard')),
      text(t('hostedPrivate')), button(t('login'), () => location.reload(), 'primary')));
  }
  const input = el('input', {
    id: 'access', type: 'password', required: true, dir: 'ltr', autocomplete: 'off',
    spellcheck: false, pattern: '[A-Za-z0-9_\\-]{43}', 'aria-describedby': 'hint',
  });
  function enter() {
    const credentials = { code: input.value };
    input.value = '';
    const deadline = Date.now() + 15 * 60_000;
    void post('/api/login', credentials, {}, token => {
      session = token;
      expires = deadline;
      timeout = window.setTimeout(() => lock('expired'), expires - Date.now());
      load(defaults());
    }, status => announce(t(status === 401 ? 'denied' : status === 429 ? 'limited' : 'unavailable')));
  }
  display(t('signIn'), login, null, el('div', { class: 'spread' },
    el('div', { class: 'intro' }, el('h1', {}, t('dashboard')), text(t('private'))),
    section(el('h2', {}, t('signIn')), form(enter, field(t('key'), input),
      el('small', { id: 'hint' }, t('keyHint')), group(submit('login'))))));
}

function logout() {
  if (host !== undefined) return location.assign('/cdn-cgi/access/logout');
  authenticated('logout', {}, () => lock('expired'), () => lock('expired'));
}

function load(query, focus = null, message = '') {
  const returning = technical !== null;
  technical = null;
  authenticated('issues', query, data => {
    snapshot = data;
    filters = query;
    selected = data.issues.find(issue => issue.id === focus) ?? null;
    render();
    if (returning) document.querySelector('[data-reliability]').focus();
    if (message) announce(t(message));
  }, status => {
    snapshot = selected = null;
    render();
    announce(t(status === 429 ? 'limited' : 'unavailable'));
  });
}

function update(command) {
  if (!snapshot.canManage) return;
  const { id, revision } = selected;
  const focus = command.targetId ?? id;
  authenticated('update', { id, revision, ...command }, () => load(filters, focus, 'saved'),
    status => load(filters, id, status === 409 || status === 404 ? 'stale' : 'uncertain'));
}

function listChoice(key, options, current, optional = false) {
  const entries = options.map(value => [value, t(value)]);
  if (optional) entries.unshift(['', t('all')]);
  return choices(key, entries, current);
}

function filterBar() {
  const versions = QCI_REPORT_RELEASES_V1;
  const engines = app => [...new Set(versions.filter(v => !app || v.app === app).map(v => v.engine)), 'unknown'];
  const fields = {
    days: [7, 30, 90], workspace: QCI_WORKSPACES, phase: QCI_PHASES,
    subfamily: QCI_SUBFAMILIES, format: QCI_FORMATS, example_state: QCI_EXAMPLE_STATES,
    app_version: [...new Set(versions.map(v => v.app))], engine_version: engines(filters.app_version),
  };
  const entries = Object.entries(fields).map(([key, options]) => [
    key, listChoice(key, options, filters[key], key !== 'days'),
  ]);
  const controlsByKey = Object.fromEntries(entries);
  const engine = controlsByKey.engine_version;
  function showEngineVersion() {
    engine.dir = engine.value && engine.value !== 'unknown' ? 'ltr' : 'auto';
  }
  showEngineVersion();
  engine.addEventListener('change', showEngineVersion);
  controlsByKey.app_version.addEventListener('change', () => {
    const choices = engines(controlsByKey.app_version.value);
    const selectedEngine = choices.includes(engine.value) ? engine.value : '';
    const refreshed = listChoice('engine_version', choices, selectedEngine, true);
    engine.replaceChildren(...refreshed.childNodes);
    engine.value = selectedEngine;
    showEngineVersion();
  });
  const controls = entries.map(([key, control]) => field(t(key), control));
  const expanded = entries.slice(2).some(([key]) => filters[key]);
  function apply() {
    const query = defaults();
    if (filters.scope) query.scope = filters.scope;
    for (const [key, control] of entries) {
      if (control.value) query[key] = key === 'days' ? Number(control.value) : control.value;
    }
    load(query);
  }
  const controlsForm = form(apply, el('div', { class: 'filterBar' },
    filters.scope === 'today' ? null : controls[0], controls[1],
    group(submit('apply', ''), button(t('reset'), () => load(defaults()), 'quiet'))),
    el('details', { open: expanded }, el('summary', {}, t('filters')),
      el('div', { class: 'filters' }, ...controls.slice(2))));
  if (!matchMedia('(max-width: 50rem)').matches) return controlsForm;
  const period = filters.scope === 'today' ? t('today') : t(filters.days);
  return el('details', { class: 'compactFilters', open: expanded || Boolean(filters.workspace) },
    el('summary', {}, t('filter'), ' · ', period), controlsForm);
}

function health() {
  const { intakeEnabled, trackingEnabled, budget, canManage } = snapshot;
  function service(label, enabled) {
    return el('span', {}, t(label), ' ', el('strong', { class: enabled ? 'on' : 'warn' },
      t(enabled ? 'active' : 'paused')));
  }
  return el('aside', { class: 'health', 'aria-label': t('service') },
    service('intake', intakeEnabled), service('tracking', trackingEnabled),
    el('span', { class: budget.level >= 80 ? 'warn' : '' }, t('budget'), ' ',
      code(budget.used + ' / ' + budget.limit)),
    canManage ? null : el('strong', {}, t('readonly')));
}

function badge(issue) {
  return el('strong', { class: 'badge ' + issue.severity, dir: 'ltr' }, issue.severity);
}

function issueTable() {
  const headers = ['priority', 'reason', 'area', 'reports', 'state', 'assurance', 'owner', 'action'];
  function cell(name, value, detail) {
    return el('td', { role: 'cell' },
      el('span', { class: 'mobileLabel', 'aria-hidden': 'true' }, t(name)),
      value, detail != null ? note(detail) : null);
  }
  const rows = snapshot.issues.map(issue => {
    const review = button(t('inspect'), () => { selected = issue; render(); });
    review.setAttribute('aria-label', [t('inspect'), t(issue.workspace), t(issue.category_code), issue.id.slice(0, 6)].join(' · '));
    return el('tr', { role: 'row' },
      cell('priority', badge(issue)),
      cell('reason', el('strong', {}, t(issue.category_code)), t(issue.confidence)),
      cell('area', t(issue.workspace), group(code(issue.app_version), t(issue.example_state))),
      cell('reports', el('strong', {}, String(issue.count)), code(issue.lastDay)),
      cell('state', group(t(issue.status), issue.recurrences ?
        el('strong', { class: 'warn' }, t('recurrences'), ' × ', String(issue.recurrences)) : null),
      t(issue.impact)),
      cell('assurance', code(issue.contract_version), code(issue.testRef ?? '—')),
      cell('owner', t(issue.owner)), cell('action', review));
  });
  return el('div', { class: 'tableWrap' }, el('table', { role: 'table', 'aria-label': t('priorities') },
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' },
      ...headers.map(key => el('th', { role: 'columnheader', scope: 'col' }, t(key),
        key === 'reports' ? note(t('lastDay')) : null)))),
    el('tbody', { role: 'rowgroup' }, ...rows)));
}

function selectScope(scope) {
  load(filters.scope === scope ? defaults() : { days: 90, offset: 0, scope });
}

function overview() {
  const keys = ['openP0', 'newIssues', 'overdue', 'recurring', 'today'];
  return el('div', { class: 'overview', role: 'group', 'aria-label': t('overview') },
    ...keys.map(key => el('button', {
      type: 'button', 'data-scope': key, 'aria-pressed': String(filters.scope === key),
      click: () => selectScope(key),
    }, el('strong', { dir: 'ltr' }, String(snapshot.summary[key])), el('span', {}, t(key)))));
}

// Figures with what they rest on: a median of two issues is not a trend.
function outcomes() {
  const { answered, answerDays, fixed, fixDays, decided, errors } = snapshot.outcomes;
  return section(el('h2', {}, t('outcomes')),
    el('dl', { class: 'facts', 'data-outcomes': true }, ...[
      ['answerDays', answerDays, answered], ['fixDays', fixDays, fixed],
      ['errors', decided ? errors : null, decided],
    ].map(([key, value, basis]) => el('div', {}, el('dt', {}, t(key)),
      el('dd', { 'data-outcome': key }, value === null ? t('none')
        : el('strong', { dir: 'ltr' }, String(value)),
      value === null ? null : note(t('basis') + ': ' + basis))))),
    note(t('outcomesNote')));
}

function reliability() {
  function show(data, error = '') {
    snapshot = selected = null;
    technical = { data, error, index: 0 };
    render();
  }
  authenticated('reliability', {}, data => show(data),
    status => show(null, status === 429 ? 'limited' : 'unavailable'));
}

function queue() {
  const { issues, urgent } = snapshot;
  const { offset } = filters;
  return el('div', { class: 'queue' },
    el('div', { class: 'titleRow' },
      el('div', {}, el('h1', {}, t('priorities')), text(t('sample'))),
      group(health(), snapshot.reliabilityEnabled
        ? el('button', { type: 'button', 'data-reliability': true, click: reliability }, t('technical')) : null)),
    el('div', { class: 'totals' }, note(t('overview')), overview()),
    urgent ? el('div', { class: 'alert', role: 'alert' }, group(t('urgent'),
      button(t('showUrgent'), () => load({ days: 90, offset: 0, scope: 'openP0' }), 'quiet'))) : null,
    el('div', { class: 'tools' }, filterBar(), button(t('refresh'), () => load(filters))),
    issues.length ? issueTable() : section(text(t('empty'))),
    group(offset ? button(t('previous'), () => load({ ...filters, offset: offset - 50 })) : null,
      issues.length === 50 ? button(t('next'), () => load({ ...filters, offset: offset + 50 })) : null,
      note(t('scopeInfo'))),
    outcomes(),
    el('div', { class: 'evidence' }, ...[...(snapshot.reliabilityEnabled ? [['technical', 'observability']] : []), ['accounting', 'noEvidence']].map(
      ([title, message]) => el('aside', {}, el('h2', {}, t(title)), text(t(message))))));
}

const proofs = {
  reference_test: ['testRef', 'T-[1-9][0-9]{0,5}', 'T-1'],
  fix: ['fixCommit', '[0-9a-f]{40}', 'SHA-1'],
  verification: ['verificationRef', 'CI-[1-9][0-9]{0,14}', 'CI-1'],
  monitoring: ['fixedVersion'],
};
const evidence = Object.values(proofs).map(([fieldName]) => fieldName);

function available(issue) {
  return issue.next.filter(status =>
    !(status === 'reproduction' && issue.owner !== 'founder') &&
    !(status === 'root_cause' && issue.classification === 'unknown'));
}

// Show the current node and actual outgoing edges, never an estimated percentage.
function progress(issue) {
  return el('div', { class: 'progress', role: 'group', 'aria-label': t('progress') },
    el('strong', { 'aria-current': 'step', 'data-status': issue.status }, t(issue.status)),
    snapshot.canManage ? note(t('available')) : note(t('readonly')),
    ...(snapshot.canManage ? available(issue).map(status =>
      el('span', { 'data-next': status }, t(status))) : []));
}

function progression(issue) {
  const allowed = available(issue);
  const step = choices('nextStep', [['', t('choose')], ...allowed.map(s => [s, t(s)])], '', true);
  const proof = el('div', {});
  let input = null;
  step.addEventListener('change', () => {
    proof.replaceChildren();
    input = null;
    const spec = proofs[step.value];
    if (!spec) return;
    const [id, pattern, placeholder] = spec;
    input = id === 'fixedVersion'
      ? choices(id, [['', t('choose')], ...QCI_REPORT_RELEASES_V1.map(v => [v.app, v.app])], '', true)
      : el('input', { id, pattern, placeholder, required: true, dir: 'ltr',
        spellcheck: false, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off' });
    proof.append(field(t(id), input));
  });
  return form(() => {
    const command = { action: 'advance', status: step.value };
    if (input) command[input.id] = input.value;
    update(command);
  }, el('div', { class: 'stepFields' }, field(t('nextStep'), step), proof),
  group(submit('advance')), note(t('manualEvidence')));
}

function classify(issue) {
  const classes = ['unknown', 'scope', 'reader', 'engine', 'harness', 'ux', 'privacy', 'unsupported', 'duplicate'];
  const classification = listChoice('classification', classes, issue.classification);
  const severity = listChoice('severity', ['P0', 'P1', 'P2', 'P3'], issue.severity);
  const owner = listChoice('owner', ['founder', 'unassigned'], issue.owner);
  owner.disabled = !['new', 'triage', 'clarification', 'reopened'].includes(issue.status);
  classification.disabled = owner.disabled && issue.status !== 'reproduction';
  return form(() => update({
    action: 'classify', classification: classification.value, severity: severity.value, owner: owner.value,
  }), el('div', { class: 'filters' }, field(t('classification'), classification),
    field(t('priority'), severity), field(t('owner'), owner)), group(submit('classify', '')),
  note(t('assign')));
}

function grouping(issue) {
  const targets = snapshot.issues.filter(row => row.id !== issue.id && row.status !== 'closed' && row.example_state === issue.example_state);
  const destination = choices('destination', [['', t('choose')], ...targets.map(row =>
    [row.id, [t(row.workspace), t(row.category_code), row.id.slice(0, 8)].join(' · ')])], '', true);
  const member = choices('member', [['', t('choose')], ...issue.members.map(row => [
    row.ref, [row.day, t(row.workspace), t(row.category_code), t(row.subfamily), t(row.format),
      row.app_version, row.ref.slice(0, 8)].join(' · '),
  ])], '', true);
  if (!targets.length && issue.count <= 1) return null;
  return el('details', {}, el('summary', {}, t('grouping')), note(t('recheck')),
    targets.length ? form(() => {
      const target = targets.find(row => row.id === destination.value);
      update({ action: 'merge', targetId: target.id, targetRevision: target.revision });
    }, field(t('target'), destination), group(submit('merge', ''))) : null,
    issue.count > 1 ? form(() => update({ action: 'split', reportId: member.value }),
      field(t('member'), member), issue.count > 50 ? note(t('recentMembers')) : null, group(submit('split', ''))) : null);
}

function fact(key, value) {
  if (['fixCommit', 'app_version', 'engine_version', 'contract_version'].includes(key) && value !== 'unknown') return code(value);
  const token = value === 'over' ? key.replace('_bucket', '_over') : value;
  if (key === 'size_bucket') {
    const parts = t(token).split(/(\d+ [KM]iB)/);
    return el('span', {}, ...parts.map((part, index) =>
      index % 2 ? el('bdi', { dir: 'ltr' }, part) : part));
  }
  return isolate(t(token));
}

function facts(issue, keys) {
  return el('dl', { class: 'facts' }, ...keys.filter(key => issue[key] != null).map(key =>
    el('div', { class: key === 'fixCommit' ? 'wide' : '' }, el('dt', {}, t(key)),
      el('dd', { 'data-field': key }, fact(key, issue[key])))));
}

function detail(issue) {
  const history = el('details', { class: 'history' }, el('summary', {}, t('history')),
    issue.history.length ? el('ol', {}, ...issue.history.map(event => el('li', {},
      group(code(event.day), t(event.action), code(event.source.slice(0, 8))),
      facts(event, ['status', 'classification', 'owner', ...evidence])))) : note(t('noHistory')));
  const mayEdit = snapshot.canManage && issue.status !== 'closed';
  return el('div', { class: 'queue' },
    group(button(t('back'), () => { selected = null; render(); }, 'quiet'), code(issue.id.slice(0, 8))),
    el('div', { class: 'titleRow' }, el('h1', {}, t(issue.category_code)),
      group(badge(issue), note(t(issue.confidence)))),
    progress(issue),
    el('div', { class: 'detail' },
      section(el('h2', {}, t(issue.workspace)),
        el('h3', {}, t('diagnostic')),
        facts(issue, ['result_kind', 'operation', 'phase', 'report_status', 'code', 'subfamily', 'format',
          'size_bucket', 'row_bucket', 'duration_bucket', 'example_state', 'app_version', 'engine_version']),
        el('details', { class: 'metadata' }, el('summary', {}, t('metadata')),
          facts(issue, ['category_code', 'v', 'purpose'])),
        el('h3', {}, t('state')),
        facts(issue, ['impact', 'count', 'recurrences', 'owner']),
        note(t('insufficient')),
        el('details', { class: 'references' },
          el('summary', {}, t(issue.status === 'reopened' ? 'prior' : 'references')),
          facts(issue, ['firstDay', 'lastDay', 'classification', 'contract_version', ...evidence])),
        history),
      snapshot.canManage ? section(el('h2', {}, t('decision')), note(t('whole')),
        progression(issue), mayEdit ? classify(issue) : null,
        mayEdit ? grouping(issue) : null) : null));
}

function render() {
  const content = technical ? reliabilityPanel(technical, t, facts, reliability, () => load(filters))
    : snapshot ? selected ? detail(selected) : queue() :
    section(el('h1', {}, t('offline')), button(t('refresh'), () => load(filters)));
  display(t('dashboard'), render, button(t('logout'), logout), content);
}

window.addEventListener('pagehide', clearSession);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && session) timedOut();
});
if (host === undefined) login();
else load(filters);
