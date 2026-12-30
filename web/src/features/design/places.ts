/* Where each comment is in the version on screen: where its fix says the answer is now, else where
   it was made; and whether that version still has the screen and the element. */
import type { DesignComment } from '@beetle-design/contracts';
import { tagOf } from './elements.js';
import { listedAt, rowIn } from './listRows.js';
import type { Design } from './model.js';
import { styleHeld } from './stylesheet/comments.js';

export interface Spot {
  screen: string;
  state: string;
  element: DesignComment['element'];
}

export interface Placed {
  comment: DesignComment;
  spot: Spot;
  /** It is somewhere else than where it was made. */
  moved: boolean;
  /** What this version no longer has of its place. */
  lacks: 'screen' | 'element' | undefined;
  /** It is on a list's row, and the list has no such row any more. */
  noRow?: boolean;
}

export const isUnfixed = (c: DesignComment) => c.status === 'open' || c.status === 'reopened';

export const isResolved = ({ comment }: Placed) => comment.status === 'resolved';

/** A comment on a state its screen has no more shows on the default one, the first of `states`. */
export const strays = ({ spot }: Placed, states: string[], state: string) =>
  state === states[0] && !states.includes(spot.state);

const hasScreen = (design: Design, id: string) => design.screens.some((s) => s.id === id);

/** The screen and state a comment was made on; empty for one made where there was no screen. */
const madeAt = ({ screen = '', state = '' }: DesignComment) => ({ screen, state });

/** A comment on a component is on its file, whatever becomes of the screen its drawing came from:
    where a fix in that file says, else where it was made. One whose component is gone is gone. */
function onComponent(design: Design, comment: DesignComment, component: string): Placed {
  const fixed = comment.resolution?.place?.element;
  const file = comment.element.file;
  const moved = fixed?.file === file && fixed.id !== comment.element.id && tagOf(design, fixed) !== undefined;
  const element = moved ? { ...fixed, fx: 0.5, fy: 0.5 } : comment.element;
  const lacks = !Object.hasOwn(design.components, component)
    ? 'screen'
    : tagOf(design, element) === undefined
      ? 'element'
      : undefined;
  return { comment, spot: { ...madeAt(comment), element }, moved: false, lacks };
}

/** A comment on the Stylesheet stays on its token or motion; one whose token or motion is gone is
    gone. */
function onStyle(design: Design, comment: DesignComment, style: NonNullable<DesignComment['style']>): Placed {
  const lacks = styleHeld(design, style) ? undefined : ('screen' as const);
  return { comment, spot: { ...madeAt(comment), element: comment.element }, moved: false, lacks };
}

/** The element a fix names. One that is the element the comment is on leaves it on its row. */
function fixedAt({ element: made }: DesignComment, element: { file: string; id: string }, moved: boolean) {
  const row = moved ? undefined : made.row;
  return { ...element, fx: 0.5, fy: 0.5, ...(row && { row }) };
}

/** A comment on a screen: where its fix says, else where it was made. */
function onItsScreen(design: Design, comment: DesignComment): Placed {
  const place = comment.resolution?.place;
  // A version from before the fix may lack the new place: the comment is then where it was made.
  if (place && hasScreen(design, place.screen) && tagOf(design, place.element) !== undefined) {
    const { screen, state, element } = place;
    const moved =
      screen !== comment.screen || element.id !== comment.element.id || element.file !== comment.element.file;
    const now = fixedAt(comment, element, moved);
    return { comment, spot: { screen, state, element: now }, moved, lacks: undefined };
  }
  const { element } = comment;
  const { screen, state } = madeAt(comment);
  const lacks = !hasScreen(design, screen) ? 'screen' : tagOf(design, element) === undefined ? 'element' : undefined;
  return { comment, spot: { screen, state, element }, moved: false, lacks };
}

/** A comment on a list's row: on the row with its text, else on the one at its number; where there
    is neither it has moved. */
function onRow(design: Design, placed: Placed): Placed {
  const { spot, comment, moved, lacks } = placed;
  const { row } = spot.element;
  if (!row || moved || lacks) return placed;
  const listed = listedAt(design, spot.element, {
    screen: spot.screen,
    state: spot.state,
    profile: comment.look.profile,
  });
  const index = rowIn(listed, row, true);
  if (index === undefined) return { ...placed, moved: true, noRow: true };
  const element = { ...spot.element, row: { ...row, number: index + 1 } };
  return { ...placed, spot: { ...spot, element } };
}

export function placedIn(design: Design, comment: DesignComment): Placed {
  if (comment.style) return onStyle(design, comment, comment.style);
  const { component } = comment;
  const placed = component === undefined ? onItsScreen(design, comment) : onComponent(design, comment, component);
  return onRow(design, placed);
}
