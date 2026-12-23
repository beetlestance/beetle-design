import { createHash } from 'node:crypto';

/** A provider account's actor id: `user:` and 16 hex digits of the SHA-256 of issuer and subject. */
export const accountActor = (issuer: string, subject: string): string =>
  `user:${createHash('sha256').update(`${issuer}\n${subject}`, 'utf8').digest('hex').slice(0, 16)}`;
