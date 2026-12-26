import type { RevisionSummary } from './bundle.js';
import type { ReviewProgress } from './review-progress.js';

/** One published bundle: its label (the bundle's own revision), when it arrived and its counts. */
export interface RevisionInfo {
  id: string;
  label: string;
  createdAt: string;
  summary: RevisionSummary;
}

/** Screenshots: pushed bundles become revisions. Design: HTML and CSS files with internal versions (D2). */
export type ProjectKind = 'screenshots' | 'design';

/** A project is one product under review; each pushed bundle becomes one of its revisions. */
export interface ProjectListing {
  id: string;
  name: string;
  kind: ProjectKind;
  createdAt: string;
  organisation: string;
  /** The newest revision and the manifest it was published with. */
  latest: (RevisionInfo & { manifestSha256: string }) | null;
}

/** A project as Home lists it: its newest revision with the review read against that revision. */
export interface ProjectSummary {
  head?: { version: string; label: string; createdAt: string };
  thumbnail?: string;
  id: string;
  name: string;
  organisation: string;
  kind: ProjectKind;
  createdAt: string;
  /** `number` counts the project's revisions, so the newest one reads as "v3". */
  latest: (RevisionInfo & { number: number; review: ReviewProgress }) | null;
  /** A design's review, read against the screens of its newest version; null for screenshots. */
  design: (ReviewProgress & { screens: number }) | null;
}

/** The installation's own projects (the shipped sample, `_sample`) have ids that start with `_`:
    outside the pattern a push or an import may name, and outside what `projectIdFrom` yields. */
export const isOwnProjectId = (id: string): boolean => /^_[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(id);
