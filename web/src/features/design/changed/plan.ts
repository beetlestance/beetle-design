/* What has to be drawn to know which states of a version look different from an earlier one. The
   installation says which screens are made of something else (domain/screen-differs.ts); here each
   of their states is set out as drawings of both versions, unless it is new or has no like. */
import { comparisonName, type DesignDiffersResponse } from '@beetle-design/contracts';
import type { Design, ScreenDef, StateDef } from '../model.js';

export interface Drawing {
  viewport: Design['file']['viewports'][number];
  /** What the answer is kept under. */
  name: string;
  /** The same for every drawing held against this earlier side, so that it is drawn once. */
  was: string;
}

/** One state in one content profile and theme, at each size. */
export interface Unit {
  /** `screen/state`. */
  place: string;
  from: { design: Design; screen: ScreenDef; state: StateDef };
  to: { design: Design; screen: ScreenDef; state: StateDef };
  profile: string;
  skin: string;
  drawings: Drawing[];
}

export interface Plan {
  /** The screens that may differ, with their states to be settled by drawing. */
  screens: Map<string, { changed: boolean; reshaped: boolean; states: Map<string, Unit[]> }>;
  /** `screen/state` that differs without drawing anything: new, or without a like before. */
  outright: Set<string>;
}

/** Themes, sizes and direction: with other ones, every state looks different. */
const sheetOf = ({ file }: Design) =>
  JSON.stringify([
    file.skins.map((s) => s.id),
    file.viewports.map((v) => [v.id, v.width, v.height]),
    file.rtl === true,
  ]);

const ids = (list: readonly { id: string }[]) =>
  list
    .map((x) => x.id)
    .sort()
    .join();

interface Pair {
  from: Design;
  to: Design;
}

type Differing = DesignDiffersResponse['screens'][number];

/** A state's drawings, or undefined when it has no like to be held against. */
function unitsOf(
  { from, to }: Pair,
  [was, is]: [ScreenDef, ScreenDef],
  state: StateDef,
  hashes: { before: string; after: string },
): Unit[] | undefined {
  const then = was.states.find((s) => s.id === state.id);
  if (!then || is.profiles.some((p) => !was.profiles.includes(p)) || sheetOf(from) !== sheetOf(to)) return undefined;
  return is.profiles.flatMap((profile) =>
    to.file.skins.map((skin) => ({
      place: `${is.id}/${state.id}`,
      from: { design: from, screen: was, state: then },
      to: { design: to, screen: is, state },
      profile,
      skin: skin.id,
      drawings: to.file.viewports.map((viewport) => ({
        viewport,
        was: [hashes.before, is.id, state.id, profile, skin.id, viewport.id].join('|'),
        name: comparisonName({
          ...hashes,
          ...{ screen: is.id, state: state.id, profile, skin: skin.id, viewport: viewport.id },
        }),
      })),
    })),
  );
}

/** A screen that is there now and may differ from what it was. */
function screenPlan(pair: Pair, { screen, before, after }: Differing, outright: Set<string>) {
  const is = pair.to.screens.find((s) => s.id === screen);
  if (!is) return undefined;
  const was = pair.from.screens.find((s) => s.id === screen);
  const states = new Map<string, Unit[]>();
  for (const state of is.states) {
    const units = was && before !== null ? unitsOf(pair, [was, is], state, { before, after }) : undefined;
    if (units) states.set(state.id, units);
    else outright.add(`${screen}/${state.id}`);
  }
  // Other states, content or themes than before is a change even where every state looks the same.
  // `reshaped`, content, themes or sizes, ends every state's approval; other states alone do not.
  const reshaped = !was || was.profiles.join() !== is.profiles.join() || sheetOf(pair.from) !== sheetOf(pair.to);
  const changed = reshaped || ids(was.states) !== ids(is.states);
  return { changed, reshaped, states };
}

/** `from` may be undefined: a version that cannot be read has no like of anything. */
export function planOf(to: Design, from: Design | undefined, differing: readonly Differing[]): Plan {
  const plan: Plan = { screens: new Map(), outright: new Set() };
  const pair = { from: from ?? { ...to, screens: [] }, to };
  for (const entry of differing) {
    const found = screenPlan(pair, entry, plan.outright);
    if (found) plan.screens.set(entry.screen, found);
  }
  return plan;
}
