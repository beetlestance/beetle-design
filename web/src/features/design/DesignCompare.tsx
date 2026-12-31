/* Compare: an earlier version and the one on screen, live side by side, between the screens and the
   right panel. Choosing a change shows its screen and state and outlines the element in both. */
import { useRef, type ReactNode } from 'react';
import { isStacked } from '../../components/arrangement.js';
import { moving, useBoardMoves } from '../../components/boardMoves.js';
import { Keep } from '../../components/Keep.js';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { ChangedRegions } from './ChangedRegions.js';
import { CompareFigure, type Taking } from './CompareFigure.js';
import { laidOver, modesOff } from './compareModes.js';
import { CompareButton } from './CompareButton.js';
import { stopComparing } from './AgainstPick.js';
import { liveModes, nextMode, shownMode, type LiveWay } from '../review/compare/modes.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { DesignTop } from './DesignTop.js';
import { stateName, type ScreenDef } from './model.js';
import { useFit } from './useFit.js';
import { StageBar, WayTray } from './StageBar.js';
import { LiveOverlay } from './LiveOverlay.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { lookOf, useQueryChange, wayOf } from './view.js';
import { DesignRailOf, useDesignList } from './DesignRail.js';
import { useChanges, type Changes } from './useChanges.js';
import { useCompareSide } from './useCompareSide.js';
import { labelOfId } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

const GAP = 24;

/** Between two pages one above the other. */
const STACKED_GAP = 12;

/** At the end of After's caption, once both pages are measured. */
function foundBy({ looks, files }: Changes): ReactNode {
  const n = looks.items?.length;
  if (n === undefined) return undefined;
  if (n > 0) return <ChangedRegions count={n} />;
  return files?.length === 0 ? 'Unchanged' : 'No visible difference';
}

/** One version's side of the page on view: the screen at the chosen state, else its first. */
function sideOf({ workspace, screen, against, changes, look }: PairProps, label: 'Before' | 'After') {
  const { design, answer } = workspace;
  const { before, selected, state, looks } = changes;
  const [at, id] = label === 'Before' ? [before ?? design, against] : [design, design.versionId];
  const of = at.screens.find((s) => s.id === screen.id);
  const same = of?.states.find((s) => s.id === state.id) ?? of?.states[0];
  return {
    id,
    name: `${label} · ${labelOfId(answer.versions, id)}`,
    design: at,
    look: of && same && { screen: of, state: same, profile: look.profile.id, skin: look.skin.id },
    anchor: selected?.anchor,
    combo: looks.combo,
    onLook: looks.report(label === 'Before' ? 'before' : 'after'),
  };
}

interface PairProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  against: string;
  changes: Changes;
  look: ReturnType<typeof lookOf>;
  way: LiveWay;
  fit: ReturnType<typeof useFit>;
  /** Before above After, each as wide as the stage. */
  stacked: boolean;
  /** After's comments. */
  taking: Taking;
  zoom: BoardZoom;
  chrome: StageChrome;
  /** The right panel is open. */
  talk: boolean;
}

/** Side by side, or After alone; Before is then still drawn, for what differs to be measured. */
function Figures(props: PairProps) {
  const { screen, changes, look, way, fit, stacked, taking, zoom } = props;
  // Stacked, a page takes the width whatever its height: the stage scrolls.
  const scale = zoom.scaleOf(stacked ? { ...fit, scale: Math.min(1, fit.wide) } : fit);
  const figure = (label: 'Before' | 'After') => {
    const { id, name, ...side } = sideOf(props, label);
    return (
      <CompareFigure
        key={`${screen.id} ${id}`}
        {...side}
        board={label}
        label={name}
        title={`${name} · ${screen.title} · ${stateName(changes.state.id)}`}
        note={label === 'After' ? foundBy(changes) : undefined}
        viewport={look.viewport}
        scale={scale}
        taking={label === 'After' ? taking : undefined}
      />
    );
  };
  const alone = way === 'alone';
  const pair = useRef<HTMLDivElement>(null);
  useBoardMoves(pair, `${way} ${stacked}`);
  return (
    <div className="dz-fit" ref={fit.ref}>
      <div
        ref={pair}
        className={stacked ? 'dz-pair is-stacked' : 'dz-pair'}
        style={{ gap: stacked ? STACKED_GAP : GAP }}
      >
        {/* The same page seen or not: it is not loaded again. */}
        <div className={alone ? 'dz-unseen' : 'dz-seen'} aria-hidden={alone} inert={alone}>
          {figure('Before')}
        </div>
        {figure('After')}
      </div>
    </div>
  );
}

function Pair(props: PairProps) {
  const { workspace, screen, changes, way, stacked, zoom, chrome, talk } = props;
  return (
    <main
      id="design-main"
      ref={zoom.rootRef}
      className={`rv-main dz-stage is-compare ${chrome.classOf(talk, zoom.panned || stacked)}`}
    >
      <h1 className="sr-only">{`${workspace.answer.project.name}: compare ${screen.title}`}</h1>
      {changes.before && (
        <Keep id={laidOver(way) ? way : 'figures'} className="dz-kept" fades>
          <Ways {...props} />
        </Keep>
      )}
    </main>
  );
}

/** The two versions, as the chosen way shows them. */
function Ways(props: PairProps) {
  const { screen, changes, look, way, zoom } = props;
  if (way !== 'swipe' && way !== 'diff') return <Figures {...props} />;
  return (
    <LiveOverlay
      key={`${screen.id} ${way}`}
      way={way}
      before={sideOf(props, 'Before')}
      after={sideOf(props, 'After')}
      viewport={look.viewport}
      zoom={zoom}
      what={`${screen.title} · ${stateName(changes.state.id)}`}
      note={foundBy(changes)}
    />
  );
}

/** The ways of comparing the two versions, and the one shown, which `b` steps. A state that one of
    them lacks cannot be laid over the other. */
function useWays(workspace: ReadyWorkspace, screen: ScreenDef, against: string, changes: Changes) {
  const [params, change] = useQueryChange();
  const { before, state } = changes;
  const label = labelOfId(workspace.answer.versions, against);
  const has = before?.screens.find((s) => s.id === screen.id)?.states.some((s) => s.id === state.id);
  const options = liveModes(
    {
      beside: `Before ${label} and After side by side`,
      alone: 'After only, the chosen change outlined',
      swipe: `Before ${label} on the left of the handle, After on its right`,
      diff: `what differs between Before ${label} and After, in red`,
    },
    before && !has ? `this state is not in ${label}` : '',
  );
  const way = shownMode(options, wayOf(params)) as LiveWay;
  const pick = (next: LiveWay) => change({ way: next === 'beside' ? undefined : next });
  useReviewKeys({ b: moving(() => pick(nextMode(options, way) as LiveWay)) });
  return { options, way, pick };
}

export function DesignCompare(props: { workspace: ReadyWorkspace; screen: ScreenDef; against: string }) {
  const { workspace, screen, against } = props;
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const { viewport } = look;
  const changes = useChanges(workspace, screen, against);
  const { options, way, pick } = useWays(workspace, screen, against, changes);
  // Side by side, two pages share the width; below a desktop they stand one above the other.
  const stacked = way === 'beside' && isStacked();
  const across = way === 'beside' && !stacked ? 2 : 1;
  const fit = useFit(viewport.width, viewport.height, across, { gap: GAP });
  const stop = () => change(stopComparing(params));
  // Held here, so that Approve goes on to the next with the panel away too.
  const list = useDesignList({
    workspace,
    screen: screen.id,
    current: changes.state.id,
    // No change in the files is chosen any more, so that the state picked is the one drawn.
    onPick: (state) => change({ state: state.id, sel: 'none' }),
  });
  const side = useCompareSide(workspace, screen, changes, way);
  const zoom = useBoardZoom(`${screen.id}/${viewport.id}`);
  const chrome = useStageChrome();
  useReviewKeys({
    ...zoom.keys,
    j: () => changes.step(1),
    k: () => changes.step(-1),
    // The comment box first, then Compare.
    Escape: side.closeDraft ?? stop,
  });
  return (
    <>
      <DesignTop
        workspace={workspace}
        view="review"
        screen={screen.id}
        at={{ key: `${screen.id}/${changes.state.id}` }}
        against={against}
      >
        {side.talk}
      </DesignTop>
      <Pair
        {...{ workspace, screen, against, changes, look, way, fit, stacked, zoom, chrome }}
        taking={side.taking}
        talk={side.open}
      />
      {chrome.shown && <DesignRailOf workspace={workspace} list={list} goneOpen={side.goneOpen} onGone={side.onGone} />}
      {side.panels}
      <StageBar
        workspace={workspace}
        chrome={chrome}
        size={{ current: viewport.id }}
        zoom={{ zoom, scale: zoom.shown }}
        playing={undefined}
        compare={
          <CompareButton
            workspace={workspace}
            on
            onStop={stop}
            ways={<WayTray {...{ options, way }} onPick={pick} />}
          />
        }
        play={{ mode: 'comment', onMode: () => undefined, off: modesOff(way) }}
      />
    </>
  );
}
