import { createServer } from 'node:http';
import {
  QCI_MAX_REPORT_JSON_BYTES, hasDuplicateOrNestedJsonObjectKeys, parseAndValidateQciReportJson,
} from '../lib/qci/schema.ts';
import { StoreError } from './store/policy.mjs';

const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'",
  "font-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'",
  "form-action 'none'", "object-src 'none'",
].join('; ');
const protections = {
  'Content-Security-Policy': policy,
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'X-Frame-Options': 'DENY',
};
const statuses = new Map([['invalid', 400], ['missing', 404], ['conflict', 409], ['limited', 429]]);
const json = 'application/json';
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const exact = (value, fields) => Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));

function parse(raw) {
  if (hasDuplicateOrNestedJsonObjectKeys(raw)) return null;
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        ['__proto__', 'constructor', 'prototype'].some(key => Object.hasOwn(body, key))) return null;
    return body;
  } catch {
    return null;
  }
}

// Fixed cardinality per process and route. No IP, cookies or participant identifiers.
// Keep deletion independent of the submission, lookup and founder budgets.
function quota(now, perMinute, perDay) {
  let minute = -1, day = -1, burst = 0, total = 0;
  return () => {
    const tick = Math.floor(now() / 60_000);
    const date = Math.floor(tick / 1440);
    if (tick > minute) { minute = tick; burst = 0; }
    if (date > day) { day = date; total = 0; }
    return ++burst <= perMinute && ++total <= perDay;
  };
}

export function participantRoutes({ submit, track, remove }, controls, now) {
  const lookup = (operation, deleting) => ({
    allowed: quota(now, 30, 2000),
    run(raw) {
      if (!deleting && !controls.tracking) return [503];
      const body = parse(raw);
      if (!body || !exact(body, ['id', 'secret']) ||
          typeof body.id !== 'string' || !/^[\w-]{22}$/.test(body.id) ||
          typeof body.secret !== 'string' || !/^[\w-]{43}$/.test(body.secret)) return [400];
      const result = operation(body.id, body.secret);
      return result ? [200, deleting ? { deleted: true } : { status: result.status }] : [404];
    },
  });
  return new Map([
    ['/api/report', {
      allowed: quota(now, 20, 1000),
      run(raw, headers) {
        if (!controls.intake) return [503];
        const nonce = headers['idempotency-key'];
        const verifier = headers['x-qci-verifier'];
        if (headers['x-qci-consent'] !== 'report-v1' || !nonce || !verifier) return [400];
        const report = parseAndValidateQciReportJson(raw);
        if (!report.ok) return [400];
        const { created } = submit(report.value, nonce, verifier);
        return [created ? 201 : 200, { accepted: true }];
      },
    }],
    ['/api/track', lookup(track, false)],
    ['/api/delete', lookup(remove, true)],
  ]);
}

// No report or founder capabilities are available on this listener.
export function technicalRoutes(ingest, controls, now) {
  return new Map([['/api/technical', {
    allowed: quota(now, 180, 2000),
    run(raw, headers) {
      if (!controls.technical || !controls.bridge) return [503];
      if (headers['x-qci-consent'] !== 'technical-v1' ||
          ['cookie', 'authorization', 'referer', 'idempotency-key', 'x-qci-csrf',
            'x-qci-verifier', 'x-qci-assertion'].some(key => Object.hasOwn(headers, key))) return [403];
      const event = parse(raw);
      if (!event || event.operation === 'startup') return [400];
      const { created } = ingest(event);
      return [created ? 201 : 200, { accepted: true }];
    },
  }]]);
}

export function founderRoutes({ dashboard, update, reliability }, access, controls, now) {
  const routes = new Map();
  function add(name, limit, handler) {
    routes.set('/api/' + name, {
      allowed: quota(now, limit, limit * 20),
      run(raw, headers) {
        if (!controls.admin) return [503];
        if (name !== 'login' && !access.authorized(headers)) return [401];
        const body = parse(raw);
        return body ? handler(body, headers) : [400];
      },
    });
  }
  add('login', 5, (body, headers) => {
    if (!exact(body, ['code'])) return [400];
    const session = access.login(body.code, headers);
    return session ? [200, session] : [401];
  });
  add('logout', 10, body => {
    if (!exact(body, [])) return [400];
    access.revoke();
    return [200, { ok: true }];
  });
  add('issues', 60, filters => [200, {
    ...dashboard(filters), intakeEnabled: controls.intake,
    trackingEnabled: controls.tracking, canManage: controls.manage,
  }]);
  add('reliability', 20, body => {
    if (!exact(body, [])) return [400];
    return controls.reliability && reliability ? [200, reliability()] : [503];
  });
  add('update', 30, body => controls.manage ? [200, update(body)] : [403]);
  return routes;
}

// One authority per listener. No filesystem lookup from a URL, query, proxy, redirect,
// cookie authentication, request logging, error echo, raw-error retention or CORS.
export async function listen(assets, routes, preview = null) {
  const server = createServer({
    maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000,
    connectionsCheckingInterval: 1000, keepAliveTimeout: 2000,
  }, async (req, res) => {
    const send = (status, value = {}, type = json) => {
      const headers = { ...protections, 'Content-Type': type };
      if (status >= 400) headers.Connection = 'close';
      if (status === 200 && preview?.financialPolicy && req.url === '/') {
        headers['Content-Security-Policy'] = preview.financialPolicy;
      }
      if (status === 200 && preview?.bridgePolicy && req.url === '/bridge') {
        // Only this one loopback document is embeddable. The HTTP ancestor
        // pin replaces DENY on this response alone. No wildcards or CORS.
        delete headers['X-Frame-Options'];
        headers['Content-Security-Policy'] = preview.bridgePolicy;
      }
      res.writeHead(status, headers);
      res.end(type === json ? JSON.stringify(value) : value);
    };
    try {
      const headers = req.headers;
      if (headers.host !== host || Object.values(req.headersDistinct).some(v => v.length !== 1) ||
          headers['transfer-encoding'] !== undefined || headers['content-encoding'] !== undefined ||
          headers.expect !== undefined) return send(400);
      if (preview?.bridgePolicy) {
        if (!preview.enabled()) return send(503);
        if (headers.cookie || headers.referer || headers.authorization) return send(403);
      }
      const asset = assets.get(req.url);
      if (asset && req.method === 'GET' && !headers['content-length']) return send(200, ...asset);
      const route = routes.get(req.url);
      if (!route) return send(404);
      if (req.method !== 'POST') return send(405);
      if (headers.origin !== 'http://' + host ||
          (headers['sec-fetch-site'] !== undefined && headers['sec-fetch-site'] !== 'same-origin')) return send(403);
      if (!route.allowed()) return send(429);
      if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(headers['content-type'])) return send(415);
      const size = Number(headers['content-length']);
      if (!Number.isSafeInteger(size) || size <= 0) return send(400);
      if (size > QCI_MAX_REPORT_JSON_BYTES) return send(413);
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > size) return send(413);
        chunks.push(chunk);
      }
      if (length !== size || !req.complete) return send(400);
      let raw;
      try { raw = utf8.decode(Buffer.concat(chunks)); } catch { return send(400); }
      // Re-check kill switches and authorization after any asynchronous body read.
      send(...route.run(raw, headers));
    } catch (error) {
      if (!res.headersSent && !res.destroyed) {
        send(error instanceof StoreError ? statuses.get(error.code) ?? 503 : 503);
      }
    }
  });
  server.maxHeadersCount = 0; // Byte limit above. Never silently discard duplicate headers.
  server.maxConnections = 48;
  server.on('clientError', (_, socket) => socket.destroy());
  server.on('checkContinue', (_, res) => res.writeHead(417, { ...protections, Connection: 'close' }).end());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const host = '127.0.0.1:' + server.address().port;
  return {
    origin: 'http://' + host,
    close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }),
  };
}
