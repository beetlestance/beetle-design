/* What a stage's frame is known by. */
import { useRef } from 'react';

/** A new screen starts a new frame, without the last one's result. Play keeps its frame, so that one
    screen can move into the next, and starting or ending Play keeps it too. */
export function useFrameKey(screen: string, run: boolean): number {
  const at = useRef({ screen, key: 0 });
  if (at.current.screen !== screen) at.current = { screen, key: at.current.key + (run ? 0 : 1) };
  return at.current.key;
}
