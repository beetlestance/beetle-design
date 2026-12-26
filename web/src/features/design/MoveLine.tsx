/* The move a comment keeps: said in a line, with the way to see it again where there is Play. */
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import type { Design } from './model.js';
import { moveSaid, unshown, useStillness, type Move } from './moves.js';
import type { Play } from './usePlay.js';

export function MoveLine({ design, move, play }: { design: Design; move: Move; play: Play | undefined }) {
  const still = useStillness();
  const off = still ?? unshown(design, move);
  return (
    <p className="cm-move">
      {moveSaid(design, move)}
      {play && (
        <button
          type="button"
          className="icon-btn"
          aria-label="Show the move again"
          aria-disabled={off === undefined ? undefined : true}
          {...tip(off === undefined ? 'Show the move again' : `Show the move again: ${off}`)}
          onClick={() => off === undefined && play.show(move)}
        >
          <Icon name="replay" />
        </button>
      )}
    </p>
  );
}
