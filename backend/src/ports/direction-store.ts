import type { AuditEvent } from '../domain/audit.js';
import type { DirectionChange } from '../domain/direction.js';
import type { DesignVersion, NewDesignVersion } from './design-store.js';

export type DirectionState = 'open' | 'used' | 'closed';

/** A direction of a design. Its `head` is its newest checkpoint; `seq` counts within the direction. */
export interface Direction {
  id: string;
  name: string;
  sentence: string;
  state: DirectionState;
  /** The design version it started from, and the newest named version at or before it. */
  from: { id: string; seq: number; name: string | null; after: string | null };
  createdAt: string;
  by: string;
  head: DesignVersion;
  /** The screens it changed against `from`. */
  differs: string[];
  /** When and by whom it was used or closed; `for` names the direction used instead. */
  closed: { at: string; by: string; for: string | null } | null;
  /** The design version it became. */
  version: { id: string; name: string | null } | null;
}

export interface NewDirection {
  id: string;
  /** The id of its first checkpoint, which changes nothing. */
  head: string;
  name: string;
  sentence: string;
  by: string;
  at: string;
}

/** A checkpoint to store: every file the direction changed since it started, with the size of each
    that is not a deletion. Their blobs are already in the blob store. */
export interface NewDirectionVersion {
  id: string;
  message: string | null;
  by: string;
  at: string;
  changes: (DirectionChange & { size: number })[];
  differs: readonly string[];
}

export interface DirectionUse {
  /** The design's head the merge was made on. */
  designHead: string;
  /** The named version the merge makes. */
  version: NewDesignVersion;
}

/** Why a change to a direction was not made. */
export type DirectionRefusal = 'missing' | 'closed' | 'stale';

/** Directions, their checkpoints and the files each changed. Implemented by the SQLite and
    PostgreSQL adapters; every write is one transaction that checks what it depends on. */
export interface DirectionStore {
  /** The open ones oldest first, then the newest `closed` others, newest first. */
  list(projectId: string, closed: number): Promise<Direction[]>;
  get(projectId: string, id: string): Promise<Direction | undefined>;
  /** A checkpoint by id, or the newest with `head`, with the files it changed. */
  version(
    projectId: string,
    id: string,
    versionId: string,
  ): Promise<(DesignVersion & { changes: DirectionChange[] }) | undefined>;
  /** The id of the checkpoint numbered `seq`. */
  checkpoint(projectId: string, id: string, seq: number): Promise<string | undefined>;
  /** Starts a direction from the design's head, unless `limit` are open or an open one has the name
      (case ignored). */
  create(projectId: string, next: NewDirection, limit: number): Promise<'created' | 'missing' | 'full' | 'named'>;
  /** Adds a checkpoint after `base`, which must be the direction's head. */
  append(
    projectId: string,
    id: string,
    base: string,
    next: NewDirectionVersion,
  ): Promise<'appended' | DirectionRefusal>;
  close(projectId: string, id: string, by: string, at: string): Promise<'closed_now' | 'missing' | 'closed'>;
  /** Adds the merged version to the design, marks the directions used and closes the other open
      ones. `head` is the one of each the person saw; `moved` when the design's head is no longer
      `designHead`. */
  use(
    projectId: string,
    used: readonly { id: string; head: string }[],
    use: DirectionUse,
  ): Promise<'used' | 'moved' | DirectionRefusal>;
  /** Deletes a direction that is not open, with its checkpoints and comments; its blobs are left to
      the unused-files sweep. */
  remove(projectId: string, id: string, record: AuditEvent): Promise<'removed' | 'missing' | 'open'>;
}
