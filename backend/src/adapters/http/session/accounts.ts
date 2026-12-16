/* Who a browser session is (decision 022), and how one starts. Each session belongs to an account:
   `local` on a local installation, a provider account's `user:<id>` on a network one; a session
   from before accounts were recorded belongs to the installation's owner. Each session also has a
   role, `owner` or `viewer`, set at sign-in. Access checks name the role, never the account. */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { browserSummary } from '../../../domain/browser-summary.js';
import { localActor, type Role } from '../../../domain/people.js';
import type { SessionStore } from '../../../ports/sessions.js';
import type { ViewerStore } from '../../../ports/viewers.js';
import { accountActor, type OwnerProfile, type ProfileUpdate } from '../../sqlite/oidc-owner.js';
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
  /** The allow-list and Viewers' identities. */
  viewers: ViewerStore;
  oidc?: Pick<OidcRoutesOptions, 'client' | 'ownerEmail' | 'owns' | 'owned' | 'provider'> & {
    sessionKey: string;
    /** Keeps the owner's name and email as the provider says them at this sign-in. */
    rememberOwner(issuer: string, subject: string, profile: ProfileUpdate): void;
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
  role: Role;
}

/** A new session for the account: a fresh token in the cookie, its hash, browser and address stored. */
export function mintSession({ options, tokenHash, reply, request, account, role }: Mint): Live {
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
    role,
    browser,
    address: client(request),
  });
  reply.header('Set-Cookie', setCookie(token, sessionHours * 3600, options.origin.protocol === 'https:'));
  return { id, token, expiresAt, account, role };
}

/** Keeps what this sign-in says about the account: the owner's profile, or a Viewer's identity. */
export function rememberer(options: SessionOptions) {
  return (issuer: string, subject: string, profile: ProfileUpdate, role: Role) => {
    if (role === 'owner') return options.oidc?.rememberOwner(issuer, subject, profile);
    options.viewers.remember({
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
  const ownerActor = () => (options.access === 'network' ? options.owner()?.actor : localActor);
  const actorOf = (session: Live) => session.account ?? ownerActor() ?? localActor;
  /** A Viewer session counts only on a network installation; an owner session only for the owner. */
  const roleOf = (session: Live): Role | undefined => {
    if (session.role === 'viewer')
      return options.access === 'network' && session.account !== null ? 'viewer' : undefined;
    return session.account === null || session.account === ownerActor() ? 'owner' : undefined;
  };
  const provider = options.oidc?.provider ?? null;
  /** Only this session's own identity: a Viewer never sees anyone else's email. */
  const viewerView = (account: string | null) => {
    const self = account === null ? undefined : options.viewers.identity(account);
    return { kind: 'viewer' as const, name: self?.name ?? 'Viewer', email: self?.email ?? null, provider };
  };
  const ownerView = () => {
    const owner = options.owner();
    return { kind: 'owner' as const, name: owner?.name ?? 'Owner', email: owner?.email ?? null, provider };
  };
  const accountView = (session: Live) => {
    if (options.access === 'local' || session.account === localActor)
      return { kind: 'local' as const, name: 'Owner', email: null, provider: null };
    return session.role === 'viewer' ? viewerView(session.account) : ownerView();
  };
  /** The accounts whose sessions a session sees and signs out: its own, and for the owner the
      sessions from before accounts. */
  const sameAccount = (session: Live) => (session.role === 'viewer' ? [actorOf(session)] : [actorOf(session), null]);
  return { actorOf, roleOf, accountView, sameAccount };
}
