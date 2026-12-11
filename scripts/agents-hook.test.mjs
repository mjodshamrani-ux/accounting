import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../.agents/hooks/protect-recorded-evidence.mjs', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'agents-hook-'));
for (const path of [
  'audit/holdout/frozen/INPUT-MANIFEST.json',
  'audit/holdout/results/run-1.json',
  'audit/domain/oracle/oracle.py',
  'audit/old/reviews/original/probe.mjs',
  'lib/engine.ts',
]) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), '{}');
}
mkdirSync(join(root, 'scripts'), { recursive: true });
writeFileSync(
  join(root, 'scripts/lint-frozen-originals.json'),
  JSON.stringify({ files: [{ path: 'audit/old/reviews/original/probe.mjs' }] }),
);
test.after(() => rmSync(root, { recursive: true, force: true }));

function run(input, raw) {
  const result = spawnSync(process.execPath, [HOOK], {
    input: raw ?? JSON.stringify({ cwd: root, hookEventName: 'PreToolUse', ...input }),
    env: { ...process.env, TARASUF_PROJECT_DIR: root },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const toolCall = (Path, name = 'edit_file') => run({ toolCall: { id: 't1', name, args: { Path } } });

void test('existing sealed files and listed frozen originals are denied in Antigravity hook', () => {
  for (const target of [
    'audit/holdout/frozen/INPUT-MANIFEST.json',
    join(root, 'audit/old/reviews/original/probe.mjs'),
  ]) {
    const out = toolCall(target, 'write_file');
    assert.equal(out.decision, 'deny');
    assert.match(out.reason, /sealed evidence/);
  }
});

void test('path traversal into sealed evidence is denied', () => {
  const out = toolCall('lib/../audit/holdout/frozen/./INPUT-MANIFEST.json');
  assert.equal(out.decision, 'deny');
});

void test('existing recorded results and oracles prompt via ask', () => {
  assert.equal(toolCall('audit/holdout/results/run-1.json').decision, 'ask');
  assert.equal(toolCall('audit/domain/oracle/oracle.py', 'write_file').decision, 'ask');
});

void test('new evidence files, ordinary files, and external paths return empty object', () => {
  assert.deepEqual(toolCall('audit/holdout/frozen/NEW.json', 'write_file'), {});
  assert.deepEqual(toolCall('audit/holdout/results/run-2.json', 'write_file'), {});
  assert.deepEqual(toolCall('lib/engine.ts'), {});
  assert.deepEqual(toolCall(join(tmpdir(), 'elsewhere', 'frozen', 'x.json')), {});
  assert.deepEqual(run({ toolCall: { id: 't2', name: 'edit_file', args: {} } }), {});
});

void test('malformed stdin fails open with valid empty JSON object', () => {
  assert.deepEqual(run({}, 'not json'), {});
});

void test('.agents/hooks.json registers PreToolUse for edit_file and write_file', () => {
  const hooks = JSON.parse(readFileSync(new URL('../.agents/hooks.json', import.meta.url), 'utf8'));
  const [group] = hooks['protect-recorded-evidence'].PreToolUse;
  assert.deepEqual(group.matcher.split('|').sort(), ['edit_file', 'write_file']);
  assert.equal(group.hooks[0].type, 'command');
  assert.equal(group.hooks[0].command, 'node ./hooks/protect-recorded-evidence.mjs');
  assert.ok(group.hooks[0].timeout > 0 && group.hooks[0].timeout <= 30);
});
