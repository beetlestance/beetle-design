import type { FileEntry } from '../domain/bundle.js';
import type { LargestText, ProjectKind, ProjectListing, RevisionInfo } from '../domain/project.js';
import type { RevisionRef } from '../domain/review-anchors.js';
import type { ImageRecord } from '../domain/upload.js';

/** One published revision with what the viewer needs to open it. */
export interface RevisionDetail {
  project: { id: string; name: string };
  /** With the design's named version its upload says it was built from, and when its pictures
      were cleared, if they were. */
  revision: RevisionInfo & { design?: { id: string; name: string }; cleared?: string };
  manifestSha256: string;
  files: Pick<FileEntry, 'path' | 'sha256'>[];
}

export interface ProjectSettings {
  name: string;
  organisation: string;
  kind: ProjectKind;
  largestText: LargestText;
}

/** What moving a project did: `missing` when the project is unknown, `taken` when the new id is
    already a project; nothing changes then. */
export type ProjectMove = 'moved' | 'missing' | 'taken';

/** Reads projects, revisions and images, and moves a project to a new id. Implemented by the SQLite
    and PostgreSQL adapters; every method answers a promise so that a networked database can sit
    behind the same contract. */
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
  /** What a project's settings page shows; undefined when unknown. */
  settings(projectId: string): Promise<ProjectSettings | undefined>;
  /** A revision without its file list, by id or `latest`; undefined when the project has no such revision. */
  revisionInfo(
    projectId: string,
    revisionId: string,
  ): Promise<(RevisionInfo & { manifestSha256: string; cleared?: string }) | undefined>;
  /** The project a revision id belongs to, whichever project that is. */
  revisionOwner(revisionId: string): Promise<string | undefined>;
  /** Up to `limit` revisions newest first (arrival time, then id), after the revision `cursor`
      when given, and how many the project has; undefined when the cursor is not one of its revisions. */
  revisionPage(
    projectId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<{ revisions: RevisionDetail['revision'][]; total: number } | undefined>;
  /** True when a revision of this project names the blob as an image (a shot or a board) that was decoded. */
  projectImage(projectId: string, sha256: string): Promise<boolean>;
  /** The projects with a published revision naming this blob as an image or its thumbnail. */
  blobProjects(sha256: string): Promise<string[]>;
  /** Gives a project a new id in one transaction: its revisions, its review (comments and decisions
      go with it) and the uploads that published its revisions. Refused when `to` exists. */
  move(from: string, to: string): Promise<ProjectMove>;
}
