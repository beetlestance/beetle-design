/* Compare with design (`with=beside`, `swipe` or `opacity` in the link): a case's screenshot against
   the live page it implements, state by state; a state without one shows the page alone and says so. */
import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { viewportIcon } from '../../../components/Icon.js';
import { Segment } from '../../../components/Segment.js';
import { bySize } from '../../../components/ViewDock.js';
import { DesignDock } from '../../design/DesignDock.js';
import { useFit } from '../../design/useFit.js';
import { SizeGroup } from '../../design/SizeGroup.js';
import { useBoardZoom, type BoardZoom } from '../../design/useBoardZoom.js';
import { WITH_PARAM } from '../../sides/links.js';
import { CaseGap, CaseScreens, useCaseSide, type CaseSide } from '../CaseSide.js';
import { MoreMenu } from '../MoreMenu.js';
import { useRevisionName } from '../revisions.js';
import type { Picture, ReviewModel, Shot } from '../model.js';
import { PathBar } from '../PathBar.js';
import { useScreenGroups } from '../screens.js';
import { SideToggle } from '../../sides/SideToggle.js';
import { screenKeys, ScreenTabs, useScreen, withChange } from '../ScreenTabs.js';
import { cycleShot, labelOf, shotAt } from '../selection.js';
import { UnknownCase } from '../StageCards.js';
import { useReviewKeys } from '../useReviewKeys.js';
import { useSelection, type Selection } from '../useSelection.js';
import { AgainstPanel } from './AgainstPanel.js';
import { AgainstStage, type AgainstMode } from './AgainstStage.js';
import { StatePick } from './StatePick.js';
import { StateSteps, stepsOf } from './StateSteps.js';
import { useAgainst } from './useAgainst.js';
import { VersionPick } from './VersionPick.js';

const GAP = 16;
/** The size to fit while nothing is known. */
const UNKNOWN = { width: 1280, height: 800 };
/** Up to a small desktop the two pages stand one above the other, as sides.css does. */
const STACKED = '(max-width: 1239px)';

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
  zoom: BoardZoom;
}) {
  const { model, shot, onShot, mode, opacity, onOpacity, scale, zoom } = props;
  const pick = (to: Shot | undefined) => () => to && onShot(to);
  const viewport = model.viewports.find((v) => v.id === shot?.viewport);
  return (
    <DesignDock
      groups={{
        look: shot && (
          <Segment
            label="Skin (s)"
            tray
            choices={model.skins.map((s) => {
              const to = shotAt(model, shot, s.id, shot.viewport);
              const title = `${s.label} skin (s)`;
              return { key: s.id, label: s.label, title, pressed: s.id === shot.skin, disabled: !to, onPick: pick(to) };
            })}
          />
        ),
        size: shot && (
          <>
            <Segment
              label="Viewport (v)"
              tray
              choices={bySize(model.viewports).map((v) => {
                const to = shotAt(model, shot, shot.skin, v.id);
                const look = { label: v.label, icon: viewportIcon(v.width), title: `${v.label} (v): ${v.width} px` };
                return { key: v.id, ...look, pressed: v.id === shot.viewport, disabled: !to, onPick: pick(to) };
              })}
            />
            {viewport && <span className="dz-dim">{viewport.width} px</span>}
          </>
        ),
        zoom: <SizeGroup zoom={zoom} scale={scale} />,
        compare: (
          <>
            <Segment
              label="Comparison (b)"
              tray
              choices={MODES.map(([key, label, title]) => ({
                ...{ key, label, title },
                pressed: key === mode.mode,
                onPick: () => mode.pick(key),
              }))}
            />
            {mode.mode === 'opacity' && shot && <OpacityRange value={opacity} onChange={onOpacity} />}
          </>
        ),
      }}
    />
  );
}

/** How strongly the implementation shows over the design. */
function OpacityRange({ value, onChange }: { value: number; onChange: (share: number) => void }) {
  return (
    <label className="sd-range">
      Design
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(value * 100)}
        aria-label="Implementation over the design"
        onChange={(event) => onChange(Number(event.target.value) / 100)}
      />
      Implementation
    </label>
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
  mode: AgainstMode;
  opacity: number;
  scale: number;
  onOpen: CaseSide['open'];
  missing: ReactNode;
}) {
  const { model, page, stage, mode, opacity, scale, onOpen, missing } = props;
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
      implementationCaption={<ImplementationCaption model={model} against={against} />}
    />
  );
}

/** Why there is no comparison yet, or none to come. */
function NoPage({ model, sel, failed }: { model: ReviewModel; sel: Selection; failed: boolean }) {
  if (sel.asked && !sel.item && !sel.looking) return <UnknownCase model={model} id={sel.asked} />;
  return (
    <p className="sd-wait" role="status">
      {failed ? 'The design could not be read, so there is nothing to compare with.' : 'Opening the design'}
    </p>
  );
}

function Stage(
  props: { model: ReviewModel; side: CaseSide; sel: Selection; mode: AgainstMode; opacity: number } & {
    stage: StageState;
    fit: ReturnType<typeof useFit>;
    scale: number;
  },
) {
  const { model, side, sel, mode, opacity, stage, fit, scale } = props;
  const { page, against } = stage;
  return (
    <div className="dz-fit" ref={fit.ref}>
      {page && (
        <Page
          {...{ model, page, stage, mode, opacity }}
          scale={scale}
          onOpen={side.open}
          missing={<CaseGap side={side} sel={sel} model={model} />}
        />
      )}
      {!page && <NoPage model={model} sel={sel} failed={against.failed} />}
    </div>
  );
}

interface Keyed {
  mode: Mode;
  side: CaseSide;
  zoom: BoardZoom;
}

function useAgainstKeys(model: ReviewModel, sel: Selection, { mode, side, zoom }: Keyed) {
  const [, go] = useScreen();
  const steps = stepsOf(model, side);
  const cycle = (axis: 'skin' | 'viewport') => () => {
    const next = sel.shot && cycleShot(model, sel.shot, axis);
    if (next) sel.pickShot(next);
  };
  const keys = {
    ...screenKeys('review', go),
    ...zoom.keys,
    j: () => steps.next && side.open(steps.next),
    k: () => steps.previous && side.open(steps.previous),
    s: cycle('skin'),
    v: cycle('viewport'),
    b: () => mode.pick(mode.next),
    Escape: () => mode.pick(undefined),
  };
  useReviewKeys(keys);
  return { go, steps };
}

function Compare({ model, project, side, sel }: Props & { side: CaseSide; sel: Selection }) {
  const mode = useMode();
  const [opacity, setOpacity] = useState(0.5);
  const zoom = useBoardZoom(sel.item?.id ?? '');
  const { go, steps } = useAgainstKeys(model, sel, { mode, side, zoom });
  const groups = useScreenGroups(model);
  const stage = useStage(model, side, sel);
  const { viewport } = stage;
  // Two pages share the width, as does the note where there is no screenshot; below a desktop they stack.
  const beside = (mode.mode === 'beside' || !sel.shot) && !window.matchMedia(STACKED).matches;
  const fit = useFit(beside ? viewport.width * 2 + GAP * 2 : viewport.width, viewport.height);
  return (
    <div className="rv dz has-sides">
      <header className="rv-top">
        <PathBar
          project={project}
          model={model}
          screens={
            <>
              <CaseScreens model={model} sel={sel} groups={groups} onMatrix={() => go('matrix')} />
              <SideToggle narrow place={{ side: 'implementation', view: 'review', at: side.at }} />
            </>
          }
          more={<MoreMenu project={project} model={model} />}
        />
        <ScreenTabs at={side.at}>
          <StateSteps steps={steps} side={side} onStop={() => mode.pick(undefined)} />
        </ScreenTabs>
      </header>
      <AgainstPanel model={model} side={side} sel={sel} />
      <main id="review-main" ref={zoom.rootRef} className={stageClass(zoom)} aria-label="Compare with design">
        <h1 className="sr-only">{`${model.project.name}: ${sel.item?.title ?? sel.absent?.name ?? ''}, compared with the design`}</h1>
        <Stage {...{ model, side, sel, opacity, stage, fit }} scale={zoom.scaleOf(fit)} mode={mode.mode} />
      </main>
      <Controls
        model={model}
        shot={sel.shot}
        onShot={sel.pickShot}
        mode={mode}
        opacity={opacity}
        onOpacity={setOpacity}
        scale={zoom.scaleOf(fit)}
        zoom={zoom}
      />
    </div>
  );
}

const stageClass = (zoom: BoardZoom) => `rv-main dz-stage is-against${zoom.panned ? ' is-panned' : ''}`;

interface Props {
  model: ReviewModel;
  project: string;
}

export function AgainstScreen({ model, project }: Props) {
  const cases = useMemo(() => model.queue.map((e) => e.item), [model]);
  const sel = useSelection(model, cases, true);
  const side = useCaseSide(model, sel);
  return side ? <Compare model={model} project={project} side={side} sel={sel} /> : null;
}
