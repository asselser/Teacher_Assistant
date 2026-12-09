// Route-level tests: real HTTP requests to createApiServer(). Every case here is answered before
// the database is queried, so the suite runs without PostgreSQL.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApiServer } from '../server/index.js';

let server;
let baseUrl;

before(async () => {
  server = createApiServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, payload: await response.json() };
}

test('protected routes answer 401 without an access token', async () => {
  for (const [method, path] of [['GET', '/api/me'], ['GET', '/api/lesson-plans'], ['POST', '/api/lesson-plans/generate']]) {
    const { status, payload } = await request(path, { method, body: method === 'POST' ? {} : undefined });
    assert.equal(status, 401, `${method} ${path}`);
    assert.equal(payload.error, 'signInRequired');
  }
});

test('a malformed access token is rejected with 401', async () => {
  const { status } = await request('/api/lesson-plans', { headers: { Authorization: 'Bearer not-a-jwt' } });
  assert.equal(status, 401);
});

test('registration with empty fields returns 400 with an error for each field', async () => {
  const { status, payload } = await request('/api/auth/register', { method: 'POST', body: {} });
  assert.equal(status, 400);
  assert.equal(payload.error, 'checkFields');
  assert.deepEqual(Object.keys(payload.fieldErrors).sort(), ['email', 'firstName', 'lastName', 'password']);
});

test('sign-in with an invalid email format returns 400 before any credential check', async () => {
  const { status, payload } = await request('/api/auth/login', { method: 'POST', body: { email: 'not-an-email', password: 'x' } });
  assert.equal(status, 400);
  assert.ok(payload.fieldErrors.email);
});

test('a non-JSON body is refused with 415', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hello' });
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error, 'jsonRequired');
});

test('broken JSON is refused with 400', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'invalidJson');
});

test('a lesson-plan id that is not a UUID returns 400', async () => {
  const { status, payload } = await request('/api/lesson-plans/not-a-uuid');
  assert.equal(status, 400);
  assert.ok(payload.fieldErrors.id);
});

test('editing routes require sign-in and a UUID plan id', async () => {
  const planPath = '/api/lesson-plans/8e4a9d11-2b64-4fe9-98ea-772f1f62ce45';
  for (const [method, path] of [['PUT', planPath], ['POST', `${planPath}/assistant`]]) {
    const { status, payload } = await request(path, { method, body: {} });
    assert.equal(status, 401, `${method} ${path}`);
    assert.equal(payload.error, 'signInRequired');
  }
  for (const [method, path] of [['PUT', '/api/lesson-plans/not-a-uuid'], ['POST', '/api/lesson-plans/not-a-uuid/assistant']]) {
    const { status, payload } = await request(path, { method, body: {} });
    assert.equal(status, 400, `${method} ${path}`);
    assert.ok(payload.fieldErrors.id);
  }
});

test('unknown API routes return 404 as JSON', async () => {
  const { status, payload } = await request('/api/does-not-exist');
  assert.equal(status, 404);
  assert.equal(payload.error, 'notFound');
});
