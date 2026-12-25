import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ProjectsResponse, SessionResponse } from '@beetle-design/contracts';
import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { runsInstallation, signInCode, useAccount } from '../../app/account.js';
import { ReadOnly } from '../../components/ReadOnly.js';
import { Activity } from './Activity.js';
import { AddProjectButton, AddProjectDialog } from './AddProject.js';
import { ImportDialog } from './ImportDialog.js';
import { SignIn } from '../../components/SignIn.js';
import { ProjectGrid } from './ProjectGrid.js';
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

/** Home for anyone but the Owner and Admins: the projects they have a role on, and examples. No Add
    project or uploads; Remove only on a project they are Admin of (decision 022). */
function MemberContent({ list, viewer }: { list: ProjectsResponse; viewer: boolean }) {
  return (
    <ProjectGrid
      projects={list.projects}
      title={viewer && <ReadOnly />}
      empty="No projects yet. A project appears here once you have a role on it."
    />
  );
}

interface ContentProps {
  projects: Projects;
  activity: Uploads;
  upload: BundleUpload;
  session: SessionResponse | undefined;
}

/** What the page holds: loading line, the sign-in card, a member's projects, or an Admin's Home. */
function Content({ projects, activity, upload, session }: ContentProps) {
  const slow = useDelayed(projects.isPending);
  if (projects.isPending)
    return slow ? (
      <p className="quiet" role="status">
        Opening projects
      </p>
    ) : null;
  if (needsSignIn(projects.error)) return <SignIn ended={signInCode(projects.error) === 'session_ended'} />;
  if (!projects.data || !session) return null;
  if (!runsInstallation(session)) return <MemberContent list={projects.data} viewer={session.role === 'viewer'} />;
  return <OwnerContent list={projects.data.projects} activity={activity} upload={upload} />;
}

/** After the import dialog: Add project, which it replaced. */
const addButton = () => document.querySelector<HTMLElement>('.add-project');

/** The Owner's and Admins' Home: the projects with Add project, and the uploads not yet published. */
function OwnerContent({
  list,
  activity,
  upload,
}: {
  list: ProjectsResponse['projects'];
  activity: Uploads;
  upload: BundleUpload;
}) {
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setAdding(false), []);
  return (
    <>
      <ProjectGrid projects={list} add={<AddProjectButton onClick={() => setAdding(true)} />} empty="No projects yet.">
        {activity.data && <Activity activity={activity.data} />}
      </ProjectGrid>
      <AddProjectDialog upload={upload} open={adding} onClose={close} />
      <ImportDialog model={upload.dialog} returnFocus={addButton} />
    </>
  );
}

/** Home: the projects on this installation, and uploads not yet published. */
export function Home() {
  const account = useAccount();
  const session = account.data;
  const projects = useProjects();
  // Uploads not yet published, once it is known this is the Owner or an Admin.
  const activity = useActivity(runsInstallation(session));
  const upload = useBundleUpload();
  useProjectsFollowUploads(activity);
  const failed = [projects, activity].filter((q) => q.isError && !needsSignIn(q.error));
  const fetching = failed.some((q) => q.isFetching);
  return (
    <Chrome account>
      <main className="page home">
        <Content projects={projects} activity={activity} upload={upload} session={session} />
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
