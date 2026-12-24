import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { startPreview } from '../server.mjs';

// Every other browser check here is Chromium, which hid that Safari sent no
// page address with a report, so each one was refused. macOS only.
const run = promisify(execFile);
const folder = await mkdtemp(join(tmpdir(), 'qci-safari-'));
const { intakeOrigin, close } = await startPreview();
try {
  const app = join(folder, 'safari');
  await run('swiftc', [fileURLToPath(new URL('safari.swift', import.meta.url)), '-o', app], { timeout: 240_000 });
  const send = async (...fault) => (await run(app, [intakeOrigin + '/', ...fault], { timeout: 60_000 })).stdout.trim();
  assert.equal(await send(), 'received');
  assert.equal(await send('planted'), 'refused');
} finally {
  await close();
  await rm(folder, { recursive: true, force: true });
}
console.log('QCI report sent from the Safari engine; the planted refusal was seen');
