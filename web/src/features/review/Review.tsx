import '../../app/workbenchStyles.js';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useRoutes, useSearchParams, type Location } from 'react-router-dom';
import type { ProjectsResponse } from '@beetle-design/contracts';
import { SignIn } from '../../components/SignIn.js';
import { Chrome } from '../../components/Chrome.js';
import { signInCode } from '../../app/account.js';
import { Banner } from '../../components/Banner.js';
import { HoverLabel } from '../../components/HoverLabel.js';
import { useDelayed } from '../../components/useDelayed.js';
import { ApiError } from '../../app/api.js';
import { PathBar } from './PathBar.js';
import { ReviewScreen } from './ReviewScreen.js';
import { SCREENS as PLACES, screenOf, ScreenTabs, useScreen } from './ScreenTabs.js';
import { Held } from '../../components/Held.js';
import { ViewPressed } from '../sides/pressed.js';
import { ChecksScreen } from './lists/ChecksScreen.js';
import { MatrixScreen } from './matrix/MatrixScreen.js';
import { IdleDock } from './Dock.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { StageNote } from './Stage.js';
import type { ReviewModel } from './model.js';
import { useRevision } from './useRevision.js';
import { useViewPrefs } from './useViewPrefs.js';
import { MovedSample } from './MovedSample.js';
import { formerSampleId } from '../home/projectGroups.js';
import { SidesProvider, useSides } from '../sides/context.js';
import { WITH_PARAM } from '../sides/links.js';
import { SidesUnknown } from '../sides/SidesUnknown.js';
import { Message } from '../../components/Message.js';
import { NotLoaded } from '../../components/NotLoaded.js';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

/** What Home already knows of the project, without asking: its name, and the latest revision's
    number of cases when that is the one opening. */
function useKnown(project: string, latest: boolean): { name: string; cases?: number | undefined } {
  const listed = useQueryClient()
    .getQueryData<ProjectsResponse>(['projects'])
    ?.projects.find((p) => p.id === project);
  return { name: listed?.name ?? project, cases: latest ? listed?.latest?.summary.cases : undefined };
}

/** The chrome renders at once, on Review with the loop and the dock dimmed; the stage says what is
    happening until the revision arrives. */
function Waiting(props: { project: string; latest: boolean; review: boolean; query: ReturnType<typeof useRevision> }) {
  const { project, query, review } = props;
  const slow = useDelayed(query.isPending);
  const known = useKnown(project, props.latest);
  const [prefs] = useViewPrefs();
  return (
    <div className="rv">
      <header className="rv-top">
        <PathBar project={project} name={known.name} />
        <ScreenTabs talk={review && <TalkButtons why="the revision is on its way" />} />
      </header>
      <main id="review-main" className="rv-main" aria-label="Screenshot" data-pending={query.isPending || undefined}>
        <h1 className="sr-only">{known.name}</h1>
        <StageNote surround={review ? prefs.surround : 'dark'}>
          {slow && (
            <Message role="status" going="Opening">
              <p>{known.cases === undefined ? 'Opening the revision' : `Opening ${known.cases} cases`}</p>
            </Message>
          )}
          <Unopened project={project} query={query} />
        </StageNote>
        {review && <IdleDock prefs={prefs} />}
      </main>
    </div>
  );
}

/** Why there is no revision to open. */
function Unopened({ project, query }: { project: string; query: ReturnType<typeof useRevision> }) {
  if (!query.isError) return null;
  if (SAID_ON_STAGE.has(codeOf(query.error))) return <NotFound project={project} />;
  return <NotLoaded what="review" error={query.error} busy={query.isFetching} onRetry={() => void query.refetch()} />;
}

function NotFound({ project }: { project: string }) {
  return (
    <Message
      art="notfound"
      title="Nothing to review"
      actions={
        <Link className="btn" to="/">
          Back to Home
        </Link>
      }
    >
      <p>
        There is no project <code>{project}</code> with that revision. Push a bundle to it, or check the link.
      </p>
      {project === formerSampleId && <MovedSample />}
    </Message>
  );
}

/** Answers that there is no such review, not that it failed to load. */
const SAID_ON_STAGE = new Set(['revision_not_found']);

const SCREENS = { review: ReviewScreen, matrix: MatrixScreen, checks: ChecksScreen };

/** Review, Matrix or Checks, by the link's `view`. */
export function Review() {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <SidesProvider project={project} side="implementation" params={params}>
      <Loaded project={project} params={params} />
    </SidesProvider>
  );
}

/** The link's screen. Compare with design, a mode of Review, waits until both sides are known. */
function useOpen(params: URLSearchParams) {
  const [screen] = useScreen();
  const sides = useSides();
  const comparing = screen === 'review' && params.has(WITH_PARAM);
  return {
    screen,
    // Until then, neither the case nor the comparison: one would jump to the other.
    waiting: comparing && !sides.both && sides.pending,
  };
}

/** Compare with design has a stage of its own, in Review's place. */
const COMPARED = 'review:with';
const shownAt = ({ search }: Location) => screenOf(new URLSearchParams(search).get('view'));
const viewOf = (location: Location) => {
  const view = shownAt(location);
  return view === 'review' && new URLSearchParams(location.search).has(WITH_PARAM) ? COMPARED : view;
};
const placeOf = (view: string) => PLACES.findIndex(([id]) => id === (view === COMPARED ? 'review' : view));
const keepsView = (view: string) => view !== COMPARED;

/** One of the views, at the address it is asked at. */
function View({ project, model, location }: { project: string; model: ReviewModel; location: Location }) {
  const Screen = SCREENS[shownAt(location)];
  return useRoutes([{ path: '*', element: <Screen model={model} project={project} /> }], location);
}

function Loaded({ project, params }: { project: string; params: URLSearchParams }) {
  const revision = params.get('revision') ?? 'latest';
  const query = useRevision(project, revision);
  const { screen, waiting } = useOpen(params);
  const code = query.isError ? codeOf(query.error) : undefined;
  // With nothing read at all, the page itself says so.
  const banner = code !== undefined && query.data !== undefined;
  // Signed out on a link, such as one from an exported comment report: sign-in comes back to it.
  const signIn = signInCode(query.error);
  if (signIn)
    return (
      <Chrome docs={false}>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  return (
    <>
      {query.data && !waiting ? (
        <>
          <Held id={viewOf} order={placeOf} keeps={keepsView} chosen={ViewPressed}>
            {(location) => <View {...{ project, location }} model={query.data} />}
          </Held>
          <SidesUnknown />
        </>
      ) : (
        <Waiting project={project} latest={revision === 'latest'} review={screen === 'review'} query={query} />
      )}
      <HoverLabel />
      {banner && (
        <Banner
          tone="fail"
          action={
            <button
              type="button"
              className="btn ghost"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
            >
              {query.isFetching ? 'Retrying' : 'Retry'}
            </button>
          }
        >
          {code === 'unreachable' ? 'Beetle Design is not answering' : (query.error as Error).message}
        </Banner>
      )}
    </>
  );
}
