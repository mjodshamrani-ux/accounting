import { DurableObject } from 'cloudflare:workers';
import { openDurable } from '../durable.mjs';
import worker, { Intake, QualityStore } from '../quality.mjs';
import { fakeTeam } from './team.mjs';
import { scenario } from './scenario.mjs';

export { Intake, QualityStore };
export class Trial extends DurableObject {
  story() { return JSON.stringify(scenario((now, dailyLimit) => openDurable(this.ctx.storage, { now, dailyLimit }))); }
  reopen() {
    const store = openDurable(this.ctx.storage, {});
    this.ctx.storage.sql.exec('DROP TABLE ledger_identity');
    let refused = false;
    try { openDurable(this.ctx.storage, {}); } catch { refused = true; }
    return Boolean(store) && refused;
  }
}
const site = {
  async fetch(request, env, ctx) {
    fakeTeam(env);
    const { pathname } = new URL(request.url);
    const trial = name => env.TRIAL.get(env.TRIAL.idFromName(name));
    if (pathname === '/testing/story') return new Response(await trial('story').story());
    if (pathname === '/testing/reopen') return Response.json(await trial('reopen').reopen());
    return worker.fetch(request, env, ctx);
  },
};
export default site;
