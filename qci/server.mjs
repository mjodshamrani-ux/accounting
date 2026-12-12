import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { openStore } from './store/index.mjs';
import { seed as loadExamples } from './ui/seed.mjs';
import { createAccess } from './access.mjs';
import { founderRoutes, listen, participantRoutes } from './gateway.mjs';

const js = 'text/javascript; charset=utf-8';
const source = path => readFile(new URL(path, import.meta.url));
let compiled;
async function compileSchema() {
  const result = await build({
    configFile: false, envDir: false, publicDir: false, logLevel: 'silent',
    build: {
      write: false,
      lib: { entry: fileURLToPath(new URL('../lib/qci/schema.ts', import.meta.url)), formats: ['es'] },
    },
  });
  const chunks = [result].flat().flatMap(value => value.output);
  if (chunks.length !== 1 || chunks[0].type !== 'chunk' || chunks[0].imports.length ||
      chunks[0].dynamicImports.length) throw new Error('unexpected schema bundle');
  return chunks[0].code;
}

async function assets() {
  compiled ??= compileSchema();
  const common = new Map([
    ['/schema.js', [await compiled, js]],
    ['/style.css', [await source('ui/style.css'), 'text/css; charset=utf-8']],
    ['/i18n.js', [await source('ui/i18n.js'), js]],
    ['/brand/tarasuf-mark.svg', [await source('../public/brand/tarasuf-mark.svg'), 'image/svg+xml']],
  ]);
  for (const font of ['thmanyah-serif-display-bold', 'noto-sans-arabic-variable', 'dm-serif-display-latin-400-normal']) {
    const path = '/fonts/' + font + '.woff2';
    common.set(path, [await source('../public' + path), 'font/woff2']);
  }
  return Promise.all(['report', 'admin'].map(async name => new Map([
    ...common,
    ['/', [await source('ui/' + name + '.html'), 'text/html; charset=utf-8']],
    ['/' + name + '.js', [await source('ui/' + name + '.js'), js]],
  ])));
}

const switches = ['intake', 'tracking', 'admin', 'manage'];
export async function startPreview({
  seed = false, now = Date.now, dailyLimit = 500, filename = ':memory:', identity,
  disabled = [],
} = {}) {
  if (!Array.isArray(disabled) || disabled.some(k => !switches.includes(k)) ||
      (seed && filename !== ':memory:')) throw new Error('invalid preview configuration');
  const controls = Object.fromEntries(switches.map(k => [k, !disabled.includes(k)]));
  const [publicAssets, adminAssets] = await assets();
  const { code, ...access } = createAccess(now, identity);
  const store = openStore({ filename, now, dailyLimit });
  const listeners = [];
  let timer;
  function disable(key) {
    if (!switches.includes(key)) throw new Error('unknown switch');
    controls[key] = false;
    if (key === 'admin') access.revoke();
  }
  async function close() {
    clearInterval(timer);
    access.revoke();
    await Promise.all(listeners.map(listener => listener.close()));
    store.close();
  }
  try {
    store.purge();
    if (seed) loadExamples(store, now);
    const { submit, track, remove, list, update, budget, urgent } = store;
    const intake = await listen(publicAssets, participantRoutes({ submit, track, remove }, controls, now));
    listeners.push(intake);
    const admin = await listen(adminAssets, founderRoutes({ list, update, budget, urgent }, access, controls, now));
    listeners.push(admin);
    timer = setInterval(() => {
      try { store.purge(); }
      catch {
        switches.forEach(disable);
        process.stderr.write('QCI maintenance failed. Access suspended.\n');
      }
    }, 3_600_000).unref();
    return { intakeOrigin: intake.origin, adminOrigin: admin.origin, code, disable, close };
  } catch (error) {
    await close();
    throw error;
  }
}

// Opt-in, synthetic, loopback-only preview. Never print a capability or accept it in a URL.
async function main() {
  const disabled = process.argv.slice(2).map(arg => {
    if (!arg.startsWith('--disable-')) throw new Error('invalid option');
    return arg.slice(10);
  });
  const preview = await startPreview({ seed: true, disabled });
  let directory;
  let timer;
  async function erase() {
    if (directory) await rm(directory, { recursive: true, force: true });
  }
  try {
    directory = await mkdtemp(join(tmpdir(), 'qci-'));
    const path = join(directory, 'access');
    await writeFile(path, preview.code + '\n', { mode: 0o600, flag: 'wx' });
    timer = setTimeout(erase, 300_000).unref();
    let stopping = false;
    async function stop() {
      if (stopping) return;
      stopping = true;
      clearTimeout(timer);
      await preview.close();
      await erase();
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    process.stdout.write(['Local synthetic preview only', preview.intakeOrigin,
      preview.adminOrigin, 'One-use founder code file (5 minutes) ' + path, ''].join('\n'));
  } catch {
    await preview.close();
    await erase();
    throw new Error('preview setup');
  }
}

if (import.meta.main) {
  main().catch(() => {
    process.stderr.write('QCI preview unavailable. Check local setup.\n');
    process.exitCode = 1;
  });
}
