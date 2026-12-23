/* People, access rules, grants and the audit list (decision 022, stage 3). Every change reads the
   state and writes what follows from it in one transaction, so an access change and its audit row
   commit together and no change is planned on state another one has replaced. */
import type { AccessState, Grant, Rule, User } from '../domain/access.js';
import type { AuditEvent, AuditQuery } from '../domain/audit.js';
import type { ServiceAccount } from '../domain/machines.js';
import type { Authorization } from '../domain/oauth.js';
import type { NewToken } from '../domain/tokens.js';
import type { NewSession } from './sessions.js';

export type Write =
  | { putUser: User }
  /** Replaces every grant of the holder. */
  | { setGrants: { holder: string; grants: Omit<Grant, 'holder'>[] } }
  | { addRule: Rule }
  | { dropRule: string }
  /** Ends every session of these accounts (null: sessions from before accounts). */
  | { endSessions: (string | null)[] }
  | { endSession: string }
  | { addSession: NewSession }
  | { addToken: NewToken }
  | { revokeTokens: { ids: string[]; at: string } }
  /** Adds or changes a service account; deleting one sets `deletedAt`. */
  | { putMachine: ServiceAccount }
  /** Drops the seen entry of a machine now registered. */
  | { forgetSeen: { issuer: string; subject: string } }
  /** An approved or exchanged MCP sign-in; `dropAuthorization` ends one. */
  | { putAuthorization: Authorization }
  | { dropAuthorization: string }
  /** A client got a token that lasts until then. */
  | { clientUsed: { id: string; until: string } }
  | { audit: AuditEvent };

export interface Change<T> {
  writes: Write[];
  result: T;
}

export interface AccessStore {
  /** Everything, with live sessions counted at `now`. */
  state(now: string): Promise<AccessState>;
  /** One person, the rules for their email and the grants of both: what a request needs. */
  stateFor(actor: string): Promise<AccessState>;
  /** Every person who has signed in; names stay after removal. */
  users(): Promise<User[]>;
  owner(): Promise<User | undefined>;
  /** Plans a change from the state and applies it, both inside one transaction. */
  change<T>(now: string, plan: (state: AccessState) => Change<T>): Promise<T>;
  /** `change`, with the MCP sign-in this names, by its request id or its code's hash, read in
      the same transaction: so an approval or a code is used once. */
  authorization<T>(
    now: string,
    named: { id: string } | { codeHash: string },
    plan: (state: AccessState, found: Authorization | undefined) => Change<T>,
  ): Promise<T>;
  /** Newest first, at most `limit`. */
  audit(query: AuditQuery): Promise<AuditEvent[]>;
  /** The actors named by rows since `since`; `own` as in `AuditQuery`. */
  auditActors(since: string, own?: string): Promise<string[]>;
  purgeAudit(before: string): Promise<void>;
}
