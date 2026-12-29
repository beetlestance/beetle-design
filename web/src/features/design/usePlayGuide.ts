/* Playing a flow that has steps: how far it has come, and the rings drawn on the page, round the
   control that leads on when asked for, or briefly round everything that can be pressed after a press
   that did nothing. Guidance only: nothing is blocked. */
import { useEffect, useState } from 'react';
import type { Press } from '../../../frame/play-protocol.js';
import type { viewing } from './actors.js';
import type { Flow } from './model.js';
import { reachedAt, targetsTo, type Stepping } from './steps.js';
import type { Came, Playing } from './usePlay.js';

/** How long the rings after a press that did nothing stay. */
const HINT_MS = 1600;

export interface FrameGuide {
  /** Changes when rings are asked for anew; 0 for none. */
  ring: number;
  /** What can be pressed; answers the one to scroll into view. */
  onPresses: (presses: Press[]) => number | undefined;
  onNowhere: () => void;
}

interface Asked {
  playing: Playing;
  flow: Flow | undefined;
  view: ReturnType<typeof viewing>;
  came: Came;
}

/** The flow's steps as this actor goes through them; undefined with none, or one the design lacks. */
function stepsOf({ flow, view }: Pick<Asked, 'flow' | 'view'>) {
  const places = flow?.steps?.map((written) => view.leadsTo(written));
  if (!places || places.length < 2 || places.some((p) => p === undefined)) return undefined;
  return places.map((p) => ({ screen: p!.screen.id, state: p!.state.id }));
}

interface Held {
  flow: string;
  begun: number | undefined;
  /** The place last counted: standing on it moves nothing on. */
  at: string;
  reached: number;
}

/** What is counted once the play stands here. */
function countedAt(
  held: Held | undefined,
  now: Omit<Held, 'reached'>,
  steps: Stepping['steps'],
  here: Stepping['here'],
) {
  const fresh = held?.flow !== now.flow || (now.begun !== undefined && now.begun !== held.begun);
  const had = fresh ? undefined : held;
  if (had?.at === now.at) return had;
  return { ...now, begun: now.begun ?? had?.begun, reached: reachedAt(steps, here, had?.reached) };
}

/** The last step reached, kept while the flow is played; leaving the path does not lower it. */
function useReached({ playing, flow, came }: Asked, steps: Stepping['steps'] | undefined) {
  const [held, setHeld] = useState<Held>();
  const { here, run } = playing;
  const at = `${here.screen}.${here.state}`;
  const counted =
    run && flow && steps ? countedAt(held, { flow: flow.id, begun: came.begun, at }, steps, here) : undefined;
  if (counted !== held) setHeld(counted);
  return counted?.reached ?? 0;
}

interface Ring {
  at: string;
  way: 'next' | 'all';
  /** Each asking has another. */
  turn: number;
  presses: Press[];
}

/** The rings asked for on the place on view; another place has none. */
function useRing(at: string, on: boolean) {
  const [ring, setRing] = useState<Ring>();
  const current = on && ring?.at === at ? ring : undefined;
  if (ring && !current) setRing(undefined);
  const turn = current?.way === 'all' ? current.turn : undefined;
  useEffect(() => {
    if (turn === undefined) return;
    const timer = setTimeout(() => setRing(undefined), HINT_MS);
    return () => clearTimeout(timer);
  }, [turn]);
  return {
    current,
    ask: (way: Ring['way']) => setRing((was) => ({ at, way, turn: (was?.turn ?? 0) + 1, presses: [] })),
    heard: (presses: Press[]) => setRing((was) => was && { ...was, presses }),
  };
}

/** What the frame tells of what can be pressed, answered with the one to scroll into view. */
const heardBy =
  ({ current, heard }: ReturnType<typeof useRing>, picked: (presses: Press[]) => Press[]) =>
  (presses: Press[]) => {
    if (!current) return undefined;
    heard(presses);
    const [first] = picked(presses);
    return current.way === 'next' && first?.off ? presses.indexOf(first) : undefined;
  };

/** What the caption and the bar say of the steps; nothing where none are gone through. */
function saidOf(steps: Stepping['steps'] | undefined, reached: number, flow: Flow | undefined) {
  if (!steps) return { steps: undefined, goal: undefined, count: undefined, advanced: false };
  return { steps, goal: flow?.goal, count: { at: reached + 1, of: steps.length }, advanced: reached > 0 };
}

export function usePlayGuide(playing: Playing, asked: Omit<Asked, 'playing'>) {
  const all = { playing, ...asked };
  const steps = stepsOf(asked);
  const reached = useReached(all, steps);
  const { here, run, design } = playing;
  const on = run && steps !== undefined;
  const ring = useRing(`${here.screen}.${here.state}`, on);
  const stepping = steps && { design, steps, reached, here, came: asked.came, leadsTo: asked.view.leadsTo };
  const picked = (presses: Press[]) =>
    ring.current?.way === 'next' && stepping ? targetsTo(stepping, presses) : presses;
  const onPresses = heardBy(ring, picked);
  /** A press did nothing. */
  const nowhere = () => on && ring.ask('all');
  const frame: FrameGuide | undefined = on
    ? { ring: ring.current?.turn ?? 0, onNowhere: nowhere, onPresses }
    : undefined;
  return {
    ...saidOf(on ? steps : undefined, reached, asked.flow),
    showMe: () => on && reached < steps.length - 1 && ring.ask('next'),
    frame,
    nowhere,
    rings: ring.current ? picked(ring.current.presses).flatMap((p) => (p.off ? [] : p.rect)) : [],
  };
}

export type PlayGuide = ReturnType<typeof usePlayGuide>;
