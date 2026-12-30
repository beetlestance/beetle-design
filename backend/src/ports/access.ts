/* People, organisations, grants and the audit list (decision 022, stage 3). Every change reads the
   state and writes what follows from it in one transaction, so an access change and its audit row
   commit together and no change is planned on state another one has replaced. */
import type { LargestText } from '../domain/project.js';
import type { AccessState, Grant, Organisation, ProjectRole, User } from '../domain/access.js';
import type { AuditEvent, AuditQuery } from '../domain/audit.js';
import type { ServiceAccount } from '../domain/machines.js';
import type { Authorization } from '../domain/oauth.js';
import type { NewToken } from '../domain/tokens.js';
import type { NewSession } from './sessions.js';

export type Write =
  | { putUser: User }
  /** Marks the person removed: no role, not blocked, and left out of the access state until they
      sign in again, which `putUser` records. */
  | { removeUser: string }
  /** Replaces every single-project grant of the holder. */
  | { setGrants: { holder: string; grants: Omit<Grant, 'holder'>[] } }
  /** The holder's role on a whole organisation; null takes it away. */
  | { setOrganisationGrant: { holder: string; organisation: string; role: ProjectRole | null } }
  /** Removes every role the holder has, on organisations and on projects. */
  | { dropGrantsOf: string }
  /** Adds an organisation or renames it. */
  | { putOrganisation: Organisation }
  /** An organisation with no project; its grants go with it. */
  | { dropOrganisation: string }
  /** Puts a project in another organisation and drops every role held on it alone. */
  | { moveProject: { project: string; organisation: string } }
  | { setProject: { project: string; name: string; largestText: LargestText } }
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

/** Everything a change is planned from. */
export type FullState = AccessState & { machines: ServiceAccount[] };

export interface AccessStore {
  /** Everything, with live sessions counted at `now`; removed people are not in it. */
  state(now: string): Promise<FullState>;
  /** One person, their grants, the organisations and the projects: what a request needs. */
  stateFor(actor: string): Promise<AccessState>;
  /** Oldest first. */
  organisations(): Promise<Organisation[]>;
  /** Every person who has signed in, the removed too: their names stay. */
  users(): Promise<User[]>;
  owner(): Promise<User | undefined>;
  /** Plans a change from the state and applies it, both inside one transaction. */
  change<T>(now: string, plan: (state: FullState) => Change<T>): Promise<T>;
  /** `change`, with the MCP sign-in this names, by its request id or its code's hash, read in
      the same transaction: so an approval or a code is used once. */
  authorization<T>(
    now: string,
    named: { id: string } | { codeHash: string },
    plan: (state: FullState, found: Authorization | undefined) => Change<T>,
  ): Promise<T>;
  /** Newest first, at most `limit`. */
  audit(query: AuditQuery): Promise<AuditEvent[]>;
  /** The actors named by rows since `since`; `own` as in `AuditQuery`. */
  auditActors(since: string, own?: string): Promise<string[]>;
  purgeAudit(before: string): Promise<void>;
}
