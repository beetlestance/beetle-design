import { Link } from 'react-router-dom';
import type { ProjectsResponse } from '@beetle-design/contracts';

export type Project = ProjectsResponse['projects'][number];

/** The id `setup` installs the sample project under (backend/src/application/install-sample.ts). */
export const sampleProjectId = 'sample';

export const findSample = (projects: readonly Project[]) => projects.find((p) => p.id === sampleProjectId);

/** "Open the sample", shown only while the installation has the sample project. */
export function SampleWay({ sample }: { sample: Project | undefined }) {
  if (!sample) return null;
  return (
    <div className="way">
      <h2>Open the sample</h2>
      <p>
        A small made-up app on two skins and two viewports, with boards, a finding, a known issue and missing shots, to
        learn the viewer on.
      </p>
      <Link className="btn" to={`/projects/${sampleProjectId}/review`}>
        Open the sample
      </Link>
    </div>
  );
}
