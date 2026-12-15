/** Browser sessions, stored by hash only (decision 015). */
export interface SessionRecord {
  id: string;
  expiresAt: string;
}

export interface SessionStore {
  create(id: string, tokenHash: string, createdAt: string, expiresAt: string): void;
  /** The live session with this token hash, or undefined when unknown or expired. */
  find(tokenHash: string, now: string): SessionRecord | undefined;
  revoke(id: string): void;
  /** Deletes expired sessions. */
  purge(now: string): void;
}
