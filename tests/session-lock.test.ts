import test from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import {
  isLockedSession,
  lockedName,
  lockedSize,
  lockedWith,
  lockSession,
  longEnough,
  SessionLockError,
  unlockSession,
} from '../lib/session-lock.ts';

const bytes = (text: string) =>
  new TextEncoder().encode(text).buffer as ArrayBuffer;
const text = (buffer: ArrayBuffer) => new TextDecoder().decode(buffer);
const session = bytes(
  JSON.stringify({ format: 'mizan-session', note: 'INV-7001 مورد 1250.75' }),
);
const password = 'كلمة سر 2026';
const refuses = (reason: 'closed' | 'damaged') => (error: unknown) =>
  error instanceof SessionLockError && error.reason === reason;

void test('a locked session opens with its password only, and shows nothing without it', async () => {
  const locked = await lockSession(session, password);
  assert.equal(isLockedSession(locked), true);
  assert.equal(isLockedSession(session), false);
  for (const word of ['INV-7001', 'مورد', '1250.75', 'mizan', password])
    assert.equal(text(locked).includes(word), false, word);
  assert.deepEqual(Object.keys(JSON.parse(text(locked))), [
    'format',
    'version',
    'salt',
    'iv',
    'data',
  ]);
  assert.equal(text(await unlockSession(locked, password)), text(session));
  for (const wrong of ['', 'كلمة سر 2027', `${password} `])
    await assert.rejects(unlockSession(locked, wrong), refuses('closed'));
});

void test('another program opens it from the written rules alone', async () => {
  // The rules of version 1, spelled out: a file locked today must open with
  // them for as long as anyone keeps it.
  const locked = JSON.parse(text(await lockSession(session, password)));
  const [salt, iv, data] = [locked.salt, locked.iv, locked.data].map(
    (part: string) => Buffer.from(part, 'base64'),
  );
  assert.deepEqual([salt.length, iv.length], [16, 12]);
  const key = pbkdf2Sync(
    password.normalize('NFKC'),
    salt,
    600_000,
    32,
    'sha256',
  );
  const open = createDecipheriv('aes-256-gcm', key, iv);
  open.setAAD(Buffer.from('tarasuf-locked-session:1'));
  open.setAuthTag(data.subarray(-16));
  let opened = '';
  assert.doesNotThrow(() => {
    opened = open.update(data.subarray(0, -16), undefined, 'utf8');
    opened += open.final('utf8');
  });
  assert.equal(opened, text(session));
});

void test('the same session and password never give the same file twice', async () => {
  const [one, two] = await Promise.all([
    lockSession(session, password),
    lockSession(session, password),
  ]);
  const [a, b] = [one, two].map((file) => JSON.parse(text(file)));
  for (const part of ['salt', 'iv', 'data'])
    assert.notEqual(a[part], b[part], part);
});

void test('one password typed on two keyboards is one password', async () => {
  // The same letters, composed and decomposed: أ, and é.
  const locked = await lockSession(session, 'أمان café 26'.normalize('NFC'));
  let opened: ArrayBuffer | undefined;
  await assert.doesNotReject(async () => {
    opened = await unlockSession(locked, 'أمان café 26'.normalize('NFD'));
  });
  assert.equal(text(opened!), text(session));
});

void test('a changed or cut file is refused, and never opened in part', async () => {
  const locked = JSON.parse(text(await lockSession(session, password)));
  const other = JSON.parse(text(await lockSession(session, password)));
  const open = (changes: object) =>
    unlockSession(bytes(JSON.stringify({ ...locked, ...changes })), password);
  assert.equal(text(await open({})), text(session));
  const flipped =
    (locked.data[0] === 'A' ? 'B' : 'A') + String(locked.data).slice(1);
  for (const changes of [
    { data: flipped },
    { data: String(locked.data).slice(4) },
    { salt: other.salt },
    { iv: other.iv },
  ])
    await assert.rejects(open(changes), refuses('closed'));
  for (const changes of [
    { version: 2 },
    { format: 'mizan-session' },
    { salt: '' },
    { iv: 'AAAA' },
    { data: '' },
    { data: 'not base64!' },
    { data: 'A' },
    { salt: 'AAAA'.repeat(1024) },
    { salt: `${String(locked.salt).slice(0, 20)}AAAA` },
    { salt: 7 },
  ])
    await assert.rejects(open(changes), refuses('damaged'));
  await assert.rejects(
    unlockSession(bytes('{"format":"tarasuf-locked-session",'), password),
    refuses('damaged'),
  );
});

void test('a file that is no lock at all is damaged, never a failure of the page', async () => {
  for (const other of ['null', '7', '"locked"', '[]', '{}', '', '{"format":7}'])
    await assert.rejects(
      unlockSession(bytes(other), password),
      refuses('damaged'),
      other,
    );
});

void test('a locked file an editor has spread over lines still asks for its password', async () => {
  const locked = JSON.parse(text(await lockSession(session, password)));
  for (const spread of [
    JSON.stringify(locked, null, 2),
    `\uFEFF${JSON.stringify(locked)}`,
    `\r\n ${JSON.stringify(locked, null, '\t')}\n`,
  ]) {
    assert.equal(isLockedSession(bytes(spread)), true);
    assert.equal(
      text(await unlockSession(bytes(spread), password)),
      text(session),
    );
  }
  // The words inside a session's own text are not a lock.
  assert.equal(
    isLockedSession(bytes('{"note":"tarasuf-locked-session"}')),
    false,
  );
});

void test('a short password is refused before anything is written', async () => {
  assert.equal(longEnough('1234567'), false);
  assert.equal(longEnough('12345678'), true);
  // Counted as letters: a letter of two code units is one.
  assert.equal(longEnough('🔒🔒🔒🔒'), false);
  await assert.rejects(lockSession(session, '1234567'), refuses('closed'));
});

// The largest session any workspace opens is 96 MB: locked and opened whole on
// 2026-12-26 in 12 s. The size kept here crosses every step the file is cut in.
void test('a large session is locked and opened whole', async () => {
  const large = new Uint8Array(4 * 1024 * 1024 + 1);
  for (let at = 0; at < large.length; at += 4093) large[at] = at % 251;
  const locked = await lockSession(large.buffer, password);
  assert.equal(isLockedSession(locked), true);
  assert.ok(locked.byteLength <= lockedSize(large.length));
  const opened = new Uint8Array(await unlockSession(locked, password));
  assert.equal(Buffer.compare(opened, large), 0);
  await assert.rejects(
    unlockSession(new ArrayBuffer(locked.byteLength + 4096), password),
    refuses('damaged'),
  );
});

void test('without a password the session is saved as it always was', async () => {
  assert.equal(await lockedWith(session), session);
  assert.equal(lockedName('a-session.json'), 'a-session.json');
  // An empty password is still a password asked for: never an open file.
  await assert.rejects(lockedWith(session, ''), refuses('closed'));
  assert.equal(isLockedSession(await lockedWith(session, password)), true);
  assert.equal(lockedName('a.session.json', password), 'a.session.locked.json');
});
