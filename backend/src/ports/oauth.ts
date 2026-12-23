/* MCP sign-in's clients and authorizations. Approving, refusing and exchanging go through
   `AccessStore.authorization`, so each commits with the token and audit row it writes; this port
   is registration, the pending request and the reads. */
import type { AuditEvent } from '../domain/audit.js';
import type { Authorization, OAuthClient } from '../domain/oauth.js';

export interface OAuthStore {
  /** Stores a client and its audit row. At the limit the oldest client that never received a
      token and has no sign-in under way goes first; false when there is none, storing nothing. */
  register(client: OAuthClient, audit: AuditEvent): Promise<boolean>;
  client(id: string): Promise<OAuthClient | undefined>;
  /** Stores a pending authorization; at the limit the oldest pending one goes. False, storing
      nothing, when its client is gone. */
  addRequest(authorization: Authorization): Promise<boolean>;
  request(id: string): Promise<Authorization | undefined>;
  /** Drops authorizations past their expiry, then clients unused since `unusedSince`. */
  purge(now: string, unusedSince: string): Promise<void>;
}
