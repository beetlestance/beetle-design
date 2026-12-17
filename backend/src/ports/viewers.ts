/* Viewers (decision 022, stage 2): the owner's allow-list and the identities that signed in
   through it. Only the owner reads any of this; a Viewer sees only their own name and email. */
import type { EntryKind, ViewerEntryValue } from '../domain/viewer-entries.js';
import type { NewSession } from './sessions.js';

export interface ViewerEntry extends ViewerEntryValue {
  id: string;
  createdAt: string;
  /** The actor who added it. */
  createdBy: string;
}

/** A provider account as its latest sign-in described it. */
export interface Identity {
  actor: string;
  issuer: string;
  subject: string;
  name: string | null;
  email: string | null;
  signedInAt: string;
}

/** A Viewer's live session and the email of the identity it belongs to. */
export interface ViewerSession {
  id: string;
  account: string;
  email: string | null;
}

export type AddOutcome = 'added' | 'exists' | 'full';

/** Every method is one transaction. */
export interface ViewerStore {
  entries(): Promise<ViewerEntry[]>;
  /** Adds an entry unless the same kind and value is there or the list is full. */
  add(entry: ViewerEntry, limit: number): Promise<AddOutcome>;
  /** Removes the entry and, in the same transaction, ends every live Viewer session that no
      remaining entry admits; undefined when there is no such entry. */
  remove(id: string, now: string): Promise<{ sessionsEnded: number } | undefined>;
  /** Keeps a Viewer's name and email as their latest sign-in said; a missing claim keeps its value. */
  remember(identity: Identity): Promise<void>;
  identity(actor: string): Promise<Identity | undefined>;
  /** Every Viewer who has signed in, as their latest sign-in described them. */
  viewers(): Promise<Identity[]>;
  /** Live Viewer sessions with the email of their identity. */
  liveSessions(now: string): Promise<ViewerSession[]>;
  /** Stores a Viewer's new session if an entry still admits `email`, checked in the same
      transaction, so an entry removed while the sign-in finishes cannot leave a session behind;
      false, storing nothing, when no entry admits it. */
  startSession(session: NewSession, email: string): Promise<boolean>;
}

export type { EntryKind };
