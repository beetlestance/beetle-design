/* Play's links: a press in the frame names a place, and the address follows it, so the browser's own
   Back works too. "back" goes to the last place of this play, which the entry's own state counts. */
import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BACK, targetOf } from '@beetle-design/contracts/links';
import type { Design, ScreenDef, StateDef } from './model.js';

export const defaultState = (screen: ScreenDef) =>
  screen.states.find((s) => s.open === null) ?? (screen.states[0] as StateDef);

/** A screen and state of the design that a link names; undefined when the version lacks it. */
export function placeOf(design: Design, written: string) {
  const target = targetOf(written);
  const screen = design.screens.find((s) => s.id === target?.screen);
  if (!screen) return undefined;
  const state = target?.state === undefined ? defaultState(screen) : screen.states.find((s) => s.id === target.state);
  return state && { screen, state };
}

export type Place = NonNullable<ReturnType<typeof placeOf>>;

/** How many places this play has behind the one shown. */
const playedIn = (state: unknown) => (state as { played?: number } | null)?.played ?? 0;

/** `path` is the address of a place. What it answers goes to the frame: `go` when a link is pressed,
    `takeMove` when the next page is sent, once. */
export function usePlay(design: Design, path: (place: Place) => string) {
  const navigate = useNavigate();
  const played = playedIn(useLocation().state);
  const move = useRef<string>(undefined);
  const go = (to: string, named: string | null) => {
    const place = to === BACK ? undefined : placeOf(design, to);
    if (place === undefined && (to !== BACK || played === 0)) return;
    move.current = named ?? design.file.move;
    if (place) void navigate(path(place), { state: { played: played + 1 } });
    else void navigate(-1);
  };
  const takeMove = () => {
    const next = move.current;
    move.current = undefined;
    return next;
  };
  return { go, takeMove };
}

export type Play = ReturnType<typeof usePlay>;
