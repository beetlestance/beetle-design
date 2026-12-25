import type { ReactNode } from 'react';
import { tip } from '../../components/HoverLabel.js';
import { ThemeButton } from '../../components/Theme.js';
import { useSearchParams } from 'react-router-dom';
import type { KeyMap } from './useReviewKeys.js';
import { HelpMenu } from './help/HelpMenu.js';
import { SideToggle } from '../sides/SideToggle.js';
import { LEFT_BEHIND, type CasePlace } from '../sides/links.js';

export type Screen = 'review' | 'matrix' | 'checks';

export const SCREENS: [Screen, string, string][] = [
  ['review', 'Review', 'Review: one case at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every case at once (2)'],
  ['checks', 'Checks', 'Checks: what was checked and what was found (3)'],
];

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

interface TabsProps {
  onGuide?: (() => void) | undefined;
  at?: CasePlace | undefined;
  /** The view's review loop or note, between the screens and the theme. */
  children?: ReactNode;
}

/** The top bar's second pill: the screens, the view's own controls, then the theme and Help
    (the guide, `?`). A project with a design too has the side first, which opens `at` there.
    Without `onGuide` (while the revision loads) Help is there but disabled. */
export function ScreenTabs({ onGuide, at, children }: TabsProps) {
  const [screen, go] = useScreen();
  return (
    <div className="rv-bar">
      <div className="rv-tabs" data-part="tabs">
        <SideToggle place={{ side: 'implementation', view: screen, at }} />
        <div className="tab-list" role="tablist" aria-label="Screens">
          <Tabs screen={screen} go={go} />
        </div>
      </div>
      {children}
      <div className="rv-end" data-part="tabs">
        <ThemeButton />
        <HelpMenu onGuide={onGuide} />
      </div>
    </div>
  );
}

function Tabs({ screen, go }: { screen: Screen; go: (screen: Screen) => void }) {
  return (
    <>
      {SCREENS.map(([id, name, title]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={screen === id}
          aria-controls="review-main"
          className="tab"
          {...tip(title)}
          onClick={() => screen !== id && go(id)}
        >
          {name}
        </button>
      ))}
    </>
  );
}
