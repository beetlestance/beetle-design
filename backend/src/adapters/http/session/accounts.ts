/* Who a browser session is (decision 022), and how one starts. Each session belongs to an account:
   `local` on a local installation, the owner's `user:<id>` on a network one; a session from before
   accounts were recorded belongs to the installation's owner. Access checks name the role, `owner`,
   never the account. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { browserSummary } from '../../../domain/browser-summary.js';
import { localActor } from '../../../domain/people.js';
import type { SessionStore } from '../../../ports/sessions.js';
import type { OwnerProfile } from '../../sqlite/oidc-owner.js';
import { sessionHours, setCookie } from './cookies.js';
import type { OidcRoutesOptions } from './oidc-routes.js';
import { newSessionToken } from './secrets.js';

export interface SessionOptions {
  store: SessionStore;
  origin: URL;
  access: 'local' | 'network';
  now: () => Date;
  newId: () => string;
  /** The provider account that owns the installation, if one does. */
  owner: () => OwnerProfile | undefined;
  oidc?: Pick<OidcRoutesOptions, 'client' | 'ownerEmail' | 'owns' | 'owned' | 'remember' | 'provider'> & {
    sessionKey: string;
  };
}

/** What a session may do. One role until Viewers arrive (decision 022). */
export type Role = 'owner';

export interface Live {
  id: string;
  token: string;
  expiresAt: string;
  account: string | null;
}

/** The client's address: nginx sets X-Real-IP; the backend is reachable only through it. */
export const client = (request: FastifyRequest) => {
  const real = request.headers['x-real-ip'];
  return typeof real === 'string' && real.length <= 64 ? real : request.ip.slice(0, 64);
};

export interface Mint {
  options: SessionOptions;
  tokenHash: (token: string) => string;
  reply: FastifyReply;
  request: FastifyRequest;
  account: string;
}

/** A new session for the account: a fresh token in the cookie, its hash, browser and address stored. */
export function mintSession({ options, tokenHash, reply, request, account }: Mint): Live {
  const now = options.now();
  const token = newSessionToken();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + sessionHours * 3_600_000).toISOString();
  const id = options.newId();
  const browser = browserSummary(request.headers['user-agent']);
  options.store.purge(createdAt);
  options.store.create({
    id,
    tokenHash: tokenHash(token),
    createdAt,
    expiresAt,
    account,
    browser,
    address: client(request),
  });
  reply.header('Set-Cookie', setCookie(token, sessionHours * 3600, options.origin.protocol === 'https:'));
  return { id, token, expiresAt, account };
}

/** Who a session is, what it may do, and how its account is shown to itself. */
export function accounts(options: SessionOptions) {
  const ownerActor = () => (options.access === 'network' ? options.owner()?.actor : localActor);
  const actorOf = (session: Live) => session.account ?? ownerActor() ?? localActor;
  const roleOf = (session: Live): Role | undefined =>
    session.account === null || session.account === ownerActor() ? 'owner' : undefined;
  const accountView = (session: Live) => {
    if (options.access === 'local' || session.account === localActor)
      return { kind: 'local' as const, name: 'Owner', email: null, provider: null };
    const owner = options.owner();
    return {
      kind: 'owner' as const,
      name: owner?.name ?? 'Owner',
      email: owner?.email ?? null,
      provider: options.oidc?.provider ?? null,
    };
  };
  /** The accounts whose sessions a session sees and signs out: its own, and sessions from before accounts. */
  const sameAccount = (session: Live) => [actorOf(session), null];
  return { actorOf, roleOf, accountView, sameAccount };
}
