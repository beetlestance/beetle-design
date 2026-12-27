import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { cookieValue, sessionHours } from './cookies.js';
import { cleanEmail, displayName } from '../../../domain/people.js';
import type { SignInProblem } from '../../../application/sign-in.js';
import type { OidcClient } from './oidc-client.js';
import type { LoginTransactions } from '../../../ports/transient-state.js';

/** What a verified ID token says about the account, cleaned. */
export interface Verified {
  issuer: string;
  subject: string;
  name: string | undefined;
  email: string | undefined;
  verified: boolean;
}

const path = '/api/v1/auth/oidc';
const cookieName = '__Host-bd_oidc';
const lifetime = 300;
const random = () => randomBytes(32).toString('base64url');
const loginCookie = (value: string, age: number) =>
  `${cookieName}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;

export interface OidcRoutesOptions {
  origin: URL;
  now: () => Date;
  client: OidcClient;
  /** `BEETLE_DESIGN_OIDC_NAME` or the issuer's host, shown on the sign-in page; never the client id
      or secret. */
  provider: string;
  /** Where a sign-in waits between start and callback: process memory or Redis. */
  logins: LoginTransactions;
  allowStart(request: FastifyRequest): Promise<boolean>;
  /** Whether the first sign-in has chosen an owner yet. */
  owned(): Promise<boolean>;
  /** Admits the account and starts its session, or answers why not. */
  signIn(request: FastifyRequest, reply: FastifyReply, identity: Verified): Promise<SignInProblem | undefined>;
}

function onSite(target: string | null, origin: URL): string {
  if (!target?.startsWith('/') || target.length > 2048) return origin.href;
  if (!URL.canParse(target, origin)) return origin.href;
  const url = new URL(target, origin);
  if (url.origin !== origin.origin || url.pathname.startsWith('/api/')) return origin.href;
  return url.href;
}

/** The browser's login, used once: removed only when the state matches; refused once expired. */
async function consumeLogin(logins: LoginTransactions, cookie: string | undefined, url: URL, now: number) {
  const key = cookieValue(cookie, cookieName);
  const [state, ...others] = url.searchParams.getAll('state');
  if (!key || !state || others.length > 0) return undefined;
  const login = await logins.consume(key, state);
  return login && login.expires > now ? login : undefined;
}

const fail = (reply: FastifyReply, status: number, error: string, message: string) =>
  reply.code(status).send({ error, message });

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

export function oidcRoutes(app: FastifyInstance, options: OidcRoutesOptions) {
  const { logins } = options;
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
      .send({ provider: options.provider, sessionHours, owned: await options.owned() }),
  );

  app.get(`${path}/start`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    if (!(await options.allowStart(request))) return refuse(reply, options.origin, 'busy');
    const now = options.now().getTime();
    const query = urlFor(request, 'start').searchParams;
    const key = random();
    const login = {
      state: random(),
      nonce: random(),
      verifier: random(),
      expires: now + lifetime * 1000,
      returnTo: onSite(query.get('return_to'), options.origin),
    };
    // The login this browser started earlier, if any, is dropped.
    const earlier = cookieValue(request.headers.cookie, cookieName);
    if (!(await logins.begin(key, login, earlier))) return refuse(reply, options.origin, 'busy');
    try {
      const target = await options.client.authorize(callback, login, query.get('prompt') === 'login');
      return reply
        .header('Referrer-Policy', 'no-referrer')
        .header('Set-Cookie', loginCookie(key, lifetime))
        .redirect(target.href);
    } catch {
      await logins.discard(key);
      return refuse(reply, options.origin, 'unavailable', login.returnTo);
    }
  });

  app.get(`${path}/callback`, async (request, reply) => {
    if (request.headers.host !== options.origin.host)
      return fail(reply, 403, 'host_not_allowed', 'Open Design at its configured address.');
    reply.header('Referrer-Policy', 'no-referrer');
    const url = urlFor(request, 'callback');
    const login = await consumeLogin(logins, request.headers.cookie, url, options.now().getTime());
    if (!login) return refuse(reply, options.origin, 'expired');

    reply.header('Set-Cookie', loginCookie('', 0));
    const identity = await options.client.identify(url, login).catch(() => undefined);
    if (!identity) return refuse(reply, options.origin, 'failed', login.returnTo);
    // A refused account leaves only an audit row, with no email.
    const refused = await options.signIn(request, reply, {
      issuer: identity.iss,
      subject: identity.sub,
      name: displayName(identity),
      email: cleanEmail(identity.email),
      verified: identity.email_verified === true,
    });
    if (refused) return refuse(reply, options.origin, refused, login.returnTo);
    return reply.redirect(login.returnTo);
  });
}
