/* Session tokens and CSRF tokens. Tokens are 256-bit random values; only their
   SHA-256 is stored. The CSRF token is derived from the session token, so the backend never
   stores it and a page can ask for it again after a reload without minting a credential. */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const sessionCookie = 'bd_session';
const tokenPattern = /^bds_[A-Za-z0-9_-]{43}$/;

export const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export const newSessionToken = () => `bds_${randomBytes(32).toString('base64url')}`;

export const isSessionToken = (value: string) => tokenPattern.test(value);

export const csrfFor = (token: string) => createHash('sha256').update(`csrf\u0000${token}`, 'utf8').digest('base64url');

export function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A personal access token's secret: `bd_` and 43 URL-safe random characters, shown once. */
export const newAccessToken = (): string => `bd_${randomBytes(32).toString('base64url')}`;
