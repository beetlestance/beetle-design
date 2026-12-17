/* A login's state is compared by its SHA-256, so a store compares digests, never the secret. */
import { createHash, timingSafeEqual } from 'node:crypto';

export const stateDigest = (state: string) => createHash('sha256').update(state, 'utf8').digest('hex');

/** The key a login is stored under: the digest of the browser's cookie value, never the value. */
export const loginKey = (cookie: string) => createHash('sha256').update(`login\u0000${cookie}`, 'utf8').digest('hex');

export function sameDigest(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}
