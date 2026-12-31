// Synthetic protocol controls only. No production imports. Node 22.13+.
import test from 'node:test';
import assert from 'node:assert/strict';

const domains = 'SUP BNK CLR AR GLT ALL FIN IC PG INV FA PAY'.split(' ');
const routes = ['D', 'M', 'T'];
function measure(plan, attempts) {
  const ids = new Set(plan);
  assert.equal(ids.size, plan.length);
  const outcomes = new Map(plan.map(id => [id, new Map()]));
  const counts = { D: [0, plan.length], M: [0, 0], T: [0, 0] };
  for (const { id, route, state, source, intervention } of attempts) {
    const history = outcomes.get(id);
    assert.ok(history && routes.includes(route) && !history.has(route));
    assert.ok(['ok', 'review', 'unsupported', 'error', 'wrong'].includes(state));
    assert.equal(source, route === 'T' ? 'template' : 'native');
    assert.equal(intervention, route !== 'D');
    if (route !== 'D') {
      assert.ok(['review', 'unsupported', 'error'].includes(history.get('D')));
      assert.ok(!history.has('T') && history.get('M') !== 'ok' && history.get('M') !== 'wrong');
      counts[route][1]++;
    }
    history.set(route, state);
    if (state === 'ok') counts[route][0]++;
  }
  for (const history of outcomes.values()) {
    assert.ok(history.has('D'), 'missing first attempt');
    assert.ok(![...history.values()].includes('wrong'), 'incorrect financial result');
  }
  return counts;
}
const event = (id, route, state) => ({
  id, route, state, source: route === 'T' ? 'template' : 'native', intervention: route !== 'D',
});
for (const domain of domains) {
  await test(domain + ' / first attempt, recovery and missing denominator', () => {
    const plan = ['a', 'b', 'c', 'd', 'e'].map(letter => domain + letter);
    const [a, b, c, d, e] = plan;
    const log = [event(a, 'D', 'ok'), event(b, 'D', 'review'), event(b, 'M', 'ok'),
      event(c, 'D', 'unsupported'), event(c, 'T', 'ok'), event(d, 'D', 'error'),
      event(d, 'M', 'review'), event(d, 'T', 'review'), event(e, 'D', 'review')];
    assert.deepEqual(measure(plan, log), { D: [1, 5], M: [1, 2], T: [1, 2] });
    assert.deepEqual(measure([], []), { D: [0, 0], M: [0, 0], T: [0, 0] });
    assert.throws(() => measure(plan, log.slice(0, -1)));
    assert.throws(() => measure(plan, [...log, event(c, 'D', 'ok')]));
    assert.throws(() => measure(plan, [...log, event(a, 'T', 'ok')]));
    assert.throws(() => measure([a], [{ ...event(a, 'T', 'ok'), route: 'D' }]));
    assert.throws(() => measure([a], [{ ...event(a, 'M', 'ok'), route: 'D' }]));
    assert.throws(() => measure([a], [event(a, 'D', 'wrong')]));
  });
}

// Tiny independent enumeration of non-overlapping candidate explanations.
// Candidate eligibility is an input assumption. An uncovered member stays open.
function explain(edges, required, limit) {
  const solutions = [];
  let steps = 0;
  function visit(i, used, selected) {
    if (++steps > limit) throw Error('incomplete');
    if (i === edges.length) {
      if (required.every(id => used.has(id))) solutions.push(selected);
      return;
    }
    visit(i + 1, used, selected);
    const { name, members } = edges[i];
    if (members.some(id => used.has(id))) return;
    visit(i + 1, new Set([...used, ...members]), [...selected, name]);
  }
  visit(0, new Set(), []);
  return solutions;
}
await test('competition survives reorder, timeout and positive disambiguation', () => {
  const single = { name: 'single', members: ['p', 'i'] };
  const group = { name: 'group', members: ['p', 'j', 'k'] };
  for (const list of [[single, group], [group, single]]) {
    assert.deepEqual(explain(list, ['p'], 20).flat().sort((a, b) => a.localeCompare(b, 'en')), ['group', 'single']);
    assert.throws(() => explain(list, ['p'], 2), /incomplete/);
    assert.deepEqual(explain(list, ['p', 'i', 'j'], 20), []);
  }
  assert.deepEqual(explain([group], ['p'], 20), [['group']]);
});
await test('supplier and bank arithmetic controls in minor units', () => {
  const supplier = 94000n - 14000n;
  assert.equal(supplier - 80000n, 0n);
  assert.equal(supplier - 80325n, -325n);
  assert.equal(120000n - 1800n - 270n, 117930n);
  const bank = 1000000n + 70000n - 20000n;
  const books = 1052500n - 2500n;
  assert.equal(bank, 1050000n);
  assert.equal(bank, books);
  assert.notEqual(bank, books + 2500n);
});
