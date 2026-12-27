/* Browser sessions (decision 015): a same-origin exchange mints one session per client; every
   browser route needs it, and writes also need the CSRF header and an exact Origin. Each session
   belongs to an account (accounts.ts, decision 022); what the account may do is read on every
   request and checked against the route's declaration (route-access.ts). The same guard takes a
   request with `Authorization` as a personal access token (bearer.ts) or a service account's
   provider token (machine-bearer.ts). */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { checkSessionRequest } from '@beetle-design/contracts';
import { auditOf } from '../../../application/access-deps.js';
import { hasAccess, runsInstallation, sees, type Standing } from '../../../domain/access.js';
import { signIn as admit } from '../../../application/sign-in.js';
import { localActor } from '../../../domain/people.js';
import type { Write } from '../../../ports/access.js';
import { declarationOf, refusalOf, type Named } from '../route-access.js';
import { accounts, client, newSession, type Caller, type Guarded, type Live, type SessionOptions } from './accounts.js';
import { bearer, failuresPerMinute, isBearer } from './bearer.js';
import { clearCookie, sessionHours, sessionToken } from './cookies.js';
import { oidcRoutes, type Verified } from './oidc-routes.js';
import { csrfFor, digest, isSessionToken, sameSecret } from './secrets.js';
import { sessionListRoutes } from './session-routes.js';
import { accountActor } from '../../actor-id.js';

export { sessionHours };
export type { Caller, Live, SessionOptions } from './accounts.js';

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

/** The CSRF header a write needs, matching its session. */
function csrfHolds(request: FastifyRequest, token: string): boolean {
  const csrf = request.headers['x-csrf-token'];
  return typeof csrf === 'string' && sameSecret(csrf, csrfFor(token));
}

/** Guard for browser routes: a live session of an account that still has access, whose role the
    route admits; writes also need CSRF and the exact Origin. */
const guardOf =
  ({ live, who, crossSite, missing, known }: GuardParts) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await live(request);
    if (!session) return reply.code(401).send(missing(request));
    const fetchSite = request.headers['sec-fetch-site'];
    if (fetchSite !== undefined && fetchSite !== 'same-origin')
      return reply.code(403).send(error('cross_site', 'Requests from other sites are refused.'));
    const caller = await who.resolve(session, client(request));
    if (!caller) return reply.code(401).send(missing(request));
    const declaration = declarationOf(request.method, request.routeOptions.url);
    const refused = refusalOf(declaration, caller.standing, (request.params ?? {}) as Named);
    if (refused) return reply.code(refused.status).send(error(refused.error, refused.message));
    known.set(request, { ...session, caller });
    if (reads.has(request.method) || (!crossSite(request) && csrfHolds(request, session.token))) return undefined;
    return reply.code(403).send(error('csrf_invalid', 'Reload the page and try again.'));
  };

const signInFirst = error('oidc_required', 'Sign in to Beetle Design.');
const ended = error('session_ended', 'Your session ended. Sign in again.');

/** Why a request has no session. On a network installation a session cookie that no longer opens a
    session has ended: it expired, was signed out elsewhere, or its access was removed. */
const missingFor = (access: SessionOptions['access']) => (request: FastifyRequest) => {
  if (access !== 'network') return error('session_required', 'Start a session first.');
  return sessionToken(request.headers.cookie) ? ended : signInFirst;
};

/** The organisations the caller sees with their roles on the whole of each, oldest first. */
async function organisationsOf(options: SessionOptions, standing: Standing) {
  const installation = runsInstallation(standing);
  return (await options.people.organisations())
    .filter((o) => sees(standing, o.id))
    .map(({ id, name }) => ({ id, name, role: installation ? 'admin' : (standing.organisations.get(id) ?? null) }));
}

/** The session answer: its CSRF token, expiry, the roles held now and the account as shown to itself. */
const sessionView =
  (options: SessionOptions, who: ReturnType<typeof accounts>) => async (session: Live, caller: Caller) => {
    const { standing } = caller;
    const where = new Map((await options.projects()).map((p) => [p.id, p.organisation]));
    return {
      csrf: csrfFor(session.token),
      ...(options.mcpOrigin.origin !== options.origin.origin && { mcpOrigin: options.mcpOrigin.origin }),
      expiresAt: session.expiresAt,
      access: options.access,
      role: standing.installation ?? (hasAccess(standing) ? ('member' as const) : ('none' as const)),
      organisations: await organisationsOf(options, standing),
      projects: [...standing.projects].map(([id, role]) => ({ id, organisation: where.get(id), role })),
      account: await who.accountView(caller),
    };
  };

type TokenHash = (token: string) => string;

interface ExchangeParts {
  options: SessionOptions;
  tokenHash: TokenHash;
  who: ReturnType<typeof accounts>;
  view: ReturnType<typeof sessionView>;
  allowExchange: (request: FastifyRequest) => boolean | Promise<boolean>;
  crossSite: (request: FastifyRequest) => boolean;
}

/** A local installation's exchange: a session for the Owner, to a request from its own page. */
const exchangeOf =
  ({ options, tokenHash, who, view, allowExchange, crossSite }: ExchangeParts) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    if (options.access === 'network') return reply.code(401).send(signInFirst);
    if (!(await allowExchange(request)))
      return reply.code(429).send(error('too_many_attempts', 'Too many attempts; wait a minute.'));
    if (request.headers['x-beetle-design'] !== 'session' || crossSite(request))
      return reply.code(403).send(error('exchange_refused', 'Sessions start only from this installation’s page.'));
    const body = checkSessionRequest(request.body ?? {});
    if (!body.ok) return reply.code(400).send(error('invalid_request', 'Send an empty object.'));
    const minted = newSession(options, tokenHash, localActor)(request);
    await options.store.purge(minted.session.createdAt);
    await options.store.create(minted.session);
    const caller = await who.resolve(minted.live, client(request));
    if (!caller) throw new Error('a local session is always the owner');
    minted.setOn(reply);
    return reply.code(201).send(await view(minted.live, caller));
  };

/** A sign-in: the account admitted, its session stored and the audit row written together. */
const signInOf =
  (options: SessionOptions, tokenHash: TokenHash) =>
  async (request: FastifyRequest, reply: FastifyReply, identity: Verified) => {
    const actor = accountActor(identity.issuer, identity.subject);
    const minted = newSession(options, tokenHash, actor)(request);
    await options.store.purge(minted.session.createdAt);
    const rules = options.oidc;
    if (!rules) throw new Error('sign-in without a provider');
    const deps = { access: options.people, projects: options.projects, now: options.now, newId: options.newId };
    const outcome = await admit(deps, rules, { ...identity, actor, session: minted.session });
    if (!outcome.refused) minted.setOn(reply);
    return outcome.refused;
  };

/** Ends sessions of the signed-in account; on a network installation each sign-out is recorded. */
const signOutOf =
  (options: SessionOptions, sessionOf: (request: FastifyRequest) => Guarded) =>
  (request: FastifyRequest, end: Write, detail: string) => {
    const { caller } = sessionOf(request);
    const deps = { now: options.now, newId: options.newId };
    const event = auditOf(deps, caller, { kind: 'sign-in', action: 'signed_out', detail });
    const writes: Write[] = options.access === 'network' ? [end, { audit: event }] : [end];
    return options.people.change(options.now().toISOString(), () => ({ writes, result: undefined }));
  };

/** The token path of the guard, with its limit on refused attempts per address. */
function tokenPath(options: SessionOptions, known: WeakMap<FastifyRequest, { caller: Caller }>) {
  const { now, newId, tokens, people: access, projects } = options;
  const local = options.access === 'local';
  const failures = options.transient.limiter('bearer-failure', failuresPerMinute, 60_000);
  const verifier = local ? undefined : options.machineTokens;
  const deps = { machines: options.machines, events: tokens, now, newId };
  return bearer({
    deps: { tokens, access, projects, local, now, newId },
    failures,
    known,
    ...(verifier && { machines: { deps, verifier, failures, known } }),
  });
}

type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

/** The guard ran when the headers arrived, and a body may be held for minutes after that. So a
    write asks again once the body is in: the session or token still live, the role as it is now. */
const recheckOf =
  (guard: Guard, guarded: (request: FastifyRequest) => boolean) =>
  async (request: FastifyRequest, reply: FastifyReply) => {
    if (reads.has(request.method) || !guarded(request)) return undefined;
    // A refusal here may leave a streamed body unread, so the connection goes with it.
    if (!request.raw.complete) reply.header('Connection', 'close');
    await guard(request, reply);
    if (reply.sent) return reply;
    reply.removeHeader('Connection');
    return undefined;
  };

type LiveOf = (request: FastifyRequest) => Promise<Live | undefined>;

/** For a route that answers for a long while, behind the guard: whether its session is still live
    and still admitted, asked afresh each time. */
const heldOf =
  (live: LiveOf, who: ReturnType<typeof accounts>, sessionOf: (request: FastifyRequest) => Guarded) =>
  (request: FastifyRequest) => ({
    id: sessionOf(request).id,
    still: async () => {
      const session = await live(request);
      const caller = session && (await who.resolve(session, client(request)));
      if (!caller) return false;
      const declaration = declarationOf(request.method, request.routeOptions.url);
      return !refusalOf(declaration, caller.standing, (request.params ?? {}) as Named);
    },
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
  const tokenCallers = new WeakMap<FastifyRequest, { caller: Caller }>();
  const tokens = tokenPath(options, tokenCallers);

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

  const bySession = guardOf({ live, who, crossSite, missing, known });
  // A bearer request is its token's alone; its cookie is never read. Another scheme (a proxy's
  // Basic credentials) says nothing here: the session decides, CSRF and all.
  const guard = (request: FastifyRequest, reply: FastifyReply) =>
    isBearer(request.headers.authorization) ? tokens.guard(request, reply) : bySession(request, reply);

  /** The session the guard let through. Only for routes behind the guard. */
  const sessionOf = (request: FastifyRequest): Guarded => {
    const session = known.get(request);
    if (!session) throw new Error('route is not behind the session guard');
    return session;
  };

  const recheck = recheckOf(guard, (request) => known.has(request) || tokenCallers.has(request));

  const exchange = exchangeOf({ options, tokenHash, who, view, allowExchange, crossSite });

  const signIn = signInOf(options, tokenHash);
  const signOut = signOutOf(options, sessionOf);

  /** Session routes: start (POST), read the CSRF token and account again (GET), sign out (DELETE);
      and this account's sessions (session-routes.ts). */
  const routes = (app: FastifyInstance) => {
    const oidc = options.oidc;
    if (oidc)
      oidcRoutes(app, {
        client: oidc.client,
        provider: oidc.signInName,
        origin: options.origin,
        now: options.now,
        owned: async () => (await options.people.owner()) !== undefined,
        signIn,
        logins: options.transient.logins,
        allowStart: allowExchange,
      });
    app.post('/api/v1/session', exchange);
    app.get('/api/v1/session', { onRequest: guard }, async (request, reply) => {
      const session = sessionOf(request);
      return reply.send(await view(session, session.caller));
    });
    app.delete('/api/v1/session', { onRequest: guard }, async (request, reply) => {
      await signOut(request, { endSession: sessionOf(request).id }, 'Signed out');
      reply.header('Set-Cookie', clearCookie(secure));
      return reply.code(204).send();
    });
    sessionListRoutes(app, { guard, sessionOf, signOut, store: options.store, now: options.now, secure, ...who });
  };

  const callerOf = (request: FastifyRequest) => tokenCallers.get(request)?.caller ?? sessionOf(request).caller;
  const held = heldOf(live, who, sessionOf);
  return { guard, recheck, routes, callerOf, held, refused: tokens.refusedByRoute };
}
