/* A pinch belongs to the page it began on until the fingers lift. A board smaller than its stage
   stands in the middle, so it would shrink away from under the pointer: its page would then hear no
   more of the pinch, and the browser would zoom the window with the rest. So the boards stay where
   the fingers have them, and go to their places once the pointer moves. */
import { atOnce, EASE, seconds } from '../../components/motion.js';
import { anchorShift, type Anchor } from './zoom.js';

/** What the stage holds that has the box in it. */
function partOf(stage: HTMLElement, box: HTMLElement): HTMLElement {
  let part = box;
  while (part.parentElement && part.parentElement !== stage) part = part.parentElement;
  return part;
}

export function heldBoards() {
  let held: HTMLElement | undefined;

  const drop = () => {
    held?.style.removeProperty('translate');
    held = undefined;
  };

  /** Puts the anchored point back under the pointer: by scrolling, and the rest, while pinched, by
      moving the boards. */
  function put(stage: HTMLElement, box: HTMLElement, { anchor, pinched }: { anchor: Anchor; pinched: boolean }) {
    drop();
    const part = partOf(stage, box);
    for (const slide of part.getAnimations()) if (slide.id === 'held') slide.cancel();
    const { dx, dy } = anchorShift(anchor, box.getBoundingClientRect());
    stage.scrollLeft += dx;
    stage.scrollTop += dy;
    if (!pinched) return;
    const left = anchorShift(anchor, box.getBoundingClientRect());
    if (Math.hypot(left.dx, left.dy) < 0.1) return;
    held = part;
    part.style.translate = `${-left.dx}px ${-left.dy}px`;
  }

  /** The pinch is over: the boards go to their places. */
  function free() {
    const part = held;
    const from = part?.style.translate;
    drop();
    if (!part || !from || atOnce()) return;
    const timing = { duration: seconds('move') * 1000, easing: `cubic-bezier(${EASE.join()})`, id: 'held' };
    part.animate([{ translate: from }, { translate: '0px 0px' }], timing);
  }

  return { put, free, drop };
}
