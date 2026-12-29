/* What one Play keeps of its interactions: the picked one, those tried, and the control to press for
   the one picked from the list. */
import { useState } from 'react';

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

interface Held {
  picked?: Picked | undefined;
  aim?: Aim | undefined;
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
    made: (name: string) =>
      setHeld((was) => ({
        turn: was.turn,
        picked: { name, side: was.aim?.name === name ? was.aim.side : 'out' },
        tried: new Set([...was.tried, name]),
      })),
    /** A row was picked: play stands where it starts. */
    aimAt: (aim: Omit<Aim, 'turn'>) =>
      setHeld((was) => ({
        tried: was.tried,
        turn: was.turn + 1,
        picked: { name: aim.name, side: aim.side },
        aim: { ...aim, turn: was.turn + 1 },
      })),
    drop: () => setHeld((was) => ({ tried: was.tried, turn: was.turn })),
  };
}

export type InteractionPlay = ReturnType<typeof useInteractionPlay>;
