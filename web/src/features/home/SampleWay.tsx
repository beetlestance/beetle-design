import { Link } from 'react-router-dom';
import type { ProjectsResponse } from '@beetle-design/contracts';

export type Project = ProjectsResponse['projects'][number];

/** The id `setup` installs the sample project under (backend/src/application/install-sample.ts). */
export const sampleProjectId = 'sample';

export const findSample = (projects: readonly Project[]) => projects.find((p) => p.id === sampleProjectId);

/** "Try the sample", shown only while the installation has the sample project. */
export function SampleWay({ sample, heading: H = 'h2' }: { sample: Project | undefined; heading?: 'h2' | 'h3' }) {
  if (!sample) return null;
  return (
    <div className="way">
      <H>Try the sample</H>
      <p>A small bundle shipped with Beetle Design, to learn the viewer before importing your own.</p>
      <Link className="btn ghost" to={`/projects/${sampleProjectId}/review`}>
        Open the sample
      </Link>
    </div>
  );
}
