// Build 9: verify signed tickets and atomically admit one attendee.

import { DomainError } from '../domain/errors.js';
import { verifyTicket } from '../lib/ticketToken.js';

export function createCheckinService({ repository, ticketSecret, now = () => new Date() }) {
  function invalidTicket() {
    return new DomainError('INVALID_TICKET', 'This ticket is invalid or cannot be used for this event');
  }

  function alreadyCheckedIn(booking) {
    return new DomainError(
      'ALREADY_CHECKED_IN',
      'This ticket has already been used',
      { checkedInAt: booking.checkedInAt },
    );
  }

  return {
    async checkIn(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        throw new DomainError('VALIDATION', 'Request body must be a JSON object');
      }

      const { eventId, ticketToken } = input;

      if (typeof eventId !== 'string' || !eventId.trim()) {
        throw new DomainError('VALIDATION', 'eventId is required');
      }

      if (typeof ticketToken !== 'string' || !ticketToken.trim()) {
        throw new DomainError('VALIDATION', 'ticketToken is required');
      }

      const claims = verifyTicket(ticketToken, ticketSecret);
      if (!claims) throw invalidTicket();

      const booking = await repository.findBookingByReference(claims.reference);

      if (!booking || booking.eventId !== eventId) {
        throw invalidTicket();
      }

      if (booking.status === 'checked_in') {
        throw alreadyCheckedIn(booking);
      }

      if (booking.status !== 'paid' || !booking.paidAt) {
        throw invalidTicket();
      }

      // A signed ticket must match the payment timestamp recorded for this booking.
      const paidAtSeconds = Math.floor(Date.parse(booking.paidAt) / 1000);
      if (!Number.isSafeInteger(paidAtSeconds) || claims.issuedAt !== paidAtSeconds) {
        throw invalidTicket();
      }

      const checkedInAt = now().toISOString();

      // The repository performs a single conditional update. Only one scan wins.
      const admitted = await repository.checkInBooking(
        booking.reference,
        eventId,
        checkedInAt,
      );

      if (admitted) {
        return {
          status: 'checked_in',
          reference: booking.reference,
          checkedInAt,
        };
      }

      // Another scan may have won between our read and atomic update.
      const latest = await repository.findBookingByReference(claims.reference);

      if (latest?.eventId === eventId && latest.status === 'checked_in') {
        throw alreadyCheckedIn(latest);
      }

      throw invalidTicket();
    },
  };
}
