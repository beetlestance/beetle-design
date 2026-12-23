/* MCP sign-in before a person is involved: registering a client, starting an authorization and
   the daily purge. Registering grants nothing. */
import type { AuditEvent } from '../domain/audit.js';
import { oauthLimits, type Authorization, type OAuthClient } from '../domain/oauth.js';
import type { OAuthStore } from '../ports/oauth.js';

export interface ClientDeps {
  oauth: OAuthStore;
  now: () => Date;
  newId: () => string;
}

export interface Registration {
  /** A random id the caller made. */
  id: string;
  name: string;
  redirectUris: string[];
  address: string;
}

/** The new client, or undefined when no more can be held now. */
export async function registerClient(deps: ClientDeps, registration: Registration): Promise<OAuthClient | undefined> {
  const { id, name, redirectUris, address } = registration;
  const at = deps.now().toISOString();
  const client: OAuthClient = { id, name, redirectUris, address, createdAt: at, usedUntil: null };
  const audit: AuditEvent = {
    id: deps.newId(),
    at,
    kind: 'access',
    action: 'client_registered',
    actor: null,
    target: name,
    project: null,
    address,
    outcome: 'ok',
    detail: `${name} registered for MCP sign-in; the name is not verified`,
    repeatKey: `client|${address}|${name}`,
    count: 1,
  };
  return (await deps.oauth.register(client, audit)) ? client : undefined;
}

export type NewRequest = Pick<
  Authorization,
  'id' | 'clientId' | 'redirectUri' | 'state' | 'codeChallenge' | 'resource' | 'address'
>;

/** Holds a checked authorization request until a person answers it. */
export function startRequest(deps: ClientDeps, request: NewRequest): Promise<boolean> {
  const now = deps.now();
  return deps.oauth.addRequest({
    ...request,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + oauthLimits.requestMs).toISOString(),
    codeHash: null,
    actor: null,
    owner: null,
    permissions: null,
    tokenId: null,
  });
}

export const purgeSignIns = (oauth: OAuthStore, now: Date): Promise<void> =>
  oauth.purge(now.toISOString(), new Date(now.getTime() - oauthLimits.unusedMs).toISOString());
