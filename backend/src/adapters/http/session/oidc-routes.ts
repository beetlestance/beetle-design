import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { cookieValue, sessionHours } from './cookies.js';
import { cleanEmail, displayName } from '../../../domain/people.js';
import { accountActor, type ProfileUpdate } from '../../sqlite/oidc-owner.js';
import type { Identity, LoginChecks, OidcClient } from './oidc-client.js';
import { sameSecret } from './secrets.js';

const path = '/api/v1/auth/oidc';
const cookieName = '__Host-bd_oidc';
const lifetime = 300;
const random = () => randomBytes(32).toString('base64url');
const loginCookie = (value: string, age: number) =>
  `${cookieName}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;

interface Login extends LoginChecks {
  expires: number;
  returnTo: string;
}

export interface OidcRoutesOptions {
  origin: URL;
  now: () => Date;
  client: OidcClient;
  ownerEmail: string;
  /** The issuer's host, shown on the sign-in page; never the client id or secret. */
  provider: string;
  allowStart(request: FastifyRequest): boolean;
  owns(issuer: string, subject: string, eligible: boolean): boolean;
  /** Whether the first sign-in has chosen an owner yet. */
  owned(): boolean;
  /** Keeps the owner's name and email as the provider says them at this sign-in. */
  remember(issuer: string, subject: string, profile: ProfileUpdate): void;
  /** Starts a session for the account (its actor id). */
  issueSession(reply: FastifyReply, request: FastifyRequest, account: string): void;
}

function onSite(target: string | null, origin: URL): string {
  if (!target?.startsWith('/') || target.length > 2048) return origin.href;
  if (!URL.canParse(target, origin)) return origin.href;
  const url = new URL(target, origin);
  if (url.origin !== origin.origin || url.pathname.startsWith('/api/')) return origin.href;
  return url.href;
}

function consumeLogin(pending: Map<string, Login>, cookie: string | undefined, url: URL, now: number) {
  const key = cookieValue(cookie, cookieName);
  const login = key && pending.get(key);
  const [state, ...others] = url.searchParams.getAll('state');
  if (!key || !login || login.expires <= now || !state || others.length > 0 || !sameSecret(state, login.state))
    return undefined;
  pending.delete(key);
  return login;
}

const fail = (reply: FastifyReply, status: number, error: string, message: string) =>
  reply.code(status).send({ error, message });

/** Why a sign-in did not finish; the sign-in page explains each one. */
export type SignInProblem = 'busy' | 'unavailable' | 'expired' | 'failed' | 'unverified' | 'not_owner';

/** A browser navigates sign-in, so a failure goes back to the sign-in page rather than answering JSON.
    The page learns only the reason and where to return: never an email or the provider's answer. */
function refuse(reply: FastifyReply, origin: URL, problem: SignInProblem, returnTo?: string) {
  const page = new URL('/', origin);
  page.searchParams.set('sign_in', problem);
  if (returnTo) {
    const back = new URL(returnTo);
    const path = back.pathname + back.search + back.hash;
    if (path !== '/') page.searchParams.set('return_to', path);
  }
  return reply.header('Cache-Control', 'no-store').redirect(page.href, 303);
}

/** Who signed in, but is not the owner: the owner's email, unverified, before anyone owns it; or anyone else. */
function refusal(identity: Identity, ownerEmail: string, owned: boolean): SignInProblem {
  return !owned && identity.email === ownerEmail && identity.email_verified !== true ? 'unverified' : 'not_owner';
}

export function oidcRoutes(app: FastifyInstance, options: OidcRoutesOptions) {
  const pending = new Map<string, Login>();
  const callback = new URL(`${path}/callback`, options.origin);
  const urlFor = (request: FastifyRequest, suffix: string) => {
    const url = new URL(`${path}/${suffix}`, options.origin);
    const query = request.url.indexOf('?');
    if (query >= 0) url.search = request.url.slice(query);
    return url;
  };

  // Public: the sign-in page names the provider and the session length before anyone signs in.
  app.get(path, async (_request, reply) =>
    reply
      .header('Cache-Control', 'no-store')
      .send({ provider: options.provider, sessionHours, owned: options.owned() }),
  );

  app.get(`${path}/start`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    if (!options.allowStart(request)) return refuse(reply, options.origin, 'busy');
    const now = options.now().getTime();
    for (const [key, login] of pending) if (login.expires <= now) pending.delete(key);
    const earlier = cookieValue(request.headers.cookie, cookieName);
    if (earlier) pending.delete(earlier);
    if (pending.size >= 1024) return refuse(reply, options.origin, 'busy');

    const query = urlFor(request, 'start').searchParams;
    const key = random();
    const login = {
      state: random(),
      nonce: random(),
      verifier: random(),
      expires: now + lifetime * 1000,
      returnTo: onSite(query.get('return_to'), options.origin),
    };
    pending.set(key, login);
    try {
      const target = await options.client.authorize(callback, login, query.get('prompt') === 'login');
      return reply
        .header('Referrer-Policy', 'no-referrer')
        .header('Set-Cookie', loginCookie(key, lifetime))
        .redirect(target.href);
    } catch {
      pending.delete(key);
      return refuse(reply, options.origin, 'unavailable', login.returnTo);
    }
  });

  app.get(`${path}/callback`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    reply.header('Referrer-Policy', 'no-referrer');
    const url = urlFor(request, 'callback');
    const login = consumeLogin(pending, request.headers.cookie, url, options.now().getTime());
    if (!login) return refuse(reply, options.origin, 'expired');

    reply.header('Set-Cookie', loginCookie('', 0));
    let identity: Identity;
    try {
      identity = await options.client.identify(url, login);
    } catch {
      return refuse(reply, options.origin, 'failed', login.returnTo);
    }
    const eligible = identity.email_verified === true && identity.email === options.ownerEmail;
    if (!options.owns(identity.iss, identity.sub, eligible))
      return refuse(reply, options.origin, refusal(identity, options.ownerEmail, options.owned()), login.returnTo);

    options.remember(identity.iss, identity.sub, { name: displayName(identity), email: cleanEmail(identity.email) });
    options.issueSession(reply, request, accountActor(identity.iss, identity.sub));
    return reply.redirect(login.returnTo);
  });
}
