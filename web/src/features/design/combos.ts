/* Every screen × state × claimed profile of a version: what is drawn once to see whether it loads. */
import type { FrameResult } from './LiveFrame.js';
import type { Design, ScreenDef, StateDef } from './model.js';

export interface Combination {
  key: string;
  screen: ScreenDef;
  state: StateDef;
  profile: string;
}

export const comboKey = (screen: string, state: string, profile: string) => `${screen}/${state}|${profile}`;

export function combinationsOf(design: Design): Combination[] {
  return design.screens.flatMap((screen) =>
    screen.states.flatMap((state) =>
      screen.profiles.map((profile) => ({ key: comboKey(screen.id, state.id, profile), screen, state, profile })),
    ),
  );
}

export type Loaded = Pick<ReadonlyMap<string, FrameResult>, 'get' | 'size'>;

export interface Coverage {
  results: Loaded;
  combos: Combination[];
}
