import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ActivityResponse, ProjectsResponse, SessionResponse } from '@beetle-design/contracts';
import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { OrgSwitcher } from '../../components/OrgSwitcher.js';
import { useDelayed } from '../../components/useDelayed.js';
import { addsProjects, roleOn, signInCode, useAccount, type Organisation } from '../../app/account.js';
import { useOpenOrganisation } from '../../app/organisations.js';
import { ApiError } from '../../app/api.js';
import { ReadOnly } from '../../components/ReadOnly.js';
import { Activity } from './Activity.js';
import { AddProjectButton, AddProjectDialog } from './AddProject.js';
import { ImportDialog } from './ImportDialog.js';
import { SignIn } from '../../components/SignIn.js';
import { ProjectGrid } from './ProjectGrid.js';
import { useProjects } from './useProjects.js';
import { inProgress, useActivity } from './useActivity.js';
import { useBundleUpload, type BundleUpload } from './upload/useBundleUpload.js';
import { Message } from '../../components/Message.js';

type Projects = ReturnType<typeof useProjects>;
type Uploads = ReturnType<typeof useActivity>;
type List = ProjectsResponse['projects'];

const needsSignIn = (error: unknown) => signInCode(error) !== undefined;

/** Silence is told as such; an answer that arrived and is wrong says what is wrong with it. */
const saidOf = (error: unknown) =>
  error instanceof ApiError && error.code !== 'unreachable' ? error.message : 'Beetle Design is not answering';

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

/** Only a Viewer of everything shown is told it is read only. */
function viewsOnly(session: SessionResponse, open: Organisation | undefined, list: List): boolean {
  if (list.length === 0) return open?.role === 'viewer';
  return list.every((project) => roleOn(session, project.id) === 'viewer');
}

/** The uploads for the open organisation, and those whose organisation is not told. */
function uploadsIn(activity: ActivityResponse, organisation: string | undefined): ActivityResponse {
  const uploads = activity.uploads.filter((u) => u.organisation === null || u.organisation === organisation);
  return uploads.length === activity.uploads.length ? activity : { ...activity, uploads, total: uploads.length };
}

/** After the import dialog: Add project, which it replaced. */
const addButton = () => document.querySelector<HTMLElement>('.add-project');

interface ContentProps {
  projects: Projects;
  activity: Uploads;
  upload: BundleUpload;
  session: SessionResponse | undefined;
  open: Organisation | undefined;
}

/** The open organisation's projects. Its Admins also get Add project and the uploads not yet
    published (decision 022). */
function Listing({ list, activity, upload, session, open }: ContentProps & { list: List; session: SessionResponse }) {
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setAdding(false), []);
  const admin = open?.role === 'admin';
  return (
    <>
      <ProjectGrid
        key={open?.id}
        projects={list}
        title={viewsOnly(session, open, list) && <ReadOnly />}
        add={admin ? <AddProjectButton onClick={() => setAdding(true)} /> : undefined}
        empty={open ? `No projects in ${open.name} yet` : 'No projects yet'}
      >
        {activity.data && <Activity activity={uploadsIn(activity.data, open?.id)} />}
      </ProjectGrid>
      {admin && <AddProjectDialog upload={upload} open={adding} onClose={close} organisation={open} />}
      {admin && <ImportDialog model={upload.dialog} returnFocus={addButton} />}
    </>
  );
}

/** What the page holds: loading line, the sign-in card, or the projects. */
function Content(props: ContentProps) {
  const { projects, session, open } = props;
  const slow = useDelayed(projects.isPending);
  if (projects.isPending) return slow ? <Message role="status">Opening projects</Message> : null;
  if (needsSignIn(projects.error)) return <SignIn ended={signInCode(projects.error) === 'session_ended'} />;
  if (!projects.data || !session) return null;
  const list = projects.data.projects.filter((project) => !open || project.organisation === open.id);
  return <Listing {...props} list={list} session={session} />;
}

/** Home: the open organisation's projects, and uploads not yet published. */
export function Home() {
  const account = useAccount();
  const session = account.data;
  const open = useOpenOrganisation();
  const projects = useProjects();
  // Uploads not yet published, once it is known this person may add projects somewhere.
  const activity = useActivity(addsProjects(session));
  const upload = useBundleUpload(open?.id);
  useProjectsFollowUploads(activity);
  const failed = [account, projects, activity].filter((q) => q.isError && !needsSignIn(q.error));
  const fetching = failed.some((q) => q.isFetching);
  const signedOut = needsSignIn(projects.error);
  return (
    <Chrome account scope={!signedOut && open && <OrgSwitcher />}>
      <main className="page home">
        <Content projects={projects} activity={activity} upload={upload} session={session} open={open} />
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
          {saidOf(failed[0]?.error)}
        </Banner>
      )}
    </Chrome>
  );
}
