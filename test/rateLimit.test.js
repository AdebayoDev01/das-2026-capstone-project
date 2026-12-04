import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../src/lib/rateLimit.js';

describe('IP rate limiter', () => {
  it('allows requests up to the configured limit and rejects the next one', () => {
    let currentTime = 1000;
    const limitRequest = createRateLimiter({
      limit: 2,
      windowMs: 60000,
      now: () => currentTime,
    });
    const request = { socket: { remoteAddress: '192.0.2.1' } };

    assert.doesNotThrow(() => limitRequest(request));
    assert.doesNotThrow(() => limitRequest(request));

    assert.throws(
      () => limitRequest(request),
      (error) => error.code === 'TOO_MANY_REQUESTS',
    );

    currentTime += 60000;
    assert.doesNotThrow(() => limitRequest(request));
  });

  it('tracks different IP addresses independently', () => {
    const limitRequest = createRateLimiter({
      limit: 1,
      windowMs: 60000,
      now: () => 1000,
    });

    limitRequest({ socket: { remoteAddress: '192.0.2.1' } });

    assert.doesNotThrow(() =>
      limitRequest({ socket: { remoteAddress: '192.0.2.2' } }),
    );

    assert.throws(
      () => limitRequest({ socket: { remoteAddress: '192.0.2.1' } }),
      (error) => error.code === 'TOO_MANY_REQUESTS',
    );
  });

  it('uses a fallback key when the socket address is unavailable', () => {
    const limitRequest = createRateLimiter({
      limit: 1,
      windowMs: 60000,
      now: () => 1000,
    });

    limitRequest({});

    assert.throws(
      () => limitRequest({}),
      (error) => error.code === 'TOO_MANY_REQUESTS',
    );
  });

  it('rejects invalid limiter configuration', () => {
    assert.throws(() => createRateLimiter({ limit: 0, windowMs: 1000 }));
    assert.throws(() => createRateLimiter({ limit: 2, windowMs: 0 }));
  });
});
