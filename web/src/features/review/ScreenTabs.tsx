import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ThemeButton } from '../../components/Theme.js';
import { useSearchParams } from 'react-router-dom';
import type { KeyMap } from './useReviewKeys.js';

export type Screen = 'review' | 'matrix' | 'coverage' | 'findings';

const SCREENS: [Screen, string, string][] = [
  ['review', 'Review', 'Review: one case at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every case at once (2)'],
  ['coverage', 'Coverage', 'Coverage: what is missing (3)'],
  ['findings', 'Findings', 'Findings: what the checks found (4)'],
];

const screenOf = (view: string | null): Screen =>
  SCREENS.find(([id]) => id !== 'review' && id === view)?.[0] ?? 'review';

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
    view: undefined,
    case: at.case,
    shot: at.shot,
    finding: at.finding,
  });
  return `?${search.toString()}`;
}

/** The screen in the link: `?view=matrix`, `coverage` or `findings`; no `view` is Review. The
    case, shot and revision stay in the link, so switching keeps the place. */
export function useScreen(): [Screen, (screen: Screen, change?: Record<string, string | undefined>) => void] {
  const [params, setParams] = useSearchParams();
  const screen = screenOf(params.get('view'));
  const go = (next: Screen, change: Record<string, string | undefined> = {}) =>
    // A push, not a replace: Back returns to the screen before.
    setParams(withChange(params, { ...change, view: next === 'review' ? undefined : next }));
  return [screen, go];
}

/** Keys `1` to `4` switch screens, from every screen; the current one's key does nothing. */
export function screenKeys(current: Screen, go: (screen: Screen) => void): KeyMap {
  return Object.fromEntries(SCREENS.map(([id], i) => [String(i + 1), id === current ? () => undefined : () => go(id)]));
}

/** The middle pill: the four screens, the theme, then the guide (`?`), on every screen so the pill
    keeps its width. Without `onGuide` (while the revision loads) the button is there but disabled. */
export function ScreenTabs({ onGuide }: { onGuide?: (() => void) | undefined }) {
  const [screen, go] = useScreen();
  return (
    <div className="rv-tabs" data-part="tabs">
      <div className="tab-list" role="tablist" aria-label="Screens">
        <Tabs screen={screen} go={go} />
      </div>
      <span className="vsep" aria-hidden="true" />
      <ThemeButton />
      <button
        type="button"
        className="icon-btn"
        aria-label="Guide"
        aria-haspopup="dialog"
        disabled={!onGuide}
        {...tip('Guide (?): what each part of the screen does')}
        onClick={onGuide}
      >
        <Icon name="help" />
      </button>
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
