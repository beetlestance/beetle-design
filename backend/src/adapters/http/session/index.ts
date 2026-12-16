/* Browser sessions (decision 015): a same-origin exchange mints one session per client; every
   browser route needs it, and writes also need the CSRF header and an exact Origin. */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkSessionRequest } from '@beetle-design/contracts';
import type { SessionStore } from '../../../ports/sessions.js';
import { clearCookie, sessionHours, sessionToken, setCookie } from './cookies.js';
import { oidcRoutes, type OidcRoutesOptions } from './oidc-routes.js';
import { rateLimit } from './rate-limit.js';
import { csrfFor, digest, isSessionToken, newSessionToken, sameSecret } from './secrets.js';

export { sessionHours };

export interface SessionOptions {
  store: SessionStore;
  origin: URL;
  access: 'local' | 'network';
  now: () => Date;
  newId: () => string;
  oidc?: Pick<OidcRoutesOptions, 'client' | 'ownerEmail' | 'owns' | 'owned' | 'provider'> & { sessionKey: string };
}

const exchangesPerMinute = 10;
const reads = new Set(['GET', 'HEAD']);

const error = (code: string, message: string) => ({ error: code, message });

interface Live {
  id: string;
  token: string;
  expiresAt: string;
}

/** The client's address: nginx sets X-Real-IP; the backend is reachable only through it. */
const client = (request: FastifyRequest) => {
  const real = request.headers['x-real-ip'];
  return typeof real === 'string' && real.length <= 64 ? real : request.ip;
};

function mintSession(options: SessionOptions, tokenHash: (token: string) => string, reply: FastifyReply): Live {
  const now = options.now();
  const token = newSessionToken();
  const expiresAt = new Date(now.getTime() + sessionHours * 3_600_000).toISOString();
  const id = options.newId();
  options.store.purge(now.toISOString());
  options.store.create(id, tokenHash(token), now.toISOString(), expiresAt);
  reply.header('Set-Cookie', setCookie(token, sessionHours * 3600, options.origin.protocol === 'https:'));
  return { id, token, expiresAt };
}

export function sessions(options: SessionOptions) {
  const secure = options.origin.protocol === 'https:';
  const allowExchange = rateLimit(exchangesPerMinute, 60_000, () => options.now().getTime());
  const missing =
    options.access === 'network'
      ? error('oidc_required', 'Sign in to Beetle Design.')
      : error('session_required', 'Start a session first.');

  if (options.access === 'network' && !options.oidc) throw new Error('OIDC is required for network access');
  const tokenHash = (token: string) => digest(JSON.stringify([options.oidc?.sessionKey ?? 'local', token]));
  const issueSession = (reply: FastifyReply) => mintSession(options, tokenHash, reply);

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
  });

  /** Guard for browser routes. */
  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const session = live(request);
    if (!session) return reply.code(401).send(missing);
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite !== undefined && fetchSite !== 'same-origin')
      return reply.code(403).send(error('cross_site', 'Requests from other sites are refused.'));
    if (reads.has(request.method)) return undefined;
    const csrf = request.headers['x-csrf-token'];
    if (crossSite(request) || typeof csrf !== 'string' || !sameSecret(csrf, csrfFor(session.token)))
      return reply.code(403).send(error('csrf_invalid', 'Reload the page and try again.'));
    return undefined;
  };

  const exchange = async (request: FastifyRequest, reply: FastifyReply) => {
    if (options.access === 'network') return reply.code(401).send(missing);
    if (!allowExchange(client(request)))
      return reply.code(429).send(error('too_many_attempts', 'Too many attempts; wait a minute.'));
    if (request.headers['x-beetle-design'] !== 'session' || crossSite(request))
      return reply.code(403).send(error('exchange_refused', 'Sessions start only from this installation’s page.'));
    const body = checkSessionRequest(request.body ?? {});
    if (!body.ok) return reply.code(400).send(error('invalid_request', 'Send an empty object.'));
    return reply.code(201).send(view(issueSession(reply)));
  };

  /** Session routes: start (POST), read the CSRF token again (GET), sign out (DELETE). */
  const routes = (app: FastifyInstance) => {
    const oidc = options.oidc;
    if (oidc)
      oidcRoutes(app, {
        ...oidc,
        origin: options.origin,
        now: options.now,
        issueSession,
        allowStart: (request) => allowExchange(client(request)),
      });
    app.post('/api/v1/session', exchange);
    app.get('/api/v1/session', async (request, reply) => {
      const session = live(request);
      return session ? reply.send(view(session)) : reply.code(401).send(missing);
    });
    app.delete('/api/v1/session', { preHandler: guard }, async (request, reply) => {
      const session = live(request) as Live;
      options.store.revoke(session.id);
      reply.header('Set-Cookie', clearCookie(secure));
      return reply.code(204).send();
    });
  };

  return { guard, routes };
}
