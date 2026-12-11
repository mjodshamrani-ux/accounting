// Antigravity PreToolUse hook adapter for edit_file and write_file.
// Reuses the canonical judge() policy from .claude/hooks/protect-recorded-evidence.mjs
// without duplicating evidence-protection rules.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { judge } from '../../.claude/hooks/protect-recorded-evidence.mjs';

export function evaluateAntigravityPreToolUse(input, root) {
  const args = input?.toolCall?.args;
  const target =
    typeof args?.Path === 'string'
      ? args.Path
      : typeof args?.path === 'string'
        ? args.path
        : undefined;
  if (!target) return {};
  const decision = judge(
    {
      cwd: input?.cwd,
      tool_input: { file_path: target },
    },
    root,
  );
  if (!decision) return {};
  const [verdict, reason] = decision;
  return { decision: verdict, reason };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.stdout.write('{}');
    process.exit(0);
  }
  const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const root = resolve(process.env.TARASUF_PROJECT_DIR || defaultRoot);
  process.stdout.write(JSON.stringify(evaluateAntigravityPreToolUse(input, root)));
}
