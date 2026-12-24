import {
  hasDuplicateOrNestedJsonObjectKeys, parseAndValidateQciReportJson,
} from '../lib/qci/schema.ts';

export const statuses = new Map([['invalid', 400], ['missing', 404], ['conflict', 409], ['limited', 429]]);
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
    // Whether this place has the measurement at all. Switched off, it keeps
    // its button and answers that it is unavailable, so an outage is seen.
    reliabilityEnabled: Boolean(reliability),
  }]);
  add('reliability', 20, body => {
    if (!exact(body, [])) return [400];
    return controls.reliability && reliability ? [200, reliability()] : [503];
  });
  add('update', 30, body => controls.manage ? [200, update(body)] : [403]);
  return routes;
}
