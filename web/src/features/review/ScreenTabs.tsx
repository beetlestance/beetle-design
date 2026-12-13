import { useSearchParams } from 'react-router-dom';

export type Screen = 'review' | 'matrix';

const BUILT: [Screen, string, string][] = [
  ['review', 'Review', 'Review: one case at a time (1)'],
  ['matrix', 'Matrix', 'Matrix: every case at once (2)'],
];
const LATER = ['Coverage', 'Findings'];

/** The screen in the link: `?view=matrix` is Matrix, no `view` is Review. The case, shot and
    revision stay in the link, so switching keeps the place. */
export function useScreen(): [Screen, (screen: Screen, change?: Record<string, string | undefined>) => void] {
  const [params, setParams] = useSearchParams();
  const screen: Screen = params.get('view') === 'matrix' ? 'matrix' : 'review';
  const go = (next: Screen, change: Record<string, string | undefined> = {}) => {
    const search = new URLSearchParams(params);
    for (const [k, v] of Object.entries({ ...change, view: next === 'matrix' ? 'matrix' : undefined })) {
      if (v === undefined) search.delete(k);
      else search.set(k, v);
    }
    // A push, not a replace: Back returns to the screen before.
    setParams(search);
  };
  return [screen, go];
}

/** The middle pill: the four screens. Coverage and Findings are shown, disabled, so the layout
    does not change when they arrive. */
export function ScreenTabs() {
  const [screen, go] = useScreen();
  return (
    <div className="rv-tabs" role="tablist" aria-label="Screens">
      {BUILT.map(([id, name, title]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={screen === id}
          aria-controls="review-main"
          className="tab"
          title={title}
          onClick={() => screen !== id && go(id)}
        >
          {name}
        </button>
      ))}
      {LATER.map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          aria-selected="false"
          className="tab"
          disabled
          title={`${name}: not built yet`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
