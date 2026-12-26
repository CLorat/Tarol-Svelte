import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { answered } from '../sample-lists.mjs';

const token = () => 'x';

/** A backend whose list answers 503 `building` times, then `status`. */
async function backend(t, building, status = 200) {
  let asked = 0;
  const server = createServer((_, res) => {
    res.statusCode = asked++ < building ? 503 : status;
    res.end();
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${server.address().port}/auctions`, asked: () => asked };
}

test('waits while the list is being built', async (t) => {
  const b = await backend(t, 3);
  assert.equal(await answered(b.url, token, { pause: 1 }), 200);
  assert.equal(b.asked(), 4);
});

test('gives another answer as it is: a missing right is no reason to wait', async (t) => {
  const b = await backend(t, 0, 403);
  assert.equal(await answered(b.url, token, { pause: 1 }), 403);
});

test('a list that never gets there is an error', async (t) => {
  const b = await backend(t, Infinity);
  await assert.rejects(answered(b.url, token, { timeout: 20, pause: 5 }), /still answers 503/);
});

test('takes a new token for each try: one may expire during the wait', async (t) => {
  let issued = 0;
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.headers.authorization);
    res.statusCode = seen.length < 3 ? 503 : 200;
    res.end();
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/auctions`;
  assert.equal(await answered(url, () => `t${++issued}`, { pause: 1 }), 200);
  assert.deepEqual(seen, ['Bearer t1', 'Bearer t2', 'Bearer t3']);
});
