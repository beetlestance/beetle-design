/* Compare with design (`with=beside`, `swipe` or `opacity` in the link): a case's screenshot against
   the live page it implements, state by state; a state without one shows the page alone and says so.
   The one thing written here is an Admin's correction of a pair, from the caption ("⋯" on a phone) or a Reset. */
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { viewportIcon } from '../../../components/Icon.js';
import { Segment, Sep } from '../../../components/Segment.js';
import { DesignDock } from '../../design/DesignDock.js';
import { useFit } from '../../design/useFit.js';
import type { PairChange } from '../../sides/data.js';
import { WITH_PARAM } from '../../sides/links.js';
import { CaseGap, CasePath, useCaseSide, type CaseSide } from '../CaseSide.js';
import { MoreMenu } from '../MoreMenu.js';
import type { Picture, ReviewModel, Shot } from '../model.js';
import { PathBar } from '../PathBar.js';
import { screenKeys, ScreenTabs, useScreen, withChange } from '../ScreenTabs.js';
import { cycleShot, labelOf, shotAt } from '../selection.js';
import { UnknownCase } from '../StageCards.js';
import { useReviewKeys } from '../useReviewKeys.js';
import { useSelection, type Selection } from '../useSelection.js';
import { AgainstStage, type AgainstMode } from './AgainstStage.js';
import { byHand, HeldElsewhere, PairControl } from './ByHand.js';
import { PairDialog } from './PairDialog.js';
import { StatePick } from './StatePick.js';
import { StateSteps, stepsOf } from './StateSteps.js';
import { useAgainst } from './useAgainst.js';
import { useCorrections } from './useCorrections.js';
import { VersionPick } from './VersionPick.js';

const GAP = 16;
/** The size to fit while nothing is known. */
const UNKNOWN = { width: 1280, height: 800 };
const NARROW = '(max-width: 760px)';

const MODES: [AgainstMode, string, string][] = [
  ['beside', 'Beside', 'Beside (b): one next to the other'],
  ['swipe', 'Swipe', 'Swipe (b): the design left of a line, the implementation right of it'],
  ['opacity', 'Opacity', 'Opacity (b): the implementation fading over the design'],
];

export const modeOf = (value: string | null): AgainstMode => MODES.find(([id]) => id === value)?.[0] ?? 'beside';

function useMode() {
  const [params, setParams] = useSearchParams();
  const mode = modeOf(params.get(WITH_PARAM));
  const pick = (next: AgainstMode | undefined) =>
    setParams(withChange(params, { [WITH_PARAM]: next }), { replace: next !== undefined });
  const next = MODES[(MODES.findIndex(([id]) => id === mode) + 1) % MODES.length]?.[0];
  return { mode, pick, next };
}

type Mode = ReturnType<typeof useMode>;

function Controls(props: {
  model: ReviewModel;
  shot: Shot | undefined;
  onShot: (shot: Shot) => void;
  mode: Mode;
  opacity: number;
  onOpacity: (share: number) => void;
  scale: number;
}) {
  const { model, shot, onShot, mode, opacity, onOpacity, scale } = props;
  const pick = (to: Shot | undefined) => () => to && onShot(to);
  const viewport = model.viewports.find((v) => v.id === shot?.viewport);
  return (
    <DesignDock>
      {shot && (
        <>
          <Segment
            label="Skin (s)"
            tray
            choices={model.skins.map((s) => {
              const to = shotAt(model, shot, s.id, shot.viewport);
              const title = `${s.label} skin (s)`;
              return { key: s.id, label: s.label, title, pressed: s.id === shot.skin, disabled: !to, onPick: pick(to) };
            })}
          />
          <Sep />
          <Segment
            label="Viewport (v)"
            tray
            choices={model.viewports.map((v) => {
              const to = shotAt(model, shot, shot.skin, v.id);
              const look = { label: v.label, icon: viewportIcon(v.width), title: `${v.label} (v): ${v.width} px` };
              return { key: v.id, ...look, pressed: v.id === shot.viewport, disabled: !to, onPick: pick(to) };
            })}
          />
          {viewport && <span className="dz-dim">{viewport.width} px</span>}
          <Sep />
        </>
      )}
      <Segment
        label="Comparison (b)"
        tray
        choices={MODES.map(([key, label, title]) => ({
          ...{ key, label, title },
          pressed: key === mode.mode,
          onPick: () => mode.pick(key),
        }))}
      />
      {mode.mode === 'opacity' && shot && (
        <label className="sd-range">
          Design
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(opacity * 100)}
            aria-label="Implementation over the design"
            onChange={(event) => onOpacity(Number(event.target.value) / 100)}
          />
          Implementation
        </label>
      )}
      <Sep />
      <span className="dz-dim">Fit {Math.round(scale * 100)} %</span>
    </DesignDock>
  );
}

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

function ImplementationCaption(props: { model: ReviewModel; against: StageState['against']; control: ReactNode }) {
  const { model, against, control } = props;
  return (
    <span className="sd-cap sd-impl">
      {/* In order of importance: what does not fit in one line is left out whole, from the end. */}
      <span className="sd-words">
        <b>Implementation</b>
        <span>{model.revision.label}</span>
        {against.built && (
          <span className="sd-built">
            built from {against.built.name}
            {against.newer && `, ${against.newer} approved since`}
          </span>
        )}
      </span>
      {control}
    </span>
  );
}

function Page(props: {
  model: ReviewModel;
  page: NonNullable<StageState['page']>;
  stage: StageState;
  mode: AgainstMode;
  opacity: number;
  scale: number;
  onOpen: CaseSide['open'];
  missing: ReactNode;
  control: ReactNode;
}) {
  const { model, page, stage, mode, opacity, scale, onOpen, missing, control } = props;
  const { design, side, pairing, item, shot, current } = page;
  const { viewport, against } = stage;
  const picture = shot && model.picture(shot);
  const alt = `Screenshot of ${item?.title ?? ''}`;
  return (
    <AgainstStage
      drawn={{ design, side, picture, alt, scale, ...sizeOn(viewport, picture) }}
      mode={mode}
      opacity={opacity}
      look={lookOn(model, page)}
      missing={missing}
      designCaption={
        <span className="sd-cap">
          <b>Design</b>
          <VersionPick against={against} side={side} />
          <StatePick {...{ design, pairing, current, onOpen }} />
        </span>
      }
      implementationCaption={<ImplementationCaption model={model} against={against} control={control} />}
    />
  );
}

/** Why there is no comparison yet, or none to come. */
function NoPage({ model, sel, failed }: { model: ReviewModel; sel: Selection; failed: boolean }) {
  if (sel.asked && !sel.item && !sel.looking) return <UnknownCase model={model} id={sel.asked} onAll={undefined} />;
  return (
    <p className="sd-wait" role="status">
      {failed ? 'The design could not be read, so there is nothing to compare with.' : 'Opening the design'}
    </p>
  );
}

type Corrections = ReturnType<typeof useCorrections>;

function Stage(
  props: { model: ReviewModel; side: CaseSide; sel: Selection; mode: AgainstMode; opacity: number } & {
    stage: StageState;
    fit: ReturnType<typeof useFit>;
    fix: Corrections;
  },
) {
  const { model, side, sel, mode, opacity, stage, fit, fix } = props;
  const { page, against } = stage;
  // The button pressed goes with what it resets, so the focus moves to the state menu.
  const reset = async (changes: PairChange[]) => {
    if (page && (await fix.save(changes, page.side.version.id)))
      setTimeout(() => document.querySelector<HTMLElement>('.sd-pair button')?.focus(), 0);
  };
  const resets = { admin: fix.admin, busy: fix.busy, onReset: (changes: PairChange[]) => void reset(changes) };
  return (
    <div className="dz-fit" ref={fit.ref}>
      {page && (
        <Page
          {...{ model, page, stage, mode, opacity }}
          scale={fit.scale}
          onOpen={side.open}
          control={
            page.item && (
              <PairControl pairing={page.pairing} item={page.item} shot={page.shot} admin={fix.admin} onAsk={fix.ask} />
            )
          }
          missing={
            <CaseGap side={side} sel={sel} model={model}>
              {sel.absent?.ref && (
                <HeldElsewhere {...resets} design={page.design} pairing={page.pairing} refOn={sel.absent.ref} />
              )}
            </CaseGap>
          }
        />
      )}
      {!page && <NoPage model={model} sel={sel} failed={against.failed} />}
      <p role="status" className="sr-only">
        {fix.done}
      </p>
      {fix.problem && !fix.opener && (
        <p className="dz-failnote" role="alert">
          The change was not saved. {fix.problem}
        </p>
      )}
    </div>
  );
}

/** The opener, or the first of the others on screen: a Reset can take the caption's control away,
    with the screenshot (its state has none now) or, on a phone, with the words it showed. */
function shownFirst(opener: HTMLElement, ...others: string[]): HTMLElement | null {
  const all = [opener, ...others.map((other) => document.querySelector<HTMLElement>(other))];
  return all.find((element) => element?.getClientRects().length) ?? null;
}

/** The dialog an Admin opens from the caption, or from "⋯" on a phone. */
function Correct({ model, page, fix }: { model: ReviewModel; page: StageState['page']; fix: Corrections }) {
  const { opener } = fix;
  if (!opener || !page?.item) return null;
  const { design, pairing, item, shot, side } = page;
  return (
    <PairDialog
      {...{ design, pairing, model, item, shot }}
      busy={fix.busy}
      problem={fix.problem}
      onSave={(changes) => void fix.save(changes, side.version.id).then((saved) => saved && fix.close())}
      onClose={fix.close}
      returnFocus={() => shownFirst(opener, '.sd-fix', '.more-btn', '.sd-pair button')}
    />
  );
}

interface Keyed {
  mode: Mode;
  side: CaseSide;
  paused: boolean;
}

/** `paused` while the dialog is open: its keys are its own. */
function useAgainstKeys(model: ReviewModel, sel: Selection, { mode, side, paused }: Keyed) {
  const [, go] = useScreen();
  const steps = stepsOf(model, side);
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
  };
  const keys = {
    ...screenKeys('review', go),
    j: () => steps.next && side.open(steps.next),
    k: () => steps.previous && side.open(steps.previous),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => mode.pick(mode.next),
    Escape: () => mode.pick(undefined),
  };
  useReviewKeys(paused ? {} : keys);
  return { go, steps };
}

/** The phone's "⋯" item: an Admin's, while a screenshot's case is on view. It says when something
    was paired by hand, as the caption may have no room to. */
function moreItem(fix: Corrections, page: StageState['page']) {
  if (!fix.admin || !page?.item) return undefined;
  const hand = byHand(page.pairing, page.item, page.shot).length > 0;
  const label = hand ? 'Paired by hand: wrong screenshot?' : 'Wrong screenshot for this design?';
  return { label, onPick: () => fix.ask() };
}

function Compare({ model, project, side, sel }: Props & { side: CaseSide; sel: Selection }) {
  const mode = useMode();
  const [opacity, setOpacity] = useState(0.5);
  const fix = useCorrections(project);
  const { go, steps } = useAgainstKeys(model, sel, { mode, side, paused: fix.opener !== null });
  const stage = useStage(model, side, sel);
  const { viewport } = stage;
  // Two pages share the width, as does the note where there is no screenshot; a narrow window stacks them.
  const beside = (mode.mode === 'beside' || !sel.shot) && !window.matchMedia(NARROW).matches;
  const fit = useFit(beside ? viewport.width * 2 + GAP * 2 : viewport.width, viewport.height);
  return (
    <div className="rv dz has-sides">
      <header className="rv-top">
        <PathBar
          project={project}
          model={model}
          detailsOpen={false}
          onDetails={() => undefined}
          screens={<CasePath side={side} onMatrix={() => go('matrix')} />}
          more={<MoreMenu project={project} model={model} extra={moreItem(fix, stage.page)} />}
        />
        <ScreenTabs at={side.at} />
        <StateSteps steps={steps} side={side} onStop={() => mode.pick(undefined)} />
      </header>
      <main id="review-main" className="rv-main dz-stage is-against" aria-label="Compare with design">
        <h1 className="sr-only">{`${model.project.name}: ${sel.item?.title ?? sel.absent?.name ?? ''}, compared with the design`}</h1>
        <Stage {...{ model, side, sel, opacity, stage, fit, fix }} mode={mode.mode} />
      </main>
      <Correct model={model} page={stage.page} fix={fix} />
      <Controls
        model={model}
        shot={sel.shot}
        onShot={sel.pickShot}
        mode={mode}
        opacity={opacity}
        onOpacity={setOpacity}
        scale={fit.scale}
      />
    </div>
  );
}

interface Props {
  model: ReviewModel;
  project: string;
}

export function AgainstScreen({ model, project }: Props) {
  const sel = useSelection(model, model.queue, true);
  const side = useCaseSide(sel);
  return side ? <Compare model={model} project={project} side={side} sel={sel} /> : null;
}
