/* The motion tools of Play and Inspect: what moved, which row the tools play, and how. Where the
   line is changes every frame, so it is held apart (`clock`) and drawn without a render. */
import { useLayoutEffect, useRef, useState } from 'react';
import type { MotionFromFrame, MotionPart, Rate } from '../../../frame/motion-protocol.js';
import type { MotionAsk, MotionCommand, MotionLink } from './motionLink.js';

export type MotionMode = 'play' | 'inspect' | undefined;

/** Where the line is, moving on by itself while the page plays. */
function makeClock() {
  let at = { playing: false, time: 0, rate: 1, since: 0 };
  const subscribers = new Set<() => void>();
  return {
    set: (next: { playing: boolean; time: number; rate: number }) => {
      at = { ...next, since: performance.now() };
      for (const tell of subscribers) tell();
    },
    now: () => at.time + (at.playing ? (performance.now() - at.since) * at.rate : 0),
    playing: () => at.playing,
    subscribe: (tell: () => void) => {
      subscribers.add(tell);
      return () => void subscribers.delete(tell);
    },
  };
}

export type Clock = ReturnType<typeof makeClock>;

interface Held {
  mode: MotionMode;
  parts: MotionPart[];
  /** The row the tools play; null for the whole move. */
  chosen: string | null;
  /** The Motion tab is the one on view, in Play. */
  tab: boolean;
  playing: boolean;
  /** The pick in Play's list it was heard after. */
  turn: number;
  /** Where the last move went from and to; absent where it stayed. */
  move?: { from: string; to: string } | undefined;
}

const none = (mode: MotionMode, turn = 0): Held => ({
  mode,
  turn,
  parts: [],
  chosen: null,
  tab: true,
  playing: false,
});

/** The place before this one, until a report takes it. */
function useCame(place: string, mode: MotionMode) {
  const came = useRef<{ here: string; from?: string | undefined; mode: MotionMode }>({ here: place, mode });
  useLayoutEffect(() => {
    const was = came.current;
    if (was.mode !== mode) came.current = { here: place, mode };
    else if (was.here !== place) came.current = { here: place, from: was.here, mode };
  }, [place, mode]);
  return () => {
    const { from, here } = came.current;
    came.current = { here, mode };
    return from === undefined ? undefined : { from, to: here };
  };
}

interface Said {
  loop: boolean;
  rate: Rate;
}

/** The tools' commands, on the row chosen. */
function toolsOf(held: Held, said: Said, send: (command: MotionCommand) => void, clock: Clock) {
  const go = (play: boolean, time: number | null, next: Partial<Said & { part: string | null }> = {}) =>
    send({ type: 'motion-do', part: held.chosen, loop: said.loop, rate: said.rate, ...next, play, time });
  return {
    replay: () => go(true, null),
    pause: () => go(false, clock.now()),
    seek: (time: number) => go(false, time),
    /** A change while it plays goes on from where it is. */
    change: (next: Partial<Said>) => {
      if (held.playing) go(true, clock.now(), next);
      else if (next.rate !== undefined) send({ type: 'motion-rate', rate: next.rate });
    },
  };
}

/** `turn` changes as an interaction is picked: what moved before is then another's. */
export function useMotion(mode: MotionMode, place: string, of?: MotionAsk, turn = 0) {
  const [kept, setHeld] = useState<Held>(() => none(mode, turn));
  const [said, setSaid] = useState<Said>({ loop: false, rate: 1 });
  const [clock] = useState(makeClock);
  const post = useRef<(command: MotionCommand) => void>(undefined);
  const taken = useCame(place, mode);
  const held =
    kept.mode !== mode ? none(mode, turn) : kept.turn !== turn ? { ...none(mode, turn), tab: kept.tab } : kept;
  if (kept !== held) setHeld(held);
  const set = (next: Partial<Held>) => setHeld((was) => ({ ...(was.mode === mode ? was : none(mode, turn)), ...next }));
  const send = (command: MotionCommand) => post.current?.(command);
  const heard = (message: MotionFromFrame) => {
    if (message.type === 'motion-at') {
      clock.set(message);
      set({ playing: message.playing });
      return;
    }
    clock.set({ playing: false, time: 0, rate: said.rate });
    const chosen = message.asked ? (message.parts[0]?.id ?? null) : null;
    set({ parts: message.parts, chosen, playing: false, move: message.asked ? undefined : taken() });
  };
  const tools = toolsOf(held, said, send, clock);
  const link: MotionLink | undefined = mode && { post, heard, rate: said.rate, of };
  return {
    ...held,
    ...said,
    ...tools,
    clock,
    link,
    setTab: (tab: boolean) => set({ tab }),
    choose: (chosen: string | null) => {
      if (chosen === held.chosen) return;
      clock.set({ playing: false, time: 0, rate: said.rate });
      set({ chosen, playing: false });
    },
    setLoop: (loop: boolean) => {
      setSaid({ ...said, loop });
      tools.change({ loop });
    },
    setRate: (rate: Rate) => {
      setSaid({ ...said, rate });
      tools.change({ rate });
    },
  };
}

export type Motion = ReturnType<typeof useMotion>;
