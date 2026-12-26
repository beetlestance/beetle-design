/* Where each comment is in the version on screen: where its fix says the answer is now, else where
   it was made; and whether that version still has the screen and the element. */
import type { DesignComment } from '@beetle-design/contracts';
import { tagOf } from './elements.js';
import type { Design } from './model.js';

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
}

export const isUnfixed = (c: DesignComment) => c.status === 'open' || c.status === 'reopened';

export const isResolved = ({ comment }: Placed) => comment.status === 'resolved';

const hasScreen = (design: Design, id: string) => design.screens.some((s) => s.id === id);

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
  return { comment, spot: { screen: comment.screen, state: comment.state, element }, moved: false, lacks };
}

export function placedIn(design: Design, comment: DesignComment): Placed {
  if (comment.component !== undefined) return onComponent(design, comment, comment.component);
  const place = comment.resolution?.place;
  // A version from before the fix may lack the new place: the comment is then where it was made.
  if (place && hasScreen(design, place.screen) && tagOf(design, place.element) !== undefined) {
    const { screen, state, element } = place;
    const moved =
      screen !== comment.screen || element.id !== comment.element.id || element.file !== comment.element.file;
    return { comment, spot: { screen, state, element: { ...element, fx: 0.5, fy: 0.5 } }, moved, lacks: undefined };
  }
  const { screen, state, element } = comment;
  const lacks = !hasScreen(design, screen) ? 'screen' : tagOf(design, element) === undefined ? 'element' : undefined;
  return { comment, spot: { screen, state, element }, moved: false, lacks };
}
