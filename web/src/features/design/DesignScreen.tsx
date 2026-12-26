/* A design's route: asks for its versions and the files of the one shown, then draws Matrix,
   Review or Checks. */
import { Link, useParams, useSearchParams } from 'react-router-dom';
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
import { DirectionReview } from '../directions/DirectionReview.js';
import { DirectionsScreen } from '../directions/DirectionsScreen.js';
import { DesignTop } from './DesignTop.js';
import { useDesign, useDesignFiles } from './data.js';
import { useCoverage } from './useCoverage.js';
import { useJustUpdated } from './useJustUpdated.js';
import type { ParsedDesign } from './model.js';
import type { View } from './views.js';
import { designPath } from './view.js';
import type { Workspace } from './workspace.js';
import { useBreakEnds } from './breaking/store.js';
import { SidesProvider, useSides } from '../sides/context.js';
import { OlderVersion } from './OlderVersion.js';
import { SidesUnknown } from '../sides/SidesUnknown.js';
import { Message } from '../../components/Message.js';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

/** The version the link names, else the head, and its files. */
function useShown(project: string, view: View) {
  const [params] = useSearchParams();
  const design = useDesign(project);
  const head = design.data?.head;
  // Directions are held against today's design, whatever version the link names.
  const named = view === 'directions' ? null : params.get('version');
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

function useWorkspace(project: string, view: View) {
  const shown = useShown(project, view);
  const updated = useJustUpdated(shown.head?.id);
  const base = workspaceOf(project, shown, updated);
  // Which combinations load is for the views that say it; the Directions screen draws its own frames.
  const coverage = useCoverage(view === 'directions' ? undefined : base?.design);
  const workspace: Workspace | undefined = base && { ...base, coverage };
  return { workspace, design: shown.design, files: shown.files };
}

/** The version's files that cannot be read, each named. */
export function Problems({ workspace }: { workspace: Workspace }) {
  return (
    <div className="dz-note" role="alert">
      <h1>This version cannot be shown</h1>
      <ul>
        {workspace.problems?.map((p) => (
          <li key={`${p.file}:${p.message}`}>
            <code>{p.file}</code> {p.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

const VIEW = {
  matrix: DesignMatrix,
  review: DesignReview,
  checks: DesignChecksScreen,
  directions: DirectionsScreen,
};

function Loaded({ workspace, view }: { workspace: Workspace; view: View }) {
  const View = VIEW[view];
  if (workspace.design)
    return (
      <>
        <View workspace={{ ...workspace, design: workspace.design }} />
        {view !== 'directions' && (workspace.older ? <OlderVersion workspace={workspace} /> : <SidesUnknown />)}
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
  if (workspace.problems) return <Problems workspace={workspace} />;
  if (!workspace.failed)
    return (
      <p className="dz-note" role="status">
        Opening the design
      </p>
    );
  return (
    <div className="dz-note">
      <h1>This version could not be opened</h1>
      <Link to={designPath(workspace.project)}>Show the current version</Link>
    </div>
  );
}

/** Nothing to draw yet: waiting, or why there never will be. */
function Waiting({ project, code, pending }: { project: string; code: string | undefined; pending: boolean }) {
  const slow = useDelayed(pending);
  const missing = code === 'project_not_found';
  return (
    <Chrome>
      <main className="page">
        {slow && <Message role="status">Opening the design</Message>}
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

function Design({ project, view }: { project: string; view: View }) {
  const { workspace, design, files } = useWorkspace(project, view);
  const { both } = useSides();
  useBreakEnds();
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
          <Loaded workspace={workspace} view={view} />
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
  const direction = params.get('direction');
  // A direction in Review is apart from the design: no sides, versions or decisions.
  if (view === 'review' && direction !== null)
    return <DirectionReview key={`${project}/${direction}`} project={project} id={direction} />;
  return (
    <SidesProvider key={project} project={project} side="design" params={params}>
      <Design project={project} view={view} />
    </SidesProvider>
  );
}
