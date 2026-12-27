/* What the stage says when the comparison cannot show a pair: the link names no revision of
   this project, the comparison could not be fetched, Before is the revision under review, it
   is still loading, or the capture on show is one only Before has. Each keeps a way on. */
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../app/api.js';
import { useDelayed } from '../../../components/useDelayed.js';
import type { ReviewModel } from '../model.js';
import { clearedOn } from '../revisions.js';
import { ShotImage } from '../ShotImage.js';
import { Figure } from '../Figure.js';
import { withChange } from '../ScreenTabs.js';
import type { ViewPrefs } from '../useViewPrefs.js';
import { CompareChip, slotName } from './CompareStatus.js';
import type { RevisionItem } from './data.js';
import { STOP } from './link.js';
import { Message } from '../../../components/Message.js';
import { capturePicture, type ChangeEntry } from './matching.js';
import type { Comparing } from './useComparing.js';

/** The ways on: compare with the previous revision, when there is one, or stop comparing. */
export function Recover({ cmp, previous }: { cmp: Comparing; previous: RevisionItem | undefined }) {
  const other = previous && previous.id !== cmp.before ? previous : undefined;
  return (
    <>
      {other && (
        <button type="button" className="btn" onClick={() => cmp.compareWith(other.id)}>
          Compare with {other.label}, the previous revision
        </button>
      )}
      <button type="button" className="btn ghost" onClick={cmp.stop}>
        Stop comparing
      </button>
    </>
  );
}

function Card({ title, actions, children }: { title: string; actions: ReactNode; children: ReactNode }) {
  return (
    <Message art="noload" role="alert" title={title} actions={actions}>
      {children}
    </Message>
  );
}

/** Before's pictures were cleared, so there is nothing to compare with. */
function ClearedCard({ cmp, recover }: { cmp: Comparing; recover: ReactNode }) {
  const at = cmp.index?.before.cleared;
  if (cmp.state !== 'cleared' || !at) return null;
  return (
    <Card title={`${cmp.labels.before} has no pictures to compare with`} actions={recover}>
      <p>Its pictures {clearedOn(at)}. The version, its comments and decisions stay.</p>
    </Card>
  );
}

/** The comparison could not be fetched: why, and Retry. The dock's Compare stops it. */
function Failed({ cmp }: { cmp: Comparing }) {
  const actions = (
    <button type="button" className="btn" onClick={() => void cmp.query.refetch()}>
      Retry
    </button>
  );
  const { error } = cmp.query;
  // An installation that does not answer is why it "could not be loaded"; another reason is given.
  const reason = error instanceof ApiError && error.code !== 'unreachable' ? `${error.message} ` : '';
  return (
    <Card title="The comparison could not be loaded" actions={actions}>
      <p>{reason}The rest of the review is unaffected.</p>
    </Card>
  );
}

/** Not a pair the stage can show: why, and the way on. */
export function CompareNote(props: {
  model: ReviewModel;
  cmp: Comparing;
  previous: RevisionItem | undefined;
  surround: string;
}) {
  const { model, cmp, previous, surround } = props;
  const slow = useDelayed(cmp.state === 'loading');
  const recover = <Recover cmp={cmp} previous={previous} />;
  return (
    <div className={`rv-stage surround-${surround}`}>
      <div className="stage-note">
        {slow && cmp.state === 'loading' && (
          <Message role="status" going="Opening">
            <p>Comparing with {cmp.labels.before}</p>
          </Message>
        )}
        {cmp.state === 'not-here' && (
          <Card title="This link names a revision that is not here" actions={recover}>
            <p>
              <code>{cmp.before}</code> is not a revision of {model.project.name}. It may belong to another project, or
              it was removed. Comments and decisions still act on the revision under review.
            </p>
          </Card>
        )}
        {cmp.state === 'same' && (
          <Card title="Before is the revision under review" actions={recover}>
            <p>Comparing {model.revision.label} with itself shows nothing. Pick an earlier revision.</p>
          </Card>
        )}
        <ClearedCard cmp={cmp} recover={recover} />
        {cmp.state === 'failed' && <Failed cmp={cmp} />}
      </div>
    </div>
  );
}

/** Review on the Before revision, by its id, at the removed capture. */
function OpenPrevious({ cmp, entry }: { cmp: Comparing; entry: ChangeEntry }) {
  const [params] = useSearchParams();
  const search = withChange(params, { ...STOP, revision: cmp.before, case: entry.case, shot: entry.before?.shot });
  return (
    <Link className="btn ghost" to={`?${search.toString()}`}>
      Open previous capture
    </Link>
  );
}

/** A capture only Before has: Before alone. Comments and decisions are off, with the reason. */
export function RemovedStage(props: {
  model: ReviewModel;
  cmp: Comparing;
  entry: ChangeEntry;
  title: string;
  prefs: ViewPrefs;
  onBack: () => void;
}) {
  const { model, cmp, entry, title, prefs, onBack } = props;
  const { before: B, after: A } = cmp.labels;
  const capture = entry.before;
  if (!capture) return null;
  const picture = capturePicture(capture);
  const slot = slotName(model, entry);
  const common = { width: capture.width, height: capture.height };
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size} is-comparing`}>
      <div className="rv-pair">
        <Figure box={picture} common={common} caption={`Before · ${B}`}>
          <ShotImage key={picture.src} picture={picture} alt={`Before, ${B}: ${title}, ${slot}`} size={prefs.size} />
        </Figure>
        <Figure box={picture} common={common} caption={`After · ${A}`} note={<CompareChip cmp={cmp} removed />}>
          <div className="shot-box stage-note">
            <Message
              title="No capture"
              actions={
                <>
                  <OpenPrevious cmp={cmp} entry={entry} />
                  <button type="button" className="btn" onClick={onBack}>
                    Back to the case
                  </button>
                </>
              }
            >
              <p>
                Comments and decisions belong to the revision under review, so there is nothing to comment on or decide.
              </p>
            </Message>
          </div>
        </Figure>
      </div>
    </div>
  );
}
