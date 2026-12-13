import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { FirstRun } from './FirstRun.js';
import { ProjectList } from './ProjectList.js';
import { useProjects } from './useProjects.js';

/** Home: the projects on this installation, or the first-run card when there are none. */
export function Home() {
  const projects = useProjects();
  const slow = useDelayed(projects.isPending);
  return (
    <Chrome>
      <main className="page">
        {projects.isPending && slow && (
          <p className="quiet" role="status">
            Opening projects
          </p>
        )}
        {projects.data && projects.data.projects.length === 0 && <FirstRun />}
        {projects.data && projects.data.projects.length > 0 && <ProjectList projects={projects.data.projects} />}
      </main>
      {projects.isError && (
        <Banner
          tone="fail"
          action={
            <button
              type="button"
              className="btn"
              onClick={() => void projects.refetch()}
              disabled={projects.isFetching}
            >
              {projects.isFetching ? 'Retrying' : 'Retry'}
            </button>
          }
        >
          Beetle Design is not answering
        </Banner>
      )}
    </Chrome>
  );
}
