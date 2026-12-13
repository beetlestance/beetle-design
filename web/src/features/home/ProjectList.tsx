import type { ProjectsResponse } from '@beetle-design/contracts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RemoveProject, type Removing } from './RemoveProject.js';
import { Thumbs } from './Thumbs.js';

type Project = ProjectsResponse['projects'][number];

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function Counts({ project }: { project: Project }) {
  const latest = project.latest;
  if (!latest) return <span className="quiet">No revision yet</span>;
  const s = latest.summary;
  return (
    <span className="hp-nums">
      <span>
        <b>{s.cases.toLocaleString()}</b> {s.cases === 1 ? 'case' : 'cases'}
      </span>
      <span>
        <b>{s.shots.toLocaleString()}</b> {s.shots === 1 ? 'shot' : 'shots'}
      </span>
      {s.missingShots > 0 && <span className="is-warn">{count(s.missingShots, 'expected shot')} missing</span>}
      {/* Not scanned is not clean: the count of unscanned shots is always shown. */}
      <span>
        {s.scannedShots.toLocaleString()} scanned, {(s.shots - s.scannedShots).toLocaleString()} not scanned
      </span>
      <span>{count(s.findings, 'finding')}</span>
    </span>
  );
}

/** Projects, most recent activity first, each with a strip of thumbnails from its latest revision
    and Remove, which asks first. Review progress joins with the viewer. */
export function ProjectList({ projects }: { projects: ProjectsResponse['projects'] }) {
  const [removing, setRemoving] = useState<Removing>();
  return (
    <section className="home-section" aria-labelledby="projects-title">
      <div className="home-head">
        <h2 id="projects-title" tabIndex={-1}>
          Projects
        </h2>
        <span className="quiet">{projects.length}</span>
      </div>
      <ul className="hp-list">
        {projects.map((project) => (
          <li key={project.id} className="hp-row">
            <Thumbs project={project.id} revision={project.latest?.id} />
            <div className="hp-body">
              <Link className="hp-name" to={`/projects/${encodeURIComponent(project.id)}/review`}>
                {project.name}
              </Link>
              <div className="quiet">
                {project.latest ? `${project.latest.label}, arrived ` : 'Created '}
                <time dateTime={project.latest?.createdAt ?? project.createdAt}>
                  {when.format(new Date(project.latest?.createdAt ?? project.createdAt))}
                </time>
              </div>
            </div>
            <Counts project={project} />
            <button
              type="button"
              className="btn ghost hp-remove"
              aria-label={`Remove ${project.name}`}
              onClick={(event) => setRemoving({ project, opener: event.currentTarget })}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {removing && <RemoveProject removing={removing} onClose={() => setRemoving(undefined)} />}
    </section>
  );
}
