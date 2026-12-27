/* `c` and Escape in Review, which while comparing with the design has two pictures to comment on. */
import type { ScreenState } from '../ReviewBody.js';
import { commentOff } from './useWithDesign.js';

export function commentKeys(state: ScreenState, closeAll: () => void) {
  const { sel, work, layers, against, designHand } = state;
  const comment = () => {
    const off = commentOff(state);
    const design = against.on ? designHand.current : undefined;
    if (off) work.say(`${off.why}.`);
    // One comment box at a time; without a screenshot the design is what there is to comment on.
    else if (design && !design.composing()) return sel.shot ? work.compose() : design.newComment();
    else if (!design) work.compose();
  };
  // Escape closes what is open over the comparison first, then stops comparing with the design. The
  // design's comment box closes by its own Escape, so its text is never dropped from outside it.
  const escape = () => {
    const design = designHand.current;
    const open = layers.panel || layers.focus || work.composer || design?.busy();
    if (!against.on || open) {
      design?.closeCard();
      closeAll();
    } else against.pick(undefined);
  };
  return { comment, escape };
}
