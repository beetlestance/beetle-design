/** A stored blob as the store lists it: its hash, size and when it was last written. */
export interface StoredBlob {
  sha256: string;
  size: number;
  modified: Date;
}

/** An upload's staging folder: its newest change (the folder or a file in it) and its bytes. */
export interface StagingFolder {
  upload: string;
  modified: Date;
  bytes: number;
}

/** Content-addressed bytes plus per-upload staging: on the data volume or in an S3 bucket. */
export interface BlobStore {
  /** Bytes already staged for this blob in this upload. */
  staged(upload: string, sha256: string): Promise<number>;
  /** True if the staged bytes at `offset` equal `bytes` (an identical retry). */
  sameAt(upload: string, sha256: string, offset: number, bytes: Uint8Array): Promise<boolean>;
  append(upload: string, sha256: string, bytes: Uint8Array): Promise<number>;
  /** Hashes the staged file; if it matches, moves it into the store. False on mismatch (staging is dropped). */
  publish(upload: string, sha256: string): Promise<boolean>;
  head(sha256: string, bytes: number): Promise<Uint8Array>;
  read(sha256: string): Promise<Uint8Array>;
  /** The stored blob's size and its bytes in order, in one request to where it is kept. */
  open(sha256: string): Promise<{ size: number; bytes: AsyncIterable<Uint8Array> }>;
  size(sha256: string): Promise<number>;
  discard(upload: string): Promise<void>;
  /** Deletes a stored blob; a blob already gone is not an error. */
  remove(sha256: string): Promise<void>;
  /** Stores bytes the installation made itself (a thumbnail, a design's file) unless they are stored
      already; answers their SHA-256 and whether this call wrote them. */
  put(bytes: Uint8Array): Promise<{ sha256: string; written: boolean }>;
  /** Every stored blob, for the unused-files sweep; anything not named by a blob hash is skipped. */
  list(): AsyncIterable<StoredBlob>;
  /** Every upload folder under staging/; other names there are skipped. */
  stagingFolders(): AsyncIterable<StagingFolder>;
}
