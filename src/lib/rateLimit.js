import { DomainError } from '../domain/errors.js';

export function createRateLimiter({ limit, windowMs, now = () => Date.now() }) {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('Rate limit must be a positive integer');
  }

  if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError('Rate-limit window must be a positive integer');
  }

  const clients = new Map();

  return function checkRateLimit(request) {
    const currentTime = now();

    if (!Number.isFinite(currentTime)) {
      throw new TypeError('Rate-limit clock must return a finite timestamp');
    }

    // Remove expired entries so inactive IP addresses do not accumulate.
    for (const [ip, bucket] of clients) {
      if (currentTime >= bucket.resetAt) clients.delete(ip);
    }

    const ip = request?.socket?.remoteAddress ?? 'unknown';
    let bucket = clients.get(ip);

    if (!bucket || currentTime >= bucket.resetAt) {
      bucket = {
        count: 0,
        resetAt: currentTime + windowMs,
      };
      clients.set(ip, bucket);
    }

    if (bucket.count >= limit) {
      throw new DomainError(
        'TOO_MANY_REQUESTS',
        'Too many requests. Please try again later.',
      );
    }

    bucket.count += 1;
  };
}
