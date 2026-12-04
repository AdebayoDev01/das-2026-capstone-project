// Build 9: atomic check-in behaviour in both repository implementations.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';

const TICKET_SECRET = 'checkin-test-ticket-secret-12345';
const FIRST_SCAN = '2026-12-04T10:00:00.000Z';
const SECOND_SCAN = '2026-12-04T10:05:00.000Z';

async function setUp(repository) {
  const events = createEventService({ repository });
  const bookings = createBookingService({
    repository,
    paymentGateway: createMockPaymentGateway(),
    ticketSecret: TICKET_SECRET,
  });

  const event = await events.createEvent('org-1', {
    title: 'Check-in Test Event',
    city: 'Lagos',
    startsAt: '2026-12-05T17:00:00Z',
  });

  const tier = await events.addTier('org-1', event.id, {
    name: 'General',
    priceCents: 500000,
    capacity: 5,
  });

  await events.publishEvent('org-1', event.id);

  return { event, bookings, tier };
}

for (const [name, makeRepository] of Object.entries({
  memory: createMemoryRepository,
  sqlite: createSqliteRepository,
})) {
  describe(`Build 9 atomic check-in (${name} repository)`, () => {
    it('checks in a paid booking and stores its first-use timestamp', async () => {
      const repository = makeRepository();

      try {
        const { event, bookings, tier } = await setUp(repository);
        const booking = await bookings.book('ada', { tierId: tier.id, quantity: 1 });
        await bookings.pay('ada', booking.reference, { paymentToken: 'tok_success' });

        assert.equal(
          await repository.checkInBooking(booking.reference, event.id, FIRST_SCAN),
          true,
        );

        const saved = await repository.findBookingByReference(booking.reference);
        assert.equal(saved.status, 'checked_in');
        assert.equal(saved.checkedInAt, FIRST_SCAN);
      } finally {
        repository.close();
      }
    });

    it('refuses a check-in for the wrong event without changing the booking', async () => {
      const repository = makeRepository();

      try {
        const { event, bookings, tier } = await setUp(repository);
        const booking = await bookings.book('ada', { tierId: tier.id, quantity: 1 });
        await bookings.pay('ada', booking.reference, { paymentToken: 'tok_success' });

        assert.equal(
          await repository.checkInBooking(booking.reference, 'another-event', FIRST_SCAN),
          false,
        );

        const saved = await repository.findBookingByReference(booking.reference);
        assert.equal(saved.status, 'paid');
        assert.equal(saved.checkedInAt, undefined);
      } finally {
        repository.close();
      }
    });

    it('refuses to check in a pending booking', async () => {
      const repository = makeRepository();

      try {
        const { event, bookings, tier } = await setUp(repository);
        const booking = await bookings.book('ada', { tierId: tier.id, quantity: 1 });

        assert.equal(
          await repository.checkInBooking(booking.reference, event.id, FIRST_SCAN),
          false,
        );

        const saved = await repository.findBookingByReference(booking.reference);
        assert.equal(saved.status, 'pending');
        assert.equal(saved.checkedInAt, undefined);
      } finally {
        repository.close();
      }
    });

    it('refuses a second scan and preserves the original timestamp', async () => {
      const repository = makeRepository();

      try {
        const { event, bookings, tier } = await setUp(repository);
        const booking = await bookings.book('ada', { tierId: tier.id, quantity: 1 });
        await bookings.pay('ada', booking.reference, { paymentToken: 'tok_success' });

        assert.equal(
          await repository.checkInBooking(booking.reference, event.id, FIRST_SCAN),
          true,
        );

        assert.equal(
          await repository.checkInBooking(booking.reference, event.id, SECOND_SCAN),
          false,
        );

        const saved = await repository.findBookingByReference(booking.reference);
        assert.equal(saved.status, 'checked_in');
        assert.equal(saved.checkedInAt, FIRST_SCAN);
      } finally {
        repository.close();
      }
    });

    it('allows exactly one winner when two scans happen simultaneously', async () => {
      const repository = makeRepository();

      try {
        const { event, bookings, tier } = await setUp(repository);
        const booking = await bookings.book('ada', { tierId: tier.id, quantity: 1 });
        await bookings.pay('ada', booking.reference, { paymentToken: 'tok_success' });

        const results = await Promise.all([
          repository.checkInBooking(booking.reference, event.id, FIRST_SCAN),
          repository.checkInBooking(booking.reference, event.id, SECOND_SCAN),
        ]);

        assert.equal(results.filter(Boolean).length, 1);
        assert.equal(results.filter((result) => !result).length, 1);

        const saved = await repository.findBookingByReference(booking.reference);
        assert.equal(saved.status, 'checked_in');
        assert.ok([FIRST_SCAN, SECOND_SCAN].includes(saved.checkedInAt));
      } finally {
        repository.close();
      }
    });
  });
}
