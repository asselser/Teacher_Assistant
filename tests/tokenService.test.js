import assert from 'node:assert/strict';
import test from 'node:test';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256';
const { accessTokenLifetimeSeconds, issueAccessToken, verifyAccessToken } = await import('../server/tokenService.js');

test('access tokens round-trip the user id and role', () => {
  const issuedAt = 1_700_000_000_000;
  const token = issueAccessToken({ id: 'user-123', role: 'TEACHER' }, issuedAt);

  assert.deepEqual(verifyAccessToken(token, issuedAt), { userId: 'user-123', role: 'TEACHER' });
});

test('access tokens are rejected at expiry and when malformed or modified', () => {
  const issuedAt = 1_700_000_000_000;
  const token = issueAccessToken({ id: 'user-123', role: 'TEACHER' }, issuedAt);

  assert.throws(
    () => verifyAccessToken(token, issuedAt + accessTokenLifetimeSeconds * 1000),
    { status: 401, message: 'tokenExpired' }
  );
  assert.throws(() => verifyAccessToken('not-a-jwt'), { status: 401, message: 'signInRequired' });
  assert.throws(() => verifyAccessToken(`${token.slice(0, -1)}x`, issuedAt), {
    status: 401,
    message: 'signInRequired'
  });
});
