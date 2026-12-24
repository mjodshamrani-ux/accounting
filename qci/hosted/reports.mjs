import { serve } from './http.mjs';
import { founderGate } from './identity.mjs';

// Closed unless deliberately opened: without AUDIENCE=everyone only the founder,
// through Access, reaches the page, its files or its three operations.
let gate;
const site = {
  fetch(request, env) {
    gate ??= founderGate({ team: env.ACCESS_TEAM, audience: env.ACCESS_AUD, email: env.FOUNDER });
    return serve(request, env, {
      own: ['/report.js', '/privacy.js'],
      routes: ['/api/report', '/api/track', '/api/delete'],
      admitted: ({ headers }) => env.AUDIENCE === 'everyone' || gate(headers.get('cf-access-jwt-assertion')),
      call: (path, raw, headers) => env.QUALITY.call(path, raw, headers),
    });
  },
};
export default site;
