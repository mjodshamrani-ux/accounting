import { hasLoadedEngine } from '../../lib/reconciliation/client.ts';
import { connect } from './channel.mjs';
import { observeLiveAttempts } from './live.ts';
import './privacy.css';

const copy = {
  title: ['خصوصية القياس · معاينة محلية', 'Measurement privacy · Local preview'],
  scope: ['للتجربة ببيانات مصطنعة فقط. المشاركة اختيارية لهذه الصفحة ولا تؤثر في التسوية أو الإبلاغ.', 'Synthetic data only. Sharing is optional for this page, independent of reporting and reconciliation.'],
  data: ['تستقبل خدمة محلية منفصلة إصدار التطبيق والمحرك والمجال ونوع العملية وحالتها ورمز الخطأ ونطاقات الحجم والصفوف والمدة، مع رمز عشوائي لكل محاولة. لا تُرسل الملفات أو الأسماء أو المبالغ.', 'A separate local service receives app and engine versions, workspace, operation, outcome, error code, coarse size, row and time ranges, and a random code per attempt. No files, names or amounts are sent.'],
  retention: ['تُحفظ المحاولات في الذاكرة حتى 14 يومًا. يوقف السحب الإرسال ويمحو الانتظار، ولا يسترجع ما وصل بالفعل.', 'Attempts stay in memory for up to 14 days. Stopping clears pending events but cannot recall data already received.'],
  grant: ['أرغب في مشاركة إحصاءات تقنية محدودة للمساعدة في تحسين الأداء', 'Share limited technical statistics to help improve performance'],
  decline: ['عدم المشاركة', 'Do not share'],
  revoke: ['إيقاف المشاركة', 'Stop sharing'],
  off: ['المشاركة متوقفة', 'Sharing off'],
  waiting: ['انتظر اكتمال تحميل التطبيق ثم حاول مجددًا.', 'Wait for the app to finish loading and try again.'],
  loading: ['جارٍ الاتصال بالخدمة المحلية', 'Connecting to local service'],
  ready: ['المشاركة مفعّلة لهذه الصفحة', 'Sharing on for this page'],
  unavailable: ['توقفت المشاركة لتعذّر الاتصال. يمكنك متابعة عملك.', 'Sharing stopped because the service is unavailable. You can keep working.'],
};

function install() {
  let close;
  const panel = document.createElement('details');
  panel.id = 'qci-privacy';
  const add = tag => panel.appendChild(document.createElement(tag));
  const summary = add('summary');
  const scope = add('p');
  const data = add('p');
  const retention = add('p');
  const grant = add('button');
  const stop = add('button');
  const notice = add('output');
  notice.setAttribute('aria-live', 'polite');
  grant.id = 'qci-opt-in';
  stop.id = 'qci-opt-out';
  function show(state) {
    const t = key => copy[key][document.documentElement.lang === 'ar' ? 0 : 1];
    panel.dataset.state = state;
    summary.textContent = t('title') + ' · ' + t(state);
    scope.textContent = t('scope');
    data.textContent = t('data');
    retention.textContent = t('retention');
    grant.textContent = t('grant');
    grant.hidden = state === 'loading' || state === 'ready';
    stop.textContent = t(grant.hidden ? 'revoke' : 'decline');
    notice.textContent = t(state);
  }
  function revoke() {
    close?.();
    close = undefined;
    show('off');
  }
  stop.onclick = revoke;
  grant.onclick = event => {
    if (!event.isTrusted || grant.hidden) return;
    revoke();
    if (!hasLoadedEngine()) return show('waiting');
    show('loading');
    stop.focus();
    try {
      close = connect(__BRIDGE_ORIGIN__, observeLiveAttempts, show);
    } catch { show('unavailable'); }
  };
  window.addEventListener('pagehide', revoke);
  new MutationObserver(() => show(panel.dataset.state)).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang'],
  });
  show('off');
  document.body.append(panel);
}

try { install(); } catch { /* Optional preview has no authority over the app. */ }
