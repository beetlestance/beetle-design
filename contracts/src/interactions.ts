/* Where a press leads (docs/system/designs.md#interactions): a control says only what was pressed,
   and the screen's interactions.json, or the design's, says where that goes. One resolver, used by the
   server and the page. Pure: the files have been checked or are checked by the caller. */
import { BACK, targetOf } from './links.js';

export interface Rule {
  /** A state of this screen, `screen.state`, or `back`. */
  target: string;
  /** A motion of styles/motion.css; design.json's `move` without one. */
  move?: string | undefined;
  /** Nobody presses it: it happens by itself, or as the person types. */
  by?: 'itself' | 'typing' | undefined;
  /** Other outcomes, by name. */
  or?: Readonly<Record<string, string>> | undefined;
}

/** By press name; null switches an inherited one off. */
export type Rules = Readonly<Record<string, Rule | null>>;

export interface ScreenRules {
  on?: Rules | undefined;
  states?: Readonly<Record<string, { on?: Rules | undefined }>> | undefined;
}

export interface Interactions {
  design: Rules;
  screens: Readonly<Record<string, ScreenRules>>;
}

export interface Spot {
  screen: string;
  state: string;
}

export interface Actor {
  id: string;
  name: string;
  /** A screen, or screen.state. */
  start: string;
  /** What is drawn for them as it is: whole screens, or single states. */
  sees?: readonly string[] | undefined;
  /** By the place an interaction leads to, the one this actor is taken to. */
  instead?: Readonly<Record<string, string>> | undefined;
}

export type Step = string | { readonly do: string; readonly result?: string | undefined };

export interface Flow {
  id: string;
  name: string;
  /** A screen, or screen.state. */
  start: string;
  /** What playing it is for, in a few words. */
  goal?: string | undefined;
  /** Who goes through it. */
  actor?: string | undefined;
  steps?: readonly Step[] | undefined;
  /** The place the steps arrive at. */
  ends?: string | undefined;
}

export interface Model {
  interactions: Interactions;
  /** By screen: its state ids, and the one a screen alone means. */
  screens: ReadonlyMap<string, { states: ReadonlySet<string>; first: string }>;
}

/** The model of screens as a design lists them; a state that opens nothing is the plain one. */
export function modelOf(
  interactions: Interactions,
  screens: readonly { id: string; states: readonly { id: string; open: string | null }[] }[],
): Model {
  return {
    interactions,
    screens: new Map(
      screens.map(({ id, states }) => [
        id,
        {
          states: new Set(states.map((s) => s.id)),
          first: (states.find((s) => s.open === null) ?? states[0])?.id ?? '',
        },
      ]),
    ),
  };
}

export const ALL_FILE = 'interactions.json';
export const screenFile = (screen: string) => `screens/${screen}/${ALL_FILE}`;

/** The files of a design as written; what cannot be read is left out. */
export function interactionsOf(files: ReadonlyMap<string, string>): Interactions {
  const read = (path: string): Record<string, unknown> => {
    try {
      const value = JSON.parse(files.get(path) ?? '{}') as unknown;
      return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  const screens = [...files.keys()].flatMap(
    (path) => /^screens\/([a-z0-9-]+)\/interactions\.json$/.exec(path)?.[1] ?? [],
  );
  return {
    design: (read(ALL_FILE).on ?? {}) as Rules,
    screens: Object.fromEntries(screens.map((id) => [id, read(screenFile(id)) as ScreenRules])),
  };
}

const own = <T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined =>
  record && Object.hasOwn(record, key) ? record[key] : undefined;

/** The rules that hold in a state, by press: the state's own win, then the screen's, then the design's. */
export function rulesIn({ interactions }: Model, { screen, state }: Spot): Map<string, Rule | null> {
  const file = own(interactions.screens, screen);
  return new Map([
    ...Object.entries(interactions.design),
    ...Object.entries(file?.on ?? {}),
    ...Object.entries(own(file?.states, state)?.on ?? {}),
  ]);
}

/** The place `screen` or `screen.state` names; undefined for one the design lacks. */
export function spotOf({ screens }: Model, written: string): Spot | undefined {
  const target = targetOf(written);
  const screen = target && screens.get(target.screen);
  if (!screen) return undefined;
  const state = target.state ?? screen.first;
  return screen.states.has(state) ? { screen: target.screen, state } : undefined;
}

/** The place a rule's target names, seen from a screen: a state of it, or `screen.state`. */
export const targetSpot = (model: Model, screen: string, written: string): Spot | undefined =>
  spotOf(model, written.includes('.') ? written : `${screen}.${written}`);

const same = (a: Spot, b: Spot) => a.screen === b.screen && a.state === b.state;

/** Where the actor is taken in this place's stead. */
export function insteadOf(model: Model, actor: Actor | undefined, spot: Spot): Spot {
  for (const [from, to] of Object.entries(actor?.instead ?? {})) {
    const at = spotOf(model, from);
    if (at && same(at, spot)) return spotOf(model, to) ?? spot;
  }
  return spot;
}

/** A written place, as this actor gets to it. */
export function placeFor(model: Model, actor: Actor | undefined, written: string): Spot | undefined {
  const spot = spotOf(model, written);
  return spot && insteadOf(model, actor, spot);
}

/** Whether the place is drawn for the actor: what they see, start at or are taken to. */
export function drawnFor(model: Model, actor: Actor, spot: Spot): boolean {
  if (actor.sees?.includes(spot.screen)) return true;
  return [
    actor.start,
    ...(actor.sees ?? []).filter((s) => s.includes('.')),
    ...Object.values(actor.instead ?? {}),
  ].some((written) => {
    const at = spotOf(model, written);
    return at !== undefined && same(at, spot);
  });
}

export interface Ask extends Spot {
  press: string;
  actor?: Actor | undefined;
  /** The outcome wanted, of the rule's `or`; the ordinary one without it. */
  result?: string | undefined;
  /** Where the play came from, which `back` returns to. */
  from?: Spot | undefined;
}

export type Resolved =
  | { ok: true; to: Spot; rule: Rule; back: boolean }
  | { ok: false; why: 'off' | 'unanswered' | 'no result' | 'no place' };

/** Where a press on a screen in a state leads for an actor, or why nowhere. */
export function resolve(model: Model, { screen, state, press, actor, result, from }: Ask): Resolved {
  const rule = rulesIn(model, { screen, state }).get(press);
  if (rule === null) return { ok: false, why: 'off' };
  if (rule === undefined) return { ok: false, why: 'unanswered' };
  const target = result === undefined ? rule.target : own(rule.or, result);
  if (target === undefined) return { ok: false, why: 'no result' };
  const back = target === BACK;
  // With nowhere to go back to, the screen's default state.
  if (back && from) return { ok: true, to: from, rule, back };
  const spot = back ? spotOf(model, screen) : targetSpot(model, screen, target);
  return spot ? { ok: true, to: insteadOf(model, actor, spot), rule, back } : { ok: false, why: 'no place' };
}

export interface Walk {
  /** The places it goes through, the start first. */
  places: Spot[];
  /** The step, from 0, that nobody can make; and why. */
  stopped?: { at: number; why: string } | undefined;
  /** Whether it arrives where it says it ends. */
  arrived: boolean;
}

/** A flow gone through: each step's press resolved where the one before arrived. */
export function walk(model: Model, flow: Flow, actor: Actor | undefined): Walk {
  const start = placeFor(model, actor, flow.start);
  if (!start) return { places: [], stopped: { at: 0, why: 'no place' }, arrived: false };
  const places = [start];
  const behind: Spot[] = [];
  for (const [at, step] of (flow.steps ?? []).entries()) {
    const here = places.at(-1) as Spot;
    const { do: press, result } = typeof step === 'string' ? { do: step, result: undefined } : step;
    const found = resolve(model, { ...here, press, result, actor, from: behind.at(-1) });
    if (!found.ok) return { places, stopped: { at, why: found.why }, arrived: false };
    if (found.back) behind.pop();
    else behind.push(here);
    places.push(found.to);
  }
  const ends = flow.ends === undefined ? undefined : placeFor(model, actor, flow.ends);
  return { places, arrived: flow.ends === undefined || (!!ends && same(ends, places.at(-1) as Spot)) };
}

/* An interaction is one screen's click: a press of a screen, and the screen it takes to, or `back`.
   It is what Play lists and what is approved; an exit of one screen is the enter of the other. */
export interface Interaction {
  /** `screen.press.to`. */
  name: string;
  screen: string;
  press: string;
  /** The screen it goes to, its own among them, or `back`. */
  to: string;
  by?: Rule['by'];
  /** Each way it goes in the states of its screen, one for each that differs. */
  goes: Going[];
}

export interface Going {
  /** `screen.state`, or `back`. */
  target: string;
  /** The other outcomes, by name, each with where it leads. */
  or: [string, string][];
  /** The motion it goes by, the design's where the rule names none. */
  move: string | undefined;
}

const nameOf = (model: Model, screen: string, press: string, rule: Rule) => {
  const to = rule.target === BACK ? BACK : targetSpot(model, screen, rule.target)?.screen;
  return to === undefined ? undefined : `${screen}.${press}.${to}`;
};

/** The interaction a press in a state is; undefined where no rule leads anywhere. */
export function interactionAt(model: Model, spot: Spot, press: string): string | undefined {
  const rule = rulesIn(model, spot).get(press);
  return rule ? nameOf(model, spot.screen, press, rule) : undefined;
}

const placeSaid = (model: Model, screen: string, written: string) => {
  const spot = written === BACK ? undefined : targetSpot(model, screen, written);
  return spot ? `${spot.screen}.${spot.state}` : written;
};

function goingOf(model: Model, screen: string, rule: Rule, move: string | undefined): Going {
  const or = Object.entries(rule.or ?? {})
    .map(([name, to]): [string, string] => [name, placeSaid(model, screen, to)])
    .sort(([a], [b]) => a.localeCompare(b));
  return { target: placeSaid(model, screen, rule.target), or, move: rule.move ?? move };
}

/** Every interaction the rules give, by name, whether or not a state draws its control; `move` is
    the design's own motion. */
export function interactionsIn(model: Model, move: string | undefined): Map<string, Interaction> {
  const found = new Map<string, Interaction>();
  const seen = new Set<string>();
  for (const [screen, { states }] of model.screens)
    for (const state of states)
      for (const [press, rule] of rulesIn(model, { screen, state })) {
        const name = rule ? nameOf(model, screen, press, rule) : undefined;
        if (!rule || name === undefined) continue;
        const going = goingOf(model, screen, rule, move);
        const key = `${name} ${JSON.stringify(going)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const known = found.get(name);
        if (known) known.goes.push(going);
        else {
          const to = name.slice(name.lastIndexOf('.') + 1);
          found.set(name, { name, screen, press, to, ...(rule.by && { by: rule.by }), goes: [going] });
        }
      }
  return found;
}
