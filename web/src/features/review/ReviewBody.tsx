/* What stands on Review's stage: the screenshot, its comparison with an earlier revision, or a note
   in their place. */
import type { ReactNode, RefObject } from 'react';
import { useDelayed } from '../../components/useDelayed.js';
import { AgainstBody } from './against/AgainstBody.js';
import type { DesignHand } from './against/DesignTalking.js';
import type { DesignStand } from './against/useApproveBoth.js';
import type { WithDesign } from './against/useWithDesign.js';
import type { Unsent } from './Composer.js';
import { CaseMissing, type CaseSide } from './CaseSide.js';
import { CompareBody } from './compare/CompareBody.js';
import type { useComparing } from './compare/useComparing.js';
import type { GuideState } from './Guide.js';
import type { ReviewModel, Shot } from './model.js';
import { ShotPins } from './ReviewOverlays.js';
import { PicturesCleared, Stage, StageNote } from './Stage.js';
import { AllReviewed, UnknownCase, type Finished } from './StageCards.js';
import type { Commenting } from './useCommenting.js';
import type { CommentLinks } from './useCommentLinks.js';
import type { useLayers } from './useLayers.js';
import type { Selection } from './useSelection.js';
import type { StageZoom } from './useStageZoom.js';
import type { ViewPrefs } from './useViewPrefs.js';
import { Message } from '../../components/Message.js';

/** Everything Review's parts share. */
export interface ScreenState {
  model: ReviewModel;
  sel: Selection;
  work: Commenting;
  links: CommentLinks;
  layers: ReturnType<typeof useLayers>;
  prefs: ViewPrefs;
  setPrefs: (change: Partial<ViewPrefs>) => void;
  guide: GuideState;
  wake: () => void;
  compare: ReturnType<typeof useComparing>;
  zoom: StageZoom;
  /** Compare with design. */
  against: WithDesign;
  /** The design's side of it, while it takes comments. */
  designHand: RefObject<DesignHand | undefined>;
  /** Says how the design's side stands, for Approve; undefined while it takes none. */
  setDesignStand: (stand: DesignStand | undefined) => void;
  /** Where the Comments tab lists the design's comments, while it is open and the two are compared. */
  designList: HTMLElement | null;
  /** The text of a comment that moves between the two pictures. */
  unsent: Unsent;
  /** The place in the design too, in a project that has both sides. */
  side: CaseSide | undefined;
  /** Every case reviewed, right after the last decision. */
  finished: Finished | undefined;
  /** Opens the first case. */
  openFirst: (() => void) | undefined;
  /** Opens the next state; undefined at the last. */
  openNext: (() => void) | undefined;
}

function Opening() {
  const slow = useDelayed(true);
  return slow ? (
    <Message role="status" going="Opening">
      <p>Opening the review</p>
    </Message>
  ) : null;
}

/** The stage: the case and its comparison, or why there is none. */
export function Body({ state }: { state: ScreenState }) {
  const { model, sel, prefs, work, compare, finished } = state;
  const pins = (place: boolean, of: Shot | undefined = sel.shot) => {
    const other = of !== undefined && of.id !== sel.shot?.id;
    return (
      <ShotPins
        {...{ work, place, other }}
        shot={of}
        linked={state.links.target}
        onShow={state.links.show}
        onPlace={other ? () => sel.pickShot(of) : undefined}
      />
    );
  };
  if (finished)
    return (
      <StageNote surround={prefs.surround}>
        <AllReviewed finished={finished} onFirst={() => state.openFirst?.()} />
      </StageNote>
    );
  const { side, against } = state;
  if (side && against.on) return <AgainstBody {...{ state, side }} />;
  if (side && (sel.absent || sel.uncaptured))
    return (
      <div className={`rv-stage surround-${prefs.surround}`}>
        <CaseMissing side={side} sel={sel} model={model} />
      </div>
    );
  const { cleared } = model.revision;
  if (cleared && sel.item) return <PicturesCleared at={cleared} surround={prefs.surround} />;
  const { openFirst, openNext } = state;
  const plain = <Plain {...{ model, sel, prefs, pins, openFirst, openNext }} />;
  const cmp = compare.active;
  if (!cmp) return plain;
  return (
    <CompareBody
      model={model}
      project={model.project.id}
      compare={compare}
      cmp={cmp}
      item={sel.item}
      shot={sel.shot}
      prefs={prefs}
      highlight={sel.finding}
      pins={pins}
      onShot={sel.pickShotId}
      onLeaveRemoved={sel.leaveRemoved}
      plain={plain}
    />
  );
}

function Plain(props: {
  model: ReviewModel;
  sel: Selection;
  prefs: ViewPrefs;
  pins: (place: boolean) => ReactNode;
  openFirst: (() => void) | undefined;
  openNext: (() => void) | undefined;
}) {
  const { model, sel, prefs, pins } = props;
  if (sel.item)
    return (
      <Stage
        {...{ model, prefs, pins }}
        item={sel.item}
        shot={sel.shot}
        highlight={sel.finding}
        onNext={props.openNext}
      />
    );
  if (sel.looking || (!sel.asked && !sel.settled))
    return (
      <StageNote surround={prefs.surround}>
        <Opening />
      </StageNote>
    );
  return (
    <StageNote surround={prefs.surround}>
      {sel.asked ? (
        <UnknownCase model={model} id={sel.asked} onFirst={props.openFirst} />
      ) : (
        <Message art="empty" title="This revision has no cases" />
      )}
    </StageNote>
  );
}
