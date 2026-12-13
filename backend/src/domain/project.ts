import type { RevisionSummary } from './bundle.js';

/** One published bundle: its label (the bundle's own revision), when it arrived and its counts. */
export interface RevisionInfo {
  id: string;
  label: string;
  createdAt: string;
  summary: RevisionSummary;
}

/** A project is one product under review; each pushed bundle becomes one of its revisions. */
export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  latest: RevisionInfo | null;
}
