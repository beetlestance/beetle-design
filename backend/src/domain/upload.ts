import type { RevisionInfo } from './project.js';
import type { FileEntry } from './bundle.js';

export type UploadState = 'open' | 'sealed' | 'refused';

/** An upload in progress: the files the client declared, sent blob by blob, then sealed. */
export interface Upload {
  id: string;
  state: UploadState;
  project: string | null;
  /** The design's named version it was built from, by id. */
  designVersion: string | null;
  files: FileEntry[];
  createdAt: string;
  /** The organisation the project is in, or goes into when new; null takes the oldest. */
  organisation: string | null;
}

/** A refusal the client can act on: a stable code, a sentence and the HTTP status. */
export interface Failure {
  error: string;
  message: string;
  status: number;
  /** A finer reason, such as a rule's `wildcard`. */
  reason?: string;
  /** Each problem behind a refusal (a design's checks or an operation), at most 50. */
  problems?: { operation?: number; path?: string; line?: number; message: string }[];
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; failure: Failure };

export const fail = (status: number, error: string, message: string): { ok: false; failure: Failure } => ({
  ok: false,
  failure: { error, message, status },
});

/** An image decoded once: its size and its thumbnail, both stored by SHA-256. */
export interface ImageRecord {
  sha256: string;
  width: number;
  height: number;
  thumbnail: { sha256: string; width: number; height: number };
}

/** What a client polling an upload sees. `checking` lives only while the backend decodes images. */
export interface UploadStatus {
  id: string;
  state: 'open' | 'checking' | 'sealed' | 'refused';
  images?: { checked: number; total: number };
  reason?: string;
  project?: { id: string; name: string };
  revision?: RevisionInfo;
}
