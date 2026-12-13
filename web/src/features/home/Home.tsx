import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { ApiError } from '../../app/api.js';
import { Activity } from './Activity.js';
import { AddProject } from './AddProject.js';
import { FirstRun } from './FirstRun.js';
import { Pair } from './Pair.js';
import { ProjectList } from './ProjectList.js';
import { findSample } from './SampleWay.js';
import { useProjects } from './useProjects.js';
import { inProgress, useActivity } from './useActivity.js';
import { useBundleUpload, type BundleUpload } from './upload/useBundleUpload.js';

type Projects = ReturnType<typeof useProjects>;
type Uploads = ReturnType<typeof useActivity>;

const isUnpaired = (error: unknown) => error instanceof ApiError && error.code === 'pairing_required';

/** When an upload in progress finishes or a new one starts, the project list may have changed. */
function useProjectsFollowUploads(activity: Uploads) {
  const client = useQueryClient();
  const running = inProgress(activity.data?.uploads)
    .map((u) => u.id)
    .join(',');
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ['projects'] });
  }, [client, running]);
}

/** What the page holds: loading line, first run, the lists, or the pairing card. */
function Content({ projects, activity, upload }: { projects: Projects; activity: Uploads; upload: BundleUpload }) {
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
  const uploads = activity.data && <Activity activity={activity.data} />;
  const sample = findSample(list);
  // Until a project of one's own arrives, the first-run card stays, with the sample listed below it.
  if (list.every((project) => project === sample))
    return (
      <>
        {uploads}
        <FirstRun sample={sample} upload={upload} />
        {sample && <ProjectList projects={[sample]} />}
      </>
    );
  return (
    <>
      <div className="home-head home-title">
        <h1>Home</h1>
        <AddProject sample={sample} upload={upload} />
      </div>
      {uploads}
      <ProjectList projects={list} />
    </>
  );
}

/** Home: uploads not yet published, the projects on this installation, or the first-run card. */
export function Home() {
  const projects = useProjects();
  const activity = useActivity();
  const upload = useBundleUpload();
  useProjectsFollowUploads(activity);
  const failed = [projects, activity].filter((q) => q.isError && !isUnpaired(q.error));
  const fetching = failed.some((q) => q.isFetching);
  return (
    <Chrome>
      <main className="page">
        <Content projects={projects} activity={activity} upload={upload} />
      </main>
      {failed.length > 0 && (
        <Banner
          tone="fail"
          action={
            <button
              type="button"
              className="btn"
              onClick={() => failed.forEach((q) => void q.refetch())}
              disabled={fetching}
            >
              {fetching ? 'Retrying' : 'Retry'}
            </button>
          }
        >
          Beetle Design is not answering
        </Banner>
      )}
    </Chrome>
  );
}
