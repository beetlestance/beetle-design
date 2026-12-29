/* The motion tools for the screen on the stage: Play's, or Inspect's with what it asks. */
import { useReviewKeys } from '../review/useReviewKeys.js';
import { movesInto } from './movesInto.js';
import { placeSaid } from './moves.js';
import type { Design } from './model.js';
import type { Inspecting } from './useInspect.js';
import type { MotionAsk } from './motionLink.js';
import { useMotion } from './useMotion.js';
import type { Ahead } from './useInteractionPlay.js';

function askedOf(design: Design, screen: string, { chosen, page }: Inspecting): MotionAsk | undefined {
  if (chosen) return { part: { file: chosen.file, id: chosen.id, copy: chosen.copy }, moves: [] };
  return page ? { part: null, moves: movesInto(design, screen) } : undefined;
}

export function useMotionHere(
  design: Design,
  at: { screen: string; state: string; run: boolean; turn: number; ahead?: Ahead | undefined },
  inspect: Inspecting,
) {
  const mode = at.run ? 'play' : inspect.on ? 'inspect' : undefined;
  const of = mode === 'inspect' ? askedOf(design, at.screen, inspect) : undefined;
  const motion = useMotion(mode, placeSaid(design, at), of, at.turn);
  // Play's `y` is the panel's Replay, shown or not.
  useReviewKeys(mode === 'play' ? { y: motion.replay } : {});
  return { ...motion, ahead: mode === 'play' ? at.ahead : undefined };
}

export type MotionHere = ReturnType<typeof useMotionHere>;
