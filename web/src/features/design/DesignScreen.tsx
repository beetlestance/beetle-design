import '../../app/workbenchStyles.js';
/* A design's route: asks for its versions and the files of the one shown, then draws Matrix,
   Review or Checks. */
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { signInCode } from '../../app/account.js';
import { ApiError } from '../../app/api.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { HoverLabel } from '../../components/HoverLabel.js';
import { SignIn } from '../../components/SignIn.js';
import { useDelayed } from '../../components/useDelayed.js';
import { DesignChecksScreen } from './DesignChecksScreen.js';
import { DesignMatrix } from './DesignMatrix.js';
import { DesignReview } from './DesignReview.js';
import { DesignTop } from './DesignTop.js';
import { useDesign, useDesignFiles } from './data.js';
import { useCoverage } from './useCoverage.js';
import { useKeptForDesign } from './useKeptForDesign.js';
import { ChangedContext, ComponentChanges } from './changed/context.js';
import { useChanged } from './changed/useChanged.js';
import { Activity, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useJustUpdated } from './useJustUpdated.js';
import type { ParsedDesign } from './model.js';
import type { View } from './views.js';
import { designPath, showsVariants } from './view.js';
import { workers } from './workers.js';
import type { ReadyWorkspace, Workspace } from './workspace.js';
import { useBreakEnds } from './breaking/store.js';
import { SidesProvider, useSides } from '../sides/context.js';
import { OlderVersion } from './OlderVersion.js';
import { SidesUnknown } from '../sides/SidesUnknown.js';
import { Message } from '../../components/Message.js';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

/** The version the link names, else the head, and its files. */
function useShown(project: string) {
  const [params] = useSearchParams();
  const design = useDesign(project);
  const head = design.data?.head;
  // Variants are held against today's design, whatever version the link names.
  const named = showsVariants(params) ? null : params.get('version');
  // A version the link names that is not listed is still asked for by its id.
  const files = useDesignFiles(project, named ?? head?.id);
  // Naming a checkpoint keeps its id, so the list says the name; the files kept by id may not.
  const drawn = files.data?.version;
  const listed = design.data?.versions.find((v) => v.id === (drawn?.id ?? named));
  return { design, files, head, named, version: listed ?? drawn ?? head };
}

type Shown = ReturnType<typeof useShown>;

const contentOf = (parsed: ParsedDesign | undefined) => ({
  design: parsed?.ok ? parsed.design : undefined,
  problems: parsed?.ok === false ? parsed.problems : undefined,
});

/** Nothing until the versions have answered. */
function workspaceOf(project: string, shown: Shown, updated: boolean): Omit<Workspace, 'coverage'> | undefined {
  const { design, files, head, named, version } = shown;
  if (!design.data || !version || !head) return undefined;
  return {
    project,
    answer: design.data,
    version,
    older: named !== null && named !== head.id,
    updated: updated && named === null,
    ...contentOf(files.data?.parsed),
    failed: files.isError && !files.data,
  };
}

function useWorkspace(project: string) {
  const shown = useShown(project);
  const updated = useJustUpdated(shown.head?.id);
  const base = workspaceOf(project, shown, updated);
  const painted = useKeptForDesign(project, base?.design);
  const coverage = useCoverage(base?.design, painted);
  const workspace: Workspace | undefined = base && { ...base, coverage };
  return { workspace, design: shown.design, files: shown.files };
}

/** A brief visit to Review can return to the same painted Matrix. Disconnect all
    effects while it is hidden and release it on expiry, a tab switch or a new version. */
function Views({ workspace, view }: { workspace: ReadyWorkspace; view: View }) {
  const matrix = view === 'matrix';
  const version = workspace.design.versionId;
  const [held, setHeld] = useState(() => (matrix && workers() > 1 ? version : undefined));
  const keep = held === version;
  useEffect(() => {
    if (matrix) {
      setHeld(workers() > 1 ? version : undefined);
      return;
    }
    if (!keep) return;
    const release = () => setHeld(undefined);
    const timer = setTimeout(release, 2500);
    document.addEventListener('visibilitychange', release);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', release);
    };
  }, [matrix, keep, version]);
  return (
    <>
      {view === 'review' && <DesignReview workspace={workspace} />}
      {view === 'checks' && <DesignChecksScreen workspace={workspace} />}
      {(matrix || keep) && (
        <Activity mode={matrix ? 'visible' : 'hidden'}>
          <DesignMatrix workspace={workspace} active={matrix} />
        </Activity>
      )}
    </>
  );
}

function Loaded({ workspace, view }: { workspace: Workspace; view: View }) {
  if (workspace.design)
    return (
      <>
        <Views view={view} workspace={{ ...workspace, design: workspace.design }} />
        {workspace.older ? <OlderVersion workspace={workspace} /> : <SidesUnknown />}
      </>
    );
  return (
    <>
      <DesignTop workspace={workspace} view={view} />
      <main id="design-main" className="rv-main dz-page">
        <Nothing workspace={workspace} />
      </main>
    </>
  );
}

/** Why the view has nothing to draw: still on its way, not to be had, or files that are not valid. */
function Nothing({ workspace }: { workspace: Workspace }) {
  const navigate = useNavigate();
  const { problems, failed } = workspace;
  if (!problems && !failed)
    return (
      <Message role="status" going="Opening">
        <p>Opening the design</p>
      </Message>
    );
  return (
    <Message
      role="alert"
      level={1}
      title={problems ? 'This version cannot be shown' : 'This version could not be opened'}
      actions={
        <button type="button" className="btn" onClick={() => void navigate(designPath(workspace.project))}>
          Show the current version
        </button>
      }
    >
      {problems && (
        <ul className="dz-problems">
          {problems.map((p) => (
            <li key={`${p.file}:${p.message}`}>
              <code>{p.file}</code> {p.message}
            </li>
          ))}
        </ul>
      )}
    </Message>
  );
}

/** Nothing to draw yet: waiting, or why there never will be. */
function Waiting({ project, code, pending }: { project: string; code: string | undefined; pending: boolean }) {
  const slow = useDelayed(pending);
  const missing = code === 'project_not_found';
  return (
    <Chrome>
      <main className="page">
        {slow && (
          <Message role="status" going="Opening">
            <p>Opening the design</p>
          </Message>
        )}
        {missing && (
          <Message
            art="notfound"
            level={1}
            title="No design here"
            actions={
              <Link className="btn" to="/">
                Back to Home
              </Link>
            }
          >
            <p>
              There is no design <code>{project}</code> on this installation.
            </p>
          </Message>
        )}
      </main>
    </Chrome>
  );
}

/** What differs on the version shown is found out once, for every view of it. */
function Compared({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const changed = useChanged(workspace);
  const label = changed.since?.label;
  const components = changed.since?.components;
  const value = useMemo(() => (label ? { label, components } : undefined), [label, components]);
  return (
    <ChangedContext value={changed}>
      <ComponentChanges value={value}>{children}</ComponentChanges>
    </ChangedContext>
  );
}

function Design({ project, view }: { project: string; view: View }) {
  const { workspace, design, files } = useWorkspace(project);
  const { both } = useSides();
  useBreakEnds(workspace?.design);
  const error = design.error ?? files.error;
  const signIn = signInCode(error);
  if (signIn)
    return (
      <Chrome>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  const code = error ? codeOf(error) : undefined;
  return (
    <>
      {workspace ? (
        <div className={both ? 'rv dz has-sides' : 'rv dz'}>
          <Compared workspace={workspace}>
            <Loaded workspace={workspace} view={view} />
          </Compared>
          {workspace.coverage.runner}
        </div>
      ) : (
        <Waiting project={project} code={code} pending={design.isPending} />
      )}
      <HoverLabel />
      {code !== undefined && code !== 'project_not_found' && (
        <Banner
          tone="fail"
          action={
            <button
              type="button"
              className="btn ghost"
              onClick={() => void Promise.all([design.refetch(), files.refetch()])}
            >
              Retry
            </button>
          }
        >
          {code === 'unreachable' ? 'Beetle Design is not answering' : (error as Error).message}
        </Banner>
      )}
    </>
  );
}

export function DesignScreen({ view }: { view: View }) {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <SidesProvider key={project} project={project} side="design" params={params}>
      <Design project={project} view={view} />
    </SidesProvider>
  );
}
