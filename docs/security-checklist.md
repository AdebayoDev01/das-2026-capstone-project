# Build 9 Security Checklist

This checklist records the security controls implemented and the checks
performed for Build 9 of the event ticketing application.

## Authentication and account security

- [x] Passwords are stored as salted scrypt hashes, not plaintext.
- [x] Password verification rejects malformed stored hashes safely.
- [x] Authentication tokens use HMAC-SHA256 signatures.
- [x] Token verification checks the signature, claims and expiration.
- [x] Public registration cannot create organizer or staff accounts.
- [x] Protected routes enforce roles on the server.
- [x] Authentication secrets are read from environment variables.
- [x] Production startup rejects missing or weak authentication secrets.

## Ticket QR security

- [x] Paid bookings receive signed ticket tokens.
- [x] Ticket tokens use HMAC-SHA256.
- [x] Ticket signing uses a separate secret from authentication tokens.
- [x] Production startup rejects missing or weak ticket signing secrets.
- [x] Ticket payload contains only the booking reference and issue time.
- [x] Ticket tokens do not contain attendee names, email addresses or other PII.
- [x] Modified, forged and incorrectly signed tokens are rejected.
- [x] Ticket tokens are verified by the server; QR contents are not trusted.
- [x] QR encoder is vendored locally and used as a black box.

## Staff check-in

- [x] Check-in is performed through POST /api/checkin.
- [x] Only authenticated staff accounts can use the check-in endpoint.
- [x] The server verifies the signed ticket token.
- [x] The server verifies that the ticket belongs to the selected event.
- [x] Pending, cancelled and refunded bookings cannot be checked in.
- [x] A successful check-in records its timestamp.
- [x] A second scan is rejected and reports the original check-in timestamp.
- [x] The repository uses a conditional atomic update to admit only one scan.
- [x] Concurrent check-in tests confirm exactly one successful admission.
- [x] A standalone staff check-in page and React staff screen are provided.

## API and HTTP protections

- [x] Login attempts are rate-limited by IP address.
- [x] Check-in attempts are rate-limited by IP address.
- [x] Rate limiting does not trust client-supplied forwarded IP headers.
- [x] Content-Security-Policy blocks inline scripts.
- [x] X-Content-Type-Options is set to nosniff.
- [x] Referrer-Policy is configured.
- [x] X-Frame-Options is set to DENY.
- [x] Permissions-Policy restricts browser capabilities.
- [x] Static file serving prevents paths from escaping the public directory.
- [x] Malformed JSON responses do not expose stack traces.

## Database and booking integrity

- [x] SQL queries use prepared statements.
- [x] SQLite foreign-key enforcement is enabled.
- [x] Database constraints protect booking and inventory values.
- [x] Seat reservations use atomic database updates.
- [x] Check-in uses an atomic conditional database update.
- [x] Memory and SQLite repositories have check-in tests.
- [x] Concurrent booking and check-in tests are included.

## Verification performed

- [x] Full backend test suite: 257 tests passed.
- [x] Backend test failures: 0.
- [x] React frontend production build completed successfully.
- [x] Standalone check-in JavaScript passed node --check.
- [x] Root and frontend QR encoder copies have matching SHA-256 hashes.
- [ ] GitHub Actions workflow has run successfully on GitHub.
- [ ] Full browser workflow has been manually verified.

## Operational notes

- Configure unique, persistent AUTH_SECRET and TICKET_SECRET values
  before production deployment. Never commit real secrets.
- The mock payment gateway is for development and testing; it is not
  a production payment processor.
- Camera scanning requires browser camera permission and a secure
  context such as HTTPS or localhost. Manual token entry remains available.
- The built-in browser BarcodeDetector API is not supported by every browser.
- A successful local build does not replace deployment testing, dependency
  review, monitoring, backups or a production security assessment.
