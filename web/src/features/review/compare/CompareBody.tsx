/* Review's stage while comparing: a note when there is no pair to show, the removed capture
   on show, or the pair of the shot on screen. */
import type { ReactNode } from 'react';
import type { Case, ReviewModel, Shot } from '../model.js';
import { StageNote } from '../Stage.js';
import { Message } from '../../../components/Message.js';
import type { ViewPrefs } from '../useViewPrefs.js';
import { CompareNote, RemovedStage } from './CompareNotes.js';
import { CompareStage } from './CompareStage.js';
import { useBeforeModel } from './data.js';
import type { Comparing, useComparing } from './useComparing.js';

export interface CompareBodyProps {
  model: ReviewModel;
  project: string;
  compare: ReturnType<typeof useComparing>;
  cmp: Comparing;
  item: Case | undefined;
  shot: Shot | undefined;
  prefs: ViewPrefs;
  highlight: string | undefined;
  pins: (place: boolean, of?: Shot) => ReactNode;
  onShot: (id: string) => void;
  /** Leaves a removed capture for the case on screen. */
  onLeaveRemoved: () => void;
  /** The stage without a pair: no case, or a case with no screenshot. */
  plain: ReactNode;
}

function Removed(props: CompareBodyProps) {
  const { model, project, compare, cmp, prefs, onLeaveRemoved } = props;
  const entry = cmp.removed;
  const before = useBeforeModel(project, cmp.before, entry !== undefined);
  if (!entry)
    return (
      <StageNote surround={prefs.surround}>
        <Message
          art="notfound"
          title={`No removed capture since ${cmp.labels.before}`}
          actions={
            <button type="button" className="btn" onClick={onLeaveRemoved}>
              Back to the case
            </button>
          }
        >
          <p>
            <code>{compare.link.removed}</code> is not one this comparison removed.
          </p>
        </Message>
      </StageNote>
    );
  const title = before.data?.caseById(entry.case)?.title ?? entry.case;
  return <RemovedStage {...{ model, cmp, entry, title, prefs }} onBack={onLeaveRemoved} />;
}

export function CompareBody(props: CompareBodyProps) {
  const { model, compare, cmp, item, prefs, highlight, pins, onShot, plain } = props;
  if (cmp.state !== 'ready')
    return <CompareNote model={model} cmp={cmp} previous={compare.earlier.previous} surround={prefs.surround} />;
  if (compare.link.removed) return <Removed {...props} />;
  if (!item || !cmp.pair) return plain;
  return (
    <CompareStage
      model={model}
      item={item}
      cmp={cmp}
      pair={cmp.pair}
      prefs={prefs}
      highlight={highlight}
      pins={pins}
      onShot={onShot}
    />
  );
}
