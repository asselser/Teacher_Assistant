import assert from 'node:assert/strict';
import test from 'node:test';
import { createRateLimiter } from '../server/rateLimiter.js';

test('rate limiter allows requests up to the limit and reports retry time', () => {
  const consume = createRateLimiter({ limit: 2, windowMs: 1000 });

  assert.deepEqual(consume('teacher-1', 1000), { allowed: true });
  assert.deepEqual(consume('teacher-1', 1500), { allowed: true });
  assert.deepEqual(consume('teacher-1', 1501), { allowed: false, retryAfterSeconds: 1 });
});

test('rate limiter resets after its window and tracks clients independently', () => {
  const consume = createRateLimiter({ limit: 1, windowMs: 1000 });

  assert.deepEqual(consume('teacher-1', 1000), { allowed: true });
  assert.deepEqual(consume('teacher-2', 1000), { allowed: true });
  assert.deepEqual(consume('teacher-1', 1999), { allowed: false, retryAfterSeconds: 1 });
  assert.deepEqual(consume('teacher-1', 2000), { allowed: true });
});
