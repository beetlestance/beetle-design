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

/** Reads projects, revisions and images. Implemented by the SQLite adapter; every method answers
    a promise so that a networked database can sit behind the same contract. */
export interface ProjectStore {
  /** Every project with its newest revision, most recent activity first. */
  list(): Promise<ProjectListing[]>;
  /** A revision by id, or the project's newest with `latest`; undefined when unknown. */
  revision(projectId: string, revisionId: string): Promise<RevisionDetail | undefined>;
  /** The project's revisions, oldest first. */
  revisionRefs(projectId: string): Promise<RevisionRef[]>;
  images(sha256s: readonly string[]): Promise<Map<string, ImageRecord>>;
  /** The project's id and name; undefined when unknown. */
  project(projectId: string): Promise<{ id: string; name: string } | undefined>;
  /** A revision without its file list, by id or `latest`; undefined when the project has no such revision. */
  revisionInfo(projectId: string, revisionId: string): Promise<(RevisionInfo & { manifestSha256: string }) | undefined>;
  /** The project a revision id belongs to, whichever project that is. */
  revisionOwner(revisionId: string): Promise<string | undefined>;
  /** Up to `limit` revisions newest first (arrival time, then id), after the revision `cursor`
      when given, and how many the project has; undefined when the cursor is not one of its revisions. */
  revisionPage(
    projectId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ revisions: RevisionInfo[]; total: number } | undefined>;
  /** True when a revision of this project names the blob as an image (a shot or a board) that was decoded. */
  projectImage(projectId: string, sha256: string): Promise<boolean>;
  /** True when a published revision names this blob as an image, or it is a thumbnail. */
  servable(sha256: string): Promise<boolean>;
}
