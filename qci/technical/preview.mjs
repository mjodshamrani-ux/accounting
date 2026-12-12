// Separate, in-memory development build. No change to Vite's published entry,
// output directory or CSP, no dev server, generic file server or proxy.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { listen, technicalRoutes } from '../gateway.mjs';

const path = name => fileURLToPath(new URL(name, import.meta.url));
const js = 'text/javascript; charset=utf-8';
const html = 'text/html; charset=utf-8';
const mime = { js, css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2' };

async function application(assets, bridgeOrigin, distribution) {
  const results = await build({
    root: path('../../'), envDir: false, logLevel: 'silent',
    define: { __BRIDGE_ORIGIN__: JSON.stringify(bridgeOrigin) },
    plugins: [{
      name: 'loopback-only-consent',
      enforce: 'pre',
      resolveId(source, importer) {
        if (importer === path('../../lib/qci/lifecycle.ts') && source === './live.ts') return path('live.ts');
      },
      transformIndexHtml: {
        order: 'pre',
        handler: () => [{ tag: 'script', attrs: { type: 'module', src: '/qci/technical/entry.js' }, injectTo: 'body' }],
      },
    }],
    build: { write: false, copyPublicDir: false },
  });
  for (const chunk of [results].flat().flatMap(result => result.output)) {
    const name = chunk.fileName;
    if (name === 'index.html') assets.set('/', [chunk.source, html]);
    else if (name.startsWith('assets/')) {
      const type = mime[name.split('.').at(-1)];
      if (type) assets.set('/' + name, [chunk.type === 'chunk' ? chunk.code : chunk.source, type]);
    }
  }
  // Use only reviewed public assets. Never resolve an HTTP URL against disk.
  for (const { path: name } of distribution) {
    if (!/^(?:fonts\/[-\w.]+\.woff2|brand\/[-\w.]+\.(?:svg|png)|favicon\.(?:svg|png))$/.test(name)) continue;
    assets.set('/' + name, [await readFile(path('../../public/' + name)), mime[name.split('.').at(-1)]]);
  }
}

export async function startLocal(listeners, ingest, controls, now) {
  const financial = new Map();
  const bridge = new Map();
  const parent = {};
  const child = { enabled: () => controls.bridge };
  const app = await listen(financial, new Map(), parent);
  listeners.push(app);
  const broker = await listen(bridge, technicalRoutes(ingest, controls, now), child);
  listeners.push(broker);
  const financialOrigin = app.origin;
  const bridgeOrigin = broker.origin;
  const dist = await readFile(path('../../dist/index.html'), 'utf8');
  const { distribution } = JSON.parse(await readFile(path('../../public-safe-manifest.json'), 'utf8'));
  if (createHash('sha256').update(dist).digest('hex') !==
      distribution.find(item => item.path === 'index.html')?.sha256) throw new Error('Unreviewed application');
  const policy = dist.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!policy?.includes("connect-src 'none';") || policy.includes('frame-src') ||
      !policy.includes("default-src 'none';")) throw new Error('Unverified application policy');
  parent.financialPolicy = policy + ' frame-ancestors \'none\'; frame-src ' + bridgeOrigin + '/bridge';
  child.bridgePolicy = "default-src 'none'; script-src 'self'; base-uri 'none'; form-action 'none'; " +
    'frame-ancestors ' + financialOrigin + '; connect-src ' + bridgeOrigin + '/api/technical';
  const result = await build({
    configFile: false, envDir: false, publicDir: false, logLevel: 'silent',
    define: { __FINANCIAL_ORIGIN__: JSON.stringify(financialOrigin) },
    build: { write: false, lib: { entry: path('bridge.js'), formats: ['es'] } },
  });
  const chunks = [result].flat().flatMap(output => output.output);
  if (chunks.length !== 1 || chunks[0].type !== 'chunk') throw new Error('Unexpected bridge output');
  bridge.set('/bridge', ['<!doctype html><meta name="referrer" content="no-referrer"><script type="module" src="/bridge.js"></script>', html]);
  bridge.set('/bridge.js', [chunks[0].code, js]);
  await application(financial, bridgeOrigin, distribution);
  return { financialOrigin, bridgeOrigin };
}
