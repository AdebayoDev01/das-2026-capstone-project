import { fileURLToPath } from 'node:url';

const portValue = process.env.PORT;
export const PORT = portValue === undefined || portValue === '' ? 3000 : Number(portValue);

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new RangeError('PORT must be an integer between 0 and 65535');
}

// Where the server keeps its SQLite file. data/ is in .gitignore.
const DEFAULT_DATABASE_PATH = fileURLToPath(new URL('../data/ticketing.db', import.meta.url));
export const DATABASE_PATH = process.env.DATABASE_PATH || DEFAULT_DATABASE_PATH;

// Login-token signing secret.
export const AUTH_SECRET = process.env.AUTH_SECRET || undefined;

// QR ticket-token signing secret. This must be different from AUTH_SECRET.
export const TICKET_SECRET = process.env.TICKET_SECRET || undefined;

function validateSigningSecret(secret, environment, name) {
  if (secret === undefined || secret === null || secret === '') {
    if (environment === 'production') {
      throw new TypeError(`${name} must be configured in production`);
    }

    return secret;
  }

  if (typeof secret !== 'string' || secret.trim().length < 16) {
    throw new TypeError(`${name} must contain at least 16 non-whitespace characters`);
  }

  if (environment === 'production' && secret.trim().length < 32) {
    throw new TypeError(`${name} must contain at least 32 non-whitespace characters in production`);
  }

  return secret;
}

export function validateAuthSecret(secret, environment = process.env.NODE_ENV) {
  return validateSigningSecret(secret, environment, 'AUTH_SECRET');
}

export function validateTicketSecret(secret, environment = process.env.NODE_ENV) {
  return validateSigningSecret(secret, environment, 'TICKET_SECRET');
}
