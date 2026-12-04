import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createAppServer } from './http/app.js';
import { Router } from './http/router.js';
import { registerApiRoutes } from './http/routes.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { createBookingService } from './services/bookingService.js';
import { createCheckinService } from './services/checkinService.js';
import { createEventService } from './services/eventService.js';
import {
  AUTH_SECRET,
  DATABASE_PATH,
  PORT,
  TICKET_SECRET,
  validateAuthSecret,
  validateTicketSecret,
} from './config.js';
import { createAuthService } from './services/authService.js';

function resolveSigningSecrets(suppliedAuthSecret, suppliedTicketSecret) {
  const configuredAuthSecret = suppliedAuthSecret ?? AUTH_SECRET;
  const configuredTicketSecret = suppliedTicketSecret ?? TICKET_SECRET;

  validateAuthSecret(configuredAuthSecret);
  validateTicketSecret(configuredTicketSecret);

  const authSecret = configuredAuthSecret ?? randomBytes(32).toString('hex');
  const ticketSecret = configuredTicketSecret ?? randomBytes(32).toString('hex');

  if (authSecret === ticketSecret) {
    throw new TypeError('AUTH_SECRET and TICKET_SECRET must be different');
  }

  return { authSecret, ticketSecret };
}

// The one place where the application layers are wired together.
// Tests can supply their own repository, payment gateway and signing secrets.
export function createTicketingServer(options = {}) {
  const {
    repository: suppliedRepository,
    paymentGateway = createMockPaymentGateway(),
    authSecret: suppliedAuthSecret,
    ticketSecret: suppliedTicketSecret,
  } = options;

  const { authSecret, ticketSecret } = resolveSigningSecrets(
    suppliedAuthSecret,
    suppliedTicketSecret,
  );

  const repository = suppliedRepository ?? createSqliteRepository();

  const eventService = createEventService({ repository });
  const bookingService = createBookingService({
    repository,
    paymentGateway,
    ticketSecret,
  });
  const authService = createAuthService({ repository, authSecret });
  const checkinService = createCheckinService({ repository, ticketSecret });

  const router = registerApiRoutes(new Router(), {
    eventService,
    bookingService,
    checkinService,
    authService,
    authSecret,
  });

  return createAppServer({ router });
}

// The real server keeps its data in a SQLite file.
export function startServer(port = PORT, databasePath = DATABASE_PATH) {
  // Validate both secrets before opening or creating the persistent database.
  const { authSecret, ticketSecret } = resolveSigningSecrets(
    AUTH_SECRET,
    TICKET_SECRET,
  );

  const repository = createSqliteRepository({ path: databasePath });

  const server = createTicketingServer({
    repository,
    authSecret,
    ticketSecret,
  });

  server.on('close', () => repository.close());

  server.listen(port, () => {
    console.log(`Event ticketing server listening on port ${port}`);
    console.log(`Data is stored in ${databasePath}`);

    if (!AUTH_SECRET) {
      console.log(
        'AUTH_SECRET is not set: a temporary secret is being used. Sessions end when the server restarts.',
      );
    }

    if (!TICKET_SECRET) {
      console.log(
        'TICKET_SECRET is not set: a temporary secret is being used. QR tickets will not survive a server restart.',
      );
    }
  });

  const shutDown = () => server.close(() => process.exit(0));

  process.once('SIGINT', shutDown);
  process.once('SIGTERM', shutDown);

  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}


