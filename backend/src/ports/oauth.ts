/* MCP sign-in's clients and authorizations. Approving, refusing and exchanging go through
   `AccessStore.authorization`, so each commits with the token and audit row it writes; this port
   is registration, the pending request and the reads. */
import type { AuditEvent } from '../domain/audit.js';
import type { Authorization, OAuthClient } from '../domain/oauth.js';

export interface OAuthStore {
  /** Stores a client and its audit row. An address holding its most clients without a token
      loses its own oldest first. At the overall limit the oldest client that never received a
      token and has no sign-in under way goes first; false when there is none, storing nothing. */
  register(client: OAuthClient, audit: AuditEvent): Promise<boolean>;
  client(id: string): Promise<OAuthClient | undefined>;
  /** Stores a pending authorization. At an address's or a client's limit its oldest pending one
      goes, the same address's first; then, at the overall limit, the oldest. False, storing
      nothing, when its client is gone. */
  addRequest(authorization: Authorization): Promise<boolean>;
  request(id: string): Promise<Authorization | undefined>;
  /** Drops authorizations past their expiry, then clients unused since `unusedSince`. */
  purge(now: string, unusedSince: string): Promise<void>;
}
