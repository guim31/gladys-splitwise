// -----------------------------------------------------------------------------
// The HTTP helper against a local server on 127.0.0.1 (the loopback only):
// the answer, the overall deadline, and whether a failed request may have
// reached the server (what the scene action needs to never send twice).
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { NetworkError, httpRequest } from '../src/http.js';

async function serve(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('a POST with the headers and body given, and its answer', async (t) => {
  const url = await serve(t, (req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () =>
      res.end(JSON.stringify({ method: req.method, auth: req.headers.authorization, body })),
    );
  });
  const response = await httpRequest(`${url}/api/v3.0/create_expense`, {
    method: 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: '{"cost":"1.00"}',
  });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), {
    method: 'POST',
    auth: 'Bearer x',
    body: '{"cost":"1.00"}',
  });
});

test('a server that does not answer in time: maybe sent', async (t) => {
  const url = await serve(t, (req, res) => {
    const timer = setInterval(() => res.write(' '), 50);
    res.on('close', () => clearInterval(timer));
  });
  const started = Date.now();
  await assert.rejects(httpRequest(url, { timeoutMs: 400 }), (err) => {
    assert.ok(err instanceof NetworkError);
    assert.equal(err.maybeSent, true);
    return true;
  });
  assert.ok(Date.now() - started < 2000);
});

test('a refused connection: certainly not sent', async () => {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(httpRequest(`http://127.0.0.1:${port}`, { timeoutMs: 2000 }), (err) => {
    assert.equal(err.code, 'ECONNREFUSED');
    assert.equal(err.maybeSent, false);
    return true;
  });
});

test('a body over 4 MB is refused', async (t) => {
  const url = await serve(t, (req, res) => {
    res.end(Buffer.alloc(5 * 1024 * 1024, 32));
  });
  await assert.rejects(httpRequest(url), /Response too large/);
});
