// The two origins share only static vocabulary, controls and transport policy.
// Keep founder actions and founder credentials out of the intake application.
export const shared = {
  name: ['تراصف', 'Tarasuf'],
  top: ['العودة إلى أعلى الصفحة', 'Back to top'],
  local: ['معاينة محلية', 'Local preview'],
  synthetic: ['لبيانات تجريبية فقط', 'Synthetic data only'],
  trial: ['تجربة مغلقة', 'Closed trial'],
  working: ['جارٍ تنفيذ الطلب…', 'Working…'],
  unavailable: ['الخدمة غير متاحة الآن. حاول لاحقًا.', 'The service is unavailable. Try again later.'],
  limited: ['بلغت الطلبات الحد المسموح. حاول لاحقًا.', 'Request limit reached. Try again later.'],
  error_report: ['خطأ في التطبيق', 'Application error'],
  result_review: ['مراجعة نتيجة', 'Result review'],
  wrong_match: ['مطابقة غير صحيحة', 'Incorrect match'],
  missed_match: ['مطابقة لم يكتشفها المحرك', 'Missed match'],
  balance_issue: ['فرق أو رصيد غير صحيح', 'Incorrect balance or difference'],
  file_read_issue: ['مشكلة في قراءة الملف', 'File reading issue'],
  column_mapping_issue: ['مشكلة في تحديد الأعمدة', 'Column mapping issue'],
  save_export_issue: ['مشكلة في الحفظ أو التصدير', 'Save or export issue'],
  slow_or_timeout: ['بطء أو توقف أثناء المعالجة', 'Slow processing or timeout'],
  other: ['مشكلة أخرى', 'Other issue'],
  app: ['التطبيق', 'Application'],
  supplier: ['الموردون', 'Suppliers'],
  clearing: ['المقاصة', 'Clearing'],
  ar: ['العملاء', 'Customers'],
  'gl-tb': ['دفتر الأستاذ وميزان المراجعة', 'Ledger and trial balance'],
  allocation: ['تخصيص الدفعات', 'Payment allocation'],
  bank: ['البنك', 'Bank'],
  'tb-financial': ['ميزان المراجعة والمركز المالي', 'Trial balance and financial position'],
  intercompany: ['الشركات الشقيقة', 'Intercompany'],
  gateway: ['بوابات الدفع', 'Payment gateways'],
  stock: ['المخزون', 'Inventory'],
  assets: ['الأصول الثابتة', 'Fixed assets'],
  payroll: ['الرواتب', 'Payroll'],
  workspace: ['المجال', 'Workspace'],
  category_code: ['نوع المشكلة', 'Issue type'],
  result_kind: ['نوع النتيجة المعترض عليها', 'Result objected to'],
  engine_match: ['مطابقة آلية', 'Automatic match'],
  accountant_match: ['تأكيد يدوي', 'Manual confirmation'],
  accepted_difference: ['مقبول مع فرق', 'Accepted with a difference'],
  amount_difference: ['فرق مبلغ', 'Amount difference'],
  needs_review: ['يحتاج مراجعة', 'Needs review'],
  no_counterpart: ['بلا مقابل', 'No counterpart'],
  rejected: ['اقتراح مرفوض', 'Rejected suggestion'],
  subfamily: ['نوع المعالجة', 'Processing type'],
  phase: ['المرحلة', 'Phase'],
  code: ['رمز الخطأ', 'Error code'],
  example_state: ['مصدر البيانات', 'Data source'],
  app_version: ['إصدار التطبيق', 'App version'],
  engine_version: ['إصدار المحرك', 'Engine version'],
  contract_version: ['إصدار العقد', 'Contract version'],
  format: ['صيغة الملف', 'File format'],
  example: ['مثال', 'Example'],
  real: ['بيانات المستخدم', 'User data'],
  unknown: ['غير محدد', 'Unknown'],
  startup: ['تشغيل التطبيق', 'Startup'],
  load: ['التحميل', 'Load'],
  read: ['القراءة', 'Read'],
  prepare: ['الإعداد', 'Prepare'],
  compare: ['المقارنة', 'Compare'],
  review: ['المراجعة', 'Review'],
  decision: ['القرار', 'Decision'],
  save: ['الحفظ', 'Save'],
  export: ['التصدير', 'Export'],
  restore: ['الاستعادة', 'Restore'],
  assistant: ['المساعد', 'Assistant'],
  new: ['جديد', 'New'],
  triage: ['الفرز', 'Triage'],
  clarification: ['بانتظار توضيح', 'Awaiting clarification'],
  reproduction: ['إعادة الإنتاج', 'Reproduction'],
  root_cause: ['تحديد السبب', 'Root cause'],
  reference_test: ['اختبار مرجعي', 'Reference test'],
  fix: ['الإصلاح', 'Fix'],
  verification: ['التحقق', 'Verification'],
  ready: ['جاهز للنشر', 'Ready for release'],
  monitoring: ['منشور وتحت المراقبة', 'Released and monitored'],
  closed: ['مغلق', 'Closed'],
  reopened: ['قيد المراجعة مجددًا', 'Reopened'],
};

export const arabic = () => document.documentElement.lang === 'ar';
export function catalogue(specific) {
  const entries = { ...shared, ...specific };
  return key => Object.hasOwn(entries, key) ? entries[key][arabic() ? 0 : 1] : String(key);
}

// All element names, attribute names and event handlers are fixed by callers.
// Dynamic child strings are text nodes, never markup.
export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (typeof value === 'function') node.addEventListener(name, value);
    else if (value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.filter(child => child != null));
  return node;
}

export const button = (label, click, kind = '') =>
  el('button', { type: 'button', class: kind, click }, label);
export const field = (label, control) => el('label', { class: 'field' }, label, control);
export const text = value => el('p', {}, value);
export const group = (...children) => el('div', { class: 'group' }, ...children);
export const isolate = value => el('bdi', { dir: 'auto' }, value);
export const code = value => el('code', { dir: 'ltr' }, value);
export const note = value => el('small', {}, value);
export const section = (...children) => el('section', { class: 'panel' }, ...children);
export const form = (submit, ...children) => el('form', {
  autocomplete: 'off',
  submit: event => {
    event.preventDefault();
    if (!pending) submit(event.currentTarget);
  },
}, ...children);

export function choices(id, entries, current, required = false) {
  return el('select', { id, required, autocomplete: 'off' }, ...entries.map(([value, label]) =>
    el('option', { value, selected: value === current }, label)));
}

// Absent on the local preview, 'trial' or 'open' on a hosted page.
export const host = document.querySelector('meta[name="qci-host"]')?.content;
const context = t => host === undefined ? [t('local'), ' · ', t('synthetic')] : host === 'open' ? [] : [t('trial')];

const t = catalogue({});
let pending = false;
let generation = 0;
const main = document.querySelector('main');
const header = document.querySelector('header');
const notice = document.getElementById('notice');
// Long Arabic delivery warnings must never cover the saved receipt or retry controls.
main.before(notice);

export function announce(message = '') {
  notice.textContent = message;
  if (message) notice.focus();
}

export function display(title, changeLanguage, extra, ...children) {
  announce();
  document.title = title + ' | ' + t('name');
  const language = button(arabic() ? 'English' : 'العربية', () => {
    const root = document.documentElement;
    const ar = !arabic();
    root.lang = ar ? 'ar' : 'en';
    root.dir = ar ? 'rtl' : 'ltr';
    changeLanguage();
    document.getElementById('language').focus();
  }, 'quiet');
  language.id = 'language';
  language.lang = arabic() ? 'en' : 'ar';
  header.replaceChildren(el('div', { class: 'bar' },
    el('button', {
      class: 'brand', type: 'button', 'aria-label': t('name') + ' · ' + t('top'),
      click: () => window.scrollTo(0, 0),
    }, el('img', { src: '/brand/tarasuf-mark.svg', alt: '', width: 29, height: 41 }),
    el('span', { lang: 'ar', dir: 'rtl' }, 'تَـراصُـف')),
    el('span', { class: 'context' }, ...context(t)),
    group(extra, language)));
  main.replaceChildren(...children);
  const heading = main.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

// Serialize user actions. Never follow a redirect carrying credentials, retain
// offline requests, or display arbitrary server/browser exception messages.
export async function post(path, body, headers, receive, reject) {
  if (pending) return;
  const stamp = generation;
  pending = true;
  main.inert = header.inert = true;
  main.ariaBusy = 'true';
  notice.textContent = t('working');
  let result;
  let status = 0;
  try {
    // Safari sends "Origin: null" when mode 'same-origin' meets 'no-referrer', and
    // the service refuses that. Fixed paths and connect-src 'self' keep it here.
    const response = await fetch(path, {
      method: 'POST', credentials: host === undefined ? 'omit' : 'same-origin', mode: 'cors', redirect: 'error',
      cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    if (response.ok) result = await response.json();
    status = response.status;
  } catch {
    // Transport failure has no authority to assert that a write did not commit.
  } finally {
    pending = false;
    main.inert = header.inert = false;
    main.ariaBusy = 'false';
    announce();
  }
  if (generation !== stamp) return;
  if (status === 200 || status === 201) return receive(result);
  reject(status);
}

// Clear the bfcache snapshot too. A restored page always starts from scratch.
window.addEventListener('pagehide', () => {
  generation++;
  main.replaceChildren();
  header.replaceChildren();
  announce();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
