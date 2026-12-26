/* What the link says of Compare on variants: the variant in focus and whether it is shown alone,
   then the state and the look every variant is drawn in. */
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../components/Theme.js';
import { lookOf, NO_COMPARE, screenPath, useQueryChange, withQuery, type Change } from '../design/view.js';
import type { ReadyWorkspace } from '../design/workspace.js';
import type { Direction } from './data.js';
import { screenList } from './model.js';

export const TODAY = 'today';

export function useVariantsView(today: ReadyWorkspace, directions: readonly Direction[], screen: string) {
  const [params, change] = useQueryChange();
  const navigate = useNavigate();
  const { project, design } = today;
  const open = directions.filter((d) => d.state === 'open');
  const focus = params.get('direction') ?? open[0]?.id ?? TODAY;
  const direction = directions.find((d) => d.id === focus);
  // A used or closed one is not among the variants: it is shown alone.
  const closed = direction !== undefined && direction.state !== 'open';
  const alone = closed || params.get('one') === '1';
  const run = alone && params.get('run') === '1';
  // A closed one in view may have a screen of its own.
  const screens = screenList(design, closed ? [...open, direction] : open);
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
    screens,
    screen: screens.find((s) => s.id === screen),
    focus,
    direction,
    /** The link names one that there is not. */
    gone: focus !== TODAY && !direction,
    closed,
    alone,
    run,
    go,
    /** Puts one in focus, its comments open. */
    onFocus: (id: string) => change({ direction: id, panel: 'comments', ...another }),
    show: (id: string) => change({ direction: id, one: '1', ...another }, false),
    /** Back to all of them. */
    all: () => change({ one: undefined, run: undefined, ...(closed ? { direction: undefined } : {}), ...another }),
    /** Leaves Compare. A screen only a variant has is left for the entry screen. */
    stop: () => {
      const own = design.screens.some((s) => s.id === screen);
      const query = withQuery(params, own ? NO_COMPARE : { ...NO_COMPARE, state: undefined }).toString();
      void navigate(`${screenPath(project, own ? screen : design.file.entry)}${query && `?${query}`}`);
    },
  };
}

export type VariantsView = ReturnType<typeof useVariantsView>;
