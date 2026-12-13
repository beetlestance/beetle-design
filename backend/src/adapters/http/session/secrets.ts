/* Session tokens, CSRF tokens and pairing codes. Tokens are 256-bit random values; only their
   SHA-256 is stored. The CSRF token is derived from the session token, so the backend never
   stores it and a page can ask for it again after a reload without minting a credential. */
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const sessionCookie = 'bd_session';
const tokenPattern = /^bds_[A-Za-z0-9_-]{43}$/;
const codeAlphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U

export const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export const newSessionToken = () => `bds_${randomBytes(32).toString('base64url')}`;

export const isSessionToken = (value: string) => tokenPattern.test(value);

export const csrfFor = (token: string) => createHash('sha256').update(`csrf\u0000${token}`, 'utf8').digest('base64url');

export function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

/** 15 characters of Crockford base32 (75 bits), shown as three groups: ABCDE-FGHJK-MNPQR. */
export function newPairingCode(): string {
  const chars = Array.from({ length: 15 }, () => codeAlphabet[randomInt(codeAlphabet.length)]);
  return [chars.slice(0, 5), chars.slice(5, 10), chars.slice(10)].map((g) => g.join('')).join('-');
}

/** Accepts what a person types: case, spaces and dashes do not matter. */
export function normalisePairingCode(input: string): string | undefined {
  const plain = input.toUpperCase().replace(/[\s-]/g, '');
  if (plain.length !== 15 || [...plain].some((c) => !codeAlphabet.includes(c))) return undefined;
  return `${plain.slice(0, 5)}-${plain.slice(5, 10)}-${plain.slice(10)}`;
}
