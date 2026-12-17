/* Browser sessions (decision 015): a same-origin exchange mints one session per client; every
   browser route needs it, and writes also need the CSRF header and an exact Origin. Each session
   belongs to an account and has a role (accounts.ts, decision 022); a route admits the roles
   route-access.ts declares for it, and refuses the others. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkSessionRequest } from '@beetle-design/contracts';
import { localActor } from '../../../domain/people.js';
import { admitsRole } from '../route-access.js';
import { accounts, client, mintSession, rememberer, type Guarded, type Live, type SessionOptions } from './accounts.js';
import { clearCookie, sessionHours, sessionToken } from './cookies.js';
import { oidcRoutes } from './oidc-routes.js';
import { csrfFor, digest, isSessionToken, sameSecret } from './secrets.js';
import { sessionListRoutes } from './session-routes.js';

export { sessionHours };
export type { Live, Role, SessionOptions } from './accounts.js';

const exchangesPerMinute = 10;
const reads = new Set(['GET', 'HEAD']);

const error = (code: string, message: string) => ({ error: code, message });

interface GuardParts {
  live: (request: FastifyRequest) => Promise<Live | undefined>;
  who: ReturnType<typeof accounts>;
  crossSite: (request: FastifyRequest) => boolean;
  /** Why there is no session: none was sent, or the one sent has ended. */
  missing: (request: FastifyRequest) => { error: string; message: string };
  known: WeakMap<FastifyRequest, Guarded>;
}

const forbidden = error('forbidden_role', 'Your role cannot do that here. Viewers can open and read, not change.');

/** Guard for browser routes: a live session whose role the route admits; writes also need CSRF and
    the exact Origin. */
const guardOf =
  ({ live, who, crossSite, missing, known }: GuardParts) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await live(request);
    if (!session) return reply.code(401).send(missing(request));
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite !== undefined && fetchSite !== 'same-origin')
      return reply.code(403).send(error('cross_site', 'Requests from other sites are refused.'));
    const { actor, role } = await who.resolve(session);
    if (!role || !admitsRole(request.method, request.routeOptions.url, role)) return reply.code(403).send(forbidden);
    known.set(request, { ...session, actor });
    if (reads.has(request.method)) return undefined;
    const csrf = request.headers['x-csrf-token'];
    if (crossSite(request) || typeof csrf !== 'string' || !sameSecret(csrf, csrfFor(session.token)))
      return reply.code(403).send(error('csrf_invalid', 'Reload the page and try again.'));
    return undefined;
  };

const signIn = error('oidc_required', 'Sign in to Beetle Design.');
const ended = error('session_ended', 'Your session ended. Sign in again.');

/** Why a request has no session. On a network installation a session cookie that no longer opens a
    session has ended: it expired, was signed out elsewhere, or its access was removed. */
const missingFor = (access: SessionOptions['access']) => (request: FastifyRequest) => {
  if (access !== 'network') return error('session_required', 'Start a session first.');
  return sessionToken(request.headers.cookie) ? ended : signIn;
};

/** The session answer: its CSRF token, expiry, role now and account as shown to itself. */
const sessionView = (options: SessionOptions, who: ReturnType<typeof accounts>) => async (session: Live) => ({
  csrf: csrfFor(session.token),
  expiresAt: session.expiresAt,
  access: options.access,
  role: (await who.resolve(session)).role ?? session.role,
  account: await who.accountView(session),
});

export function sessions(options: SessionOptions) {
  const secure = options.origin.protocol === 'https:';
  // One limiter for local exchanges and sign-in starts (`session-start`), per client address.
  const starts = options.transient.limiter('session-start', exchangesPerMinute, 60_000);
  const allowExchange = (request: FastifyRequest) => starts.allow(client(request));
  const missing = missingFor(options.access);

  if (options.access === 'network' && !options.oidc) throw new Error('OIDC is required for network access');
  const tokenHash = (token: string) => digest(JSON.stringify([options.oidc?.sessionKey ?? 'local', token]));
  const who = accounts(options);
  const known = new WeakMap<FastifyRequest, Guarded>();

  const live = async (request: FastifyRequest): Promise<Live | undefined> => {
    const token = sessionToken(request.headers.cookie);
    if (!token || !isSessionToken(token)) return undefined;
    const found = await options.store.find(tokenHash(token), options.now().toISOString());
    return found && { ...found, token };
  };

  /** Same-origin checks shared by the exchange and by browser writes. */
  const crossSite = (request: FastifyRequest) =>
    request.headers.origin !== options.origin.origin || request.headers['sec-fetch-site'] !== 'same-origin';

  const view = sessionView(options, who);

  const guard = guardOf({ live, who, crossSite, missing, known });

  /** The session the guard let through. Only for routes behind the guard. */
  const sessionOf = (request: FastifyRequest): Guarded => {
    const session = known.get(request);
    if (!session) throw new Error('route is not behind the session guard');
    return session;
  };

  const exchange = async (request: FastifyRequest, reply: FastifyReply) => {
    if (options.access === 'network') return reply.code(401).send(signIn);
    if (!(await allowExchange(request)))
      return reply.code(429).send(error('too_many_attempts', 'Too many attempts; wait a minute.'));
    if (request.headers['x-beetle-design'] !== 'session' || crossSite(request))
      return reply.code(403).send(error('exchange_refused', 'Sessions start only from this installation’s page.'));
    const body = checkSessionRequest(request.body ?? {});
    if (!body.ok) return reply.code(400).send(error('invalid_request', 'Send an empty object.'));
    const account = localActor;
    const minted = await mintSession({ options, tokenHash, reply, request, account, grant: { role: 'owner' } });
    if (!minted) throw new Error('an owner session is always stored');
    return reply.code(201).send(await view(minted));
  };

  /** Session routes: start (POST), read the CSRF token and account again (GET), sign out (DELETE);
      and this account's sessions (session-routes.ts). */
  const routes = (app: FastifyInstance) => {
    const oidc = options.oidc;
    if (oidc)
      oidcRoutes(app, {
        ...oidc,
        origin: options.origin,
        now: options.now,
        entries: () => options.viewers.entries(),
        remember: rememberer(options),
        issueSession: async (reply, request, account, grant) =>
          (await mintSession({ options, tokenHash, reply, request, account, grant })) !== undefined,
        logins: options.transient.logins,
        allowStart: allowExchange,
      });
    app.post('/api/v1/session', exchange);
    app.get('/api/v1/session', { onRequest: guard }, async (request, reply) =>
      reply.send(await view(sessionOf(request))),
    );
    app.delete('/api/v1/session', { onRequest: guard }, async (request, reply) => {
      await options.store.revoke(sessionOf(request).id);
      reply.header('Set-Cookie', clearCookie(secure));
      return reply.code(204).send();
    });
    sessionListRoutes(app, { guard, sessionOf, store: options.store, now: options.now, secure, ...who });
  };

  return { guard, routes, actorOf: (request: FastifyRequest) => sessionOf(request).actor };
}
