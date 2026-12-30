/* The project's name in a top bar's path: a link to its settings. */
import { Link } from 'react-router-dom';
import { tip } from './HoverLabel.js';

export function ProjectName({ project, name }: { project: string; name: string }) {
  return (
    <Link
      to={`/projects/${encodeURIComponent(project)}/settings`}
      className="crumb-project"
      {...tip('Project settings')}
    >
      {name}
    </Link>
  );
}
