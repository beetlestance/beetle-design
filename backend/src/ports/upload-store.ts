import type { FileEntry, RevisionSummary } from '../domain/bundle.js';
import type { RevisionInfo } from '../domain/project.js';
import type { ImageRecord, Upload } from '../domain/upload.js';
import type { UploadActivity } from '../domain/activity.js';

export interface NewRevision {
  uploadId: string;
  projectId: string;
  projectName: string;
  revisionId: string;
  label: string;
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

/** Upload, blob and revision records. Every method is one transaction. */
export interface UploadStore {
  create(upload: Upload): void;
  get(id: string): Upload | undefined;
  /** The upload's state and its listed file with this hash, without reading the whole list. */
  fileOf(id: string, sha256: string): { state: Upload['state']; file: FileEntry | undefined } | undefined;
  /** The subset of these hashes already stored as blobs. */
  knownBlobs(sha256s: readonly string[]): Set<string>;
  recordBlob(sha256: string, size: number, at: string): void;
  refuse(id: string, reason: string): void;
  /** Marks open uploads created before `before`, except `keep`, as refused and returns their ids. */
  expire(before: string, keep: ReadonlySet<string>): string[];
  /** Images already decoded, by SHA-256. */
  images(sha256s: readonly string[]): Map<string, ImageRecord>;
  /** Records a decoded image and its thumbnail blob. */
  recordImage(image: ImageRecord, thumbnailSize: number, at: string): void;
  /** The upload's stored state, with the revision it published or the reason it was refused. */
  outcome(id: string): StoredOutcome | undefined;
  /** Records the product name and revision the upload's manifest gives. */
  describe(id: string, product: { name: string; revision: string }): void;
  /** Unsealed uploads, newest first, at most `limit`, and how many there are. */
  activity(limit: number): { uploads: StoredActivity[]; total: number };
  /** Deletes a refused upload, its file list, and the blob and image records nothing else names. */
  remove(id: string): Removal;
  /** Creates the project if new, adds the revision and its files, and seals the upload. */
  publish(revision: NewRevision): RevisionInfo;
}
