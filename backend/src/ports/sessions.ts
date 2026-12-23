/** Browser sessions, stored by hash only (decision 015), each with the account (user id) it belongs
    to, set at sign-in. A session stores no role (decision 022). Sign-ins and sign-outs that are
    audited go through the access store (ports/access.ts). */
export interface NewSession {
  id: string;
  tokenHash: string;
  createdAt: string;
  expiresAt: string;
  /** The actor the session writes as: `local` or `user:<id>`. */
  account: string;
  /** A short summary of the browser, such as "Firefox on macOS". */
  browser: string;
  address: string;
}

export interface SessionRecord {
  id: string;
  expiresAt: string;
  /** Null for a session started before accounts were recorded: the installation's owner. */
  account: string | null;
}

export interface SessionListing extends SessionRecord {
  createdAt: string;
  browser: string | null;
  address: string | null;
}

export interface SessionStore {
  create(session: NewSession): Promise<void>;
  /** The live session with this token hash, or undefined when unknown or expired. */
  find(tokenHash: string, now: string): Promise<SessionRecord | undefined>;
  /** Live sessions of these accounts (null: sessions from before accounts), newest first. */
  list(
    accounts: readonly (string | null)[],
    now: string,
    limit: number,
  ): Promise<{ total: number; sessions: SessionListing[] }>;
  /** Whether a live session with this id belongs to one of these accounts. */
  has(id: string, accounts: readonly (string | null)[], now: string): Promise<boolean>;
  /** Deletes expired sessions. */
  purge(now: string): Promise<void>;
}
