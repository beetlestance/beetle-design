import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { ApiError } from '../../app/api.js';
import { FirstRun } from './FirstRun.js';
import { Pair } from './Pair.js';
import { ProjectList } from './ProjectList.js';
import { useProjects } from './useProjects.js';

type Projects = ReturnType<typeof useProjects>;

const isUnpaired = (error: unknown) => error instanceof ApiError && error.code === 'pairing_required';

/** What the page holds: loading line, first run, the list, or the pairing card. */
function Content({ projects }: { projects: Projects }) {
  const slow = useDelayed(projects.isPending);
  const list = projects.data?.projects;
  if (projects.isPending)
    return slow ? (
      <p className="quiet" role="status">
        Opening projects
      </p>
    ) : null;
  if (isUnpaired(projects.error)) return <Pair onPaired={() => void projects.refetch()} />;
  if (!list) return null;
  return list.length === 0 ? <FirstRun /> : <ProjectList projects={list} />;
}

/** Home: the projects on this installation, or the first-run card when there are none. */
export function Home() {
  const projects = useProjects();
  return (
    <Chrome>
      <main className="page">
        <Content projects={projects} />
      </main>
      {projects.isError && !isUnpaired(projects.error) && (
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
