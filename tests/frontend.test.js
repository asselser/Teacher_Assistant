import assert from 'node:assert/strict';
import test from 'node:test';
import { apiRequest, register, signIn } from '../frontend/apiClient.js';
import { translations } from '../frontend/translations.js';

function leafKeys(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return child && typeof child === 'object' && !Array.isArray(child)
      ? leafKeys(child, path)
      : [path];
  }).sort();
}

test('api client maps server error responses to code, status, and field errors', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: 'checkFields',
    fieldErrors: { email: 'emailInvalid' }
  }), { status: 400, headers: { 'Content-Type': 'application/json' } });

  await assert.rejects(signIn({ email: 'bad', password: '' }), (error) => {
    assert.equal(error.code, 'checkFields');
    assert.equal(error.status, 400);
    assert.deepEqual(error.fieldErrors, { email: 'emailInvalid' });
    return true;
  });
});

test('api client reports an unavailable server as a stable error', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => { throw new Error('network unavailable'); };

  await assert.rejects(signIn({ email: 'teacher@example.com', password: 'pass' }), {
    code: 'cannotReachServer',
    status: 0
  });
});

test('api client sends JSON and attaches its in-memory access token', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  const requests = [];
  globalThis.fetch = async (path, options) => {
    requests.push({ path, options });
    return new Response(JSON.stringify({ accessToken: 'access-token', user: { id: 'teacher-1' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  await register({ email: 'teacher@example.com', password: 'password' });
  await apiRequest('/api/me');

  assert.equal(requests[0].path, '/api/auth/register');
  assert.equal(requests[0].options.body, JSON.stringify({ email: 'teacher@example.com', password: 'password' }));
  assert.equal(requests[0].options.credentials, 'same-origin');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer access-token');
});

test('api client rejects a successful reply that is not JSON instead of treating it as signed in', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response('<!DOCTYPE html><html></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' }
  });

  await assert.rejects(register({ firstName: 'A', lastName: 'B', email: 'teacher@example.com', password: 'password1' }), {
    code: 'unexpectedResponse',
    status: 200
  });
});

test('Kazakh, Russian, and English translations have matching key paths', () => {
  const expectedKeys = leafKeys(translations.kk);

  assert.deepEqual(leafKeys(translations.ru), expectedKeys);
  assert.deepEqual(leafKeys(translations.en), expectedKeys);
});
