/* Compare with design on Review's stage: a case's screenshot against the live page it implements,
   state by state; a state without one shows the page alone and says so. Each takes comments. */
import { WIDE_FROM } from '../../../components/arrangement.js';
import { useState, type ReactNode } from 'react';
import { Message } from '../../../components/Message.js';
import { CaseGap, type CaseSide } from '../CaseSide.js';
import { clearedOn, useRevisionName } from '../revisions.js';
import type { Picture, ReviewModel } from '../model.js';
import { labelOf } from '../selection.js';
import { UnknownCase } from '../StageCards.js';
import type { Selection } from '../useSelection.js';
import type { ScreenState } from '../ReviewBody.js';
import { ShotPins } from '../ReviewOverlays.js';
import { useFit } from '../../design/useFit.js';
import { AgainstStage, type PageTalk } from './AgainstStage.js';
import { DesignTalking } from './DesignTalking.js';
import { StatePick } from './StatePick.js';
import { useAgainst, type DesignSide } from './useAgainst.js';
import { VersionPick } from './VersionPick.js';

/** The size to fit while nothing is known. */
const UNKNOWN = { width: 1280, height: 800 };
/** Up to a small desktop the two pages stand one above the other, as sides.css does. */
const STACKED = `(max-width: ${WIDE_FROM - 0.02}px)`;

/** Both sides; `page` once the design's side is known. */
function useStage(model: ReviewModel, { sides, key }: CaseSide, sel: Selection) {
  const against = useAgainst(sides, model, sel);
  const { design, side } = against;
  const { pairing } = sides;
  const { item, shot } = sel;
  const page =
    design && side && pairing && key !== undefined ? { design, side, pairing, item, shot, current: key } : undefined;
  return { against, viewport: side?.viewport ?? shot ?? UNKNOWN, page };
}

type StageState = ReturnType<typeof useStage>;

/** The design's size; a page taller than the viewport is drawn as tall as its screenshot. */
function sizeOn(viewport: { width: number; height: number }, picture: Picture | undefined) {
  const tall = picture ? Math.round((picture.height / picture.width) * viewport.width) : 0;
  return { width: viewport.width, height: Math.max(viewport.height, tall) };
}

/** "Dark · Desktop 1440", in the screenshot's words, else the design's. */
function lookOn(model: ReviewModel, { design, side, shot }: NonNullable<StageState['page']>): string {
  const [skins, viewports, skin, viewport] = shot
    ? [model.skins, model.viewports, shot.skin, shot.viewport]
    : [design.file.skins, design.file.viewports, side.look?.skin ?? '', side.viewport.id];
  const named = [labelOf(skins, skin), labelOf(viewports, viewport)].filter(Boolean).join(' · ');
  return `${named} ${side.viewport.width}`;
}

function ImplementationCaption({ model, against }: { model: ReviewModel; against: StageState['against'] }) {
  const version = useRevisionName(model.project.id)(model.revision.id, model.revision.label);
  return (
    // In order of importance: what does not fit in one line is left out whole, from the end.
    <span className="sd-cap sd-words">
      <b>Implementation</b>
      <span>{version}</span>
      {against.built && (
        <span className="sd-built">
          built from design {against.built.name}
          {against.newer && `, ${against.newer} approved since`}
        </span>
      )}
    </span>
  );
}

function Page(props: {
  model: ReviewModel;
  page: NonNullable<StageState['page']>;
  stage: StageState;
  scale: number;
  onOpen: CaseSide['open'];
  missing: ReactNode;
  state: ScreenState;
  /** Where the design's comment box stands. */
  slot: HTMLElement | null;
}) {
  const { model, page, stage, scale, onOpen, missing, state, slot } = props;
  const { design, side, pairing, item, shot, current } = page;
  const { viewport, against } = stage;
  const { cleared } = model.revision;
  const picture = cleared ? undefined : shot && model.picture(shot);
  const alt = `Screenshot of ${item?.title ?? ''}`;
  const { work, links, designHand } = state;
  const pins = picture && (
    <ShotPins
      {...{ work, shot }}
      linked={links.target}
      onShow={links.show}
      asks
      onPlace={() => designHand.current?.closeDraft()}
    />
  );
  const drawn = { design, side, picture, alt, scale, pins, ...sizeOn(viewport, picture) };
  const stageOf = (talk?: PageTalk) => (
    <AgainstStage
      drawn={{ ...drawn, talk }}
      comparing={state.against}
      look={lookOn(model, page)}
      missing={cleared ? <p className="sd-none">Its pictures {clearedOn(cleared)}.</p> : missing}
      designCaption={
        <span className="sd-cap">
          <b>Design</b>
          <VersionPick against={against} side={side} />
          <StatePick {...{ design, pairing, current, onOpen }} />
        </span>
      }
      implementationCaption={<ImplementationCaption model={model} against={against} />}
    />
  );
  const { answer } = against;
  if (!side.look || !answer) return stageOf();
  return (
    <DesignTalking {...{ state, slot, design, answer, side, look: side.look }} version={side.version}>
      {stageOf}
    </DesignTalking>
  );
}

/** Why there is no comparison yet, or none to come. */
function NoPage({ model, sel, failed }: { model: ReviewModel; sel: Selection; failed: boolean }) {
  if (sel.asked && !sel.item && !sel.looking) return <UnknownCase model={model} id={sel.asked} />;
  return (
    <div className="stage-note">
      <Message small role="status">
        <p>{failed ? 'The design could not be read, so there is nothing to compare with.' : 'Opening the design'}</p>
      </Message>
    </div>
  );
}

/** The design's version on view has no such state. */
const Absent = ({ side }: { side: DesignSide }) => (
  <div className="stage-note">
    <Message title={side.reason ?? ''}>
      <p>{side.detail}</p>
    </Message>
  </div>
);

/** What stands on the stage: both sides, or why there is no comparison. */
function Stood(props: {
  model: ReviewModel;
  sel: Selection;
  side: CaseSide;
  stage: StageState;
  scale: number;
  state: ScreenState;
  slot: HTMLElement | null;
}) {
  const { model, sel, side, stage, scale, state, slot } = props;
  const { page, against } = stage;
  if (!page) return <NoPage model={model} sel={sel} failed={against.failed} />;
  // Alone is the screenshot by itself, which needs nothing of the design.
  if (page.side.absent && state.against.mode !== 'alone') return <Absent side={page.side} />;
  return (
    <Page
      {...{ model, page, stage, scale, state, slot }}
      onOpen={side.open}
      missing={<CaseGap side={side} sel={sel} model={model} />}
    />
  );
}

/** The stage, in Review's place for the screenshot: both sides at one scale. */
export function AgainstBody({ state, side }: { state: ScreenState; side: CaseSide }) {
  const { model, sel, prefs, zoom } = state;
  const { mode } = state.against;
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const stage = useStage(model, side, sel);
  const { viewport } = stage;
  // Two pages share the width, as does the note where there is no screenshot; below a desktop they stack.
  const noShot = !sel.shot || model.revision.cleared !== undefined;
  const beside = (mode === 'beside' || noShot) && !window.matchMedia(STACKED).matches;
  // Each gets half of what the gap between them leaves.
  const fit = useFit(viewport.width, viewport.height, beside ? 2 : 1);
  const scale = zoom.zoom ?? { fit: fit.scale, width: fit.wide, actual: 1 }[prefs.size];
  // Pages can be larger than the stage: it scrolls.
  const panned = zoom.zoom !== undefined || prefs.size !== 'fit';
  return (
    <>
      <div className={`rv-stage is-against surround-${prefs.surround}${panned ? ' is-panned' : ''}`}>
        <div className="dz-fit" ref={fit.ref}>
          <Stood {...{ model, sel, side, stage, scale, state, slot }} />
        </div>
      </div>
      <div ref={setSlot} className="sd-talk" />
    </>
  );
}
