import { handshake, match, project, trusted } from './protocol.mjs';

const origin = __FINANCIAL_ORIGIN__;
let bound = false;
let port;
let busy = false;
let serial = 0;
let active;

function revoke() {
  bound = true;
  port?.close();
  port = null;
  active?.abort();
}
window.addEventListener('pagehide', revoke);
window.addEventListener('message', event => {
  if (bound || parent !== top || parent === window || location.origin === origin ||
      location.href !== location.origin + '/bridge') return;
  const capability = event.data?.capability;
  if (!trusted(event, origin, parent, 'bind', capability, 1)) return;
  bound = true;
  port = event.ports[0];
  port.onmessageerror = revoke;
  port.onmessage = async message => {
    if (!message.isTrusted || !port || busy || message.ports.length || parent === window) return revoke();
    const data = message.data;
    const candidate = data?.event;
    const id = serial + 1;
    if (!match(data, { id, event: candidate })) return revoke();
    const event = project(candidate);
    if (!event) return revoke();
    serial = id;
    busy = true;
    active = new AbortController();
    const timeout = setTimeout(() => active?.abort(), 6000);
    let result = 'drop';
    try {
      const response = await fetch('/api/technical', {
        method: 'POST', mode: 'same-origin', redirect: 'error', credentials: 'omit',
        cache: 'no-store', referrerPolicy: 'no-referrer', signal: active.signal,
        headers: { 'Content-Type': 'application/json', 'X-QCI-Consent': 'technical-v1' },
        body: JSON.stringify(event),
      });
      if (response.status === 200 || response.status === 201) result = 'ok';
      else if ([500, 502, 504].includes(response.status)) result = 'retry';
      else if ([401, 403, 429, 503].includes(response.status)) result = 'stop';
    } catch {
      result = 'retry';
    } finally {
      clearTimeout(timeout);
      active = null;
      busy = false;
    }
    port?.postMessage({ id, result });
  };
  parent.postMessage(handshake('ready', capability), origin);
});
