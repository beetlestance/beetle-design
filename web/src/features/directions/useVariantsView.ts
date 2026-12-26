/* What the link says of Compare on variants: the variant in focus and whether it is shown alone,
   then the state and the look every variant is drawn in. */
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import type { LiveWay } from '../review/compare/modes.js';
import { lookOf, NO_COMPARE, overlayOf, screenPath, useQueryChange, withQuery, type Change } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Direction } from './data.js';
import { screenList } from './model.js';

export const TODAY = 'today';

/** The open variants on a screen, and the one the link puts in focus. */
function focusOf(open: Direction[], params: URLSearchParams, screen: string) {
  const asked = params.get('direction');
  // Those that change this screen, and one a comment's link names.
  const shown = open.filter((d) => d.differs.includes(screen) || (d.id === asked && params.has('comment')));
  // One in focus that does not change the screen gives way, unless it is the one shown alone.
  const passed = params.get('one') !== '1' && open.some((d) => d.id === asked && !shown.includes(d));
  return { shown, focus: (passed ? null : asked) ?? shown[0]?.id ?? TODAY };
}

/** How the variants are compared: one over today's design (`way` in the link, the one in focus, or
    the first shown when today's design is), one alone (`one=1`), or side by side. */
function wayIn(params: URLSearchParams, { shown, focus }: ReturnType<typeof focusOf>, direction?: Direction) {
  const closed = direction !== undefined && direction.state !== 'open';
  // With no variant to lay over today's design, the link's way says nothing.
  const against = focus === TODAY ? shown[0] : direction;
  const overlay = against && overlayOf(params);
  const alone = !overlay && (closed || params.get('one') === '1');
  const way: LiveWay = overlay ?? (alone ? 'alone' : 'beside');
  return { against, overlay, closed, alone, way };
}

export function useVariantsView(today: ReadyWorkspace, directions: readonly Direction[], screen: string) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const { project, design } = today;
  const open = directions.filter((d) => d.state === 'open');
  const { shown, focus } = focusOf(open, params, screen);
  const direction = directions.find((d) => d.id === focus);
  // A used or closed one is not among the variants: it is shown alone.
  const { against, overlay, closed, alone, way } = wayIn(params, { shown, focus }, direction);
  const run = alone && params.get('run') === '1';
  // A closed one in view may have a screen of its own.
  const screens = screenList(design, closed && direction ? [...open, direction] : open);
  const another: Change = { comment: undefined, finding: undefined };
  /** Another screen or state, with everything else as it is. */
  const go = (id: string, state?: string) => {
    if (id === screen) return change({ state, ...another });
    const query = withQuery(params, { state, ...another }).toString();
    void navigate(`${screenPath(project, id)}?${query}`);
  };
  return {
    params,
    change,
    look: lookOf(design, params, useTheme()),
    open,
    /** The open ones on this screen. */
    shown,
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
    setWay: (next: LiveWay) => {
      const leave = next === 'beside' && closed;
      change({
        way: next === 'swipe' || next === 'diff' ? next : undefined,
        one: next === 'alone' ? '1' : undefined,
        ...(next === 'alone' || leave ? { direction: leave ? undefined : focus } : {}),
        run: undefined,
        ...another,
      });
    },
    go,
    /** Puts one in focus, its comments open. */
    onFocus: (id: string) => change({ direction: id, panel: 'comments', ...another }),
    show: (id: string) => change({ direction: id, one: '1', way: undefined, ...another }, false),
    /** Back to all of them. */
    all: () =>
      change({
        one: undefined,
        way: undefined,
        run: undefined,
        ...(closed ? { direction: undefined } : {}),
        ...another,
      }),
    /** Leaves Compare. A screen only a variant has is left for the entry screen. */
    stop: () => {
      const own = design.screens.some((s) => s.id === screen);
      const query = withQuery(params, own ? NO_COMPARE : { ...NO_COMPARE, state: undefined }).toString();
      void navigate(`${screenPath(project, own ? screen : design.file.entry)}${query && `?${query}`}`);
    },
  };
}

export type VariantsView = ReturnType<typeof useVariantsView>;
