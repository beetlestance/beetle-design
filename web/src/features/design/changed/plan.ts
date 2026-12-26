/* What has to be drawn to know which states of a version look different from an earlier one. The
   installation says which screens are made of something else (domain/screen-differs.ts); here each
   of their states is set out as drawings of both versions, unless it is new or has no like. A new
   one that may have moved there is set out against each state it could have been. */
import { comparisonName, type DesignDiffersResponse } from '@beetle-design/contracts';
import type { Design, ScreenDef, StateDef } from '../model.js';

export interface Drawing {
  viewport: Design['file']['viewports'][number];
  /** What the answer is kept under. */
  name: string;
  /** The same for every drawing held against this earlier side, so that it is drawn once. */
  was: string;
  now: string;
}

/** One state in one content profile and theme, at each size. */
export interface Unit {
  /** `screen/state`. */
  place: string;
  hashes: { before: string; after: string };
  from: { design: Design; screen: ScreenDef; state: StateDef };
  to: { design: Design; screen: ScreenDef; state: StateDef };
  profile: string;
  skin: string;
  drawings: Drawing[];
}

export interface ScreenPlan {
  /** Its content profiles, themes or sizes are others, whatever each state looks like. */
  reshaped: boolean;
  /** `screen/state` it had and has no more. */
  lost: string[];
  /** By state, what it is held against: its own earlier self, or each state it may have been. It
      is the same when any of them is. */
  states: Map<string, Unit[][]>;
}

export interface Plan {
  /** The screens that may differ, with their states to be settled by drawing. */
  screens: Map<string, ScreenPlan>;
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

interface Pair {
  from: Design;
  to: Design;
}

type Differing = DesignDiffersResponse['screens'][number];

/** A screen and one of its states, in one version. */
interface Side {
  screen: ScreenDef;
  state: StateDef;
}

/** A state's drawings against what it was, or undefined when it has no like to be held against.
    `was` is another place for one that moved. */
function unitsOf(
  { from, to }: Pair,
  [was, is]: [Side, Side],
  hashes: { before: string; after: string },
  inputs = hashes,
): Unit[] | undefined {
  if (is.screen.profiles.some((p) => !was.screen.profiles.includes(p)) || sheetOf(from) !== sheetOf(to))
    return undefined;
  const at = { screen: is.screen.id, state: is.state.id };
  const moved = was.screen.id !== at.screen || was.state.id !== at.state ? { was: was.state.id } : {};
  return is.screen.profiles.flatMap((profile) =>
    to.file.skins.map((skin) => ({
      hashes,
      place: `${at.screen}/${at.state}`,
      from: { design: from, ...was },
      to: { design: to, ...is },
      profile,
      skin: skin.id,
      drawings: to.file.viewports.map((viewport) => ({
        viewport,
        now: [inputs.after, is.screen.id, is.state.id, profile, skin.id, viewport.id].join('|'),
        was: [inputs.before, was.screen.id, was.state.id, profile, skin.id, viewport.id].join('|'),
        name: comparisonName({ ...hashes, ...moved, ...at, profile, skin: skin.id, viewport: viewport.id }),
      })),
    })),
  );
}

const sideOf = (design: Design, screen: string, state: string): Side | undefined => {
  const found = design.screens.find((s) => s.id === screen);
  const one = found?.states.find((s) => s.id === state);
  return found && one && { screen: found, state: one };
};

/** A new state against each it may have been. */
function movedFrom(pair: Pair, is: Side, { moved = [], after }: Differing): Unit[][] {
  const found = moved.find((m) => m.state === is.state.id);
  return (found?.from ?? []).flatMap(({ screen, state, before }) => {
    const was = sideOf(pair.from, screen, state);
    const units = was && unitsOf(pair, [was, is], { before, after });
    return units ? [units] : [];
  });
}

/** What a state is held against; empty when it is new or has no like. */
function heldAgainst(pair: Pair, is: Side, entry: Differing): Unit[][] {
  const was = sideOf(pair.from, is.screen.id, is.state.id);
  if (!was) return movedFrom(pair, is, entry);
  const inputs = entry.fingerprints?.find((f) => f.state === is.state.id);
  // An existing state with no drawings to settle is already known equal.
  if (inputs && inputs.before === inputs.after) return [[]];
  // Persist the verdict under the original screen pair so old clients, approvals
  // and results from earlier comparison runs still use exactly the same names.
  const units = entry.before !== null && unitsOf(pair, [was, is], { before: entry.before, after: entry.after }, inputs);
  return units ? [units] : [];
}

/** A screen that is there now and may differ from what it was. */
function screenPlan(
  pair: Pair,
  entry: Differing,
  outright: Set<string>,
  places: ReadonlySet<string> | null,
): ScreenPlan | undefined {
  const is = pair.to.screens.find((s) => s.id === entry.screen);
  if (!is) return undefined;
  const was = pair.from.screens.find((s) => s.id === entry.screen);
  const states: ScreenPlan['states'] = new Map();
  for (const state of is.states) {
    if (places && !places.has(`${is.id}/${state.id}`)) continue;
    const against = heldAgainst(pair, { screen: is, state }, entry);
    if (against.length > 0) states.set(state.id, against);
    else outright.add(`${is.id}/${state.id}`);
  }
  // Other content, themes or sizes than before is a change even where every state looks the same,
  // and ends every state's approval. A state it no longer has is one too, unless it moved.
  const reshaped =
    was !== undefined && (was.profiles.join() !== is.profiles.join() || sheetOf(pair.from) !== sheetOf(pair.to));
  const lost = (was?.states ?? []).filter((s) => !is.states.some((x) => x.id === s.id));
  return { reshaped, lost: lost.map((s) => `${is.id}/${s.id}`), states };
}

/** `from` may be undefined: a version that cannot be read has no like of anything. */
export function planOf(
  to: Design,
  from: Design | undefined,
  differing: readonly Differing[],
  places: ReadonlySet<string> | null = null,
): Plan {
  const plan: Plan = { screens: new Map(), outright: new Set() };
  const pair = { from: from ?? { ...to, screens: [] }, to };
  for (const entry of differing) {
    const found = screenPlan(pair, entry, plan.outright, places);
    if (found) plan.screens.set(entry.screen, found);
  }
  return plan;
}
