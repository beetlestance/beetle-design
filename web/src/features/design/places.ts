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

export function placedIn(design: Design, comment: DesignComment): Placed {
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
