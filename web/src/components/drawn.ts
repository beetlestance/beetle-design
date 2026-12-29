/* Whether a view that is being drawn under the old one (Held.tsx) is all there but for its pictures:
   those come in over a quiet fill (pictures.ts), and no press waits for one. */

/** The longest what was on screen stays after a press: longer reads as slow. */
export const CAP = 250;
/** Longer where the new view stands in the old one's place, which is the same page till then. */
export const CAP_IN_PLACE = 600;

/** What says by itself that it is on its way; a picture of a problem on Checks is not waited for. */
const WAITING = '[data-pending]:not(.ck-shot, .ck-shot *), main[role="status"], main .msg-going';

/** What is in `view` and not in a view it keeps, which has no box. */
export const onView = (view: Element, selector: string) =>
  [...view.querySelectorAll(selector)].filter((one) => one.getClientRects().length > 0);

export const drawn = (view: Element): boolean => onView(view, 'main').length > 0 && onView(view, WAITING).length === 0;
