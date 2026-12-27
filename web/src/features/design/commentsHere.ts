/* Which comments the right panel lists: those of the state on view, of the whole screen, or of the
   component or Stylesheet page on the stage. Pure. */
import { onAScreen } from '@beetle-design/contracts';
import { strays, type Placed } from './places.js';
import type { OnPage } from './useReviewing.js';

/** Whether a comment counts on the state: it was made there, or its fix says the answer is there. */
export const onState = ({ comment, spot }: Placed, screen: string, state: string) =>
  [comment, spot].some((at) => at.screen === screen && at.state === state);

export interface Shown {
  screen: string;
  state: string;
  /** The screen's states, the first the default; undefined where all of its comments are shown. */
  states: string[] | undefined;
  page: OnPage | undefined;
  /** The components on the stage. */
  components: string[] | undefined;
}

type OnState = Pick<Shown, 'screen' | 'state'> & { states: string[] };

/** Whether a comment of the screen is listed on the state: it counts there, or its own state is gone
    and this is the default one. */
const shownOn = (placed: Placed, { screen, state, states }: OnState) =>
  onState(placed, screen, state) || strays(placed, states, state);

/** The states of its screen a comment is listed on. */
export const statesShowing = (placed: Placed, states: string[]) =>
  states.filter((state) => shownOn(placed, { screen: placed.spot.screen, state, states }));

/** A screen's comments by its states, each with the number its pin has on its own state; none for one
    on a part that is gone. */
export function numbered(own: Placed[], screen: string, states: string[]) {
  const on = (state: string) => own.filter((p) => !p.lacks && shownOn(p, { screen, state, states }));
  const stateOf = ({ spot }: Placed) => (states.includes(spot.state) ? spot.state : (states[0] ?? ''));
  return own
    .map((placed) => ({ placed, state: stateOf(placed) }))
    .map((item) => ({ ...item, n: item.placed.lacks ? undefined : on(item.state).indexOf(item.placed) + 1 }))
    .sort((a, b) => states.indexOf(a.state) - states.indexOf(b.state));
}

/** The page's or the component's comments, or else those of the state; `all` has those of what is
    gone. */
export function commentsFor(all: Placed[], { screen, state, states, page, components }: Shown) {
  const alone = page
    ? all.filter(page.holds)
    : components && all.filter((p) => components.includes(p.comment.component ?? ''));
  if (alone) return { here: alone.filter((p) => p.lacks !== 'screen'), said: [], all, own: [] };
  const screens = all.filter((p) => onAScreen(p.comment));
  const said = screens.filter((p) => onState(p, screen, state));
  const own = screens.filter((p) => p.lacks !== 'screen' && p.spot.screen === screen);
  const here = states ? own.filter((p) => shownOn(p, { screen, state, states })) : own;
  return { here, said, all, own };
}
