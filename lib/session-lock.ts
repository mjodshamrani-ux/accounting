// A session file holds the accountant's own files. Saved with a password, it can
// be left on a shared device: without the password nobody reads it, and nobody
// can recover it either. The password is never stored, sent or written anywhere.
const FORMAT = 'tarasuf-locked-session';
const VERSION = 1;
// PBKDF2-HMAC-SHA-256 at the count OWASP recommends. Fixed for version 1 and
// never read from the file, so that no file can weaken it or stall the page.
const ROUNDS = 600_000;
const SALT = 16;
const IV = 12;
const TAG = 16;
export const PASSWORD_LENGTH = 8;
/** How large a session of this size is when locked: in the letters of base64,
 * with its envelope. */
export const lockedSize = (session: number) =>
  Math.ceil((session + TAG) / 3) * 4 + 1024;
/** The largest session any workspace opens. */
const MAX_LOCKED = lockedSize(96 * 1024 * 1024);
const bound = new TextEncoder().encode(`${FORMAT}:${VERSION}`);

/** Why a locked file did not open. The page has its own words for each. */
export class SessionLockError extends Error {
  readonly reason: 'closed' | 'damaged' | 'given-up';
  constructor(reason: 'closed' | 'damaged' | 'given-up') {
    super(reason);
    this.reason = reason;
  }
}

/** The accountant closed the question: nothing failed. */
export const gaveUp = (error: unknown) =>
  error instanceof SessionLockError && error.reason === 'given-up';

const letters = (bytes: Uint8Array) => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000)
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};
type Part = 'salt' | 'iv' | 'data';
const bytesOf = (value: unknown, length?: number) => {
  if (
    typeof value !== 'string' ||
    (length !== undefined && value.length !== Math.ceil(length / 3) * 4) ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  )
    throw new SessionLockError('damaged');
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(value), (letter) => letter.charCodeAt(0));
  } catch {
    throw new SessionLockError('damaged');
  }
  if (length !== undefined && bytes.length !== length)
    throw new SessionLockError('damaged');
  return bytes;
};

async function keyOf(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  use: 'encrypt' | 'decrypt',
) {
  // One password typed on two keyboards may be spelled with other code points.
  const typed = new TextEncoder().encode(password.normalize('NFKC'));
  const base = await crypto.subtle.importKey('raw', typed, 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [use],
  );
}

export const longEnough = (password: string) =>
  Array.from(password.normalize('NFKC')).length >= PASSWORD_LENGTH;

export async function lockSession(
  session: ArrayBuffer,
  password: string,
): Promise<ArrayBuffer> {
  if (!longEnough(password)) throw new SessionLockError('closed');
  const salt = crypto.getRandomValues(new Uint8Array(SALT));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: bound },
    await keyOf(password, salt, 'encrypt'),
    session,
  );
  const file = {
    format: FORMAT,
    version: VERSION,
    salt: letters(salt),
    iv: letters(iv),
    data: letters(new Uint8Array(data)),
  };
  const locked = new TextEncoder().encode(JSON.stringify(file)).buffer;
  // Never hand over a file that does not open again: it may be the only copy.
  const again = new Uint8Array(await unlockSession(locked, password));
  const original = new Uint8Array(session);
  if (
    again.length !== original.length ||
    again.some((byte, at) => byte !== original[at])
  )
    throw new SessionLockError('damaged');
  return locked;
}

/** Told from the first letters: a session saved without a password is read as
 * it always was, whatever its size. An editor may have added spaces or lines. */
export function isLockedSession(file: ArrayBuffer): boolean {
  const start = new TextDecoder().decode(file.slice(0, 256));
  return new RegExp(`^\\s*\\{\\s*"format"\\s*:\\s*"${FORMAT}"`).test(start);
}

export async function unlockSession(
  file: ArrayBuffer,
  password: string,
): Promise<ArrayBuffer> {
  if (file.byteLength > MAX_LOCKED) throw new SessionLockError('damaged');
  let parsed: Partial<Record<'format' | 'version' | Part, unknown>> | null;
  try {
    parsed = JSON.parse(new TextDecoder().decode(file));
  } catch {
    throw new SessionLockError('damaged');
  }
  if (parsed?.format !== FORMAT || parsed.version !== VERSION)
    throw new SessionLockError('damaged');
  const salt = bytesOf(parsed.salt, SALT);
  const iv = bytesOf(parsed.iv, IV);
  const data = bytesOf(parsed.data);
  if (data.length < TAG) throw new SessionLockError('damaged');
  const key = await keyOf(password, salt, 'decrypt');
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: bound },
      key,
      data,
    );
  } catch {
    // A wrong password and a changed file cannot be told apart.
    throw new SessionLockError('closed');
  }
}

/** The bytes and the name of a session file: locked when a password was given. */
export const lockedWith = async (session: ArrayBuffer, password?: string) =>
  password === undefined ? session : lockSession(session, password);
export const lockedName = (name: string, password?: string) =>
  password === undefined ? name : name.replace(/\.json$/, '.locked.json');
