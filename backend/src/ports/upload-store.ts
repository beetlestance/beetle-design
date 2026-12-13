import type { FileEntry, RevisionSummary } from '../domain/bundle.js';
import type { RevisionInfo } from '../domain/project.js';
import type { Upload } from '../domain/upload.js';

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

/** Upload, blob and revision records. Every method is one transaction. */
export interface UploadStore {
  create(upload: Upload): void;
  get(id: string): Upload | undefined;
  /** The subset of these hashes already stored as blobs. */
  knownBlobs(sha256s: readonly string[]): Set<string>;
  recordBlob(sha256: string, size: number, at: string): void;
  refuse(id: string, reason: string): void;
  /** Marks open uploads created before `before` as refused and returns their ids. */
  expire(before: string): string[];
  /** Creates the project if new, adds the revision and its files, and seals the upload. */
  publish(revision: NewRevision): RevisionInfo;
}
