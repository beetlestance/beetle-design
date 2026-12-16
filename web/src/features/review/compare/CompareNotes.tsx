/* What the stage says when the comparison cannot show a pair: the link names no revision of
   this project, the comparison could not be fetched, Before is the revision under review, it
   is still loading, or the capture on show is one only Before has. Each keeps a way on. */
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDelayed } from '../../../components/useDelayed.js';
import type { ReviewModel } from '../model.js';
import { ShotImage } from '../ShotImage.js';
import { Figure } from '../Figure.js';
import { withChange } from '../ScreenTabs.js';
import type { ViewPrefs } from '../useViewPrefs.js';
import { KindChip, slotName } from './CompareStatus.js';
import type { RevisionItem } from './data.js';
import { STOP } from './link.js';
import { capturePicture, dims, type ChangeEntry } from './matching.js';
import type { Comparing } from './useComparing.js';

/** The ways on: compare with the previous revision, when there is one, or stop comparing. */
export function Recover({ cmp, previous }: { cmp: Comparing; previous: RevisionItem | undefined }) {
  const other = previous && previous.id !== cmp.before ? previous : undefined;
  return (
    <div className="cmp-actions">
      {other && (
        <button type="button" className="btn" onClick={() => cmp.compareWith(other.id)}>
          Compare with {other.label}, the previous revision
        </button>
      )}
      <button type="button" className="btn ghost" onClick={cmp.stop}>
        Stop comparing
      </button>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="stage-note">
      <div className="cmp-card" role="alert">
        <h2>{title}</h2>
        {children}
      </div>
    </div>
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
      {cmp.state === 'loading' && (
        <div className="stage-note">{slow && <p role="status">Comparing with {cmp.labels.before}</p>}</div>
      )}
      {cmp.state === 'not-here' && (
        <Card title="This link names a revision that is not here">
          <p>
            <code>{cmp.before}</code> is not a revision of {model.project.name}. It may belong to another project, or it
            was removed.
          </p>
          <p className="dim">Comments and decisions still act on the revision under review.</p>
          {recover}
        </Card>
      )}
      {cmp.state === 'same' && (
        <Card title="Before is the revision under review">
          <p>Comparing {model.revision.label} with itself shows nothing. Pick an earlier revision.</p>
          {recover}
        </Card>
      )}
      {cmp.state === 'failed' && (
        <Card title="The comparison could not be loaded">
          <p>{(cmp.query.error as Error | null)?.message ?? 'Beetle Design is not answering.'}</p>
          <div className="cmp-actions">
            <button type="button" className="btn" onClick={() => void cmp.query.refetch()}>
              Retry
            </button>
            <button type="button" className="btn ghost" onClick={cmp.stop}>
              Stop comparing
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Review on the Before revision, by its id, at the removed capture. */
function OpenPrevious({ cmp, entry }: { cmp: Comparing; entry: ChangeEntry }) {
  const [params] = useSearchParams();
  const search = withChange(params, { ...STOP, revision: cmp.before, case: entry.case, shot: entry.before?.shot });
  return (
    <Link className="btn" to={`?${search.toString()}`}>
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
}) {
  const { model, cmp, entry, title, prefs } = props;
  const { before: B, after: A } = cmp.labels;
  const capture = entry.before;
  if (!capture) return null;
  const picture = capturePicture(capture);
  const slot = slotName(model, entry);
  const common = { width: capture.width, height: capture.height };
  return (
    <div className={`rv-stage surround-${prefs.surround} size-${prefs.size} is-comparing`}>
      <div className="cmp-status" role="status">
        <KindChip kind="removed" />
        <span>Only in {B}. Comments and decisions are off here.</span>
      </div>
      <div className="rv-pair">
        <Figure box={picture} common={common} caption={`Before · ${B} · ${slot}`} aside={dims(capture)}>
          <ShotImage key={picture.src} picture={picture} alt={`Before, ${B}: ${title}, ${slot}`} size={prefs.size} />
        </Figure>
        <Figure box={picture} common={common} caption={`After · ${A} · ${slot}`} aside="none">
          <div className="shot-box cmp-missing">
            <p className="stage-title">Not in {A}</p>
            <p>
              {entry.case} has no {slot} capture in the revision under review, so there is nothing to comment on or
              decide.
            </p>
            <OpenPrevious cmp={cmp} entry={entry} />
          </div>
        </Figure>
      </div>
    </div>
  );
}
