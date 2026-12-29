/* Play on variants has no Motion panel: `y` shows the last move again, as a comment's move is. */
import { useReviewKeys } from '../review/useReviewKeys.js';
import { unshown, useStillness } from '../design/moves.js';
import type { Play } from '../design/usePlay.js';

export function useReplayKey(play: Play, run: boolean) {
  const still = useStillness();
  const { last } = play;
  const replay = () => last && (still ?? unshown(play.design, last)) === undefined && play.show(last);
  useReviewKeys(run ? { y: replay } : {});
}
