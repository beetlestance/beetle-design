import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { KeyMap } from './useReviewKeys.js';
import { VIEWS } from '../design/views.js';
import { ViewBar } from '../sides/ViewBar.js';
import { LEFT_BEHIND, type CasePlace } from '../sides/links.js';

export type Screen = 'review' | 'matrix' | 'checks';

/** A design's views but Directions, which only a design has: the same words on both sides. */
export const SCREENS = VIEWS.filter((view): view is [Screen, string, string] => view[0] !== 'directions');

/** Findings and Coverage were screens of their own; their links open Checks. */
const FORMER = new Set(['findings', 'coverage']);

const screenOf = (view: string | null): Screen =>
  FORMER.has(view ?? '') ? 'checks' : (SCREENS.find(([id]) => id !== 'review' && id === view)?.[0] ?? 'review');

/** Applies `change` to the link's query: a value sets the key, `undefined` removes it. */
export function withChange(params: URLSearchParams, change: Record<string, string | undefined>): URLSearchParams {
  const search = new URLSearchParams(params);
  for (const [k, v] of Object.entries(change)) {
    if (v === undefined) search.delete(k);
    else search.set(k, v);
  }
  return search;
}

/** The query that opens a case, shot or finding in Review, keeping the revision. */
export function reviewSearch(
  params: URLSearchParams,
  at: { case: string; shot?: string | undefined; finding?: string | undefined },
): string {
  const search = withChange(params, {
    ...LEFT_BEHIND,
    view: undefined,
    case: at.case,
    shot: at.shot,
    finding: at.finding,
  });
  return `?${search.toString()}`;
}

/** The screen in the link: `?view=matrix` or `checks`; no `view` is Review. The
    case, shot and revision stay in the link, so switching keeps the place. */
export function useScreen(): [Screen, (screen: Screen, change?: Record<string, string | undefined>) => void] {
  const [params, setParams] = useSearchParams();
  const screen = screenOf(params.get('view'));
  const go = (next: Screen, change: Record<string, string | undefined> = {}) =>
    // A push, not a replace: Back returns to the screen before.
    setParams(withChange(params, { ...LEFT_BEHIND, ...change, view: next === 'review' ? undefined : next }));
  return [screen, go];
}

/** Keys `1` to `3` switch screens, from every screen; the current one's key does nothing. */
export function screenKeys(current: Screen, go: (screen: Screen) => void): KeyMap {
  return Object.fromEntries(SCREENS.map(([id], i) => [String(i + 1), id === current ? () => undefined : () => go(id)]));
}

/** The implementation's `ViewBar`. A project with a design too opens `at` there. */
export function ScreenTabs(props: {
  onGuide?: (() => void) | undefined;
  at?: CasePlace | undefined;
  /** Review's comments and findings; the other views have none. */
  talk?: ReactNode;
}) {
  const { onGuide, at, talk } = props;
  const [screen, go] = useScreen();
  return (
    <ViewBar
      place={{ side: 'implementation', view: screen, at }}
      views={VIEWS}
      view={screen}
      off={{ directions: 'they are of the design alone' }}
      onView={(view) => view !== 'directions' && go(view)}
      main="review-main"
      onGuide={onGuide}
      talk={talk}
    />
  );
}
