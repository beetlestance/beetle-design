import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { cookieValue, sessionHours } from './cookies.js';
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
  issueSession(reply: FastifyReply): void;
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
    reply.header('Cache-Control', 'no-store').send({ provider: options.provider, sessionHours }),
  );

  app.get(`${path}/start`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    if (!options.allowStart(request))
      return fail(reply, 429, 'too_many_attempts', 'Wait a minute and try signing in again.');
    const now = options.now().getTime();
    for (const [key, login] of pending) if (login.expires <= now) pending.delete(key);
    const earlier = cookieValue(request.headers.cookie, cookieName);
    if (earlier) pending.delete(earlier);
    if (pending.size >= 1024) return fail(reply, 429, 'too_many_attempts', 'Wait a minute and try signing in again.');

    const key = random();
    const login = {
      state: random(),
      nonce: random(),
      verifier: random(),
      expires: now + lifetime * 1000,
      returnTo: onSite(urlFor(request, 'start').searchParams.get('return_to'), options.origin),
    };
    pending.set(key, login);
    try {
      const target = await options.client.authorize(callback, login);
      return reply
        .header('Referrer-Policy', 'no-referrer')
        .header('Set-Cookie', loginCookie(key, lifetime))
        .redirect(target.href);
    } catch {
      pending.delete(key);
      return fail(reply, 503, 'oidc_unavailable', 'The sign-in provider is unavailable. Try again.');
    }
  });

  app.get(`${path}/callback`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    reply.header('Referrer-Policy', 'no-referrer');
    const url = urlFor(request, 'callback');
    const login = consumeLogin(pending, request.headers.cookie, url, options.now().getTime());
    if (!login) return fail(reply, 400, 'oidc_login_expired', 'Start a new sign-in from Design.');

    reply.header('Set-Cookie', loginCookie('', 0));
    let identity: Identity;
    try {
      identity = await options.client.identify(url, login);
    } catch {
      return fail(reply, 403, 'oidc_login_failed', 'Sign-in failed. Start again from Design.');
    }
    const eligible = identity.email_verified === true && identity.email === options.ownerEmail;
    if (!options.owns(identity.iss, identity.sub, eligible))
      return fail(reply, 403, 'oidc_owner_required', 'Sign in with the account selected as the Design owner.');

    options.issueSession(reply);
    return reply.redirect(login.returnTo);
  });
}
