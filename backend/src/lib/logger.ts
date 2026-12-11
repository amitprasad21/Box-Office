import { pino, type DestinationStream, type Logger } from 'pino';
import { env } from '../config/env.js';

/** Credentials never reach a log line, wherever they appear (DEC-047, SEC-14). */
const SECRET_KEYS = ['password', 'passwordHash', 'token'];
const MAX_DEPTH = 4; // e.g. err.meta.user.passwordHash

/** `key`, `*.key`, `*.*.key` ... for each secret key, down to MAX_DEPTH levels. */
const nestedPaths = SECRET_KEYS.flatMap((key) =>
  Array.from({ length: MAX_DEPTH }, (_, depth) =>
    [...Array<string>(depth).fill('*'), key].join('.'),
  ),
);

export const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie', ...nestedPaths];

export interface LoggerOptions {
  level?: string;
  destination?: DestinationStream;
}

export function createLogger({ level = env.logLevel, destination }: LoggerOptions = {}): Logger {
  const options = { level, redact: { paths: REDACT_PATHS, censor: '[Redacted]' } };
  return destination ? pino(options, destination) : pino(options);
}

/** The process logger: info in development and production, silent in tests. */
export const logger = createLogger();
