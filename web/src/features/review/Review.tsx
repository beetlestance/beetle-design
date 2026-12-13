import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Banner } from '../../components/Banner.js';
import { useDelayed } from '../../components/useDelayed.js';
import { ApiError } from '../../app/api.js';
import { PathBar } from './PathBar.js';
import { ReviewScreen } from './ReviewScreen.js';
import { ScreenTabs } from './ScreenTabs.js';
import { StageNote } from './Stage.js';
import { useRevision } from './useRevision.js';

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'unreachable');

/** The chrome renders at once; the stage says what is happening until the revision arrives. */
function Waiting({ project, query }: { project: string; query: ReturnType<typeof useRevision> }) {
  const slow = useDelayed(query.isPending);
  const code = query.isError ? codeOf(query.error) : undefined;
  return (
    <div className="rv">
      <header className="rv-top">
        <PathBar project={project} detailsOpen={false} onDetails={() => undefined} />
        <ScreenTabs />
      </header>
      <main id="review-main" className="rv-main" aria-label="Screenshot">
        <h1 className="sr-only">{project}</h1>
        <StageNote surround="dark">
          {slow && <p role="status">Opening the revision</p>}
          {code === 'revision_not_found' && <NotFound project={project} />}
          {code === 'pairing_required' && (
            <p className="stage-title">
              This browser is not paired yet. <Link to="/">Pair it on Home</Link>
            </p>
          )}
        </StageNote>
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
      <p>
        <Link to="/">Back to Home</Link>
      </p>
    </>
  );
}

/** Review: one case at a time, at full size (viewer plan, Review). */
export function Review() {
  const { project = '' } = useParams();
  const [params] = useSearchParams();
  const query = useRevision(project, params.get('revision') ?? 'latest');
  const code = query.isError ? codeOf(query.error) : undefined;
  const banner = code !== undefined && code !== 'revision_not_found' && code !== 'pairing_required';
  return (
    <>
      {query.data ? <ReviewScreen model={query.data} project={project} /> : <Waiting project={project} query={query} />}
      {banner && (
        <Banner
          tone="fail"
          action={
            <button type="button" className="btn" onClick={() => void query.refetch()} disabled={query.isFetching}>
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
