// Founder-only aggregate view. Selecting a published cohort does not issue a query.
import {
  QCI_CONTRACT_VERSION, QCI_DURATION_BUCKETS, QCI_ERROR_CODES, QCI_EXAMPLE_STATES, QCI_FORMATS,
  QCI_OPERATIONS, QCI_PHASES, QCI_ROW_BUCKETS, QCI_SIZE_BUCKETS, QCI_STATUSES, QCI_STATUS_CODES,
  QCI_SUBFAMILIES, QCI_WORKSPACES, supportsQciReportRelease,
} from '/schema.js';
import { button, catalogue, choices, code, el, field, group, note, section, text } from './i18n.js';

const copy = {
  reports: ['العودة إلى البلاغات', 'Back to reports'],
  boundary: ['الاكتمال التقني لا يثبت صحة النتائج المحاسبية. تُراجع البلاغات وأدلة التحقق كلٌّ على حدة.', 'Technical completion cannot establish accounting accuracy. Reports and verification evidence are reviewed separately.'],
  scope: ['مجموعة المحاولات', 'Attempt cohort'],
  source_synthetic: ['محاكاة', 'Simulation'],
  source_example: ['مثال التطبيق', 'App example'],
  source_real: ['مصدر صنّفه التطبيق كبيانات مستخدم', 'App-labelled user data'],
  source_unknown: ['مصدر غير محدد', 'Unknown source'],
  guidance: ['قارن الإصدارات في المجموعة نفسها. قد تتغير العينة، ولا يثبت اختلاف النسب أن الإصدار هو السبب.', 'Compare releases within this cohort. The sample may change and rate differences cannot establish causation.'],
  noPair: ['لا تتوفر مقارنة موثوقة بين إصدارين في هذه المجموعة.', 'A reliable cross-release comparison is unavailable for this cohort.'],
  repeated: ['تكرّر في يومين متتاليين', 'Seen on consecutive days'],
  trace: ['راجع المرحلة ورمز العطل لإعادة إنتاجه قبل تقييم السبب.', 'Review the phase and code to reproduce the fault before assessing its cause.'],
  noSample: ['لم تصل أي مجموعة إلى حدّ العرض بعد انتهاء المهلة. لا يمكن استنتاج غياب الأعطال.', 'No closed cohort meets the display threshold. Faults cannot be ruled out.'],
  again: ['تكرّر رمز عطل عبر الإصدارات', 'Fault code observed across releases'],
  check: ['أعد اختبار المسار نفسه على الإصدارين. تكرار الرمز وحده لا يثبت عودة عطل أُصلح.', 'Retest the same operation on both releases. Repeated codes alone cannot confirm a regression.'],
  attempts: ['محاولات مرصودة', 'Observed attempts'],
  completion: ['الاكتمال التقني', 'Technical completion'],
  outcomes: ['نتائج المحاولات', 'Attempt outcomes'],
  incomplete: ['لم تصل النهاية', 'No terminal received'],
  terminalUnknown: ['حالة نهاية غير معروفة', 'Unknown terminal status'],
  withheld: ['حُجبت التفاصيل لحماية المجموعات الصغيرة.', 'Details withheld to protect small groups.'],
  duration: ['توزيع المدة', 'Duration distribution'],
  known: ['محاولات بمدة معروفة', 'Attempts with known duration'],
  noDuration: ['لا تتوفر مدد معروفة.', 'No known durations.'],
  phases: ['المراحل المرصودة', 'Observed phases'],
  faults: ['رموز الأعطال التقنية', 'Technical fault codes'],
  methods: ['أساس الحساب وحدود العرض', 'How to read these figures'],
  denominator: ['المقام هو جميع البدايات المرصودة، بما فيها المحاولات غير المكتملة. لا نعدّ الأشخاص ولا نحسب معدل البلاغات من عينة مختلفة.', 'All observed starts count, including incomplete attempts. There are no user counts or report rates from a separate sample.'],
  percentiles: ['نحسب الوسيط والمئين 95 من المدد المعروفة فقط، ونعرض كُلًّا منهما ضمن نطاق.', 'Median and 95th percentile ranges use known durations only.'],
  window: ['نعرض كل يوم بعد انتهاء مهلة تلقّي النتائج. غياب النتيجة لا يثبت فشل المحاولة.', 'Days appear after the terminal window closes. A missing terminal does not prove failure.'],
  hours: ['مهلة النهاية بالساعات', 'Terminal window in hours'],
  retention: ['الاحتفاظ بالأيام', 'Retention in days'],
  minimum: ['الحد الأدنى لعرض العدد', 'Minimum published count'],
  limit: ['سقف المحاولات اليومي', 'Daily attempt cap'],
};
const label = catalogue(copy);
const number = value => el('bdi', { dir: 'ltr' }, String(value));

// Keep suppressed distributions opaque. Never reconstruct cells from other totals.
function distribution(title, counts, keys, translate, attempts) {
  if (!counts) return note(label('withheld'));
  const rows = keys.filter(key => counts[key] > 0);
  if (!rows.length) return null;
  return el('div', { class: 'distribution' }, el('h3', {}, label(title)),
    el('dl', {}, ...rows.map(key => el('div', {},
      el('dt', {}, translate(key)),
      el('dd', {}, el('meter', { min: 0, max: attempts, value: counts[key], 'aria-hidden': 'true' }),
        number(counts[key]))))));
}

const duration = (key, t) => t(key === 'over' ? 'duration_over' : key);
function releaseCard(release, t) {
  const { attempts, statuses, durations, durationN, phases, failures } = release;
  const title = el('div', { class: 'titleRow' },
    el('h2', {}, t('app_version'), ' ', number(release.app_version)),
    el('small', {}, t('engine_version'), ' ', code(release.engine_version)));
  const count = group(number(attempts), label('attempts'));
  if (!statuses) return section(title, count, el('p', { 'data-withheld': true }, label('withheld')));
  const completed = statuses.completed ?? 0;
  const outcome = key => key === 'incomplete' ? label(key) :
    key === 'unknown' ? label('terminalUnknown') : t(key);
  return section(title, count,
    el('div', { class: 'completion' },
      el('strong', { 'data-completion': true }, number(Number((100 * completed / attempts).toFixed(1)) + '%')),
      label('completion'), code(completed + ' / ' + attempts)),
    distribution('outcomes', statuses, outcomes, outcome, attempts),
    distribution('faults', failures, QCI_ERROR_CODES, code, attempts),
    release.repeated.length ? el('div', { class: 'repeatDay' },
      group(el('strong', {}, label('repeated')), ...release.repeated.map(code)), note(label('trace'))) : null,
    distribution('duration', durations, QCI_DURATION_BUCKETS, key => duration(key, t), attempts),
    durations ? durationN > 0 ?
      el('div', { class: 'percentiles' },
        el('small', {}, label('known'), ' ', number(durationN)),
        group(...['p50', 'p95'].map(key => el('span', { 'data-percentile': key },
          code(key), ' ', duration(release[key], t))))) : note(label('noDuration')) : null,
    distribution('phases', phases, QCI_PHASES, label, attempts));
}

function comparison(cohort, t, facts) {
  const comparable = !Object.values(cohort).includes('unknown') &&
    new Set(cohort.releases.filter(r => r.statuses && r.engine_version !== 'unknown')
      .map(r => r.app_version)).size > 1;
  return el('div', { class: 'queue' },
    el('div', { class: 'cohort' }, group(
      el('strong', {}, label('source_' + cohort.source)), code(cohort.day + ' UTC'),
      label(cohort.workspace), ' · ', label(cohort.operation)),
    facts(cohort, ['format', 'size_bucket', 'row_bucket', 'subfamily', 'contract_version'])),
    cohort.recurring.length ? el('aside', { class: 'repeated' },
      group(el('strong', {}, label('again')), ...cohort.recurring.map(code)), text(label('check'))) : null,
    note(label(comparable ? 'guidance' : 'noPair')),
    el('div', { class: 'releases' }, ...cohort.releases.map(release => releaseCard(release, t))));
}

function methods(data) {
  return el('details', {}, el('summary', {}, label('methods')),
    el('dl', { class: 'facts' }, ...[
      ['hours', data.incompleteHours], ['retention', data.retentionDays],
      ['minimum', data.minCell], ['limit', data.budget.limit],
    ].map(([key, value]) => el('div', {}, el('dt', {}, label(key)), el('dd', {}, number(value))))),
    ...['window', 'denominator', 'percentiles'].map(key => text(label(key))));
}

// Reject inconsistent denominators, even when the resulting percentage looks plausible.
const faultStatuses = ['worker_fault', 'timeout', 'validation_failed', 'internal_fault'];
const outcomes = [...QCI_STATUSES, 'incomplete'];
function distributionTotal(counts, keys, threshold) {
  if (!counts || typeof counts !== 'object' || Array.isArray(counts)) return -1;
  let total = 0;
  for (const [key, count] of Object.entries(counts)) {
    if (!keys.includes(key) || !Number.isSafeInteger(count) || count < threshold) return -1;
    total += count;
  }
  return total;
}

function validCounts(release, threshold) {
  if (!release || !supportsQciReportRelease(release.app_version, release.engine_version)) return false;
  const { attempts, statuses, durations, phases, failures, durationN, p50, p95, repeated } = release;
  if (!Number.isSafeInteger(attempts) || attempts < threshold || !Array.isArray(repeated)) return false;
  if (statuses === null) {
    return [durations, phases, failures, durationN, p50, p95].every(value => value === null) &&
      !repeated.length;
  }
  if (distributionTotal(statuses, outcomes, threshold) !== attempts ||
      distributionTotal(durations, QCI_DURATION_BUCKETS, threshold) !== attempts ||
      distributionTotal(phases, QCI_PHASES, threshold) !== attempts ||
      distributionTotal(failures, QCI_ERROR_CODES, threshold) !==
        faultStatuses.reduce((sum, key) => sum + (statuses[key] ?? 0), 0)) return false;
  for (const [key, count] of Object.entries(failures)) {
    if (!faultStatuses.some(status => QCI_STATUS_CODES[status].has(key) && count <= statuses[status])) return false;
  }
  if (!repeated.every(key => key !== 'UNKNOWN' && Object.hasOwn(failures, key))) return false;
  if (durationN !== attempts - (durations.unknown ?? 0) ||
      (statuses.incomplete ?? 0) > (durations.unknown ?? 0)) return false;
  if (!durationN) return p50 === null && p95 === null;
  let covered = 0;
  for (const key of QCI_DURATION_BUCKETS) {
    if (key === 'unknown') continue;
    const next = covered + (durations[key] ?? 0);
    for (const [rank, bucket] of [[50, p50], [95, p95]]) {
      const position = durationN * rank / 100;
      if (covered < position && position <= next && bucket !== key) return false;
    }
    covered = next;
  }
  return true;
}

function validCohort(c, threshold) {
  if (!c || c.contract_version !== QCI_CONTRACT_VERSION || !QCI_WORKSPACES.includes(c.workspace) ||
      !QCI_OPERATIONS.includes(c.operation) || !QCI_SUBFAMILIES.includes(c.subfamily) ||
      !QCI_FORMATS.includes(c.format) || !QCI_SIZE_BUCKETS.includes(c.size_bucket) ||
      !QCI_ROW_BUCKETS.includes(c.row_bucket) || ![...QCI_EXAMPLE_STATES, 'synthetic'].includes(c.source) ||
      typeof c.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(c.day) ||
      !Array.isArray(c.releases) || !c.releases.length || !Array.isArray(c.recurring) ||
      !c.releases.every(release => validCounts(release, threshold))) return false;
  const known = !Object.values(c).includes('unknown');
  if (c.releases.some(r => r.repeated.length && (!known || r.engine_version === 'unknown'))) return false;
  return c.recurring.every(key => known && key !== 'UNKNOWN' &&
    new Set(c.releases.filter(r => r.engine_version !== 'unknown' && Object.hasOwn(r.failures ?? {}, key))
      .map(r => r.app_version)).size > 1);
}

function content(view, t, facts) {
  const { data, error } = view;
  if (error || data?.v !== 1) return text(t(error || 'unavailable'));
  if (!Array.isArray(data.cohorts) || !Number.isSafeInteger(data.minCell) || data.minCell < 10 ||
      ![data.budget?.limit, data.incompleteHours, data.retentionDays].every(n => Number.isSafeInteger(n) && n > 0) ||
      !data.cohorts.every(c => validCohort(c, data.minCell))) return text(t('unavailable'));
  if (!data.cohorts.length) return section(text(label('noSample')), methods(data));
  const options = data.cohorts.map((cohort, index) => [index, [
    index + 1, label(cohort.workspace), label(cohort.operation), label('source_' + cohort.source), '\u2066' + cohort.day + '\u2069',
  ].join(' · ')]);
  const picker = choices('cohort', options, view.index);
  const result = el('div', { 'aria-live': 'polite' }, comparison(data.cohorts[view.index], t, facts));
  picker.addEventListener('change', () => {
    view.index = picker.selectedIndex;
    result.replaceChildren(comparison(data.cohorts[view.index], t, facts));
  });
  return el('div', { class: 'queue' }, field(label('scope'), picker), result, methods(data));
}

export function reliabilityPanel(view, t, facts, refresh, back) {
  return el('div', { class: 'queue reliability', 'data-reliability-panel': true },
    el('div', { class: 'titleRow' },
      el('button', { type: 'button', 'data-back': true, click: back }, label('reports')),
      button(t('refresh'), refresh)),
    el('h1', {}, t('technical')), text(label('boundary')), content(view, t, facts));
}
