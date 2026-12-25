import type { AuditEvent } from '../domain/audit.js';
import type { Keeping } from '../domain/screenshots.js';
import type { DroppedBlob } from './unused-blobs.js';

/** A revision past the newest ones that still has, or may still have, pictures. */
export interface OldRevision {
  id: string;
  /** Already marked cleared: a clearing that stopped part way, finished without asking again. */
  cleared: boolean;
}

export interface ClearStep {
  projectId: string;
  revisionId: string;
  /** The review's version when what it holds was read; 0 when nobody has written one. */
  reviewVersion: number;
  at: string;
}

/** `changed`: clearing is off, or the review changed since it was read; nothing was cleared. */
export type Cleared =
  | 'changed'
  | {
      /** The blob records deleted, to delete from storage. */
      dropped: DroppedBlob[];
      done: boolean;
      /** This step was the one that marked the revision cleared. */
      first: boolean;
    };

/** The setting, and the records clearing reads and deletes. Implemented for SQLite and PostgreSQL. */
export interface ScreenshotStore {
  keeping(): Promise<Keeping>;
  /** Writes the setting and, in the same transaction, the audit row if it was something else. */
  setKeeping(keep: Keeping, record: AuditEvent): Promise<boolean>;
  /** Bytes of the versions' screenshots and their thumbnails, a shared file once. */
  usage(): Promise<number>;
  /** Projects with more revisions than are always kept. */
  projects(kept: number): Promise<string[]>;
  /** The project's revisions after its newest `kept` that are not cleared, or not finished. */
  old(projectId: string, kept: number): Promise<OldRevision[]>;
  /** Bytes that clearing all of these together would free: what nothing else names. */
  freed(revisionIds: readonly string[]): Promise<number>;
  /** One transaction: marks the revision cleared and takes a bounded number of its pictures out,
      deleting the records nothing else names (the removals' rule). */
  clear(step: ClearStep): Promise<Cleared>;
  record(event: AuditEvent): Promise<void>;
}
