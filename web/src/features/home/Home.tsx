import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ProjectsResponse } from '@beetle-design/contracts';
import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { signInCode, useAccount } from '../../app/account.js';
import { ReadOnly } from '../../components/ReadOnly.js';
import { Activity } from './Activity.js';
import { AddProject } from './AddProject.js';
import { ImportDialog } from './ImportDialog.js';
import { FirstRun } from './FirstRun.js';
import { SignIn } from '../../components/SignIn.js';
import { ProjectList } from './ProjectList.js';
import { findSample } from './SampleWay.js';
import { useProjects } from './useProjects.js';
import { inProgress, useActivity } from './useActivity.js';
import { useBundleUpload, type BundleUpload } from './upload/useBundleUpload.js';

type Projects = ReturnType<typeof useProjects>;
type Uploads = ReturnType<typeof useActivity>;

const needsSignIn = (error: unknown) => signInCode(error) !== undefined;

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

/** A Viewer's Home: the projects, read only. No Add project, uploads or Remove (decision 022). */
function ViewerContent({ list }: { list: ProjectsResponse }) {
  return (
    <>
      <div className="home-head home-title">
        <h1>Home</h1>
        <ReadOnly />
      </div>
      <ProjectList projects={list.projects} readOnly />
    </>
  );
}

interface ContentProps {
  projects: Projects;
  activity: Uploads;
  upload: BundleUpload;
  readOnly: boolean;
}

/** What the page holds: loading line, the sign-in card, a Viewer's projects, or the owner's Home. */
function Content({ projects, activity, upload, readOnly }: ContentProps) {
  const slow = useDelayed(projects.isPending);
  if (projects.isPending)
    return slow ? (
      <p className="quiet" role="status">
        Opening projects
      </p>
    ) : null;
  if (needsSignIn(projects.error)) return <SignIn ended={signInCode(projects.error) === 'session_ended'} />;
  if (!projects.data) return null;
  if (readOnly) return <ViewerContent list={projects.data} />;
  return <OwnerContent list={projects.data.projects} activity={activity} upload={upload} />;
}

/** After the import dialog: Add project, which it replaced, or the first-run card's drop zone. */
const uploadButton = () =>
  document.querySelector<HTMLElement>('.add-project') ?? document.querySelector<HTMLElement>('.upload-way .drop');

/** The owner's Home: uploads not yet published, then the first-run card or the projects with Add project. */
function OwnerContent({
  list,
  activity,
  upload,
}: {
  list: ProjectsResponse['projects'];
  activity: Uploads;
  upload: BundleUpload;
}) {
  const uploads = activity.data && <Activity activity={activity.data} />;
  const sample = findSample(list);
  const dialog = <ImportDialog model={upload.dialog} returnFocus={uploadButton} />;
  // Until a project of one's own arrives, the first-run card stays, with the sample listed below it.
  if (list.every((project) => project === sample))
    return (
      <>
        {uploads}
        <FirstRun sample={sample} upload={upload} />
        {sample && <ProjectList projects={[sample]} />}
        {dialog}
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
      {dialog}
    </>
  );
}

/** Home: uploads not yet published, the projects on this installation, or the first-run card. */
export function Home() {
  const account = useAccount();
  const readOnly = account.data?.role === 'viewer';
  const projects = useProjects();
  // The owner's uploads, once it is known this is not a Viewer.
  const activity = useActivity(!account.isPending && !readOnly);
  const upload = useBundleUpload();
  useProjectsFollowUploads(activity);
  const failed = [projects, activity].filter((q) => q.isError && !needsSignIn(q.error));
  const fetching = failed.some((q) => q.isFetching);
  return (
    <Chrome account>
      <main className="page">
        <Content projects={projects} activity={activity} upload={upload} readOnly={readOnly} />
      </main>
      {failed.length > 0 && (
        <Banner
          tone="fail"
          action={
            <button
              type="button"
              className="btn ghost"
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
