import type { ProjectsResponse } from '@beetle-design/contracts';

export type Project = ProjectsResponse['projects'][number];

/** The id startup installs the sample project under (backend/src/application/install-sample.ts). */
export const sampleProjectId = '_sample';

/** Releases before the Examples section installed the sample as project `sample`; a link copied then
    names it, and the not-found page points from it to the example. */
export const formerSampleId = 'sample';

/** Ids that start with `_` are the installation's own (examples): no push or import can name them. */
export const isExample = (project: Pick<Project, 'id'>) => project.id.startsWith('_');

/** The installation's projects split as Home shows them: the owner's, then Examples. */
export function splitProjects(projects: readonly Project[]): { own: Project[]; examples: Project[] } {
  return { own: projects.filter((p) => !isExample(p)), examples: projects.filter(isExample) };
}
