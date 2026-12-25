import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Screen } from './ScreenTabs.js';
import { useReviewKeys, type KeyMap } from './useReviewKeys.js';
import { useShortcutSettings } from '../../components/settings.js';
import { keyCaps, type ShortcutSettings } from '../../components/shortcuts.js';

/** The part of Review a guide step explains; the layer carries it as `data-part`. */
export type GuidePart = 'path' | 'tabs' | 'loop' | 'stage' | 'dock';

export interface Step {
  part: GuidePart;
  title: string;
  text: string;
  keys: [key: string, does: string][];
}

/** The viewer plan's first-use guide: path, screens, review loop, screenshot, dock. */
export const STEPS: Step[] = [
  {
    part: 'path',
    title: 'Where you are',
    text: 'Home, the project and its revision, then the case, or its screen when the project has a design. Case details hold its note and every problem.',
    keys: [['i', 'case details']],
  },
  {
    part: 'tabs',
    title: 'What you are looking at',
    text: 'Review shows one case at a time. Matrix, Findings and Coverage show the whole project. Help, the ? button, also has the keyboard shortcuts and Show labels.',
    keys: [
      ['1–4', 'switch screens'],
      ['?', 'this guide'],
    ],
  },
  {
    part: 'loop',
    title: 'What to do next',
    text: 'Comments, then previous, the position (which opens All cases) and next. A comment asks for changes; Approve asks first when comments are open.',
    keys: [
      ['j k', 'next, previous'],
      ['l', 'all cases'],
      ['t', 'comments'],
      ['a', 'approve'],
    ],
  },
  {
    part: 'stage',
    title: 'The screenshot',
    text: 'Click it to pin a comment to that spot. Nothing around it tints or resizes it, this guide included.',
    keys: [
      ['c', 'comment'],
      ['f', 'focus mode'],
    ],
  },
  {
    part: 'dock',
    title: 'How you see it',
    text: 'Skin, viewport, comparison, size and the surround. Pinch the screenshot, or scroll with Ctrl or ⌘ held, to zoom it. Unpin the dock to let it hide.',
    keys: [
      ['s v', 'skin, viewport'],
      ['b', 'comparison'],
      ['+ −', 'zoom in, out'],
      ['0 ⇧0', 'fit, 1:1'],
      ['g', 'surround'],
      ['p', 'pin the dock'],
    ],
  },
];

/** Where the narrow layout starts: the screens are in the More menu, so the tabs step points at its
    button (guide.css) and says so. */
const NARROW = '(max-width: 760px)';
const subscribeNarrow = (changed: () => void) => {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(NARROW);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};
const narrowNow = () => typeof window.matchMedia === 'function' && window.matchMedia(NARROW).matches;

/** What a step says on a narrow window, where its part has moved: only the screens step changes. */
const NARROW_TEXT: Partial<Record<GuidePart, { title: string; text: string }>> = {
  tabs: {
    title: 'Screens are in this menu',
    text: 'The ⋯ button holds the screens: Review shows one case at a time; Matrix, Findings and Coverage show the whole project. It also has the Guide, Keyboard shortcuts and Show labels.',
  },
};

/** The step as this window words it. Only the screenshot guide words a step again when narrow. */
function useStep(at: number, steps: Step[]): Step | undefined {
  const narrow = useSyncExternalStore(subscribeNarrow, narrowNow, () => false);
  const step = steps[at];
  return step && narrow && steps === STEPS ? { ...step, ...NARROW_TEXT[step.part] } : step;
}

/** Matrix, Coverage and Findings open the guide at its second step, the screens. */
const SCREENS_STEP = 1;

/** Parts only Review has; elsewhere their steps say so, and nothing is ringed. */
const REVIEW_ONLY = new Set<GuidePart>(['loop', 'stage', 'dock']);

const SEEN_KEY = 'beetle-design.review.guide';

function seen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === 'seen';
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, 'seen');
  } catch {
    // Blocked storage: the guide may show again next time, which does no harm.
  }
}

/** The guide's step, shown once per browser on the first Review with a case, and again on `?`
    from `first`. Closing returns focus to where it was. */
export function useGuide(ready: boolean, first = 0, steps: Step[] = STEPS) {
  const [step, setStep] = useState<number>();
  const returnTo = useRef<HTMLElement | null>(null);
  const open = useCallback(() => {
    returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    markSeen();
    setStep(first);
  }, [first]);
  useEffect(() => {
    if (ready && !seen()) open();
  }, [ready, open]);
  useEffect(() => {
    if (step !== undefined) return;
    returnTo.current?.focus();
    returnTo.current = null;
  }, [step]);
  const go = (delta: number) =>
    setStep((at) => (at === undefined ? at : Math.min(steps.length - 1, Math.max(0, at + delta))));
  return {
    step,
    part: step === undefined ? undefined : steps[step]?.part,
    steps,
    open,
    close: () => setStep(undefined),
    go,
  };
}

export type GuideState = ReturnType<typeof useGuide>;

/** While the guide is open only its own keys work: next and back, `?` and Escape to close. */
export const guideKeys = (guide: GuideState): KeyMap => ({
  j: () => guide.go(1),
  k: () => guide.go(-1),
  '?': guide.close,
  Escape: guide.close,
});

/** The guide on Matrix, Coverage and Findings: it never opens by itself; `?` or the pill's button
    opens it at the screens step, after `beforeOpen` (which closes what is open). */
export function useScreenGuide(keys: KeyMap, beforeOpen?: () => void) {
  const guide = useGuide(false, SCREENS_STEP);
  const open = () => {
    beforeOpen?.();
    guide.open();
  };
  useReviewKeys(guide.step === undefined ? { ...keys, '?': open } : guideKeys(guide));
  return { guide, open };
}

/** The steps write keys as shown; these are their names in the shortcut settings. */
const TOKEN: Record<string, string> = { '1–4': '1', '−': '-', '⇧0': 'Shift+0' };

/** A step's key as it is pressed now: changed, with Alt and Shift, or none when it is off. */
function capsOf(token: string, settings: ShortcutSettings): string[] | undefined {
  const key = TOKEN[token] ?? token;
  return keyCaps(key, settings)?.map((cap) => (cap === key ? token : cap));
}

function Keys({ keys }: { keys: Step['keys'] }) {
  const settings = useShortcutSettings();
  const lines = keys
    .map(([key, does]) => ({ key, does, caps: key.split(' ').flatMap((k) => capsOf(k, settings) ?? []) }))
    .filter((line) => line.caps.length > 0);
  return (
    <ul className="guide-keys">
      {lines.map(({ key, does, caps }) => (
        <li key={key}>
          {caps.map((k, i) => (
            <kbd key={`${k}-${i}`}>{k}</kbd>
          ))}
          <span>{does}</span>
        </li>
      ))}
    </ul>
  );
}

/** The last step's button: back to the screen the guide opened on. */
const DONE: Record<Screen, string> = {
  review: 'Start reviewing',
  matrix: 'Back to Matrix',
  coverage: 'Back to Coverage',
  findings: 'Back to Findings',
};

/** One step: a card beside the part it explains. Everything else in the chrome is dimmed and
    inert; the screenshot is never covered or tinted (decision 012). Away from Review, a step about
    a part only Review has says so. */
export function Guide({ guide, screen = 'review' }: { guide: GuideState; screen?: Screen }) {
  const onReview = screen === 'review';
  const primary = useRef<HTMLButtonElement>(null);
  const at = guide.step ?? 0;
  const step = useStep(at, guide.steps);
  const last = at === guide.steps.length - 1;
  // Focus moves in the same commit that shows the step, not after paint: a key pressed or a
  // check made as the card appears always finds focus on the step's button.
  useLayoutEffect(() => {
    primary.current?.focus();
  }, [guide.step]);
  if (guide.step === undefined || !step) return null;
  return (
    <section
      className={`guide guide-at-${step.part}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      aria-describedby="guide-step"
    >
      <h2 id="guide-title" className="sr-only">
        Guide
      </h2>
      <div id="guide-step" aria-live="polite">
        <p className="guide-count">
          Step {at + 1} of {guide.steps.length}
        </p>
        <h3 className="guide-title">{step.title}</h3>
        {!onReview && REVIEW_ONLY.has(step.part) && <p className="guide-where">On the Review screen.</p>}
        <p>{step.text}</p>
        <Keys keys={step.keys} />
      </div>
      <div className="guide-foot">
        <button type="button" className="btn ghost" onClick={guide.close}>
          Skip
        </button>
        <span className="guide-gap" />
        {at > 0 && (
          <button type="button" className="btn ghost" onClick={() => guide.go(-1)}>
            Back
          </button>
        )}
        <button ref={primary} type="button" className="btn" onClick={last ? guide.close : () => guide.go(1)}>
          {last ? DONE[screen] : 'Next'}
        </button>
      </div>
    </section>
  );
}
