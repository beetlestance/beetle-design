import { useCallback, useState, type ReactNode } from 'react';
import type { ProjectsResponse, SessionResponse } from '@beetle-design/contracts';
import { Chrome } from '../../components/Chrome.js';
import { Banner } from '../../components/Banner.js';
import { OrgSwitcher } from '../../components/OrgSwitcher.js';
import { useDelayed } from '../../components/useDelayed.js';
import { signInCode, useAccount, type Organisation } from '../../app/account.js';
import { useOpenOrganisation } from '../../app/organisations.js';
import { ApiError } from '../../app/api.js';
import { AddProjectButton, AddProjectDialog } from './AddProject.js';
import { ImportDialog } from './ImportDialog.js';
import { SignIn } from '../../components/SignIn.js';
import { ProjectGrid } from './ProjectGrid.js';
import { useProjects } from './useProjects.js';
import { useUploads } from './upload/Uploads.js';
import type { BundleUpload } from './upload/useBundleUpload.js';
import { Message } from '../../components/Message.js';

type Projects = ReturnType<typeof useProjects>;
type List = ProjectsResponse['projects'];

const needsSignIn = (error: unknown) => signInCode(error) !== undefined;

/** Silence is told as such; an answer that arrived and is wrong says what is wrong with it. */
const saidOf = (error: unknown) =>
  error instanceof ApiError && error.code !== 'unreachable' ? error.message : 'Beetle Design is not answering';

/** After the import dialog: Add project, which it replaced. */
const addButton = () => document.querySelector<HTMLElement>('.add-project');

interface ContentProps {
  projects: Projects;
  upload: BundleUpload;
  session: SessionResponse | undefined;
  open: Organisation | undefined;
  /** What could not be read, while there is nothing to show instead. */
  failed: ReactNode;
}

/** The open organisation's projects, or a message in their place. Its Admins also get Add project
    (decision 022), from when the account is read. */
function Listing({ list = [], instead, upload, open }: ContentProps & { list?: List; instead?: ReactNode }) {
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setAdding(false), []);
  const admin = open?.role === 'admin';
  return (
    <>
      <ProjectGrid
        key={open?.id}
        projects={list}
        add={admin ? <AddProjectButton onClick={() => setAdding(true)} /> : undefined}
        empty="No projects yet"
        instead={instead}
      />
      {admin && <AddProjectDialog upload={upload} open={adding} onClose={close} organisation={open} />}
      {admin && <ImportDialog model={upload.dialog} returnFocus={addButton} />}
    </>
  );
}

/** What the page holds: the sign-in card, the projects, or why there are none to show yet. */
function Content(props: ContentProps) {
  const { projects, session, open, failed } = props;
  const slow = useDelayed(projects.isPending);
  if (needsSignIn(projects.error)) return <SignIn ended={signInCode(projects.error) === 'session_ended'} />;
  if (projects.data && session) {
    const list = projects.data.projects.filter((project) => !open || project.organisation === open.id);
    return <Listing {...props} list={list} />;
  }
  if (failed) return <Listing {...props} instead={failed} />;
  if (!projects.isPending || !slow) return null;
  return (
    <Listing
      {...props}
      instead={
        <Message role="status" going="Opening projects">
          <p>Opening projects</p>
        </Message>
      }
    />
  );
}

interface Failure {
  error: unknown;
  retrying: boolean;
  retry: () => void;
}

/** Nothing to show and no answer, in the middle of the page. */
function NotAnswering({ error, retrying, retry }: Failure) {
  const silent = !(error instanceof ApiError) || error.code === 'unreachable';
  return (
    <Message
      art="quiet"
      role="alert"
      title={saidOf(error)}
      actions={
        <button type="button" className="btn" onClick={retry} disabled={retrying}>
          {retrying ? 'Retrying' : 'Retry'}
        </button>
      }
    >
      {silent && <p>Your projects are safe. Try again in a moment.</p>}
    </Message>
  );
}

/** The same over projects already read: a line at the foot, which leaves them in place. */
function StillShown({ error, retrying, retry }: Failure) {
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={retry} disabled={retrying}>
          {retrying ? 'Retrying' : 'Retry'}
        </button>
      }
    >
      {saidOf(error)}
    </Banner>
  );
}

/** What could not be read and how to ask again, if anything. */
function failureOf(queries: readonly (Projects | ReturnType<typeof useAccount>)[]): Failure | undefined {
  const failed = queries.filter((q) => q.isError && !needsSignIn(q.error));
  if (failed.length === 0) return undefined;
  return {
    error: failed[0]?.error,
    retrying: failed.some((q) => q.isFetching),
    retry: () => failed.forEach((q) => void q.refetch()),
  };
}

/** Home: the open organisation's projects. */
export function Home() {
  const account = useAccount();
  const session = account.data;
  const open = useOpenOrganisation();
  const projects = useProjects();
  const upload = useUploads();
  const failure = failureOf([account, projects]);
  const listed = projects.data !== undefined && session !== undefined;
  const signedOut = needsSignIn(projects.error);
  return (
    <Chrome account={!signedOut} docs={!signedOut} scope={!signedOut && open && <OrgSwitcher />}>
      <main className="page home" data-pending={projects.isPending || undefined}>
        <Content
          projects={projects}
          upload={upload}
          session={session}
          open={open}
          failed={!listed && failure && <NotAnswering {...failure} />}
        />
      </main>
      {listed && failure && <StillShown {...failure} />}
    </Chrome>
  );
}
