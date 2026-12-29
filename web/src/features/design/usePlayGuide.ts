/* Playing a flow that has steps: how far it has come, and the rings drawn on the page, round the
   control that leads on when asked for, or briefly round everything that can be pressed after a press
   that did nothing. With no flow, a ring round the control of the interaction picked from the list.
   Guidance only: nothing is blocked. */
import { useEffect, useState } from 'react';
import { rulesIn, walk } from '@beetle-design/contracts/interactions';
import type { Press } from '../../../frame/play-protocol.js';
import type { viewing } from './actors.js';
import type { Flow } from './model.js';
import type { Aim } from './useInteractionPlay.js';
import { sameSpot, type Spot } from './moves.js';
import { reachedAt, stepOf, targetsTo, type Stepping } from './steps.js';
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
  /** The picked interaction, where the place on view is where it starts. */
  aim: Aim | undefined;
}

/** The flow's places as this actor goes through them, up to a step nobody can make; undefined with
    no steps. */
function walkedBy({ flow, view }: Pick<Asked, 'flow' | 'view'>) {
  return flow?.steps?.length ? walk(view.model, flow, view.actor) : undefined;
}

interface Held {
  flow: string;
  begun: number | undefined;
  /** The place last counted: standing on it moves nothing on. */
  at: string;
  reached: number;
}

/** What is counted once the play stands here. */
function countedAt(held: Held | undefined, now: Omit<Held, 'reached'>, places: readonly Spot[], here: Spot) {
  const fresh = held?.flow !== now.flow || (now.begun !== undefined && now.begun !== held.begun);
  const had = fresh ? undefined : held;
  if (had?.at === now.at) return had;
  return { ...now, begun: now.begun ?? had?.begun, reached: reachedAt(places, here, had?.reached) };
}

/** The last step reached, kept while the flow is played; leaving the path does not lower it. */
function useReached({ playing, flow, came }: Asked, places: readonly Spot[] | undefined) {
  const [held, setHeld] = useState<Held>();
  const { here, run } = playing;
  const at = `${here.screen}.${here.state}`;
  const counted =
    run && flow && places ? countedAt(held, { flow: flow.id, begun: came.begun, at }, places, here) : undefined;
  if (counted !== held) setHeld(counted);
  return counted?.reached ?? 0;
}

interface Ring {
  at: string;
  way: 'next' | 'all' | 'aim';
  /** Each asking has another. */
  turn: number;
  presses: Press[];
  /** For 'aim': the press pointed at, and which pick asked for it. */
  press?: string;
  aim?: number;
}

/** The rings that still hold: of the place on view, and 'aim' only while there is one. */
function holding(ring: Ring | undefined, at: string, { on, aim }: { on: boolean; aim: Aim | undefined }) {
  if (ring?.at !== at || (!on && !aim)) return undefined;
  return ring.way === 'aim' && !aim ? undefined : ring;
}

/** The ring round the picked interaction's control, where it was just asked for. */
function aimedAt(ring: Ring | undefined, at: string, aim: Aim | undefined): Ring | undefined {
  if (!aim || aim.auto || ring?.aim === aim.turn) return undefined;
  return { at, way: 'aim', turn: (ring?.turn ?? 0) + 1, presses: [], press: aim.press, aim: aim.turn };
}

/** The rings asked for on the place on view; another place has none. */
function useRing(at: string, on: boolean, aim: Aim | undefined) {
  const [ring, setRing] = useState<Ring>();
  const current = holding(ring, at, { on, aim });
  if (ring && !current && !aim) setRing(undefined);
  const aimed = aimedAt(ring, at, aim);
  if (aimed) setRing(aimed);
  const turn = current?.way === 'all' ? current.turn : undefined;
  useEffect(() => {
    if (turn === undefined) return;
    const timer = setTimeout(() => setRing(undefined), HINT_MS);
    return () => clearTimeout(timer);
  }, [turn]);
  return {
    current,
    ask: (way: 'next' | 'all') => setRing((was) => ({ ...was, at, way, turn: (was?.turn ?? 0) + 1, presses: [] })),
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
    return current.way !== 'all' && first?.off ? presses.indexOf(first) : undefined;
  };

/** What the caption and the bar say of the steps; nothing where none are gone through, and no count
    where one cannot be made. */
function saidOf(walked: ReturnType<typeof walkedBy>, reached: number, flow: Flow | undefined) {
  const of = flow?.steps?.length ?? 0;
  if (!walked) return { steps: undefined, goal: undefined, count: undefined, reached: 0, advanced: false };
  const count = walked.stopped ? undefined : { at: Math.min(reached + 1, of), of, done: reached >= of };
  return { steps: walked.places, goal: flow?.goal, count, reached, advanced: reached > 0 };
}

/** The step to make from here, while the play stands on the last place reached; `itself` where
    nobody presses it. */
function stepFrom(stepping: Stepping | undefined) {
  const at = stepping && stepping.places[stepping.reached];
  const step = stepping?.steps[stepping.reached];
  if (!stepping || !at || step === undefined || !sameSpot(at, stepping.here)) return {};
  const wanted = stepOf(step);
  const by = rulesIn(stepping.model, stepping.here).get(wanted.do)?.by;
  return { wanted, itself: by === undefined ? undefined : wanted.do };
}

/** Which of what can be pressed to ring. */
const ringedBy = (ring: Ring | undefined, stepping: Stepping | undefined) => (presses: Press[]) => {
  if (ring?.way === 'aim') return presses.filter((p) => p.press === ring.press);
  return ring?.way === 'next' && stepping ? targetsTo(stepping, presses) : presses;
};

/** The flow's places as they are stood on; none outside Play. */
function steppingOf({ playing, view, came, flow }: Asked, places: readonly Spot[] | undefined, reached: number) {
  if (!playing.run || !places) return undefined;
  const { model, actor } = view;
  return { model, actor, places, steps: flow?.steps ?? [], reached, here: playing.here, came };
}

export function usePlayGuide(playing: Playing, asked: Omit<Asked, 'playing'>) {
  const all = { playing, ...asked };
  const { flow } = asked;
  const { here, run } = playing;
  const aim = run ? asked.aim : undefined;
  const walked = walkedBy(asked);
  const reached = useReached(all, walked?.places);
  const stepping = steppingOf(all, walked?.places, reached);
  const on = stepping !== undefined;
  const ring = useRing(`${here.screen}.${here.state}`, on, aim);
  const picked = ringedBy(ring.current, stepping);
  /** A press did nothing. */
  const nowhere = () => on && ring.ask('all');
  const frame: FrameGuide | undefined =
    on || aim ? { ring: ring.current?.turn ?? 0, onNowhere: nowhere, onPresses: heardBy(ring, picked) } : undefined;
  return {
    ...saidOf(on ? walked : undefined, reached, flow),
    ...stepFrom(stepping),
    showMe: () => stepping && reached < stepping.places.length - 1 && ring.ask('next'),
    frame,
    nowhere,
    rings: ring.current ? picked(ring.current.presses).flatMap((p) => (p.off ? [] : p.rect)) : [],
  };
}

export type PlayGuide = ReturnType<typeof usePlayGuide>;
