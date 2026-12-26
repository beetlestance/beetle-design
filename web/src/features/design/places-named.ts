/* A screen and state as a link writes them: `screen` or `screen.state`. */
import { targetOf } from '@beetle-design/contracts/links';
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
