// vector.enabled: auto turns semantic and hybrid search on and off with the
// index: a Pelican rebuild can add or remove its vectors without a config change.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('../support/harness');

const modes = async user => (await user.call('GET', '/api/config')).body.search_modes;
const waitFor = async (check, what) => {
  for (let i = 0; i < 60; i++) {
    if (await check()) return;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail(`timed out waiting for ${what}`);
};

test('vector search follows the index with vector.enabled: auto', async t => {
  const app = await startApp({ vector: 'auto' });
  t.after(() => app.stop());
  const alice = await app.login('alice');

  await t.test('off while the index has no vectors', async () => {
    assert.deepEqual(await modes(alice), ['keyword', 'advanced']);
    assert.equal((await alice.call('GET', '/api/search?mode=semantic&q=x')).status, 400);
    assert.match(app.log(), /Vector search off: the index has no passage vectors/);
  });

  await t.test('on once the index has them, and off again when they go', async () => {
    await app.control('vectors_on');
    await waitFor(async () => (await modes(alice)).includes('semantic'), 'semantic mode');
    assert.deepEqual(await modes(alice), ['keyword', 'semantic', 'hybrid', 'advanced']);
    assert.equal((await alice.call('GET', '/api/search?mode=semantic&q=report')).status, 200);
    await app.control('vectors_off');
    await waitFor(async () => !(await modes(alice)).includes('semantic'), 'semantic mode to go');
  });

  await t.test('a failed check keeps the last answer', async () => {
    await app.control('vectors_on');
    await waitFor(async () => (await modes(alice)).includes('semantic'), 'semantic mode');
    await app.control('fail?n=3');
    await waitFor(() => /Couldn't check the index for vectors \(vector search stays on\)/.test(app.log()), 'a failed check');
    assert.ok((await modes(alice)).includes('semantic'));
  });
});

test('vector.enabled: auto starts on when the index already has vectors', async t => {
  const app = await startApp({ vector: 'auto', indexVectors: true });
  t.after(() => app.stop());
  const alice = await app.login('alice');
  assert.ok((await modes(alice)).includes('semantic'));   // checked before the server took requests
});

test('vector.enabled: false stays off whatever the index has', async t => {
  const app = await startApp({ vector: false, indexVectors: true });
  t.after(() => app.stop());
  const alice = await app.login('alice');
  assert.deepEqual(await modes(alice), ['keyword', 'advanced']);
  assert.equal((await app.control('requests')).length, 0);
});
