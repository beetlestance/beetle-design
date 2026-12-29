/* What the live page and the motion tools say to each other (frame/motion-protocol.ts): the tools'
   commands go through the frame that is drawing, what moved comes back from it. */
import { useEffect, type RefObject } from 'react';
import type { MotionFromFrame, MotionToFrame, Rate } from '../../../frame/motion-protocol.js';

type Unkeyed<T> = T extends unknown ? Omit<T, 'bd' | 'key'> : never;
export type MotionCommand = Unkeyed<MotionToFrame>;
export type MotionAsk = Omit<Extract<MotionToFrame, { type: 'motion-of' }>, 'bd' | 'key' | 'type'>;

export interface MotionLink {
  /** Set by the frame: sends to the page it has drawn. */
  post: RefObject<((command: MotionCommand) => void) | undefined>;
  heard: (message: MotionFromFrame) => void;
  rate: Rate;
  /** Inspect: the part, or the page, asked about. */
  of?: MotionAsk | undefined;
}

export const isMotion = (message: { type: string }): message is MotionFromFrame =>
  message.type === 'motion' || message.type === 'motion-at';

/** What a page just drawn is told: the speed its moves go at, and what Inspect asks. */
export function motionDrawn(motion: MotionLink | undefined) {
  if (!motion) return;
  const send = motion.post.current;
  if (motion.rate !== 1) send?.({ type: 'motion-rate', rate: motion.rate });
  if (motion.of) send?.({ type: 'motion-of', ...motion.of });
}

/** Lends the tools this frame's way to send, and asks anew when Inspect's question changes. */
export function useMotionWires(motion: MotionLink | undefined, send: (command: MotionCommand) => void) {
  const post = motion?.post;
  useEffect(() => {
    if (!post) return;
    post.current = send;
    return () => {
      post.current = undefined;
    };
  }, [post]);
  const asked = motion?.of && JSON.stringify(motion.of);
  useEffect(() => {
    if (motion?.of) send({ type: 'motion-of', ...motion.of });
  }, [asked]);
}
