import { QCI_MAX_REPORT_JSON_BYTES } from '../../lib/qci/schema.ts';
import { protections } from '../protections.mjs';

const json = 'application/json';
const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2',
};
const shared = [
  '/schema.js', '/style.css', '/i18n.js', '/brand/tarasuf-mark.svg',
  '/fonts/thmanyah-serif-display-bold.woff2', '/fonts/noto-sans-arabic-variable.woff2',
  '/fonts/dm-serif-display-latin-400-normal.woff2',
];
// Participant capabilities only. Cookies, addresses, the identity token and
// every other header stop here and never reach the store.
const forwarded = ['idempotency-key', 'x-qci-verifier', 'x-qci-consent'];

function answer(status, value = {}, type = json) {
  return new Response(type === json ? JSON.stringify(value) : value, {
    status,
    headers: { ...protections, 'Content-Type': type, 'Strict-Transport-Security': 'max-age=31536000' },
  });
}

async function body(request, size) {
  const reader = request.body.getReader();
  const bytes = new Uint8Array(size);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > size) throw new Error('length');
    bytes.set(value, length);
    length += value.length;
  }
  if (length !== size) throw new Error('length');
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

// The hosted twin of the local listener: one origin, exact paths, no query,
// redirect, CORS, request log or error echo. The gate runs before anything.
export async function serve(request, env, { own, routes, admitted, call }) {
  try {
    const url = new URL(request.url);
    if (url.origin !== env.ORIGIN) return answer(404);
    if (!await admitted(request)) return answer(403);
    if (request.url !== url.origin + url.pathname) return answer(404);
    const path = url.pathname;
    if (request.method === 'GET' && (path === '/' || own.includes(path) || shared.includes(path))) {
      const file = path === '/' ? '/index.html' : path;
      const asset = await env.ASSETS.fetch(new URL(file, url.origin));
      if (asset.status !== 200) return answer(503);
      return answer(200, asset.body, types[file.split('.').pop()]);
    }
    if (!routes.includes(path)) return answer(404);
    if (request.method !== 'POST') return answer(405);
    const { headers } = request;
    if (headers.get('origin') !== env.ORIGIN ||
        !['same-origin', null].includes(headers.get('sec-fetch-site'))) return answer(403);
    if (!(await env.RATE.limit({ key: path })).success) return answer(429);
    if (headers.has('content-encoding')) return answer(400);
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers.get('content-type') ?? '')) return answer(415);
    const size = Number(headers.get('content-length'));
    if (!Number.isSafeInteger(size) || size <= 0) return answer(400);
    if (size > QCI_MAX_REPORT_JSON_BYTES) return answer(413);
    let raw;
    try { raw = await body(request, size); } catch { return answer(400); }
    const carried = Object.fromEntries(forwarded.filter(name => headers.has(name))
      .map(name => [name, headers.get(name)]));
    return answer(...await call(path, raw, carried));
  } catch {
    return answer(503);
  }
}
