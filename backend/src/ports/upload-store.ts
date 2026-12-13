import type { FileEntry, RevisionSummary } from '../domain/bundle.js';
import type { RevisionInfo } from '../domain/project.js';
import type { ImageRecord, Upload } from '../domain/upload.js';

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

/** Upload, blob and revision records. Every method is one transaction. */
export interface UploadStore {
  create(upload: Upload): void;
  get(id: string): Upload | undefined;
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
  /** Creates the project if new, adds the revision and its files, and seals the upload. */
  publish(revision: NewRevision): RevisionInfo;
}
