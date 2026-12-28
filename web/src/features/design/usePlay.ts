/* Play: a press in the frame names a place, and the address follows it, so the browser's own Back
   works too; the entry's own state counts how far this play has come and where it started. On that
   stand the bar's Back, Restart, flows and View as, the last move and its replay, and full screen. */
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BACK, isMotionName } from '@beetle-design/contracts/links';
import { viewing } from './actors.js';
import { sameSpot, type Move, type Spot } from './moves.js';
import { placeOf, type Place } from './places-named.js';
import { usePlayGuide } from './usePlayGuide.js';
import type { Design } from './model.js';

export { defaultState, placeOf, type Place } from './places-named.js';

export interface Came {
  /** Changes when the play starts again, so that a flow's steps are counted afresh. */
  begun?: number;
  /** How many places this play has behind the one shown. */
  played?: number;
  from?: Spot;
  start?: Spot;
}

export interface Playing {
  design: Design;
  /** The screen and state on view. */
  here: Spot;
  run: boolean;
  /** The address of a place, in the flow and as the actor named, or the link's. */
  path: (place: Place, named?: { flow?: string; as?: string }) => string;
  /** The flow played, where the address is not what names it. */
  flow?: string | undefined;
  /** Shows another state of the screen on view, with everything else as it is. */
  onState?: ((state: string) => void) | undefined;
}

const spotOf = ({ screen, state }: Place): Spot => ({ screen: screen.id, state: state.id });

interface Held {
  move: Move;
  arrived: boolean;
}

/** What is held of a move once this is on view: nothing when Play has ended or its screen is left. */
function heldAt(held: Held | undefined, { here, run }: Playing): Held | undefined {
  if (!held || !run) return undefined;
  if (held.arrived) return here.screen === held.move.to.screen ? held : undefined;
  return sameSpot(here, held.move.to) ? { ...held, arrived: true } : held;
}

/** The move to here, while the screen it went to is on view. */
function useHeld(playing: Playing) {
  const [held, setHeld] = useState<Held>();
  const now = heldAt(held, playing);
  if (now !== held) setHeld(now);
  const hold = (move: Move | undefined) => setHeld(move && { move, arrived: false });
  return { last: now?.arrived ? now.move : undefined, hold };
}

const moveOf = (from: Spot, to: Spot | undefined, motion: string | undefined): Move | undefined => {
  if (!to || sameSpot(from, to)) return undefined;
  return { from, to, ...(motion !== undefined && isMotionName(motion) && { motion }) };
};

/** Where Restart goes: the start, unless the play is there with nothing counted past it. */
const restartsAt = (start: Place | undefined, here: Spot, counted: boolean) =>
  start && (counted || !sameSpot(spotOf(start), here)) ? start : undefined;

/** Where play goes: by a link, back, to its start, into a flow and as another actor. */
function useTravel(playing: Playing, hold: (move: Move | undefined) => void) {
  const { design, here, path } = playing;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const came = (useLocation().state ?? {}) as Came;
  const played = came.played ?? 0;
  const next = useRef<string>(undefined);
  const flows = design.flows.filter((f) => placeOf(design, f.start));
  const flow = flows.find((f) => f.id === (playing.flow ?? params.get('flow')));
  const view = viewing(design, params.get('as'));
  const push = (place: Place, start: Spot) =>
    void navigate(path(place), { state: { played: played + 1, from: here, start, begun: came.begun } });
  const own = view.actor?.start ?? (came.start && `${came.start.screen}.${came.start.state}`);
  // A flow's start goes through the actor's places; an actor's own start is theirs already.
  const startAt = flow ? view.leadsTo(flow.start) : own === undefined ? undefined : placeOf(design, own);
  const guide = usePlayGuide(playing, { flow, view, came });
  const restartTo = restartsAt(startAt, here, guide.advanced);
  /** The play starts again at a place, so a flow's steps are counted afresh. */
  const afresh = (place: Place, named?: { flow: string }) => {
    hold(undefined);
    const state = { played: played + 1, from: here, start: spotOf(place), begun: Date.now() };
    void navigate(path(place, named), { state });
  };
  return {
    guide,
    flows,
    flow,
    actors: view.actors,
    actor: view.actor,
    notDrawn: playing.run ? view.notDrawn(here) : undefined,
    canBack: played > 0,
    canRestart: restartTo !== undefined,
    /** A link was pressed. */
    go: (to: string, named: string | null) => {
      const place = to === BACK ? undefined : view.leadsTo(to);
      if (place === undefined && (to !== BACK || played === 0)) return void guide.nowhere();
      const motion = named ?? design.file.move;
      next.current = motion;
      hold(moveOf(here, place ? spotOf(place) : came.from, motion));
      if (place) push(place, came.start ?? here);
      else void navigate(-1);
    },
    /** What the next page arrives with, once. */
    takeMove: () => {
      const move = next.current;
      next.current = undefined;
      return move;
    },
    back: () => {
      if (played === 0) return;
      hold(undefined);
      void navigate(-1);
    },
    restart: () => restartTo && afresh(restartTo),
    pick: (id: string) => {
      const found = flows.find((f) => f.id === id);
      const place = found && view.leadsTo(found.start);
      if (place) afresh(place, { flow: id });
    },
    /** The play starts again at this actor's start, with nothing to go back to. */
    viewAs: (id: string) => {
      const found = view.actors.find((a) => a.id === id);
      const place = found && placeOf(design, found.start);
      if (!place) return;
      hold(undefined);
      void navigate(path(place, { as: id }), { state: { played: 0, start: spotOf(place), begun: Date.now() } });
    },
  };
}

/** A move shown again: asked for here, then drawn by the frame that has the page it went to. */
function useReplay({ design, here, path, onState }: Playing) {
  const navigate = useNavigate();
  const state = useLocation().state as unknown;
  const [asked, setAsked] = useState<Move>();
  return {
    asked,
    replayed: () => setAsked(undefined),
    show: (move: Move) => {
      const place = placeOf(design, `${move.to.screen}.${move.to.state}`);
      if (!place) return;
      setAsked(move);
      if (sameSpot(here, move.to)) return;
      if (here.screen === move.to.screen && onState) onState(move.to.state);
      else void navigate(path(place), { replace: true, state });
    },
  };
}

export function usePlay(playing: Playing) {
  const { last, hold } = useHeld(playing);
  const travel = useTravel(playing, hold);
  const replay = useReplay(playing);
  /** How many times as long a move takes. */
  const [pace, setPace] = useState(1);
  const [full, setFull] = useState(false);
  if (full && !playing.run) setFull(false);
  return { ...travel, ...replay, design: playing.design, last, pace, setPace, full: full && playing.run, setFull };
}

export type Play = ReturnType<typeof usePlay>;
