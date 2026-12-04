import { createHmac, timingSafeEqual } from 'node:crypto';

function isValidSecret(secret) {
  return typeof secret === 'string' && secret.trim().length >= 16;
}

function encode(value) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function decodeCanonical(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    return null;
  }

  const decoded = Buffer.from(value, 'base64url');

  if (decoded.toString('base64url') !== value) {
    return null;
  }

  return decoded;
}

function signatureFor(payloadSegment, secret) {
  return createHmac('sha256', secret)
    .update(payloadSegment)
    .digest('base64url');
}

export function signTicket({ reference, issuedAt }, secret) {
  if (!isValidSecret(secret)) {
    throw new TypeError('TICKET_SECRET must contain at least 16 non-whitespace characters');
  }

  if (typeof reference !== 'string' || reference.trim() === '') {
    throw new TypeError('Ticket reference must be a non-empty string');
  }

  if (!Number.isSafeInteger(issuedAt) || issuedAt < 0) {
    throw new TypeError('Ticket issuedAt must be a non-negative safe integer');
  }

  const payload = JSON.stringify({
    reference,
    issuedAt,
  });

  const payloadSegment = encode(payload);
  const signatureSegment = signatureFor(payloadSegment, secret);

  return `${payloadSegment}.${signatureSegment}`;
}

export function verifyTicket(token, secret) {
  if (!isValidSecret(secret)) return null;

  if (typeof token !== 'string' || token.length > 2048) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadSegment, signatureSegment] = parts;
  const payloadBytes = decodeCanonical(payloadSegment);
  const suppliedSignature = decodeCanonical(signatureSegment);

  if (!payloadBytes || !suppliedSignature) return null;

  const expectedSignature = Buffer.from(
    signatureFor(payloadSegment, secret),
    'base64url',
  );

  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }

  let payload;

  try {
    payload = JSON.parse(payloadBytes.toString('utf8'));
  } catch {
    return null;
  }

  if (
    payload === null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    return null;
  }

  const keys = Object.keys(payload).sort();

  if (
    keys.length !== 2 ||
    keys[0] !== 'issuedAt' ||
    keys[1] !== 'reference'
  ) {
    return null;
  }

  if (
    typeof payload.reference !== 'string' ||
    payload.reference.trim() === '' ||
    !Number.isSafeInteger(payload.issuedAt) ||
    payload.issuedAt < 0
  ) {
    return null;
  }

  return {
    reference: payload.reference,
    issuedAt: payload.issuedAt,
  };
}
