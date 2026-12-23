/** Stored personal access tokens. They are added and revoked through `AccessStore.change`, so each
    commits with its audit row; this port is what a request and the lists read and record. */
import type { AuditEvent } from '../domain/audit.js';
import type { Token } from '../domain/tokens.js';

export interface TokenQuery {
  /** Only this person's (null: the Owner's); everyone's when left out. */
  owner?: string | null;
  /** Tokens expired by then, and revoked ones, are not listed. */
  now: string;
  /** The last row of the previous page. */
  before?: { createdAt: string; id: string };
  limit: number;
}

export interface NamedToken {
  id: string;
  name: string;
  owner: string | null;
}

export interface TokenStore {
  byHash(hash: string): Promise<Token | undefined>;
  /** Names of these tokens, revoked and expired ones too. */
  named(ids: readonly string[]): Promise<NamedToken[]>;
  /** Live tokens, newest first. */
  list(query: TokenQuery): Promise<Token[]>;
  used(id: string, at: string): Promise<void>;
  /** Whether an audit row with this id is stored. */
  recorded(eventId: string): Promise<boolean>;
  /** Stores one audit row: nothing for an id already stored, counted for a repeat key. */
  record(event: AuditEvent): Promise<void>;
  /** Writes, once per token and in one transaction, the row for each that has expired unrevoked. */
  recordExpired(now: string, rowFor: (token: Token) => AuditEvent): Promise<void>;
}
