import '../../app/workbenchStyles.js';
/* A design's route: asks for its versions and the files of the one shown, then draws Matrix,
   Review or Checks. */
import { Link, useNavigate, useParams, useRoutes, useSearchParams, type Location } from 'react-router-dom';
import { NotFound } from '../../app/NotFound.js';
import { Held } from '../../components/Held.js';
import { ViewPressed } from '../sides/pressed.js';
import { signInCode } from '../../app/account.js';
import { ApiError } from '../../app/api.js';
import { Banner } from '../../components/Banner.js';
import { Chrome } from '../../components/Chrome.js';
import { HoverLabel } from '../../components/HoverLabel.js';
import { SignIn } from '../../components/SignIn.js';
import { useDelayed } from '../../components/useDelayed.js';
import { DesignChecksScreen } from './DesignChecksScreen.js';
import { DesignMatrix } from './DesignMatrix.js';
import { NoMatrix } from './NoScreen.js';
import { DesignReview } from './DesignReview.js';
import { DesignTop } from './DesignTop.js';
import { useDesign, useDesignFiles } from './data.js';
import { IdleDock } from '../review/Dock.js';
import { useViewPrefs } from '../review/useViewPrefs.js';
import { useCoverage } from './useCoverage.js';
import { useKeptForDesign } from './useKeptForDesign.js';
import { ChangedContext, ComponentChanges } from './changed/context.js';
import { useChanged } from './changed/useChanged.js';
import { Activity, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useJustUpdated } from './useJustUpdated.js';
import { useOpening } from './useOpening.js';
import type { ParsedDesign } from './model.js';
import type { View } from './views.js';
import { askedVersion, designPath } from './view.js';
import { sizedDesign, type LargestText } from './textSize.js';
import type { ReadyWorkspace, Workspace } from './workspace.js';
import { useBreakEnds, useContents } from './breaking/store.js';
import { SidesProvider, useSides } from '../sides/context.js';
import { OlderVersion } from './OlderVersion.js';
import { askedId, DRAFT, isOlder, type Version } from './versions.js';
import { SidesUnknown } from '../sides/SidesUnknown.js';
import { Message } from '../../components/Message.js';
import { NotLoaded } from '../../components/NotLoaded.js';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

/** The version the link asks for, else the newest named one, and its files. */
function useShown(project: string) {
  const [params] = useSearchParams();
  const design = useDesign(project);
  const head = design.data?.head;
  const asked = askedVersion(params);
  const id = askedId(design.data, asked);
  // A version the link names that is not listed is still asked for by its id.
  const files = useDesignFiles(project, id);
  // Naming a checkpoint keeps its id, so the list says the name; the files kept by id may not.
  const drawn = files.data?.version;
  const listed = design.data?.versions.find((v) => v.id === (drawn?.id ?? id));
  /* Without an id in the link the view moves as versions are saved or named. */
  const follows = asked === null || asked === DRAFT;
  return { design, files, head, asked, id, follows, version: listed ?? drawn ?? head };
}

type Shown = ReturnType<typeof useShown>;

const contentOf = (parsed: ParsedDesign | undefined, largestText: LargestText | undefined) => ({
  design: parsed?.ok ? sizedDesign(parsed.design, largestText) : undefined,
  problems: parsed?.ok === false ? parsed.problems : undefined,
});

/** Nothing until the versions have answered. */
function workspaceOf(project: string, shown: Shown, updated: boolean): Omit<Workspace, 'coverage'> | undefined {
  const { design, files, follows, version } = shown;
  if (!design.data || !version) return undefined;
  return {
    project,
    answer: design.data,
    version,
    older: !follows && isOlder(design.data, version),
    updated: updated && follows,
    ...contentOf(files.data?.parsed, design.data.project.largestText),
    failed: files.isError && !files.data,
  };
}

function useWorkspace(project: string) {
  const shown = useShown(project);
  const updated = useJustUpdated(shown.asked, shown.id);
  const opening = useOpening(shown);
  const base = workspaceOf(project, shown, updated);
  const painted = useKeptForDesign(project, base?.design);
  const coverage = useCoverage(base?.design, painted);
  const workspace: Workspace | undefined = base && { ...base, coverage };
  return { workspace, opening, design: shown.design, files: shown.files };
}

/** Where the Matrix was scrolled to, which is all that is kept of it. */
type Position = RefObject<{ version: string; top: number; left: number }>;

/** The views by their address under `design`, at whichever location they are asked at. */
function Views({
  workspace,
  position,
  location,
}: {
  workspace: ReadyWorkspace;
  position: Position;
  location: Location;
}) {
  return useRoutes(
    [
      {
        index: true,
        element:
          workspace.design.screens.length > 0 ? (
            <DesignMatrix workspace={workspace} position={position} />
          ) : (
            <NoMatrix workspace={workspace} />
          ),
      },
      { path: 'checks', element: <DesignChecksScreen workspace={workspace} /> },
      // Without a screen, as a design that has none is reviewed.
      { path: 'screens/:screen?', element: <DesignReview workspace={workspace} /> },
      { path: '*', element: <NotFound /> },
    ],
    location,
  );
}

const viewAt = (pathname: string): View => {
  const [, under = ''] = /\/design\/?(.*)$/.exec(pathname) ?? [];
  if (under.startsWith('screens')) return 'review';
  return under.startsWith('checks') ? 'checks' : 'matrix';
};

/** Each view, and each kind of thing Review puts on the stage, is drawn under the one before. */
function stageOf({ pathname, search }: Location): string {
  const view = viewAt(pathname);
  if (view !== 'review') return view;
  const params = new URLSearchParams(search);
  const over = ['against', 'component', 'style'].find((name) => params.has(name));
  return over ? `${view}:${over}` : view;
}

/** Their places in the top bar. */
const ORDER = ['review', 'matrix', 'checks'];
const placeOf = (stage: string) => ORDER.indexOf(stage.split(':')[0] as string);
/** The three views stay ready; what Compare and a component put on the stage does not. */
const keepsStage = (stage: string) => ORDER.includes(stage);

interface LoadedProps {
  workspace: Workspace;
  /** The version chosen, on its way. The one before is kept unseen, with all that was set in it. */
  opening: Version | undefined;
  position: Position;
  location: Location;
}

function Loaded({ workspace, opening, position, location }: LoadedProps) {
  const view = viewAt(location.pathname);
  if (!workspace.design) return <Undrawn workspace={workspace} view={view} />;
  return (
    <>
      <Activity mode={opening ? 'hidden' : 'visible'}>
        <Views {...{ position, location }} workspace={{ ...workspace, design: workspace.design }} />
        {workspace.older ? <OlderVersion workspace={workspace} /> : <SidesUnknown />}
      </Activity>
      {opening && <Undrawn workspace={{ ...workspace, version: opening, design: undefined }} view={view} />}
    </>
  );
}

/** The bars, and why there is no design between them. */
function Undrawn({ workspace, view }: { workspace: Workspace; view: View }) {
  const [prefs] = useViewPrefs();
  return (
    <>
      <DesignTop workspace={workspace} view={view} />
      <main id="design-main" className={`rv-main dz-stage is-norail surround-${prefs.surround}`}>
        <div className="stage-note">
          <Nothing workspace={workspace} />
        </div>
      </main>
      {view === 'review' && <IdleDock prefs={prefs} />}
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
      art="noload"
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
function Waiting(props: { project: string; error: Error | null; pending: boolean; failed: ReactNode }) {
  const { project, error, pending, failed } = props;
  const slow = useDelayed(pending);
  const [{ surround }] = useViewPrefs();
  const missing = error !== null && codeOf(error) === 'project_not_found';
  return (
    <Chrome>
      <main className={`dz-stage is-waiting surround-${surround}`} data-pending={pending || undefined}>
        <div className="stage-note">
          {slow && (
            <Message role="status" going="Opening">
              <p>Opening the design</p>
            </Message>
          )}
          {!missing && failed}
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
        </div>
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

function Design({ project }: { project: string }) {
  const position = useRef({ version: '', top: 0, left: 0 });
  const { workspace, opening, design, files } = useWorkspace(project);
  const { both } = useSides();
  useBreakEnds(workspace?.design);
  // Checks asks what every screen shows: worked out ahead, while there is nothing else to do.
  useContents(workspace?.design);
  const error = design.error ?? files.error;
  const signIn = signInCode(error);
  if (signIn)
    return (
      <Chrome docs={false}>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  const busy = design.isFetching || files.isFetching;
  const again = () => void Promise.all([design.refetch(), files.refetch()]);
  const failed = error && <NotLoaded what="design" error={error} busy={busy} onRetry={again} />;
  return (
    <>
      {workspace ? (
        <Compared workspace={workspace}>
          <Held id={stageOf} order={placeOf} keeps={keepsStage} chosen={ViewPressed}>
            {(location) => (
              <div className={both ? 'rv dz has-sides' : 'rv dz'}>
                <Loaded {...{ workspace, opening, position, location }} />
              </div>
            )}
          </Held>
          {workspace.coverage.runner}
        </Compared>
      ) : (
        <Waiting project={project} error={error} pending={design.isPending} failed={failed} />
      )}
      <HoverLabel />
      {workspace && error && <NotRead error={error} onRetry={again} />}
    </>
  );
}

/** What is on view is kept, and reading it again failed. */
function NotRead({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const code = codeOf(error);
  if (code === 'project_not_found') return null;
  return (
    <Banner
      tone="fail"
      action={
        <button type="button" className="btn ghost" onClick={onRetry}>
          Retry
        </button>
      }
    >
      {code === 'unreachable' ? 'Beetle Design is not answering' : error.message}
    </Banner>
  );
}

export function DesignScreen() {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <SidesProvider key={project} project={project} side="design" params={params}>
      <Design project={project} />
    </SidesProvider>
  );
}
