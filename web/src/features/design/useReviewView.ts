/* What Review shows of a screen: its state, look and Run, and the way through every state of every
   screen with the arrows. */
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { stateName, type ScreenDef, type StateDef } from './model.js';
import { shownOf, useTried } from './trying/link.js';
import { useRun } from './trying/store.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

const defaultState = (screen: ScreenDef) =>
  screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);

/** Every state of every screen, in order: where the previous and next arrows go. */
function useSteps(workspace: ReadyWorkspace, screen: ScreenDef, state: StateDef) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const places = workspace.design.screens.flatMap((s) => s.states.map((at) => ({ screen: s, state: at })));
  const index = places.findIndex((p) => p.screen.id === screen.id && p.state.id === state.id);
  const at = (by: number) => places[(index + by + places.length) % places.length] as (typeof places)[number];
  const pick = (next: StateDef) => change({ state: next.id, try: undefined });
  const step = (by: number) => {
    const to = at(by);
    if (to.screen.id === screen.id) return pick(to.state);
    const panel = params.get('panel');
    const kept = { state: to.state.id, ...(panel ? { panel } : {}) };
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
  const steps = useSteps(workspace, screen, state);
  const tried = useTried(workspace.design, screen, params.get('try'));
  const shown = shownOf(useRun(workspace.design.versionId, screen.id)?.breaks, tried);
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
  return { look, state, run, change, reset, opened, tried, shown, ...steps };
}

export type ReviewView = ReturnType<typeof useReviewView>;
