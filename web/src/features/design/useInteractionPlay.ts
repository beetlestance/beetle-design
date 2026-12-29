/* What one Play keeps of its interactions: the picked one, those tried, and the control to press for
   the one picked from the list. */
import { useState } from 'react';
import type { Spot } from './moves.js';

export interface Picked {
  /** The interaction's name. */
  name: string;
  /** Picked where it leaves its screen, or where it arrives. */
  side: 'out' | 'in';
}

export interface Aim extends Picked {
  /** `screen.state`, where it is made. */
  at: string;
  press: string;
  /** Made for the person: an arrival, or what nobody presses. */
  auto: boolean;
  /** Each asking has another. */
  turn: number;
}

/** The picked interaction's move: as the rules have it until it is made. */
export interface Ahead {
  from: Spot;
  /** Absent for `back` before it is made. */
  to?: Spot | undefined;
  motion: string | undefined;
  made: boolean;
}

interface Held {
  picked?: Picked | undefined;
  aim?: Aim | undefined;
  ahead?: Ahead | undefined;
  tried: ReadonlySet<string>;
  turn: number;
}

const NONE: Held = { tried: new Set(), turn: 0 };

export function useInteractionPlay(run: boolean) {
  const [held, setHeld] = useState<Held>(NONE);
  if (!run && held !== NONE) setHeld(NONE);
  return {
    ...held,
    /** A press was made: its interaction is the picked one. */
    made: (name: string, move: Omit<Ahead, 'made'>) =>
      setHeld((was) => ({
        turn: was.turn,
        ahead: { ...move, made: true },
        picked: { name, side: was.aim?.name === name ? was.aim.side : 'out' },
        tried: new Set([...was.tried, name]),
      })),
    /** A row was picked: play stands where it starts. */
    aimAt: (aim: Omit<Aim, 'turn'>, move: Omit<Ahead, 'made'>) =>
      setHeld((was) => ({
        ahead: { ...move, made: false },
        tried: was.tried,
        turn: was.turn + 1,
        picked: { name: aim.name, side: aim.side },
        aim: { ...aim, turn: was.turn + 1 },
      })),
    drop: () => setHeld((was) => ({ tried: was.tried, turn: was.turn })),
  };
}

export type InteractionPlay = ReturnType<typeof useInteractionPlay>;
