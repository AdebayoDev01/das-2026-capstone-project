import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateAuthSecret,
  validateTicketSecret,
} from '../src/config.js';

describe('authentication secret configuration', () => {
  it('allows an absent secret outside production', () => {
    assert.equal(validateAuthSecret(undefined, 'development'), undefined);
    assert.equal(validateAuthSecret(undefined, 'test'), undefined);
  });

  it('rejects a missing production secret', () => {
    assert.throws(
      () => validateAuthSecret(undefined, 'production'),
      /AUTH_SECRET must be configured in production/,
    );
  });

  it('rejects weak production secrets', () => {
    assert.throws(
      () => validateAuthSecret('short-secret-123', 'production'),
      /at least 32 non-whitespace characters/,
    );
  });

  it('accepts a production secret of at least 32 characters', () => {
    const secret = 'a'.repeat(32);
    assert.equal(validateAuthSecret(secret, 'production'), secret);
  });

  it('rejects secrets shorter than 16 characters when configured', () => {
    assert.throws(
      () => validateAuthSecret('too-short', 'development'),
      /at least 16 non-whitespace characters/,
    );
  });

  it('rejects whitespace-only authentication secrets', () => {
    assert.throws(
      () => validateAuthSecret(' '.repeat(40), 'production'),
      /at least 16 non-whitespace characters/,
    );
  });
});

describe('ticket signing secret configuration', () => {
  it('allows an absent secret outside production', () => {
    assert.equal(validateTicketSecret(undefined, 'development'), undefined);
    assert.equal(validateTicketSecret(undefined, 'test'), undefined);
  });

  it('rejects a missing production ticket secret', () => {
    assert.throws(
      () => validateTicketSecret(undefined, 'production'),
      /TICKET_SECRET must be configured in production/,
    );
  });

  it('rejects weak production ticket secrets', () => {
    assert.throws(
      () => validateTicketSecret('short-ticket-secret', 'production'),
      /at least 32 non-whitespace characters/,
    );
  });

  it('accepts a production ticket secret of at least 32 characters', () => {
    const secret = 'b'.repeat(32);
    assert.equal(validateTicketSecret(secret, 'production'), secret);
  });

  it('rejects ticket secrets shorter than 16 characters', () => {
    assert.throws(
      () => validateTicketSecret('too-short', 'development'),
      /at least 16 non-whitespace characters/,
    );
  });

  it('rejects whitespace-only ticket secrets', () => {
    assert.throws(
      () => validateTicketSecret(' '.repeat(40), 'production'),
      /at least 16 non-whitespace characters/,
    );
  });
});
