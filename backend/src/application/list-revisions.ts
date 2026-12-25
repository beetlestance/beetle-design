/* The project's revisions for the Compare with picker: bounded pages, newest first. */
import { fail, type Outcome } from '../domain/upload.js';
import type { ProjectStore } from '../ports/project-store.js';

export const revisionPages = { limit: 50, maxLimit: 200 } as const;

export interface RevisionListItem {
  id: string;
  label: string;
  createdAt: string;
  summary: { cases: number; shots: number };
  design?: { id: string; name: string };
  cleared?: string;
}

export interface RevisionList {
  project: { id: string; name: string };
  revisions: RevisionListItem[];
  total: number;
  /** The cursor for the next page: the last revision's id; null on the last page. */
  next: string | null;
}

export async function listRevisions(
  store: Pick<ProjectStore, 'project' | 'revisionPage'>,
  projectId: string,
  cursor: string | undefined,
  limit: number = revisionPages.limit,
): Promise<Outcome<RevisionList>> {
  const project = await store.project(projectId);
  if (!project) return fail(404, 'project_not_found', 'No such project.');
  // One more than asked says whether another page follows.
  const page = await store.revisionPage(projectId, cursor, limit + 1);
  if (!page) return fail(400, 'invalid_cursor', 'The cursor is not a revision of this project.');
  const revisions = page.revisions.slice(0, limit).map((r) => ({
    id: r.id,
    label: r.label,
    createdAt: r.createdAt,
    summary: { cases: r.summary.cases, shots: r.summary.shots },
    ...(r.design ? { design: r.design } : {}),
    ...(r.cleared ? { cleared: r.cleared } : {}),
  }));
  const next = page.revisions.length > limit ? (revisions.at(-1)?.id ?? null) : null;
  return { ok: true, value: { project, revisions, total: page.total, next } };
}
