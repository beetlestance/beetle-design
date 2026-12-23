/* MCP sign-in (OAuth 2.1, authorization code with PKCE S256). A client registers itself and is
   unverified: its name is its own word and it holds no secret. An authorization waits for a person
   (`pending`), then holds a one-time code (`approved`), then records the token the code made
   (`used`). Only the code's SHA-256 is stored, and no token exists before the code is exchanged. */
import { tokenName, type TokenPermission } from './tokens.js';

export const oauthLimits = {
  clients: 1000,
  /** Authorizations waiting for a person. */
  pending: 1000,
  redirectUris: 5,
  redirectUri: 512,
  clientName: 80,
  state: 1024,
  /** Time to sign in and answer the consent screen. */
  requestMs: 10 * 60_000,
  codeMs: 60_000,
  /** A used code is kept this long, so that a replay revokes its token. */
  usedMs: 24 * 3_600_000,
  /** A client unused this long is removed. */
  unusedMs: 30 * 86_400_000,
  tokenDays: 30,
} as const;

export interface OAuthClient {
  id: string;
  name: string;
  redirectUris: string[];
  createdAt: string;
  /** The latest expiry of a token made for this client; null before the first. */
  usedUntil: string | null;
}

export interface Authorization {
  id: string;
  clientId: string;
  redirectUri: string;
  /** The client's own `state`, returned to it as sent. */
  state: string | null;
  codeChallenge: string;
  resource: string;
  createdAt: string;
  expiresAt: string;
  /** Set on approval. */
  codeHash: string | null;
  /** Who approved. */
  actor: string | null;
  /** Whose token it will be; null is the Owner's. */
  owner: string | null;
  permissions: TokenPermission[] | null;
  /** Set when the code is exchanged. */
  tokenId: string | null;
}

/** A name as registered: the rules of a token's name, and no zero-width characters. */
export function clientName(sent: string): string | undefined {
  const name = sent.trim();
  if (/[\u00ad\u061c\u180e\u200b-\u200d\u2060-\u2064\ufeff]/.test(name)) return undefined;
  if ([...name].length > oauthLimits.clientName) return undefined;
  // Checked a token name's length at a time: the same characters are refused throughout.
  const parts = name.match(/.{1,60}/gsu) ?? [];
  if (/bdp?_[A-Za-z0-9_-]{43}/.test(name)) return undefined;
  return parts.length > 0 && parts.every((part) => tokenName(part) !== undefined) ? name : undefined;
}

/** `name · MCP`, within a token name's 60 characters. */
export const oauthTokenName = (client: string): string => `${[...client].slice(0, 54).join('').trim()} · MCP`;

const loopbackHosts = new Set(['127.0.0.1', '[::1]', 'localhost']);

export function isLoopback(uri: string): boolean {
  const url = new URL(uri);
  return url.protocol === 'http:' && loopbackHosts.has(url.hostname);
}

/** `https` anywhere, or `http` on this machine with any port; printable ASCII, no fragment and no
    credentials. */
export function isRedirectUri(uri: string): boolean {
  if (uri.length > oauthLimits.redirectUri || !/^[!-~]+$/.test(uri) || uri.includes('#')) return false;
  if (!/^https?:\/\/[^/\\]/i.test(uri) || uri.includes('\\') || !URL.canParse(uri)) return false;
  const url = new URL(uri);
  if (url.username || url.password) return false;
  return url.protocol === 'https:' || isLoopback(uri);
}

export const challengePattern = /^[A-Za-z0-9_-]{43}$/;
export const verifierPattern = /^[A-Za-z0-9._~-]{43,128}$/;

/** The redirect back to the client, with these parameters and the issuer (RFC 9207). */
export function redirectTo(uri: string, issuer: string, params: Record<string, string | null | undefined>): string {
  const url = new URL(uri);
  for (const [name, value] of Object.entries({ ...params, iss: issuer }))
    if (value !== null && value !== undefined) url.searchParams.set(name, value);
  return url.href;
}
