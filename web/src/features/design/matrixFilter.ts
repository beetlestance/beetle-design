/* The Matrix's filters, kept in the link: what to search for, which states to show, and the
   screens, skins and viewports chosen. One of each of the last three stays chosen. */
import type { Design, ScreenDef, StateDef } from './model.js';
import { stateName } from './model.js';
import type { Standing } from './standing.js';

export type Filter = 'screens' | 'skins' | 'vps';

export interface Choices {
  screens: string[];
  skins: string[];
  vps: string[];
}

/** The ids the link chooses, in the design's order; none or only unknown ids is all of them. */
export function chosen(params: URLSearchParams, key: Filter, all: readonly { id: string }[]): string[] {
  const named = new Set(params.get(key)?.split(',') ?? []);
  const some = all.filter((x) => named.has(x.id));
  return (some.length ? some : all).map((x) => x.id);
}

export interface Wanted {
  search: string;
  /** Only the states that do not load. */
  problems: boolean;
  review: Standing | undefined;
}

export const wantedOf = (params: URLSearchParams): Wanted => ({
  search: params.get('find') ?? '',
  problems: params.get('only') === 'problems',
  review: (['undecided', 'approved', 'changes', 'fixed'] as const).find((s) => s === params.get('stands')),
});

export interface Sorted {
  status: (screen: ScreenDef, state: StateDef) => Standing;
  fails: (screen: ScreenDef, state: StateDef) => boolean;
}

/** The screens with the states that are wanted; a screen with none is left out. One with them all is
    answered as it is, so that its cells are not drawn again. */
export function wantedScreens(screens: Design['screens'], wanted: Wanted, { status, fails }: Sorted): ScreenDef[] {
  const text = wanted.search.trim().toLowerCase();
  const found = (screen: ScreenDef, state: StateDef) =>
    (!text || `${screen.title} ${stateName(state.id)}`.toLowerCase().includes(text)) &&
    (!wanted.problems || fails(screen, state)) &&
    (!wanted.review || status(screen, state) === wanted.review);
  return screens
    .map((screen) => {
      const states = screen.states.filter((state) => found(screen, state));
      return states.length === screen.states.length ? screen : { ...screen, states };
    })
    .filter((screen) => screen.states.length > 0);
}
