import type { FileEntry } from '../domain/bundle.js';
import type { ProjectListing, RevisionInfo } from '../domain/project.js';
import type { RevisionRef } from '../domain/review-legacy.js';
import type { ImageRecord } from '../domain/upload.js';

/** One published revision with what the viewer needs to open it. */
export interface RevisionDetail {
  project: { id: string; name: string };
  revision: RevisionInfo;
  manifestSha256: string;
  files: Pick<FileEntry, 'path' | 'sha256'>[];
}

/** Reads projects, revisions and images. Implemented by the SQLite adapter. */
export interface ProjectStore {
  /** Every project with its newest revision, most recent activity first. */
  list(): ProjectListing[];
  /** A revision by id, or the project's newest with `latest`; undefined when unknown. */
  revision(projectId: string, revisionId: string): RevisionDetail | undefined;
  /** The project's revisions, oldest first. */
  revisionRefs(projectId: string): RevisionRef[];
  images(sha256s: readonly string[]): Map<string, ImageRecord>;
  /** True when a published revision names this blob as an image, or it is a thumbnail. */
  servable(sha256: string): boolean;
}
