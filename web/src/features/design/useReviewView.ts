/* What Review shows of a screen: its state, look and Run, and the way through every state of every
   screen with the arrows. */
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { defaultState, usePlay } from './usePlay.js';
import { carried, lookOf, screenPath, toMode, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

/** Every state of every screen, in order: where the previous and next arrows go. */
function useSteps(workspace: ReadyWorkspace, screen: ScreenDef, state: StateDef) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const places = workspace.design.screens.flatMap((s) => s.states.map((at) => ({ screen: s, state: at })));
  const index = places.findIndex((p) => p.screen.id === screen.id && p.state.id === state.id);
  const at = (by: number) => places[(index + by + places.length) % places.length] as (typeof places)[number];
  const pick = (next: StateDef) => change({ state: next.id, break: undefined });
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

export function useReviewView(workspace: ReadyWorkspace, screen: ScreenDef) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const look = lookOf(workspace.design, params, theme);
  const state = screen.states.find((s) => s.id === params.get('state')) ?? defaultState(screen);
  const run = params.get('run') === '1';
  const inspect = !run && params.get('inspect') === '1';
  const steps = useSteps(workspace, screen, state);
  const play = usePlay(workspace.design, (to) => {
    const kept = { state: to.state.id, run: '1', panel: params.get('panel') ?? undefined };
    const flow = params.get('flow') ?? undefined;
    return screenPath(workspace.project, to.screen.id) + carried(params, { ...kept, flow });
  });
  const reset = () => state.id !== defaultState(screen).id && steps.pick(defaultState(screen));
  const after = (list: readonly { id: string }[], current: string) =>
    list[(list.findIndex((x) => x.id === current) + 1) % list.length]?.id;
  useReviewKeys({
    j: () => steps.step(1),
    k: () => steps.step(-1),
    s: () => change({ skin: after(workspace.design.file.skins, look.skin.id) }),
    v: () => change({ vp: after(workspace.design.file.viewports, look.viewport.id) }),
    Escape: run ? () => void reset() : undefined,
  });
  // Run mode opened or closed something: follow it to the state whose start condition that is.
  const opened = (id: string | null) => {
    const match = id === null ? defaultState(screen) : screen.states.find((s) => s.open === id);
    if (match && match.id !== state.id) steps.pick(match);
  };
  // Pressed again, a mode's key goes back to commenting.
  const toggle = (mode: 'inspect' | 'play') => change(toMode((mode === 'play' ? run : inspect) ? 'comment' : mode));
  return { look, state, run, inspect, change, reset, opened, toggle, play, ...steps };
}

export type ReviewView = ReturnType<typeof useReviewView>;
