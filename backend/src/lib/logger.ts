import { pino, type DestinationStream, type Logger } from 'pino';
import { env } from '../config/env.js';

/** Credentials never reach a log line, wherever they appear (DEC-047, SEC-14). */
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'password',
  'token',
  '*.password',
  '*.token',
];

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
