import { Link, useLocation } from 'react-router-dom';
import { useProjects } from '../home/useProjects.js';
import { sampleProjectId } from '../home/projectGroups.js';

/** On a link to project `sample` copied before the sample moved under Examples: when that project is
    unknown and the example is installed, a link to the same place in the example. The API keeps no
    alias, since `sample` may become a project of the owner's. */
export function MovedSample() {
  const { search } = useLocation();
  const projects = useProjects();
  if (!projects.data?.projects.some((p) => p.id === sampleProjectId)) return null;
  return (
    <p>
      The sample is under Examples now:{' '}
      <Link to={`/projects/${sampleProjectId}/review${search}`}>open it in Examples</Link>.
    </p>
  );
}
