import { handshake, match, project, trusted } from './protocol.mjs';

const ttl = 300_000;
const capacity = 20;
// An acknowledged start is no longer a queued event. Allow long-running
// work to settle within the server's 24h window, tracking only its nonce.
const membership = 86_400_000;

// One FIFO and one in-flight message, including retries. A terminal must
// belong to an admitted start under this lease. Overflow loses observations,
// never displaces an in-flight item and never creates another denominator.
export function delivery(send, stop, now = Date.now) {
  const queue = [];
  const starts = new Map();
  let serial = 0;
  let ready = false;
  let closed = false;
  let pending = false;
  let timer;
  let watchdog;
  let retry;
  let last = -1;
  function close() {
    closed = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    clearTimeout(retry);
    queue.length = 0;
    starts.clear();
  }
  function fail() {
    close();
    stop();
  }
  function expire() {
    clearTimeout(timer);
    let time;
    try { time = now(); } catch { return fail(); }
    if (!Number.isSafeInteger(time) || time < last) return fail();
    last = time;
    for (const [key, until] of starts) if (time >= until) starts.delete(key);
    if (queue.length && queue[0].until <= time) return fail();
    const deadline = Math.min(queue[0]?.until ?? Infinity, ...starts.values());
    if (Number.isFinite(deadline)) timer = setTimeout(expire, deadline - time);
  }
  function pump() {
    if (closed || pending || !ready || !queue.length) return;
    expire();
    if (closed) return;
    pending = true;
    const head = queue[0];
    head.tries++;
    watchdog = setTimeout(fail, 8000);
    try { send({ id: ++serial, event: head.event }); }
    catch { fail(); }
  }
  function enqueue(candidate) {
    if (closed) return;
    const event = project(candidate);
    if (!event) return;
    expire();
    if (closed || queue.length >= capacity) return;
    const nonce = event.attempt_nonce;
    if (event.kind === 'started') {
      if (starts.size >= capacity || starts.has(nonce)) return;
      starts.set(nonce, last + membership);
    } else if (!starts.delete(nonce)) return;
    queue.push({ event, tries: 0, until: last + ttl });
    expire();
    // Never perform message delivery in the synchronous financial operation.
    queueMicrotask(pump);
  }
  function receive(data) {
    if (closed) return;
    const result = ['ok', 'drop', 'retry', 'stop'].find(result => match(data, { id: serial, result }));
    if (!pending || !result || result === 'stop' || retry) return fail();
    clearTimeout(watchdog);
    const head = queue[0];
    if (result === 'retry' && head.tries < 2) {
      retry = setTimeout(() => {
        retry = undefined;
        pending = false;
        pump();
      }, 250);
      return;
    }
    if (result !== 'ok' && head.event.kind === 'started') {
      // The acknowledgement may have been lost. Don't retry or send a
      // potentially orphaned terminal on another connection.
      return fail();
    }
    queue.shift();
    pending = false;
    expire();
    pump();
  }
  return { enqueue, close, receive, ready() { ready = true; pump(); } };
}

export function connect(origin, subscribe, status) {
  if (origin === location.origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
      window !== window.top || !window.isSecureContext) throw new Error('Invalid local boundary');
  const capability = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    x => x.toString(16).padStart(2, '0')).join('');
  const frame = document.createElement('iframe');
  // Ports isolate DOM access, not cookies. Never navigate an ordinary
  // credentialed iframe, even to a second listener on the loopback host.
  if (!('credentialless' in frame)) throw new Error('Credentialless frame unavailable');
  frame.credentialless = true;
  frame.hidden = true;
  frame.title = 'QCI';
  frame.referrerPolicy = 'no-referrer';
  frame.sandbox = 'allow-scripts allow-same-origin';
  const { port1, port2 } = new MessageChannel();
  let state = 'loading';
  let release;
  let timeout;
  const channel = delivery(data => port1.postMessage(data), fail);
  function close() {
    state = 'closed';
    release?.();
    channel.close();
    clearTimeout(timeout);
    window.removeEventListener('message', bind);
    port1.close();
    port2.close();
    frame.remove();
  }
  function fail() {
    if (state === 'closed') return;
    close();
    status('unavailable');
  }
  function bind(event) {
    if (state !== 'binding' || !trusted(event, origin, frame.contentWindow, 'ready', capability, 0)) return;
    state = 'ready';
    clearTimeout(timeout);
    window.removeEventListener('message', bind);
    status('ready');
    channel.ready();
  }
  try {
    release = subscribe(channel.enqueue);
    window.addEventListener('message', bind);
    port1.onmessage = message => {
      if (!message.isTrusted || state !== 'ready' || message.ports.length) return fail();
      channel.receive(message.data);
    };
    port1.onmessageerror = fail;
    frame.onerror = fail;
    frame.onload = () => {
      if (state !== 'loading') return fail();
      state = 'binding';
      try { frame.contentWindow.postMessage(handshake('bind', capability), origin, [port2]); }
      catch { fail(); }
    };
    timeout = setTimeout(fail, 8000);
    frame.src = origin + '/bridge';
    document.body.append(frame);
    return close;
  } catch {
    close();
    throw new Error('Channel unavailable');
  }
}
