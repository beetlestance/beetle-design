/* Verifying a client-credentials access token (decision 022, stage 3). Only the configured issuer
   is ever asked for keys: a token naming another is refused before any request. The keys are kept
   for ten minutes and read again at most once for an unknown key, never twice within 30 seconds. */
import {
  createLocalJWKSet,
  decodeJwt,
  decodeProtectedHeader,
  errors,
  jwtVerify,
  type JSONWebKeySet,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import { machineLimits, providerValue, sameIssuer } from '../../../domain/machines.js';
import type { MachineVerdict, MachineVerifier } from '../../../ports/machine-tokens.js';
import { backchannelFetch, type OidcSettings } from './oidc-client.js';

const algorithms = ['RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512', 'EdDSA'];
const skewSeconds = 30;
const freshMs = 10 * 60_000;
/** Keys older than this are dropped when the provider still does not answer. */
const staleMs = 60 * 60_000;
const betweenReadsMs = 30_000;
const maxBytes = 256 * 1024;

interface Keys {
  /** The issuer exactly as its discovery document writes it. */
  issuer: string;
  key: JWTVerifyGetKey;
  readAt: number;
}

type Fetch = (url: string) => Promise<Response>;

async function readJson(fetcher: Fetch, url: string): Promise<Record<string, unknown>> {
  const response = await fetcher(url);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('answer too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function fetcherOf(settings: OidcSettings): Fetch {
  const through = settings.backchannelOrigin && backchannelFetch(settings.issuer, settings.backchannelOrigin);
  return (url) => {
    const signal = AbortSignal.timeout(8_000);
    const init = { method: 'GET', headers: { accept: 'application/json' }, redirect: 'manual' as const, signal };
    return through ? through(url, { ...init, body: undefined }) : fetch(url, init);
  };
}

async function readKeys(issuer: URL, fetcher: Fetch, readAt: number): Promise<Keys> {
  const discovery = `${issuer.href.replace(/\/$/, '')}/.well-known/openid-configuration`;
  const metadata = await readJson(fetcher, discovery);
  if (typeof metadata.issuer !== 'string' || !sameIssuer(metadata.issuer, issuer.href))
    throw new Error('discovery names another issuer');
  const uri = metadata.jwks_uri;
  if (typeof uri !== 'string' || !URL.canParse(uri) || new URL(uri).protocol !== 'https:')
    throw new Error('jwks_uri is not an https URL');
  const set = await readJson(fetcher, uri);
  return { issuer: metadata.issuer, key: createLocalJWKSet(set as unknown as JSONWebKeySet), readAt };
}

/** The provider's keys, shared by concurrent requests; reads are spaced, failed ones too. */
function keyCache(settings: OidcSettings, now: () => number) {
  const fetcher = fetcherOf(settings);
  let kept: Keys | undefined;
  let attempted = Number.NEGATIVE_INFINITY;
  let reading: Promise<void> | undefined;

  const read = async () => {
    attempted = now();
    try {
      kept = await readKeys(settings.issuer, fetcher, attempted);
    } catch (error) {
      // The reason's kind only: never an address, a key or a token.
      console.error(`Reading the sign-in provider's keys failed: ${(error as Error).name}`);
    }
  };
  /** Reads again unless one was tried within the spacing, or waits for the read under way. */
  const refresh = async () => {
    if (!reading && now() - attempted >= betweenReadsMs) reading = read().finally(() => (reading = undefined));
    await reading;
  };
  const current = async () => {
    if (!kept || now() - kept.readAt >= freshMs) await refresh();
    return kept && now() - kept.readAt < staleMs ? kept : undefined;
  };
  /** Keys read after `used`, for a key it lacks: those another request has read since, else a
      new read where the spacing allows one. */
  const newer = async (used: Keys) => {
    if (kept?.readAt === used.readAt) await refresh();
    return kept && kept.readAt !== used.readAt ? kept : undefined;
  };
  return { current, newer };
}

/** The claims of an access token that is this audience's, or undefined for anything else. */
function claimsOf(payload: JWTPayload): MachineVerdict {
  const subject = providerValue(payload.sub, machineLimits.subject);
  // An ID token carries these; an access token does not.
  if (!subject || 'nonce' in payload || 'at_hash' in payload) return { ok: false, reason: 'invalid' };
  const clients = [payload.azp, payload.client_id].flatMap((value) => {
    const client = providerValue(value, machineLimits.clientId);
    return client ? [client] : [];
  });
  return { ok: true, claims: { subject, clients } };
}

/** Some providers send no `typ`; one that is sent must be an access token's (RFC 9068). */
function accessTokenType(typ: unknown): boolean {
  if (typ === undefined) return true;
  const kind = typeof typ === 'string' ? typ.toLowerCase().replace(/^application\//, '') : '';
  return kind === 'jwt' || kind === 'at+jwt';
}

/** Whether the unverified token is worth fetching keys for: an access token, an asymmetric
    signature and the configured issuer. Reads no network. */
function plausible(jwt: string, issuer: URL): boolean {
  try {
    const { alg, typ } = decodeProtectedHeader(jwt);
    if (!alg || !algorithms.includes(alg) || !accessTokenType(typ)) return false;
    const { iss } = decodeJwt(jwt);
    return typeof iss === 'string' && sameIssuer(iss, issuer.href);
  } catch {
    return false;
  }
}

export function machineVerifier(settings: OidcSettings, audience: string, now: () => Date): MachineVerifier {
  const keys = keyCache(settings, () => now().getTime());

  const check = async (jwt: string, set: Keys) => {
    const options = {
      algorithms,
      issuer: set.issuer,
      audience,
      clockTolerance: skewSeconds,
      currentDate: now(),
      requiredClaims: ['exp', 'sub'],
    };
    return claimsOf((await jwtVerify(jwt, set.key, options)).payload);
  };

  const verify = async (jwt: string): Promise<MachineVerdict> => {
    if (!plausible(jwt, settings.issuer)) return { ok: false, reason: 'invalid' };
    const set = await keys.current();
    if (!set) return { ok: false, reason: 'provider_unavailable' };
    try {
      return await check(jwt, set);
    } catch (error) {
      if (!(error instanceof errors.JWKSNoMatchingKey)) return { ok: false, reason: 'invalid' };
      const newer = await keys.newer(set);
      if (!newer) return { ok: false, reason: 'invalid' };
      return check(jwt, newer).catch(() => ({ ok: false as const, reason: 'invalid' as const }));
    }
  };

  return { issuer: settings.issuer.href, verify };
}
