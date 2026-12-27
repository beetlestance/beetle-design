/* Who a browser session is (decision 022). Each session belongs to an account: `local` on a local
   installation, a provider account's `user:<id>` on a network one; a session from before accounts
   were recorded belongs to the installation's owner. A session stores no role: what the account may
   do is read from the database on every request. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { browserSummary } from '@beetle-design/contracts';
import { ownerStanding, standingOf, type ProjectRef, type Standing, type User } from '../../../domain/access.js';
import type { Token, TokenPermission } from '../../../domain/tokens.js';
import type { MachineStore } from '../../../ports/machines.js';
import type { MachineVerifier } from '../../../ports/machine-tokens.js';
import type { TokenStore } from '../../../ports/tokens.js';
import { localActor } from '../../../domain/people.js';
import type { AccessStore } from '../../../ports/access.js';
import type { NewSession, SessionStore } from '../../../ports/sessions.js';
import type { TransientState } from '../../../ports/transient-state.js';
import { sessionHours, setCookie } from './cookies.js';
import type { OidcClient } from './oidc-client.js';
import { newSessionToken } from './secrets.js';

export interface SessionOptions {
  store: SessionStore;
  origin: URL;
  /** Where programs call (decision 028); the origin unless configured. */
  mcpOrigin: URL;
  access: 'local' | 'network';
  now: () => Date;
  newId: () => string;
  /** People, organisations, grants and the audit list. */
  people: AccessStore;
  /** Personal access tokens. */
  tokens: TokenStore;
  /** Every project with its organisation. */
  projects: () => Promise<ProjectRef[]>;
  /** Service accounts and the machines seen. */
  machines: MachineStore;
  /** Set when service accounts are on: a network installation with an API audience. */
  machineTokens?: MachineVerifier;
  /** Pending sign-ins and the session-start rate limit: process memory or Redis. */
  transient: TransientState;
  oidc?: {
    client: OidcClient;
    ownerEmail: string;
    /** The issuer's host. */
    provider: string;
    /** What the sign-in page calls the provider. */
    signInName: string;
    sessionKey: string;
    emailHash(email: string): string;
  };
}

export interface Live {
  id: string;
  token: string;
  expiresAt: string;
  account: string | null;
}

/** Who is asking, and what they hold now. */
export interface Caller {
  /** The actor the session or token writes as. */
  actor: string;
  name: string;
  standing: Standing;
  address: string | null;
  /** What a token or a service account may do; a session's caller has none. */
  permissions?: readonly TokenPermission[];
  /** The token of a request that carries one; a session's caller has none. */
  token?: Token;
  /** The service account of a request that carries its provider token. */
  machine?: string;
}

export interface Guarded extends Live {
  caller: Caller;
}

/** The client's address: the web container's `X-Real-IP`, else the socket's. */
export function client(request: FastifyRequest): string {
  const forwarded = request.headers['x-real-ip'];
  return typeof forwarded === 'string' && forwarded.length <= 64 ? forwarded : request.ip;
}

/** A new session's record and its cookie, which is set only once the record is stored. */
export function newSession(options: SessionOptions, tokenHash: (token: string) => string, account: string) {
  const now = options.now();
  const token = newSessionToken();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + sessionHours * 3_600_000).toISOString();
  const id = options.newId();
  return (request: FastifyRequest) => {
    const session: NewSession = {
      id,
      tokenHash: tokenHash(token),
      createdAt,
      expiresAt,
      account,
      browser: browserSummary(request.headers['user-agent']),
      address: client(request),
    };
    const live: Live = { id, token, expiresAt, account };
    const setOn = (reply: FastifyReply) =>
      reply.header('Set-Cookie', setCookie(token, sessionHours * 3600, options.origin.protocol === 'https:'));
    return { session, live, setOn };
  };
}

/** Who a session is, what it may do, and how its account is shown to itself. */
export function accounts(options: SessionOptions) {
  const local = options.access === 'local';

  const personFor = async (actor: string) => {
    const state = await options.people.stateFor(actor);
    const user = state.users[0];
    return { user, standing: user && standingOf(state, user) };
  };

  /** The caller of a live session, or undefined when nothing admits its account any more. */
  const resolve = async (session: Live, address: string | null): Promise<Caller | undefined> => {
    if (local)
      return session.account === null || session.account === localActor
        ? { actor: localActor, name: 'Owner', standing: ownerStanding, address }
        : undefined;
    const account = session.account ?? (await options.people.owner())?.actor;
    if (!account) return undefined;
    const { user, standing } = await personFor(account);
    if (!user || !standing) return undefined;
    return { actor: account, name: user.name ?? nameFor(user), standing, address };
  };

  const nameFor = (user: User) => (user.role === 'owner' ? 'Owner' : 'Member');

  /** Only this session's own identity. */
  const accountView = async (caller: Caller) => {
    if (local) return { kind: 'local' as const, name: 'Owner', email: null, provider: null };
    const { user } = await personFor(caller.actor);
    const kind = caller.standing.installation === 'owner' ? ('owner' as const) : ('member' as const);
    return { kind, name: caller.name, email: user?.email ?? null, provider: options.oidc?.provider ?? null };
  };

  /** The accounts whose sessions a session sees and signs out: its own, and for the owner the
      sessions from before accounts. */
  const sameAccount = ({ caller }: Guarded) =>
    caller.standing.installation === 'owner' ? [caller.actor, null] : [caller.actor];

  return { resolve, accountView, sameAccount };
}
