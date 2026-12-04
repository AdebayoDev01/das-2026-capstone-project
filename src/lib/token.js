import { createHmac, timingSafeEqual } from 'node:crypto';

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const sign = (data, secret) =>
  createHmac('sha256', secret).update(data).digest();

function requireSecret(secret) {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new TypeError('The signing secret must be a string of at least 16 characters');
  }
}

function requireClock(now) {
  if (typeof now !== 'function') {
    throw new TypeError('The clock must be a function');
  }

  const milliseconds = now();

  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new TypeError('The clock must return a valid non-negative timestamp');
  }

  return milliseconds;
}

function requireClaims(claims) {
  if (
    claims === null ||
    typeof claims !== 'object' ||
    Array.isArray(claims)
  ) {
    throw new TypeError('Token claims must be an object');
  }

  if (typeof claims.sub !== 'string' || claims.sub.trim().length === 0) {
    throw new TypeError('Token subject must be a non-empty string');
  }

  if (typeof claims.role !== 'string' || claims.role.trim().length === 0) {
    throw new TypeError('Token role must be a non-empty string');
  }
}

function decodeBase64Url(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new TypeError('Invalid Base64URL segment');
  }

  const decoded = Buffer.from(value, 'base64url');

  if (decoded.toString('base64url') !== value) {
    throw new TypeError('Non-canonical Base64URL segment');
  }

  return decoded;
}

// claims: for example { sub: userId, role: 'attendee' }
export function signToken(
  claims,
  secret,
  { expiresInSeconds = 8 * 60 * 60, now = Date.now } = {},
) {
  requireSecret(secret);
  requireClaims(claims);

  if (
    !Number.isSafeInteger(expiresInSeconds) ||
    expiresInSeconds <= 0
  ) {
    throw new TypeError('Token lifetime must be a positive safe integer');
  }

  const issuedAt = Math.floor(requireClock(now) / 1000);
  const expiresAt = issuedAt + expiresInSeconds;

  if (!Number.isSafeInteger(expiresAt) || expiresAt <= issuedAt) {
    throw new TypeError('Token expiry is invalid');
  }

  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    ...claims,
    iat: issuedAt,
    exp: expiresAt,
  });

  const signature = sign(`${header}.${payload}`, secret).toString('base64url');

  return `${header}.${payload}.${signature}`;
}

// Returns claims, or null for any invalid, forged, malformed or expired token.
export function verifyToken(token, secret, { now = Date.now } = {}) {
  requireSecret(secret);

  if (typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerPart, payloadPart, signaturePart] = parts;

  try {
    const headerBytes = decodeBase64Url(headerPart);
    const payloadBytes = decodeBase64Url(payloadPart);
    const actualSignature = decodeBase64Url(signaturePart);

    const header = JSON.parse(headerBytes.toString('utf8'));

    if (
      header === null ||
      typeof header !== 'object' ||
      Array.isArray(header) ||
      header.alg !== 'HS256' ||
      header.typ !== 'JWT'
    ) {
      return null;
    }

    const expectedSignature = sign(
      `${headerPart}.${payloadPart}`,
      secret,
    );

    if (
      actualSignature.length !== expectedSignature.length ||
      !timingSafeEqual(actualSignature, expectedSignature)
    ) {
      return null;
    }

    const claims = JSON.parse(payloadBytes.toString('utf8'));

    if (
      claims === null ||
      typeof claims !== 'object' ||
      Array.isArray(claims)
    ) {
      return null;
    }

    if (
      typeof claims.sub !== 'string' ||
      claims.sub.trim().length === 0 ||
      typeof claims.role !== 'string' ||
      claims.role.trim().length === 0
    ) {
      return null;
    }

    if (
      !Number.isSafeInteger(claims.iat) ||
      !Number.isSafeInteger(claims.exp) ||
      claims.iat < 0 ||
      claims.exp <= claims.iat
    ) {
      return null;
    }

    const currentSeconds = Math.floor(requireClock(now) / 1000);

    if (claims.iat > currentSeconds || claims.exp <= currentSeconds) {
      return null;
    }

    return claims;
  } catch {
    return null;
  }
}
