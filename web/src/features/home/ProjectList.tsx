import type { ProjectsResponse } from '@beetle-design/contracts';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Projects, most recent first. Review progress and thumbnails join when bundles do. */
export function ProjectList({ projects }: { projects: ProjectsResponse['projects'] }) {
  return (
    <section aria-labelledby="projects-title">
      <div className="home-head">
        <h1 id="projects-title">Projects</h1>
        <span className="quiet">{projects.length}</span>
      </div>
      <ul className="hp-list">
        {projects.map((project) => (
          <li key={project.id} className="hp-row">
            <span className="hp-name">{project.name}</span>
            <time className="quiet" dateTime={project.createdAt}>
              {when.format(new Date(project.createdAt))}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}
