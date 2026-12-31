/* What Review shows of a screen: its state, look and Run, and the way through every state of every
   screen with the arrows. */
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePlayKeys } from './PlayControls.js';
import { useLaid } from './laid.js';
import { defaultState, usePlay, type Place } from './usePlay.js';
import { carried, lookOf, screenPath, toMode, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';
import { moving } from '../../components/boardMoves.js';

/** Every state of every screen, in order: where the previous and next arrows go. */
function useSteps(workspace: ReadyWorkspace, screen: ScreenDef, state: StateDef) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const places = workspace.design.screens.flatMap((s) => s.states.map((at) => ({ screen: s, state: at })));
  const index = places.findIndex((p) => p.screen.id === screen.id && p.state.id === state.id);
  // In a design without screens there is nowhere to step to.
  const at = (by: number) => places[(index + by + places.length) % places.length] ?? { screen, state };
  // A state picked takes the stage back from a component.
  const pick = (next: StateDef) => change({ state: next.id, break: undefined, component: undefined, style: undefined });
  const step = (by: number) => {
    const to = at(by);
    if (to.screen.id === screen.id) return pick(to.state);
    const panel = params.get('panel');
    // Inspect goes along to the next screen.
    const inspect = params.get('inspect') ?? undefined;
    const kept = { state: to.state.id, ...(panel ? { panel } : {}), ...(inspect ? { inspect } : {}) };
    void navigate(screenPath(workspace.project, to.screen.id) + carried(params, kept));
  };
  const named = (by: number) => `${at(by).screen.title} · ${stateName(at(by).state.id)}`;
  return { index, total: places.length, pick, step, previous: named(-1), next: named(1) };
}

/** Play on this screen: where its places are, and Escape out of it. */
function usePlayOf(workspace: ReadyWorkspace, screen: ScreenDef, state: StateDef, run: boolean) {
  const [params, change] = useQueryChange();
  const over = useLaid(run, screen.id, state.id);
  const play = usePlay({
    design: workspace.design,
    here: { screen: screen.id, state: state.id, over },
    run,
    onState: (id) => change({ state: id }),
    path: (to, named) => {
      const kept = Object.fromEntries(
        ['run', 'panel', 'flow', 'as', 'list'].map((k) => [k, params.get(k) ?? undefined]),
      );
      return screenPath(workspace.project, to.screen.id) + carried(params, { ...kept, ...named, state: to.state.id });
    },
  });
  usePlayKeys(play, run);
  /** Innermost first: full screen, then what a press opened, then Play. */
  const escape = () => {
    if (play.full) return play.setFull(false);
    const plain = defaultState(screen);
    change(state.id === plain.id ? toMode('comment') : { state: plain.id, break: undefined });
  };
  return { play, escape, over };
}

/** The part Inspect's "Goes to" names, opened with Inspect still on. */
function useVisit(workspace: ReadyWorkspace, screen: ScreenDef) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const { state } = useLocation();
  return ({ screen: to, state: at }: Place) => {
    // A place picked takes the stage back from a component or a page.
    if (to.id === screen.id) return change({ state: at.id, component: undefined, style: undefined });
    const kept = { state: at.id, inspect: '1' };
    void navigate(screenPath(workspace.project, to.id) + carried(params, kept), { state: state as unknown });
  };
}

/** `playable` is false under a component, which has no Play whatever the link says. */
export function useReviewView(workspace: ReadyWorkspace, screen: ScreenDef, playable = true) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const state = screen.states.find((s) => s.id === params.get('state')) ?? defaultState(screen);
  const run = playable && params.get('run') === '1';
  // Comparing has no Inspect, whatever the link says.
  const inspect = !run && !params.has('against') && params.get('inspect') === '1';
  const steps = useSteps(workspace, screen, state);
  const { play, escape, over } = usePlayOf(workspace, screen, state, run);
  const reset = () => state.id !== defaultState(screen).id && steps.pick(defaultState(screen));
  const visit = useVisit(workspace, screen);
  const after = (list: readonly { id: string }[], current: string) =>
    list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;
  useReviewKeys({
    s: () => change({ skin: after(workspace.design.file.skins, look.skin.id) }),
    v: moving(() => change({ vp: after(workspace.design.file.viewports, look.viewport.id) })),
    Escape: run ? escape : undefined,
  });
  // Run mode opened or closed something: follow it to the state whose start condition that is.
  const opened = (id: string | null) => {
    const match = id === null ? defaultState(screen) : screen.states.find((s) => s.open === id);
    if (match && match.id !== state.id) steps.pick(match);
  };
  // Pressed again, a mode's key goes back to commenting.
  const toggle = (mode: 'inspect' | 'play') => change(toMode((mode === 'play' ? run : inspect) ? 'comment' : mode));
  return { look, state, run, inspect, change, reset, opened, toggle, play, over, escape, visit, ...steps };
}

export type ReviewView = ReturnType<typeof useReviewView>;
