/* The move from one screen to the next: the old page and the new drawn together as a view
   transition of this document, the new one arriving with a motion of the design. Where the motion
   has a partner named `<name>-out`, the old page leaves with it. With reduced motion, or where the
   browser has no view transitions, the new page is just drawn. */
import { isMotionName } from '@beetle-design/contracts/links';

const PLAYED = 'var(--motion-move, 240ms) var(--motion-ease, ease) both';

const rules = (name: string) => `
::view-transition-group(root) { animation: none }
::view-transition-old(root), ::view-transition-new(root) { mix-blend-mode: normal }
::view-transition-old(root) { animation: ${name}-out ${PLAYED} }
::view-transition-new(root) { animation: ${name} ${PLAYED} }`;

/** Draws the next page with `name`'s motion; `draw` runs a moment later when it moves. `tools`:
    the motion tools want the move even where the reader asks for less motion, and end it. */
export function moveIn(name: string | undefined, draw: () => void, tools = false): ViewTransition | undefined {
  const still = !tools && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (name === undefined || !isMotionName(name) || still || !('startViewTransition' in document)) {
    draw();
    return undefined;
  }
  document.getElementById('bd-move')?.remove();
  const style = document.createElement('style');
  style.id = 'bd-move';
  style.textContent = rules(name);
  document.head.append(style);
  const transition = document.startViewTransition(draw);
  // A newer move ends this one early, which is not a fault.
  transition.ready.catch(() => undefined);
  void transition.finished.finally(() => style.remove());
  return transition;
}
