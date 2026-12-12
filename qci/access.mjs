import { createHash, randomBytes, timingSafeEqual, verify } from 'node:crypto';

const secret = () => randomBytes(32).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest();
const matches = (expected, value) =>
  typeof value === 'string' && /^[\w-]{43}$/.test(value) &&
  timingSafeEqual(expected, digest(value));

function decode(segment) {
  const bytes = Buffer.from(segment, 'base64url');
  if (bytes.toString('base64url') !== segment) throw new Error('encoding');
  return JSON.parse(new TextDecoder('utf8', { fatal: true }).decode(bytes));
}

// Optional offline identity boundary. Pin one issuer, key, audience and MFA-verified
// founder. No discovery, fallback key, token-directed network access or forwarded identity.
export function founderAssertion({ key, kid, issuer, audience, subject }) {
  if (key?.type !== 'public' || key.asymmetricKeyType !== 'rsa' ||
      !(key.asymmetricKeyDetails?.modulusLength >= 2048) ||
      ![kid, issuer, audience, subject].every(s => typeof s === 'string' && s.trim()) ||
      new URL(issuer).protocol !== 'https:') throw new Error('identity configuration');
  return (jwt, now) => {
    try {
      if (typeof jwt !== 'string' || jwt.length > 4096) return false;
      const parts = jwt.split('.');
      if (parts.length !== 3 || parts.some(p => !/^[\w-]+$/.test(p))) return false;
      const [head, body, signature] = parts;
      const h = decode(head);
      if (h.alg !== 'RS256' || h.kid !== kid || h.typ !== 'JWT' ||
          Object.keys(h).length !== 3 ||
          !verify('RSA-SHA256', Buffer.from(head + '.' + body), key,
            Buffer.from(signature, 'base64url'))) return false;
      const c = decode(body);
      const t = Math.floor(now / 1000);
      return c.iss === issuer && c.sub === subject &&
        (c.aud === audience || (Array.isArray(c.aud) && c.aud.length === 1 && c.aud[0] === audience)) &&
        Array.isArray(c.amr) && c.amr.includes('mfa') &&
        [c.iat, c.nbf, c.exp].every(Number.isSafeInteger) &&
        c.iat <= t && c.nbf <= t && t < c.exp && c.exp - c.iat <= 900;
    } catch {
      return false;
    }
  };
}

// Single local founder. A code is usable once and only within five minutes of boot.
// Return opaque credentials to the caller once, retain only digests in the session.
export function createAccess(now, identity) {
  const verifyIdentity = identity === undefined ? undefined : founderAssertion(identity);
  const code = secret();
  let challenge = digest(code);
  const deadline = now() + 300_000;
  let session;
  function validIdentity(headers) {
    return !verifyIdentity || verifyIdentity(headers['x-qci-assertion'], now());
  }
  function login(value, headers) {
    if (!challenge || now() >= deadline || !matches(challenge, value) || !validIdentity(headers)) return null;
    challenge = undefined;
    const token = secret();
    const csrf = secret();
    session = { token: digest(token), csrf: digest(csrf), until: now() + 900_000 };
    return { token, csrf };
  }
  function authorized(headers) {
    const bearer = /^Bearer ([\w-]{43})$/.exec(headers.authorization ?? '');
    return Boolean(session && now() < session.until && bearer &&
      matches(session.token, bearer[1]) && matches(session.csrf, headers['x-qci-csrf']) &&
      validIdentity(headers));
  }
  function revoke() {
    session = undefined;
    challenge = undefined;
  }
  return { code, login, authorized, revoke };
}
