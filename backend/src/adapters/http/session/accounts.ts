/* Who a browser session is (decision 022), and how one starts. Each session belongs to an account:
   `local` on a local installation, a provider account's `user:<id>` on a network one; a session
   from before accounts were recorded belongs to the installation's owner. Each session also has a
   role, `owner` or `viewer`, set at sign-in. Access checks name the role, never the account. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { browserSummary } from '../../../domain/browser-summary.js';
import { localActor, type Role } from '../../../domain/people.js';
import type { SessionStore } from '../../../ports/sessions.js';
import type { TransientState } from '../../../ports/transient-state.js';
import type { ViewerStore } from '../../../ports/viewers.js';
import { accountActor, type OwnerProfile, type ProfileUpdate } from '../../sqlite/oidc-owner.js';
import { sessionHours, setCookie } from './cookies.js';
import type { Grant } from './admission.js';
import type { OidcRoutesOptions } from './oidc-routes.js';
import { newSessionToken } from './secrets.js';

export interface SessionOptions {
  store: SessionStore;
  origin: URL;
  access: 'local' | 'network';
  now: () => Date;
  newId: () => string;
  /** The provider account that owns the installation, if one does. */
  owner: () => Promise<OwnerProfile | undefined>;
  /** The allow-list and Viewers' identities. */
  viewers: ViewerStore;
  /** Pending sign-ins and the session-start rate limit: process memory or Redis. */
  transient: TransientState;
  oidc?: Pick<OidcRoutesOptions, 'client' | 'ownerEmail' | 'owns' | 'owned' | 'provider'> & {
    sessionKey: string;
    /** Keeps the owner's name and email as the provider says them at this sign-in. */
    rememberOwner(issuer: string, subject: string, profile: ProfileUpdate): Promise<void>;
  };
}

export type { Role };

export interface Live {
  id: string;
  token: string;
  expiresAt: string;
  account: string | null;
  role: Role;
}

/** A session the guard let through, with the actor it writes as. */
export interface Guarded extends Live {
  actor: string;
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
  grant: Grant;
}

/** A new session for the account: a fresh token in the cookie, its hash, browser and address stored.
    A Viewer's session is stored only if an entry still admits their email, checked in the same
    transaction as the insert; undefined, with no cookie, when none does. */
export async function mintSession(mint: Mint): Promise<Live | undefined> {
  const { options, tokenHash, reply, request, account, grant } = mint;
  const now = options.now();
  const token = newSessionToken();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + sessionHours * 3_600_000).toISOString();
  const id = options.newId();
  const browser = browserSummary(request.headers['user-agent']);
  const { role } = grant;
  const session = {
    id,
    tokenHash: tokenHash(token),
    createdAt,
    expiresAt,
    account,
    role,
    browser,
    address: client(request),
  };
  await options.store.purge(createdAt);
  if (grant.role === 'owner') await options.store.create(session);
  else if (!(await options.viewers.startSession(session, grant.email))) return undefined;
  reply.header('Set-Cookie', setCookie(token, sessionHours * 3600, options.origin.protocol === 'https:'));
  return { id, token, expiresAt, account, role };
}

/** Keeps what this sign-in says about the account: the owner's profile, or a Viewer's identity. */
export function rememberer(options: SessionOptions) {
  return async (issuer: string, subject: string, profile: ProfileUpdate, role: Role) => {
    if (role === 'owner') return options.oidc?.rememberOwner(issuer, subject, profile);
    return options.viewers.remember({
      actor: accountActor(issuer, subject),
      issuer,
      subject,
      name: profile.name ?? null,
      email: profile.email ?? null,
      signedInAt: options.now().toISOString(),
    });
  };
}

/** Who a session is, what it may do, and how its account is shown to itself. */
export function accounts(options: SessionOptions) {
  const ownerActor = async () => (options.access === 'network' ? (await options.owner())?.actor : localActor);
  /** The actor the session writes as, and its role now. A Viewer session counts only on a network
      installation; an owner session only for the owner. */
  const resolve = async (session: Live): Promise<{ actor: string; role: Role | undefined }> => {
    const owner = await ownerActor();
    const actor = session.account ?? owner ?? localActor;
    if (session.role === 'viewer')
      return { actor, role: options.access === 'network' && session.account !== null ? 'viewer' : undefined };
    return { actor, role: session.account === null || session.account === owner ? 'owner' : undefined };
  };
  const provider = options.oidc?.provider ?? null;
  /** Only this session's own identity: a Viewer never sees anyone else's email. */
  const viewerView = async (account: string | null) => {
    const self = account === null ? undefined : await options.viewers.identity(account);
    return { kind: 'viewer' as const, name: self?.name ?? 'Viewer', email: self?.email ?? null, provider };
  };
  const ownerView = async () => {
    const owner = await options.owner();
    return { kind: 'owner' as const, name: owner?.name ?? 'Owner', email: owner?.email ?? null, provider };
  };
  const accountView = async (session: Live) => {
    if (options.access === 'local' || session.account === localActor)
      return { kind: 'local' as const, name: 'Owner', email: null, provider: null };
    return session.role === 'viewer' ? viewerView(session.account) : ownerView();
  };
  /** The accounts whose sessions a session sees and signs out: its own, and for the owner the
      sessions from before accounts. */
  const sameAccount = (session: Guarded) => (session.role === 'viewer' ? [session.actor] : [session.actor, null]);
  return { resolve, accountView, sameAccount };
}
