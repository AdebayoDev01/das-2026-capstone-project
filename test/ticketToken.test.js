import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  signTicket,
  verifyTicket,
} from '../src/lib/ticketToken.js';

const SECRET = 'ticket-test-secret-with-enough-length';
const OTHER_SECRET = 'another-ticket-secret-with-enough-length';
const CLAIMS = {
  reference: 'TKT-ABC123',
  issuedAt: 1796385600,
};

describe('QR ticket token signing', () => {
  it('signs and verifies a valid ticket token', () => {
    const token = signTicket(CLAIMS, SECRET);

    assert.deepEqual(verifyTicket(token, SECRET), CLAIMS);
  });

  it('does not expose personal information in the token payload', () => {
    const token = signTicket(CLAIMS, SECRET);
    const payloadSegment = token.split('.')[0];
    const payload = JSON.parse(
      Buffer.from(payloadSegment, 'base64url').toString('utf8'),
    );

    assert.deepEqual(payload, CLAIMS);
    assert.equal('name' in payload, false);
    assert.equal('email' in payload, false);
  });

  it('rejects a token signed with a different secret', () => {
    const token = signTicket(CLAIMS, SECRET);

    assert.equal(verifyTicket(token, OTHER_SECRET), null);
  });

  it('rejects a modified payload', () => {
    const token = signTicket(CLAIMS, SECRET);
    const [payloadSegment, signatureSegment] = token.split('.');
    const changedPayload = Buffer.from(
      JSON.stringify({
        reference: 'TKT-FORGED',
        issuedAt: CLAIMS.issuedAt,
      }),
    ).toString('base64url');

    assert.equal(
      verifyTicket(`${changedPayload}.${signatureSegment}`, SECRET),
      null,
    );
    assert.notEqual(payloadSegment, changedPayload);
  });

  it('rejects malformed token structures', () => {
    assert.equal(verifyTicket('', SECRET), null);
    assert.equal(verifyTicket('one-segment', SECRET), null);
    assert.equal(verifyTicket('one.two.three', SECRET), null);
    assert.equal(verifyTicket('%%% .%%%'.replaceAll(' ', ''), SECRET), null);
    assert.equal(verifyTicket('x'.repeat(2049), SECRET), null);
  });

  it('rejects invalid signing claims', () => {
    assert.throws(
      () => signTicket({ reference: '', issuedAt: CLAIMS.issuedAt }, SECRET),
      /reference must be a non-empty string/,
    );

    assert.throws(
      () => signTicket({ reference: CLAIMS.reference, issuedAt: -1 }, SECRET),
      /issuedAt must be a non-negative safe integer/,
    );

    assert.throws(
      () => signTicket({ reference: CLAIMS.reference, issuedAt: 1.5 }, SECRET),
      /issuedAt must be a non-negative safe integer/,
    );
  });

  it('rejects weak signing secrets', () => {
    assert.throws(
      () => signTicket(CLAIMS, 'short'),
      /TICKET_SECRET must contain at least 16/,
    );

    assert.equal(verifyTicket(signTicket(CLAIMS, SECRET), 'short'), null);
  });
});
