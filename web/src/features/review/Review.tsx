import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { ProjectsResponse } from '@beetle-design/contracts';
import { SignIn } from '../../components/SignIn.js';
import { Chrome } from '../../components/Chrome.js';
import { signInCode } from '../../app/account.js';
import { Banner } from '../../components/Banner.js';
import { HoverLabel } from '../../components/HoverLabel.js';
import { useDelayed } from '../../components/useDelayed.js';
import { ApiError } from '../../app/api.js';
import { MoreMenu } from './MoreMenu.js';
import { PathBar } from './PathBar.js';
import { ReviewScreen } from './ReviewScreen.js';
import { ScreenTabs, useScreen } from './ScreenTabs.js';
import { CoverageScreen } from './lists/CoverageScreen.js';
import { FindingsScreen } from './lists/FindingsScreen.js';
import { MatrixScreen } from './matrix/MatrixScreen.js';
import { IdleDock } from './Dock.js';
import { IdleLoop } from './ReviewLoop.js';
import { StageNote } from './Stage.js';
import { useRevision } from './useRevision.js';
import { useViewPrefs } from './useViewPrefs.js';
import { MovedSample } from './MovedSample.js';
import { formerSampleId } from '../home/projectGroups.js';
import { SidesProvider, useSides } from '../sides/context.js';
import { WITH_PARAM } from '../sides/links.js';
import { SidesUnknown } from '../sides/SidesUnknown.js';
import { AgainstScreen } from './against/AgainstScreen.js';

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
  const code = query.isError ? codeOf(query.error) : undefined;
  const known = useKnown(project, props.latest);
  const [prefs] = useViewPrefs();
  return (
    <div className="rv">
      <header className="rv-top">
        <PathBar
          project={known.name}
          detailsOpen={false}
          onDetails={() => undefined}
          more={<MoreMenu project={known.name} />}
        />
        <ScreenTabs />
        {review && <IdleLoop total={known.cases} />}
      </header>
      <main id="review-main" className="rv-main" aria-label="Screenshot">
        <h1 className="sr-only">{known.name}</h1>
        <StageNote surround={review ? prefs.surround : 'dark'}>
          {slow && (
            <p role="status">{known.cases === undefined ? 'Opening the revision' : `Opening ${known.cases} cases`}</p>
          )}
          {code === 'revision_not_found' && <NotFound project={project} />}
        </StageNote>
        {review && <IdleDock prefs={prefs} />}
      </main>
    </div>
  );
}

function NotFound({ project }: { project: string }) {
  return (
    <>
      <p className="stage-title">Nothing to review</p>
      <p>
        There is no project <code>{project}</code> with that revision. Push a bundle to it, or check the link.
      </p>
      {project === formerSampleId && <MovedSample />}
      <p>
        <Link to="/">Back to Home</Link>
      </p>
    </>
  );
}

/** Errors the stage explains itself; anything else is the banner with Retry. */
const SAID_ON_STAGE = new Set(['revision_not_found']);

const SCREENS = { review: ReviewScreen, matrix: MatrixScreen, coverage: CoverageScreen, findings: FindingsScreen };

/** Review, Matrix, Findings or Coverage, by the link's `view`. */
export function Review() {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <SidesProvider project={project} side="implementation" params={params}>
      <Loaded project={project} params={params} />
    </SidesProvider>
  );
}

/** The link's screen; Compare with design once both sides are known. */
function useOpen(params: URLSearchParams) {
  const [screen] = useScreen();
  const sides = useSides();
  const comparing = screen === 'review' && params.has(WITH_PARAM);
  return {
    screen,
    Screen: comparing && sides.both ? AgainstScreen : SCREENS[screen],
    // Until then, neither the case nor the comparison: one would jump to the other.
    waiting: comparing && !sides.both && sides.pending,
  };
}

function Loaded({ project, params }: { project: string; params: URLSearchParams }) {
  const revision = params.get('revision') ?? 'latest';
  const query = useRevision(project, revision);
  const { screen, Screen, waiting } = useOpen(params);
  const code = query.isError ? codeOf(query.error) : undefined;
  const banner = code !== undefined && !SAID_ON_STAGE.has(code);
  // Signed out on a link, such as one from an exported comment report: sign-in comes back to it.
  const signIn = signInCode(query.error);
  if (signIn)
    return (
      <Chrome>
        <main className="page">
          <SignIn link ended={signIn === 'session_ended'} />
        </main>
      </Chrome>
    );
  return (
    <>
      {query.data && !waiting ? (
        <>
          <Screen model={query.data} project={project} />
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
