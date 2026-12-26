// Decides whether a finished Pages run may reach tarasuf.app. A run in which
// every job passed may, as always. One case is added: GitHub had no macOS
// machine for the Safari check, so that job was cancelled before it started.
// Then a pass of the same check on the owner's Mac, recorded on the same
// commit by scripts/record-safari-on-mac.mjs, stands in for it. A Safari check
// that started and did not pass stops the release, in any attempt, whatever
// the Mac says, and so does any other job.
import { appendFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export const SAFARI_JOB =
  'Send a report from the Safari engine, and see the planted refusal (QCI-2)';
export const MAC_CHECK = 'safari-reports-on-mac';

const neverStarted = (job) =>
  job.status === 'completed' &&
  job.conclusion === 'cancelled' &&
  !job.runner_id &&
  Array.isArray(job.steps) &&
  job.steps.length === 0;

/**
 * attempts: the jobs of attempt 1, 2, ... of the run. statuses: the commit
 * statuses, newest first. Returns release, stop, or wait (only the record of
 * the Mac check is missing).
 * @param {{ conclusion?: string, sha?: string, owner?: string, attempts?: Record<string, any>[][], statuses?: Record<string, any>[] }} facts
 */
export function decide({ conclusion, sha, owner, attempts = [], statuses = [] }) {
  if (conclusion === 'success') return { result: 'release', why: 'Every check passed.' };
  const stop = (why) => ({ result: 'stop', why });
  if (conclusion !== 'failure') return stop(`The run ended as ${conclusion}.`);
  if (!attempts.length || attempts.some((jobs) => !jobs.length)) return stop('The jobs of the run are not known.');
  if (attempts.flat().some((job) => job.head_sha !== sha)) return stop('A job belongs to another commit.');
  for (const [at, jobs] of attempts.entries()) {
    const safari = jobs.filter((job) => job.name === SAFARI_JOB);
    if (safari.length !== 1) return stop(`Attempt ${at + 1} does not have one Safari check.`);
    if (!neverStarted(safari[0])) return stop(`The Safari check started in attempt ${at + 1} and the run did not pass.`);
  }
  const others = attempts.at(-1).filter((job) => job.name !== SAFARI_JOB);
  const open = others.find((job) => job.status !== 'completed' || job.conclusion !== 'success');
  if (open) return stop(`Another check did not pass: ${open.name}`);
  for (const name of ['build', 'deploy'])
    if (!others.some((job) => job.name === name)) return stop(`The run has no ${name} job.`);
  const latest = statuses.find((status) => status.context === MAC_CHECK);
  const missing = 'GitHub had no macOS machine for the Safari check, and';
  if (!latest) return { result: 'wait', why: `${missing} no pass on the owner's Mac is recorded for this commit.` };
  if (latest.creator?.login !== owner) return stop(`${missing} the recorded pass is not the owner's.`);
  if (latest.state !== 'success') return stop(`${missing} the check on the owner's Mac did not pass.`);
  return { result: 'release', why: `${missing} it passed on the owner's Mac. Every other check passed.` };
}

/**
 * Reads every page; GitHub answers 502 to large pages of jobs now and then.
 * @param {string} path
 * @param {string | null} key
 * @param {{ fetch?: typeof fetch, token?: string, wait?: number }} options
 */
export async function readAll(path, key, { fetch: get = fetch, token, wait = 3000 } = {}) {
  const list = [];
  for (let page = 1; ; page += 1) {
    let body;
    for (let turn = 1; body === undefined; turn += 1) {
      const answer = await get(`https://api.github.com/${path}?per_page=30&page=${page}`, {
        headers: { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) },
      }).catch(() => null);
      if (answer?.ok) body = await answer.json();
      else if (turn === 6 || (answer && answer.status < 500 && answer.status !== 429))
        throw Error(`GitHub did not answer ${path}: ${answer?.status ?? 'no connection'}`);
      else await pause(wait * turn);
    }
    const part = key ? body[key] : body;
    list.push(...part);
    if (part.length < 30) {
      if (key && list.length !== body.total_count) throw Error(`GitHub listed ${list.length} of ${body.total_count} ${key}.`);
      return list;
    }
  }
}

async function main() {
  const { GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_OWNER: owner, GH_TOKEN: token } = process.env;
  const { APPROVED_SHA: sha, APPROVED_RUN: run, RUN_ATTEMPT: count, RUN_CONCLUSION: conclusion } = process.env;
  const facts = { conclusion, sha, owner };
  if (conclusion === 'failure') {
    if (!/^[a-f0-9]{40}$/.test(sha ?? '') || !/^\d+$/.test(run ?? '') || !/^[1-9]\d?$/.test(count ?? ''))
      throw Error('The run to decide on is not named.');
    facts.attempts = [];
    for (let attempt = 1; attempt <= Number(count); attempt += 1)
      facts.attempts.push(await readAll(`repos/${repo}/actions/runs/${run}/attempts/${attempt}/jobs`, 'jobs', { token }));
    facts.statuses = await readAll(`repos/${repo}/commits/${sha}/statuses`, null, { token });
  }
  const { result, why } = decide(facts);
  console.log(`${result}: ${why}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `release=${result === 'release'}\n`);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${result === 'release' ? 'May be released.' : 'No production change.'} ${why}\n`);
  if (result === 'wait') {
    console.error('On the Mac, in a clean checkout of this commit: pnpm release:safari-on-mac. Then run this workflow again.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
