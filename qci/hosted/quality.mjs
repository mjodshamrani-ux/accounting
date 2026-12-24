import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { parseAndValidateQciReportJson } from '../../lib/qci/schema.ts';
import { founderRoutes, participantRoutes, statuses } from '../routes.mjs';
import { risk, StoreError } from '../store/policy.mjs';
import { openDurable } from './durable.mjs';
import { serve } from './http.mjs';
import { founderGate } from './identity.mjs';

const HOUR = 3_600_000;
const known = ['intake', 'tracking', 'admin', 'manage'];

// The only holder of the reports. Quotas live in this one instance, so they
// are exact across locations, unlike the coarse limit at the edge.
export class QualityStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const store = openDurable(ctx.storage, { dailyLimit: 500 });
    const on = String(env.ENABLED ?? '').split(',');
    const controls = Object.fromEntries(known.map(name => [name, on.includes(name)]));
    const { submit, track, remove, dashboard, update } = store;
    // The founder is verified by the only Worker that can reach this side.
    const access = { login: () => null, authorized: () => true, revoke() {} };
    this.store = store;
    this.sides = {
      participant: participantRoutes({ submit, track, remove }, controls, Date.now),
      founder: founderRoutes({ dashboard, update }, access, controls, Date.now),
    };
    void ctx.blockConcurrencyWhile(async () => {
      if (await ctx.storage.getAlarm() === null) await ctx.storage.setAlarm(Date.now() + HOUR);
    });
  }

  call(side, path, raw, headers) {
    const route = this.sides[side].get(path);
    if (!route) return [404];
    if (!route.allowed()) return [429];
    let result;
    try {
      result = route.run(raw, headers);
    } catch (error) {
      return [error instanceof StoreError ? statuses.get(error.code) ?? 503 : 503];
    }
    if (path === '/api/report' && result[0] === 201 &&
        risk(parseAndValidateQciReportJson(raw).value)[0] === 'P0') this.raise();
    return result;
  }

  // At most one message an hour, with fixed words and nothing from the report.
  // A failed or postponed message waits for the hourly alarm.
  raise() {
    this.ctx.storage.kv.put('alert', true);
    this.ctx.waitUntil(this.deliver());
  }

  async deliver() {
    const { kv } = this.ctx.storage;
    if (!this.env.ALERT || !kv.get('alert') || Date.now() - (kv.get('alerted') ?? 0) < HOUR) return;
    kv.put('alerted', Date.now());
    try {
      await this.env.ALERT.send({
        from: this.env.ALERT_FROM, to: this.env.ALERT_TO,
        subject: 'بلاغ عاجل في تراصف',
        text: 'وصل بلاغ قد يؤثر على نتيجة مالية. راجعه في لوحة الجودة:\n' + this.env.ORIGIN,
      });
      kv.delete('alert');
    } catch {
      // Still pending. The provider's message is never kept or shown.
    }
  }

  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + HOUR);
    this.store.purge();
    await this.deliver();
  }
}

const store = env => env.STORE.get(env.STORE.idFromName('reports'), { locationHint: 'me' });

// The public Worker is bound to this entrypoint alone. It cannot list, read or
// change an issue, whatever happens to it.
export class Intake extends WorkerEntrypoint {
  call(path, raw, headers) {
    return store(this.env).call('participant', path, raw, headers);
  }
}

let gate;
const site = {
  fetch(request, env) {
    gate ??= founderGate({ team: env.ACCESS_TEAM, audience: env.ACCESS_AUD, email: env.FOUNDER });
    return serve(request, env, {
      own: ['/admin.js', '/technical.js'],
      routes: ['/api/issues', '/api/update'],
      admitted: ({ headers }) => gate(headers.get('cf-access-jwt-assertion')),
      call: (path, raw) => store(env).call('founder', path, raw, {}),
    });
  },
};
export default site;
