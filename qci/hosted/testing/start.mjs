import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildHosted } from '../build.mjs';

const wrangler = process.env.QCI_WRANGLER ??
  fileURLToPath(new URL('../../../.github/cloudflare-deployer/node_modules/.bin/wrangler', import.meta.url));
const port = () => new Promise((resolve, reject) => {
  const probe = createServer().once('error', reject).listen(0, '127.0.0.1', () => {
    const { port: free } = probe.address();
    probe.close(() => resolve(free));
  });
});
const team = 'qci-test.cloudflareaccess.com';
const audience = 'ab'.repeat(32);
const founder = 'founder@example.test';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
export const identity = { team, audience, email: founder };
export const published = [{ ...publicKey.export({ format: 'jwk' }), kid: 'one' }];
const part = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function token({ claims = {}, head = {}, key = privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const signed = part({ alg: 'RS256', kid: 'one', typ: 'JWT', ...head }) + '.' + part({
    aud: [audience], email: founder, iss: 'https://' + team, type: 'app', sub: 'x',
    iat: now, nbf: now, exp: now + 3600, ...claims,
  });
  return signed + '.' + sign('RSA-SHA256', Buffer.from(signed), key).toString('base64url');
}
export const forged = () => token({ key: other });

// Both Workers on Cloudflare's own runtime, on this device only.
export async function startHosted({ everyone = false, settings = {} } = {}) {
  const out = await mkdtemp(join(tmpdir(), 'qci-hosted-'));
  const origins = {};
  const ports = {};
  for (const name of ['quality', 'reports']) {
    ports[name] = await port();
    origins[name] = 'http://127.0.0.1:' + ports[name];
  }
  const paths = await buildHosted(join(out, 'build'), {
    team, audience, founder, alertFrom: 'alerts@example.test', everyone, local: origins,
    ...(everyone ? { contact: 'privacy@example.test', controller: 'مؤسسة الاختبار', controllerEn: 'Test Establishment' } : {}), ...settings,
  });
  const children = [];
  let output = '';
  async function close() {
    await Promise.all(children.map(child => new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', resolve);
      child.kill('SIGTERM');
    })));
    await rm(out, { recursive: true, force: true });
  }
  try {
    for (const name of ['quality', 'reports']) {
      const config = JSON.parse(await readFile(paths[name], 'utf8'));
      config.main = fileURLToPath(new URL(name + '.mjs', import.meta.url));
      config.vars.TEST_KEYS = JSON.stringify(published);
      if (name === 'quality') {
        config.durable_objects.bindings.push({ name: 'TRIAL', class_name: 'Trial' });
        config.migrations[0].new_sqlite_classes.push('Trial');
      }
      await writeFile(paths[name], JSON.stringify(config));
      const child = spawn(wrangler, ['dev', '--config', paths[name], '--ip', '127.0.0.1', '--port', String(ports[name]),
        '--inspector-port', String(await port()), '--persist-to', join(out, 'state-' + name), '--show-interactive-dev-session=false'], {
        cwd: out, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_REGISTRY_PATH: join(out, 'registry'), CI: '1' },
      });
      children.push(child);
      for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output += data; });
      const deadline = Date.now() + 40_000;
      while (!(await fetch(origins[name]).then(() => true, () => false))) {
        if (Date.now() > deadline || child.exitCode !== null) throw new Error('hosted start\n' + output);
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }
    return { ...origins, close, output: () => output };
  } catch (error) {
    await close();
    throw error;
  }
}
