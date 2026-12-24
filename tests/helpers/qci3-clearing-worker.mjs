import assert from 'node:assert/strict';
import { parentPort } from 'node:worker_threads';

const retained = new Set();
globalThis.WeakRef = class extends WeakRef {
  constructor(target) {
    super(target);
    retained.add(target);
  }
};

let digests = 0;
let digestGate;
const subtle = crypto.subtle;
const digest = subtle.digest.bind(subtle);
subtle.digest = async (...args) => {
  digests++;
  if (digestGate) await digestGate;
  return digest(...args);
};

let replies;
globalThis.self = {
  importScripts() {},
  onmessage: null,
  postMessage(reply) {
    replies.push(reply);
  },
};
await import('../../lib/reconciliation/worker.ts');

parentPort.on('message', async ({ request, intervening }) => {
  replies = [];
  digests = 0;
  if (intervening) {
    const gate = Promise.withResolvers();
    digestGate = gate.promise;
    const pending = self.onmessage({ data: request });
    // readFile reaches the gated digest before yielding to the newer request.
    assert.equal(digests, 1);
    assert.deepEqual(replies, []);
    await self.onmessage({ data: intervening });
    digestGate = undefined;
    gate.resolve();
    await pending;
  } else {
    await self.onmessage({ data: request });
  }
  parentPort.postMessage({ replies, digests });
});
