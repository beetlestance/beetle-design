/* Whether a view that is being drawn under the old one (Held.tsx) is all there but for its pictures:
   those come in over a quiet fill (pictures.ts), and no press waits for one. */

/** The longest what was on screen stays after a press: longer reads as slow. */
export const CAP = 250;
/** Longer where the new view stands in the old one's place, which is the same page till then. */
export const CAP_IN_PLACE = 600;

/** What says by itself that it is on its way; a picture of a problem on Checks is not waited for. */
const WAITING = '[data-pending]:not(.ck-shot, .ck-shot *), main[role="status"], main .msg-going';

export const drawn = (view: Element): boolean => view.querySelector('main') !== null && !view.querySelector(WAITING);
