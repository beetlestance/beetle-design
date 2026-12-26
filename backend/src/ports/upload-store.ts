import type { FileEntry, RevisionSummary } from '../domain/bundle.js';
import type { RevisionInfo } from '../domain/project.js';
import type { ImageRecord, Upload } from '../domain/upload.js';
import type { UploadActivity } from '../domain/activity.js';
import type { FullState } from './access.js';

export interface NewRevision {
  uploadId: string;
  projectId: string;
  projectName: string;
  revisionId: string;
  label: string;
  /** The design's named version it was built from, by id. */
  designVersion: string | null;
  /** As the upload says; a new project goes there, or into the oldest when null. */
  organisation: string | null;
  manifestSha256: string;
  summary: RevisionSummary;
  files: readonly FileEntry[];
  createdAt: string;
}

export interface StoredOutcome {
  state: 'open' | 'sealed' | 'refused';
  reason: string | null;
  project?: { id: string; name: string };
  revision?: RevisionInfo;
}

/** An unsealed upload as stored; whether it is being checked lives in memory. */
export type StoredActivity = Omit<UploadActivity, 'state' | 'images' | 'reason'> & {
  state: 'open' | 'refused';
  reason: string | null;
};

/** What removing an upload did: the blobs nothing else used are returned, to delete from disk. */
export type Removal =
  { kind: 'missing' } | { kind: 'open' } | { kind: 'sealed' } | { kind: 'removed'; orphans: string[] };

/** Upload, blob and revision records. Every method is one transaction: a method that checks
    stored state before writing (`create`, `expire`, `remove`, `publish`) does both inside it, so
    no other request can change that state between the check and the write. */
export interface UploadStore {
  /** Stores the upload and its file list; answers which of its hashes are already stored as blobs,
      read in the same transaction, so a removal cannot delete one of them after it was reported. */
  create(upload: Upload): Promise<Set<string>>;
  get(id: string): Promise<Upload | undefined>;
  /** The upload's state and its listed file with this hash, without reading the whole list. */
  fileOf(id: string, sha256: string): Promise<{ state: Upload['state']; file: FileEntry | undefined } | undefined>;
  /** The subset of these hashes already stored as blobs. */
  knownBlobs(sha256s: readonly string[]): Promise<Set<string>>;
  recordBlob(sha256: string, size: number, at: string): Promise<void>;
  /** Refuses the upload if it is still open. */
  refuse(id: string, reason: string): Promise<void>;
  /** Marks open uploads created before `before`, except those marked as being checked, as refused
      and returns their ids. The mark is read in the same statement, so a check that started first
      always keeps its upload open. */
  expire(before: string): Promise<string[]>;
  /** Marks the upload as being checked if it is still open; false, changing nothing, when it is not
      (expired or refused meanwhile). Refusing or publishing clears the mark. */
  markChecking(id: string): Promise<boolean>;
  /** Clears the mark when checking stopped without refusing or publishing the upload. */
  unmarkChecking(id: string): Promise<void>;
  /** Clears every mark at startup, when no check can be running; answers how many were set. */
  unmarkAll(): Promise<number>;
  /** Images already decoded, by SHA-256. */
  images(sha256s: readonly string[]): Promise<Map<string, ImageRecord>>;
  /** Records a decoded image and its thumbnail blob. */
  recordImage(image: ImageRecord, thumbnailSize: number, at: string): Promise<void>;
  /** The upload's stored state, with the revision it published or the reason it was refused. */
  outcome(id: string): Promise<StoredOutcome | undefined>;
  /** Records the product name and revision the upload's manifest gives. */
  describe(id: string, product: { name: string; revision: string }): Promise<void>;
  /** Unsealed uploads, newest first, at most `limit`, and how many there are. */
  activity(limit: number): Promise<{ uploads: StoredActivity[]; total: number }>;
  /** Deletes a refused upload (with `cancel`, an open one too), its file list, and the blob and
      image records nothing else names. */
  remove(id: string, cancel?: boolean): Promise<Removal>;
  /** Creates the project if new, adds the revision and its files, and seals the upload; throws,
      changing nothing, when the upload is no longer open. The newest manifest sent again adds no
      revision; the design's version it names then replaces the one that revision had. `elsewhere`,
      changing nothing, when the project is in another organisation than the upload names (moved
      meanwhile) or that organisation is gone. `forbidden`, changing nothing, when `admits` says
      no to the access state read in the same transaction. */
  publish(
    revision: NewRevision,
    admits?: (state: FullState) => boolean,
  ): Promise<RevisionInfo | 'elsewhere' | 'forbidden'>;
}
