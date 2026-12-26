import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { decide, MAC_CHECK, readAll, SAFARI_JOB } from '../scripts/release-gate.mjs';

const yaml = createRequire(import.meta.url)('js-yaml') as { load: (text: string) => unknown };

// What may reach tarasuf.app when the Pages run did not pass. The shapes are
// those GitHub gave for the 0.4.70 run: the Safari job cancelled with no step
// and no machine, and the run concluded as a failure like any other.
const sha = 'a'.repeat(40);
const owner = 'owner';
type Job = Record<string, unknown> & { name: string };
const job = (name: string, more = {}): Job => ({
  name, status: 'completed', conclusion: 'success', head_sha: sha, runner_id: 7, steps: [{ name: 'Set up job' }], ...more,
});
const starved = (more = {}) => job(SAFARI_JOB, { conclusion: 'cancelled', runner_id: 0, steps: [], ...more });
const others = (more: Record<string, object> = {}) =>
  ['build', 'mutations', 'deploy'].map((name) => job(name, more[name]));
const pass = (more = {}) => ({ context: MAC_CHECK, state: 'success', creator: { login: owner }, ...more });
const facts = (more = {}) => ({
  conclusion: 'failure', sha, owner, attempts: [[...others(), starved()]], statuses: [pass()], ...more,
});
const result = (more = {}) => decide(facts(more)).result;

void test('a run in which everything passed is released, with nothing else asked', () => {
  assert.equal(decide({ conclusion: 'success', sha, owner }).result, 'release');
});

void test('no macOS machine: released with a pass on the Mac, and only then', () => {
  assert.equal(result(), 'release');
  assert.equal(result({ attempts: [[...others(), starved()], [...others(), starved()]] }), 'release');
  assert.equal(result({ statuses: [] }), 'wait');
  assert.equal(result({ statuses: [pass({ context: 'another check' })] }), 'wait');
  assert.equal(result({ statuses: [pass({ creator: { login: 'someone' } })] }), 'stop');
  assert.equal(result({ statuses: [pass({ creator: null })] }), 'stop');
  assert.equal(result({ statuses: [pass({ state: 'failure' })] }), 'stop');
  assert.equal(result({ statuses: [pass({ state: 'pending' })] }), 'stop');
  // The newest record counts: a later failure replaces an earlier pass.
  assert.equal(result({ statuses: [pass({ state: 'failure' }), pass()] }), 'stop');
});

void test('a Safari check that started stops the release, whatever the Mac says', () => {
  const ran = [
    job(SAFARI_JOB, { conclusion: 'failure' }),
    job(SAFARI_JOB, { conclusion: 'cancelled' }),
    job(SAFARI_JOB, { conclusion: 'timed_out' }),
    starved({ runner_id: 7 }),
    starved({ steps: [{ name: 'Set up job' }] }),
    starved({ steps: undefined }),
    starved({ conclusion: 'failure' }),
    starved({ conclusion: 'skipped' }),
    starved({ status: 'queued', conclusion: null }),
    starved({ status: 'in_progress' }),
  ];
  for (const safari of ran) {
    assert.equal(result({ attempts: [[...others(), safari]] }), 'stop', JSON.stringify(safari));
    // Failed once, then no machine for the second attempt: still a failure.
    assert.equal(result({ attempts: [[...others(), safari], [...others(), starved()]] }), 'stop');
  }
});

void test('any other check that did not pass stops the release', () => {
  for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out', 'neutral', null])
    for (const name of ['build', 'mutations', 'deploy'])
      assert.equal(result({ attempts: [[...others({ [name]: { conclusion } }), starved()]] }), 'stop');
  // Another job without a machine is not the Safari check.
  assert.equal(result({ attempts: [[...others({ mutations: { conclusion: 'cancelled', runner_id: 0, steps: [] } }), starved()]] }), 'stop');
  assert.equal(result({ attempts: [[...others({ build: { status: 'in_progress', conclusion: null } }), starved()]] }), 'stop');
  // Failed at first and passed when run again, as GitHub itself counts it.
  assert.equal(result({ attempts: [[...others({ build: { conclusion: 'failure' } }), starved()], [...others(), starved()]] }), 'release');
});

void test('an incomplete or foreign list of jobs stops the release', () => {
  assert.equal(result({ attempts: [] }), 'stop');
  assert.equal(result({ attempts: [[]] }), 'stop');
  assert.equal(result({ attempts: [others()] }), 'stop');
  assert.equal(result({ attempts: [[...others(), starved(), starved()]] }), 'stop');
  assert.equal(result({ attempts: [[...others().slice(1), starved()]] }), 'stop');
  assert.equal(result({ attempts: [[...others().slice(0, 2), starved()]] }), 'stop');
  assert.equal(result({ attempts: [[...others(), starved({ head_sha: 'b'.repeat(40) })]] }), 'stop');
  for (const conclusion of ['cancelled', 'skipped', 'timed_out', 'action_required', '', undefined])
    assert.equal(result({ conclusion }), 'stop');
});

void test('every page is read, a busy GitHub is asked again, and a short list is refused', async () => {
  const all = Array.from({ length: 70 }, (_, id) => ({ id }));
  let calls = 0;
  const server = (total: number, busy: number) => async (url: string) => {
    calls += 1;
    if (calls <= busy) return new Response('busy', { status: 502 });
    const page = Number(new URL(url).searchParams.get('page'));
    return Response.json({ total_count: total, jobs: all.slice((page - 1) * 30, page * 30) });
  };
  const read = (total: number, busy = 0) => {
    calls = 0;
    return readAll('jobs', 'jobs', { fetch: server(total, busy) as unknown as typeof fetch, token: undefined, wait: 0 });
  };
  assert.deepEqual(await read(70), all);
  assert.deepEqual(await read(70, 4), all);
  await assert.rejects(read(71), /70 of 71/);
  await assert.rejects(read(70, 99), /502/);
  assert.equal(calls, 6);
  // A refusal is an answer: it is not asked again.
  let asked = 0;
  const refused = (async () => { asked += 1; return new Response('', { status: 403 }); }) as unknown as typeof fetch;
  await assert.rejects(readAll('jobs', 'jobs', { fetch: refused, token: undefined, wait: 0 }), /403/);
  assert.equal(asked, 1);
});

void test('the workflows are wired to this rule', () => {
  const load = (name: string) => yaml.load(fs.readFileSync(`.github/workflows/${name}.yml`, 'utf8')) as {
    name: string;
    on: { workflow_run: object };
    jobs: Record<string, { name?: string; if?: string; needs?: string; outputs?: object; permissions?: object; 'continue-on-error'?: boolean; 'runs-on': string; steps: { id?: string; run?: string; env?: object; 'continue-on-error'?: boolean }[] }>;
  };
  const pages = load('pages');
  const cloudflare = load('cloudflare');
  const safari = pages.jobs['reports-safari'];
  assert.equal(safari.name, SAFARI_JOB);
  assert.equal(safari.if, undefined);
  assert.match(safari['runs-on'], /^macos-/);
  assert.equal(safari['continue-on-error'], undefined);
  assert.equal(safari.steps.at(-1)?.run, 'pnpm test:browser:qci:safari');
  assert.deepEqual(cloudflare.on.workflow_run, { workflows: [pages.name], branches: ['main'], types: ['completed'] });
  const { approve, deploy } = cloudflare.jobs;
  assert.equal(deploy.needs, 'approve');
  assert.equal(deploy.if, "needs.approve.outputs.release == 'true'");
  assert.deepEqual(approve.outputs, { release: '${{ steps.gate.outputs.release }}' });
  assert.deepEqual(approve.permissions, { actions: 'read', contents: 'read', statuses: 'read' });
  const event = 'github.event.workflow_run';
  for (const part of [
    "github.event_name == 'workflow_run'",
    `(${event}.conclusion == 'success' || ${event}.conclusion == 'failure')`,
    `${event}.head_repository.full_name == github.repository`,
    `${event}.head_branch == 'main'`,
    `${event}.path == '.github/workflows/pages.yml'`,
  ]) assert.ok(approve.if?.split(' && ').map((s) => s.trim()).includes(part), part);
  const gate = approve.steps.at(-1);
  assert.equal(gate?.id, 'gate');
  assert.equal(gate?.run, 'node scripts/release-gate.mjs');
  assert.equal(gate?.['continue-on-error'], undefined);
  assert.deepEqual(gate?.env, {
    GH_TOKEN: '${{ github.token }}',
    APPROVED_SHA: `\${{ ${event}.head_sha }}`,
    APPROVED_RUN: `\${{ ${event}.id }}`,
    RUN_ATTEMPT: `\${{ ${event}.run_attempt }}`,
    RUN_CONCLUSION: `\${{ ${event}.conclusion }}`,
  });
});
