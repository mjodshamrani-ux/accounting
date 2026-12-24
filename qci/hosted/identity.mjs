const HOUR = 3_600_000;
const decode = part => Uint8Array.from(
  atob(part.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
const parse = part => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decode(part)));

async function published(team) {
  const response = await fetch('https://' + team + '/cdn-cgi/access/certs', {
    redirect: 'manual', signal: AbortSignal.timeout(5000),
  });
  if (response.status !== 200) throw new Error('identity keys');
  return (await response.json()).keys;
}

// One team, one application, one founder. The second factor is a rule of the
// Access application itself: its token does not say which factors were used.
// Missing or malformed settings admit nobody.
export function founderGate({ team, audience, email }, { now = Date.now, keysOf = published } = {}) {
  const ready = /^[a-z0-9-]{1,63}\.cloudflareaccess\.com$/.test(team ?? '') &&
    /^[0-9a-f]{64}$/.test(audience ?? '') && /^[^\s@]+@[^\s@]+$/.test(email ?? '');
  let keys = new Map();
  let fetched = -Infinity;
  async function key(kid) {
    const age = now() - fetched;
    // Keys rotate. An unknown one may refresh the list, at most once a minute.
    if (age >= HOUR || (!keys.has(kid) && age >= 60_000)) {
      // Counted from the answer: a page asks for its files together, and those
      // that arrive before the first list fetch their own instead of failing.
      let list;
      try { list = await keysOf(team); } finally { fetched = now(); }
      keys = new Map(list.filter(item => item.kty === 'RSA').map(item => [item.kid, item]));
    }
    const { kty, n, e } = keys.get(kid);
    if (decode(n).length < 256) throw new Error('identity key size');
    return crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  return async token => {
    if (!ready || typeof token !== 'string' || token.length > 4096) return false;
    try {
      const parts = token.split('.');
      if (parts.length !== 3 || parts.some(part => !/^[\w-]+$/.test(part))) return false;
      const head = parse(parts[0]);
      if (head.alg !== 'RS256' || typeof head.kid !== 'string') return false;
      if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await key(head.kid), decode(parts[2]),
        new TextEncoder().encode(parts[0] + '.' + parts[1]))) return false;
      const claims = parse(parts[1]);
      const time = Math.floor(now() / 1000);
      return claims.iss === 'https://' + team && claims.type === 'app' &&
        Array.isArray(claims.aud) && claims.aud.length === 1 && claims.aud[0] === audience &&
        typeof claims.email === 'string' && claims.email.toLowerCase() === email.toLowerCase() &&
        [claims.iat, claims.exp].every(Number.isSafeInteger) &&
        claims.iat <= time + 30 && time < claims.exp && claims.exp - claims.iat <= 86_400;
    } catch {
      return false;
    }
  };
}
