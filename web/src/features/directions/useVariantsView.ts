/* What the link says of Compare on variants: the variant in focus and whether it is shown alone,
   then the state and the look every variant is drawn in; and, from what is known of how each looks,
   which are drawn. */
import { screenUnder } from '../design/model.js';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import type { LiveWay } from '../review/compare/modes.js';
import { lookOf, NO_COMPARE, overlayOf, screenPath, useQueryChange, withQuery, type Change } from '../design/view.js';
import type { Design } from '../design/model.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import { designsOf, looksOfVariant, type ComparedBy } from './compared.js';
import type { Direction } from './data.js';
import { defaultStateOf, screenList, statesOf } from './model.js';

export const TODAY = 'today';

interface Place {
  today: ReadyWorkspace;
  open: Direction[];
  compared: ComparedBy;
  screen: string;
  state: string | undefined;
}

/** The open variants drawn beside today's design: those that look different at the state on view, or
    are still being compared, and any the reader is at. The others that change this screen look the
    same here. */
function drawnAt({ today, open, compared, screen, state }: Place, held: (id: string) => boolean) {
  const shown = open.filter((d) => held(d.id) || looksOfVariant(compared, d, screen, state) !== 'same');
  const has = (design: Design | undefined) =>
    design?.screens.find((s) => s.id === screen)?.states.some((s) => s.id === state) === true;
  // Named where today's design or the variant has the state.
  const same = open.filter(
    (d) => d.differs.includes(screen) && !shown.includes(d) && (has(today.design) || has(compared.get(d.id)?.design)),
  );
  /** No open variant changes this state: all are compared, and none does. */
  const unchanged = open.every((d) => looksOfVariant(compared, d, screen, state) === 'same');
  return { shown, same, unchanged };
}

/** The variant in focus: the link's, unless it is one that is not drawn, when the first that is. */
function focusOf({ open }: Place, shown: Direction[], params: URLSearchParams) {
  const asked = params.get('direction');
  const passed = params.get('one') !== '1' && open.some((d) => d.id === asked && !shown.includes(d));
  return (passed ? null : asked) ?? shown[0]?.id ?? TODAY;
}

/** The state on view: the link's, else the screen's own default. */
function stateOn({ today, open, compared, screen }: Omit<Place, 'state'>, params: URLSearchParams) {
  const own = today.design.screens.find((s) => s.id === screen);
  const first = own ? defaultStateOf(own) : statesOf(designsOf(today.design, compared, open), screen)[0];
  return params.get('state') ?? first?.id;
}

/** The variants the reader has pressed or commented on at this place: they stay drawn. A comment's
    link holds the one it names. */
function useHeld(place: string, params: URLSearchParams) {
  const [held, setHeld] = useState({ place, ids: [] as string[] });
  const ids = held.place === place ? held.ids : [];
  const linked = params.has('comment') ? params.get('direction') : null;
  const hold = useCallback(
    (id: string) =>
      setHeld((now) => {
        const before = now.place === place ? now.ids : [];
        return before.includes(id) ? now : { place, ids: [...before, id] };
      }),
    [place],
  );
  return { holds: (id: string) => ids.includes(id) || id === linked, hold };
}

/** How the variants are compared: one over today's design (`way` in the link, the one in focus, or
    the first shown when today's design is), one alone (`one=1`), or side by side. */
function wayIn(params: URLSearchParams, shown: Direction[], focus: string, direction?: Direction) {
  const closed = direction !== undefined && direction.state !== 'open';
  // With no variant to lay over today's design, the link's way says nothing.
  const against = focus === TODAY ? shown[0] : direction;
  const overlay = against && overlayOf(params);
  const alone = !overlay && (closed || params.get('one') === '1');
  const way: LiveWay = overlay ?? (alone ? 'alone' : 'beside');
  return { against, overlay, closed, alone, way };
}

interface Stand {
  today: ReadyWorkspace;
  screen: string;
  focus: string;
  closed: boolean;
  alone: boolean;
  hold: (id: string) => void;
}

/** Where the reader can go from here. */
function useWays({ today, screen, focus, closed, alone, hold }: Stand) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const { project, design } = today;
  const another: Change = { comment: undefined, finding: undefined };
  /** Another screen or state, with everything else as it is. */
  const go = (id: string, state?: string) => {
    const next: Change = { state, ...another };
    if (id === screen) return change(next);
    // From the address itself: the router's own copy is a render behind during quick presses.
    const query = withQuery(new URLSearchParams(window.location.search), next).toString();
    void navigate(`${screenPath(project, id)}?${query}`);
  };
  return {
    params,
    change,
    setWay: (next: LiveWay) => {
      const leave = next === 'beside' && closed;
      change({
        way: next === 'swipe' || next === 'diff' ? next : undefined,
        one: next === 'alone' ? '1' : undefined,
        ...(next === 'alone' || leave ? { direction: leave ? undefined : focus } : {}),
        run: undefined,
        as: undefined,
        back: undefined,
        ...another,
      });
    },
    /** Plays the one in focus alone; `back=all` in the link says it was started from all of them. */
    play: () =>
      change({ direction: focus, one: '1', run: '1', way: undefined, back: alone ? undefined : 'all', ...another }),
    /** Ends Play, back to all of them where it was started there. */
    stopPlay: () =>
      change({
        run: undefined,
        as: undefined,
        back: undefined,
        ...(params.get('back') === 'all' ? { one: undefined } : {}),
      }),
    go,
    /** Puts one in focus, its comments open. */
    onFocus: (id: string) => {
      hold(id);
      change({ direction: id, panel: 'comments', ...another });
    },
    show: (id: string) => change({ direction: id, one: '1', way: undefined, back: undefined, ...another }, false),
    /** Back to all of them. */
    all: () =>
      change({
        one: undefined,
        way: undefined,
        run: undefined,
        as: undefined,
        back: undefined,
        ...(closed ? { direction: undefined } : {}),
        ...another,
      }),
    /** Leaves Compare. A screen only a variant has is left for the entry screen. */
    stop: () => {
      const own = design.screens.some((s) => s.id === screen);
      const query = withQuery(params, own ? NO_COMPARE : { ...NO_COMPARE, state: undefined }).toString();
      void navigate(`${screenPath(project, own ? screen : screenUnder(design).id)}${query && `?${query}`}`);
    },
  };
}

export function useVariantsView(
  today: ReadyWorkspace,
  directions: readonly Direction[],
  screen: string,
  compared: ComparedBy,
) {
  const [params] = useQueryChange();
  const { design } = today;
  const open = directions.filter((d) => d.state === 'open');
  const at = { today, open, compared, screen };
  const state = stateOn(at, params);
  const place = { ...at, state };
  const { holds, hold } = useHeld(`${screen}/${state}`, params);
  const { shown, same, unchanged } = drawnAt(place, holds);
  const focus = focusOf(place, shown, params);
  const direction = directions.find((d) => d.id === focus);
  // A used or closed one is not among the variants: it is shown alone.
  const { against, overlay, closed, alone, way } = wayIn(params, shown, focus, direction);
  const run = alone && params.get('run') === '1';
  // A closed one in view may have a screen of its own.
  const screens = screenList(design, closed && direction ? [...open, direction] : open);
  const ways = useWays({ today, screen, focus, closed, alone, hold });
  return {
    ...ways,
    look: lookOf(design, params, useTheme()),
    open,
    /** The open ones drawn at this state, and those that change the screen but look the same here. */
    shown,
    same,
    unchanged,
    compared,
    state,
    hold,
    screens,
    screen: screens.find((s) => s.id === screen),
    focus,
    direction,
    /** The link names one that there is not. */
    gone: focus !== TODAY && !direction,
    closed,
    alone,
    run,
    way,
    /** Swipe or Difference, and the variant laid over today's design. */
    overlay,
    against,
  };
}

export type VariantsView = ReturnType<typeof useVariantsView>;
