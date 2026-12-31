/* Play: a press in the frame is resolved to a place, and the address follows it, so the browser's own Back
   works too; the entry's own state counts how far this play has come and where it started. On that
   stand the bar's Back, Restart, flows and View as, the picked interaction, the last move and its replay,
   and full screen. */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { interactionAt, isChange, resolve } from '@beetle-design/contracts/interactions';
import { isMotionName } from '@beetle-design/contracts/links';
import { viewing } from './actors.js';
import { laidAt, type Laid } from './laid.js';
import { plainSpot, sameSpot, viewKey, type Move, type Spot } from './moves.js';
import { placeOf, type Place } from './places-named.js';
import { placeAt } from './moves.js';
import { usePlayGuide } from './usePlayGuide.js';
import { useInteractionPlay, type InteractionPlay } from './useInteractionPlay.js';
import type { Item } from './interactionItems.js';
import { titleOf, type Design, type Flow } from './model.js';

export { defaultState, placeOf, type Place } from './places-named.js';

export interface Came {
  /** Changes when the play starts again, so that a flow's steps are counted afresh. */
  begun?: number;
  /** How many places this play has behind the one shown. */
  played?: number;
  from?: Spot;
  start?: Spot;
  /** What presses have laid over the state on view. */
  laid?: Laid;
}

export interface Playing {
  design: Design;
  /** The screen and state on view, and what is laid over it. */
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
  return { from: plainSpot(from), to: plainSpot(to), ...(motion !== undefined && isMotionName(motion) && { motion }) };
};

/** Where Restart goes: the start, unless the play is there with nothing counted past it. */
const restartsAt = (start: Place | undefined, here: Spot, counted: boolean) =>
  start && (counted || !sameSpot(spotOf(start), here)) ? start : undefined;

/** How long a step nobody presses takes to happen, and an arrival picked from the list to start:
    time for the page it leaves to be drawn. */
const ITSELF_MS = 1500;
const ARRIVES_MS = 700;

/** A press made for the person: a flow's next step that happens by itself or as they type, or the
    arrival picked from the list. */
function useByItself(press: string | undefined, at: Spot, go: (press: string) => void, after = ITSELF_MS) {
  const latest = useRef(go);
  const where = viewKey(at);
  useEffect(() => {
    latest.current = go;
  });
  useEffect(() => {
    if (press === undefined) return;
    const timer = setTimeout(() => latest.current(press), after);
    return () => clearTimeout(timer);
  }, [press, where, after]);
}

interface Going {
  playing: Playing;
  view: ReturnType<typeof viewing>;
  came: Came;
  guide: ReturnType<typeof usePlayGuide>;
  hold: (move: Move | undefined) => void;
  picks: InteractionPlay;
  next: { current: string | undefined };
  push: (place: Place, start: Spot, to?: Spot) => void;
  back: () => void;
}

/** Where a press on the page leads from here; a flow's next step says which outcome. */
function pressedFrom({ playing: { here }, view, came, guide }: Going, press: string) {
  const result = guide.wanted?.do === press ? guide.wanted.result : undefined;
  const from = (came.played ?? 0) > 0 ? came.from : undefined;
  const found = resolve(view.model, { ...here, press, result, actor: view.actor, from });
  return found.ok ? { to: found.to, rule: found.rule, back: found.back && from !== undefined } : undefined;
}

/** A control was pressed: play goes where the interactions say it leads. */
const goWith = (going: Going) => (press: string) => {
  const { playing, view, came, guide, hold, next, picks, push, back } = going;
  const found = pressedFrom(going, press);
  const place = found && placeAt(playing.design, found.to);
  if (!found || !place) return void guide.nowhere();
  // What only changes the page on view moves by its own motion or none: no other screen arrives.
  const motion = found.rule.move ?? (isChange(found.rule) ? undefined : playing.design.file.move);
  const made = interactionAt(view.model, playing.here, press);
  if (made !== undefined) picks.made(made, { from: playing.here, to: found.to, motion });
  next.current = motion;
  hold(moveOf(playing.here, found.to, motion));
  if (found.back) back();
  else push(place, came.start ?? playing.here, found.to);
};

/** Where Play began, or a flow's start as the one viewed as has it. */
function startOf(design: Design, flow: Flow | undefined, view: Going['view'], start: Spot | undefined) {
  if (flow) return view.leadsTo(flow.start);
  return start && placeOf(design, `${start.screen}.${start.state}`);
}

interface Moving {
  playing: Playing;
  view: Going['view'];
  came: Came;
  hold: Going['hold'];
  picks: InteractionPlay;
  push: Going['push'];
}

/** Where picking in the list takes the play: to where an interaction starts, or to a screen. */
function listPicks({ playing, view, came, hold, picks, push }: Moving, navigate: ReturnType<typeof useNavigate>) {
  const { design, here, path } = playing;
  return {
    /** The control is pointed at, not pressed; an arrival, and what nobody presses, is played. */
    pickRow: ({ name, screen, starts, press, by }: Item, side: 'out' | 'in') => {
      const spot = view.startsAt(screen, starts);
      const place = placeAt(design, spot);
      if (!place) return;
      hold(undefined);
      const auto = side === 'in' || by !== undefined;
      const found = resolve(view.model, { ...spot, press, actor: view.actor });
      const to = found.ok && !found.back ? found.to : undefined;
      const motion = (found.ok ? found.rule.move : undefined) ?? design.file.move;
      picks.aimAt({ name, side, press, auto, at: `${spot.screen}.${spot.state}` }, { from: spot, to, motion });
      // The same entry: Back goes to what was there before the pick.
      if (!sameSpot(here, spot)) void navigate(path(place), { replace: true, state: came });
    },
    pickScreen: (id: string) => {
      const place = placeOf(design, id);
      if (!place) return;
      hold(undefined);
      picks.drop();
      if (!sameSpot(here, spotOf(place))) push(place, came.start ?? here);
    },
  };
}

/** The picked interaction, and its aim where the place on view is where it starts. */
function usePicks({ run, here }: Playing) {
  const picks = useInteractionPlay(run);
  return { picks, aim: picks.aim?.at === `${here.screen}.${here.state}` ? picks.aim : undefined };
}

interface MadeFor {
  itself: string | undefined;
  aim: InteractionPlay['aim'];
  go: (press: string) => void;
}

/** The presses nobody makes: a flow's step that happens by itself, and a picked arrival. */
function useMadeFor({ run, here }: Playing, { itself, aim, go }: MadeFor) {
  useByItself(run ? itself : undefined, here, go);
  useByItself(run && aim?.auto ? aim.press : undefined, here, go, ARRIVES_MS);
}

/** Where play goes: by a press, back, to its start, into a flow and as another actor. */
function useTravel(playing: Playing, hold: (move: Move | undefined) => void) {
  const { design, here, path } = playing;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const came = (useLocation().state ?? {}) as Came;
  const played = came.played ?? 0;
  const next = useRef<string>(undefined);
  const flows = design.flows.filter((f) => placeOf(design, f.start));
  const flow = flows.find((f) => f.id === (playing.flow ?? params.get('flow')));
  const view = viewing(design, params.get('as') ?? flow?.actor ?? null);
  const push = (place: Place, start: Spot, to?: Spot) => {
    const state: Came = { played: played + 1, from: here, start, ...(to && laidAt(to)) };
    void navigate(path(place), { state: { ...state, begun: came.begun } });
  };
  const { picks, aim } = usePicks(playing);
  const guide = usePlayGuide(playing, { flow, view, came, aim });
  const restartTo = restartsAt(startOf(design, flow, view, came.start), here, guide.advanced);
  /** The play starts again at a place, so a flow's steps are counted afresh. */
  const afresh = (place: Place, named?: { flow: string; as?: string }) => {
    hold(undefined);
    picks.drop();
    const state = { played: played + 1, from: here, start: spotOf(place), begun: Date.now() };
    void navigate(path(place, named), { state });
  };
  const back = () => void navigate(-1);
  const go = goWith({ playing, view, came, guide, hold, next, picks, push, back });
  useMadeFor(playing, { itself: guide.itself, aim, go });
  return {
    guide,
    flows,
    flow,
    actors: view.actors,
    actor: view.actor,
    model: view.model,
    notDrawn: playing.run ? view.notDrawn(here, flow) : undefined,
    canBack: played > 0,
    canRestart: restartTo !== undefined,
    picked: picks.picked,
    tried: picks.tried,
    turn: picks.turn,
    ahead: picks.ahead,
    ...listPicks({ playing, view, came, hold, picks, push }, navigate),
    go,
    /** What the next page arrives with, once. */
    takeMove: () => {
      const move = next.current;
      next.current = undefined;
      return move;
    },
    back: () => {
      if (played === 0) return;
      hold(undefined);
      back();
    },
    restart: () => restartTo && afresh(restartTo),
    /** A flow is played as its actor. */
    pick: (id: string) => {
      const found = flows.find((f) => f.id === id);
      const as = found?.actor;
      const place = found && viewing(design, as ?? params.get('as')).leadsTo(found.start);
      if (place) afresh(place, { flow: id, ...(as !== undefined && { as }) });
    },
    /** The play starts again at this actor's start, with nothing to go back to. */
    viewAs: (id: string) => {
      const found = view.actors.find((a) => a.id === id);
      const place = found && placeOf(design, found.start);
      if (!place) return;
      hold(undefined);
      picks.drop();
      void navigate(path(place, { as: id }), { state: { played: 0, start: spotOf(place), begun: Date.now() } });
    },
  };
}

/** The screens a press just left and reached, while the second is on view and no flow is played. */
function leftBy({ flow, picked, canBack }: ReturnType<typeof useTravel>, last: Move | undefined) {
  if (flow || !canBack || picked?.side !== 'out' || picked.name.endsWith('.back')) return undefined;
  if (!last || last.from.screen === last.to.screen) return undefined;
  return { from: titleOf(last.from.screen), to: titleOf(last.to.screen) };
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
  const [full, setFull] = useState(false);
  if (full && !playing.run) setFull(false);
  return {
    ...travel,
    ...replay,
    running: playing.run,
    design: playing.design,
    here: playing.here.screen,
    last,
    left: playing.run ? leftBy(travel, last) : undefined,
    full: full && playing.run,
    setFull,
  };
}

export type Play = ReturnType<typeof usePlay>;
