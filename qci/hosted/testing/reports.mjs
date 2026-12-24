import worker from '../reports.mjs';
import { fakeTeam } from './team.mjs';

const site = {
  fetch(request, env, ctx) {
    fakeTeam(env);
    return worker.fetch(request, env, ctx);
  },
};
export default site;
