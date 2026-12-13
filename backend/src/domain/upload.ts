import type { FileEntry } from './bundle.js';

export type UploadState = 'open' | 'sealed' | 'refused';

/** An upload in progress: the files the client declared, sent blob by blob, then sealed. */
export interface Upload {
  id: string;
  state: UploadState;
  project: string | null;
  files: FileEntry[];
  createdAt: string;
}

/** A refusal the client can act on: a stable code, a sentence and the HTTP status. */
export interface Failure {
  error: string;
  message: string;
  status: number;
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; failure: Failure };

export const fail = (status: number, error: string, message: string): { ok: false; failure: Failure } => ({
  ok: false,
  failure: { error, message, status },
});
