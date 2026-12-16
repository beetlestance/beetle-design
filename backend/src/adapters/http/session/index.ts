/* Browser sessions (decision 015): a same-origin exchange mints one session per client; every
   browser route needs it, and writes also need the CSRF header and an exact Origin. Each session
   belongs to an account, and only the owner's sessions pass (accounts.ts, decision 022). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkSessionRequest } from '@beetle-design/contracts';
import { localActor } from '../../../domain/people.js';
import { accounts, client, mintSession, type Live, type SessionOptions } from './accounts.js';
import { clearCookie, sessionHours, sessionToken } from './cookies.js';
import { oidcRoutes } from './oidc-routes.js';
import { rateLimit } from './rate-limit.js';
import { csrfFor, digest, isSessionToken, sameSecret } from './secrets.js';
import { sessionListRoutes } from './session-routes.js';

export { sessionHours };
export type { Live, Role, SessionOptions } from './accounts.js';

const exchangesPerMinute = 10;
const reads = new Set(['GET', 'HEAD']);

const error = (code: string, message: string) => ({ error: code, message });

interface GuardParts {
  live: (request: FastifyRequest) => Live | undefined;
  who: ReturnType<typeof accounts>;
  crossSite: (request: FastifyRequest) => boolean;
  missing: { error: string; message: string };
  known: WeakMap<FastifyRequest, Live>;
}

/** Guard for browser routes: a live session of the owner; writes also need CSRF and the exact Origin. */
const guardOf =
  ({ live, who, crossSite, missing, known }: GuardParts) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    const session = live(request);
    if (!session) return reply.code(401).send(missing);
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite !== undefined && fetchSite !== 'same-origin')
      return reply.code(403).send(error('cross_site', 'Requests from other sites are refused.'));
    if (!who.roleOf(session))
      return reply.code(403).send(error('owner_required', 'Only the owner of this installation can do that.'));
    known.set(request, session);
    if (reads.has(request.method)) return undefined;
    const csrf = request.headers['x-csrf-token'];
    if (crossSite(request) || typeof csrf !== 'string' || !sameSecret(csrf, csrfFor(session.token)))
      return reply.code(403).send(error('csrf_invalid', 'Reload the page and try again.'));
    return undefined;
  };

export function sessions(options: SessionOptions) {
  const secure = options.origin.protocol === 'https:';
  const allowExchange = rateLimit(exchangesPerMinute, 60_000, () => options.now().getTime());
  const missing =
    options.access === 'network'
      ? error('oidc_required', 'Sign in to Beetle Design.')
      : error('session_required', 'Start a session first.');

  if (options.access === 'network' && !options.oidc) throw new Error('OIDC is required for network access');
  const tokenHash = (token: string) => digest(JSON.stringify([options.oidc?.sessionKey ?? 'local', token]));
  const who = accounts(options);
  const known = new WeakMap<FastifyRequest, Live>();

  const live = (request: FastifyRequest): Live | undefined => {
    const token = sessionToken(request.headers.cookie);
    if (!token || !isSessionToken(token)) return undefined;
    const found = options.store.find(tokenHash(token), options.now().toISOString());
    return found && { ...found, token };
  };

  /** Same-origin checks shared by the exchange and by browser writes. */
  const crossSite = (request: FastifyRequest) =>
    request.headers.origin !== options.origin.origin || request.headers['sec-fetch-site'] !== 'same-origin';

  const view = (session: Live) => ({
    csrf: csrfFor(session.token),
    expiresAt: session.expiresAt,
    access: options.access,
    account: who.accountView(session),
  });

  const guard = guardOf({ live, who, crossSite, missing, known });

  /** The session the guard let through. Only for routes behind the guard. */
  const sessionOf = (request: FastifyRequest): Live => {
    const session = known.get(request);
    if (!session) throw new Error('route is not behind the session guard');
    return session;
  };

  const exchange = async (request: FastifyRequest, reply: FastifyReply) => {
    if (options.access === 'network') return reply.code(401).send(missing);
    if (!allowExchange(client(request)))
      return reply.code(429).send(error('too_many_attempts', 'Too many attempts; wait a minute.'));
    if (request.headers['x-beetle-design'] !== 'session' || crossSite(request))
      return reply.code(403).send(error('exchange_refused', 'Sessions start only from this installation’s page.'));
    const body = checkSessionRequest(request.body ?? {});
    if (!body.ok) return reply.code(400).send(error('invalid_request', 'Send an empty object.'));
    return reply.code(201).send(view(mintSession({ options, tokenHash, reply, request, account: localActor })));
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
        issueSession: (reply, request, account) => void mintSession({ options, tokenHash, reply, request, account }),
        allowStart: (request) => allowExchange(client(request)),
      });
    app.post('/api/v1/session', exchange);
    app.get('/api/v1/session', { preHandler: guard }, async (request, reply) => reply.send(view(sessionOf(request))));
    app.delete('/api/v1/session', { preHandler: guard }, async (request, reply) => {
      options.store.revoke(sessionOf(request).id);
      reply.header('Set-Cookie', clearCookie(secure));
      return reply.code(204).send();
    });
    sessionListRoutes(app, { guard, sessionOf, store: options.store, now: options.now, secure, ...who });
  };

  return { guard, routes, actorOf: (request: FastifyRequest) => who.actorOf(sessionOf(request)) };
}
