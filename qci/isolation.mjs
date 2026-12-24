import assert from 'node:assert/strict';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';

const forbidden = /\/api\/(?:login|logout|issues|update|report|track|delete|technical|reliability)|qci-opt-in|technical-v1|qci-privacy|data-reliability|receipt-v2|x-qci-(?:consent|csrf|assertion|verifier)|idempotency-key|\/admin\.js|\/report\.js|node:sqlite|followup_secrets|بلاغات تراصف/i;
function inspect(path, content) {
  assert.doesNotMatch(path, /(?:^|\/)(?:qci|admin|report)(?:\/|\.|$)/i);
  assert.doesNotMatch(content, forbidden, 'Gateway code leaked into ' + path);
  if (path === 'index.html') {
    const policies = content.match(/<meta http-equiv="Content-Security-Policy" content="[^"]+"/g);
    assert.equal(policies?.length, 1);
    const directives = policies[0].split('content="')[1].split(';').map(x => x.trim());
    assert.deepEqual(directives.filter(x => x.startsWith('connect-src')), ["connect-src 'none'"]);
    assert(!directives.some(x => /^(frame-src|child-src)\b/.test(x)));
    assert(directives.includes("form-action 'none'"));
    assert(directives.includes("default-src 'none'"));
  }
}
const root = new URL('../dist/', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
assert.throws(() => inspect('index.html', html.replace("connect-src 'none'", "connect-src 'self'")));
assert.throws(() => inspect('assets/planted.js', 'fetch("/api/issues")'));
assert.throws(() => inspect('admin.js', ''));
assert.throws(() => inspect('index.html', html.replace("connect-src", "frame-src 'self'; connect-src")));
assert.throws(() => inspect('assets/planted.js', 'qci-opt-in'));
let count = 0;
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const path = entry.parentPath + '/' + entry.name;
  if (!/\.(js|mjs|html|css|map|json|svg)$/.test(path)) continue;
  inspect(relative(fileURLToPath(root), path), readFileSync(path, 'utf8'));
  count++;
}
inspect('index.html', html);
assert(count > 0);
console.log('QCI financial bundle isolation passed', count, 'assets and five negative controls');
