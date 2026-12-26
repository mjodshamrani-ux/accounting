// Runs the Safari report check on this Mac and records the result on the
// commit being released, for scripts/release-gate.mjs. The files checked must
// be exactly the files of that commit on GitHub.
// pnpm release:safari-on-mac [commit] [--dry]
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { MAC_CHECK } from './release-gate.mjs';

const root = path.resolve(import.meta.dirname, '..');
const repo = 'mjodshamrani-ux/accounting';
const dry = process.argv.includes('--dry');
const out = (command, ...args) => execFileSync(command, args, { cwd: root, encoding: 'utf8' }).trim();

if (process.platform !== 'darwin') throw Error('The Safari engine check runs on macOS only.');
const sha = process.argv.slice(2).find((value) => value !== '--dry') ?? out('git', 'rev-parse', 'HEAD');
if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Name the commit by its full hash.');
const same = () => {
  if (out('git', 'status', '--porcelain')) throw Error('This checkout has changes that are not committed.');
  const here = out('git', 'rev-parse', 'HEAD^{tree}');
  const there = out('gh', 'api', `repos/${repo}/git/commits/${sha}`, '--jq', '.tree.sha');
  if (here !== there) throw Error('The files here are not the files of that commit on GitHub.');
};
same();
const passed = spawnSync(process.execPath, ['qci/ui/safari.mjs'], { cwd: root, stdio: 'inherit', timeout: 420_000 }).status === 0;
same();
const state = passed ? 'success' : 'failure';
if (dry) console.log(`Dry run: ${state} would be recorded on ${sha}.`);
else {
  out('gh', 'api', `repos/${repo}/statuses/${sha}`, '-f', `state=${state}`, '-f', `context=${MAC_CHECK}`,
    '-f', `description=Safari report check ${passed ? 'passed' : 'did not pass'} on the owner's Mac`);
  console.log(`Recorded ${state} on ${sha}.`);
}
if (!passed) process.exitCode = 1;
