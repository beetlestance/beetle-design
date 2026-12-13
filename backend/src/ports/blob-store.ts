/** Content-addressed bytes plus per-upload staging. Implemented on the data volume. */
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
  /** The stored blob's bytes in order, for streaming; and its size. */
  stream(sha256: string): AsyncIterable<Uint8Array>;
  size(sha256: string): Promise<number>;
  discard(upload: string): Promise<void>;
  /** Deletes a stored blob; a blob already gone is not an error. */
  remove(sha256: string): Promise<void>;
  /** Stores bytes the installation made itself (a thumbnail) and returns their SHA-256. */
  put(bytes: Uint8Array): Promise<string>;
}
