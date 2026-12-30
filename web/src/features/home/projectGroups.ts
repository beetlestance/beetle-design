import type { ProjectsResponse, SessionResponse } from '@beetle-design/contracts';
import type { Organisation } from '../../app/account.js';

export type Project = ProjectsResponse['projects'][number];

/** The id startup installs the sample project under (backend/src/application/install-sample.ts). */
export const sampleProjectId = '_sample';

/** Releases before the Examples section installed the sample as project `sample`; a link copied then
    names it, and the not-found page points from it to the example. */
export const formerSampleId = 'sample';

/** Ids that start with `_` are the installation's own (examples): no push or import can name them. */
export const isExample = (project: Pick<Project, 'id'>) => project.id.startsWith('_');

/** Where a project may go: moving takes an Admin of the organisation it is in and of another. */
export function targetsOf(session: SessionResponse | undefined, project: Project): Organisation[] {
  const admin = session?.organisations.filter((o) => o.role === 'admin') ?? [];
  if (!admin.some((o) => o.id === project.organisation)) return [];
  return admin.filter((o) => o.id !== project.organisation);
}
