/* Whether the product can be walked (docs/system/designs.md#ways): a press no interaction answers,
   an interaction nothing uses, and a flow with a step nobody can make or that ends elsewhere are
   findings, never refusals. The states no press leads to are told as information: most are
   conditions, such as loading, that nothing is meant to bring on. Read once from a version's files.
   Pure. */
import type { DesignWaysResponse } from '@beetle-design/contracts';
import { BACK } from '@beetle-design/contracts/links';
import { contentOf, flatOf, folderStates, laidPage, startsPlain, writtenAt } from '@beetle-design/contracts/folders';
import {
  ALL_FILE,
  interactionAt,
  interactionsOf,
  modelOf,
  rulesIn,
  screenFile,
  spotOf,
  targetSpot,
  walk,
  type Actor,
  type Flow,
  type Model,
  type Rule,
  type Rules,
  type Spot,
} from '@beetle-design/contracts/interactions';
import { controlsDrawn, type Control } from './drawn-presses.js';
import { elementsOf, type Element } from './design-html.js';
import type { Files } from './handoff-parts.js';
import { jsonLines } from './json-lines.js';
import { actorsOf, FLOWS_FILE, flowsOf } from './links.js';

export type Ways = Omit<DesignWaysResponse, 'version'>;
export type WayFinding = Ways['findings'][number];
type Unreached = Ways['unreached'][number];

/** As many as are listed. */
const MOST = 500;

interface Read {
  flat: Files;
  files: Files;
  model: Model;
  /** By `screen.state`, the controls it draws. */
  drawn: Map<string, Control[]>;
  /** The controls a place draws, with what is laid over it. */
  controls: (spot: Spot) => Control[];
}

const keyOf = ({ screen, state }: Spot) => `${screen}.${state}`;
const draws = (read: Read, spot: Spot, press: string) =>
  (spot.over ? read.controls(spot) : (read.drawn.get(keyOf(spot)) ?? [])).some((c) => c.press === press);
const said = (name: string) => name.replaceAll('-', ' ');

const parsedOnce = () => {
  const known = new Map<string, Element[]>();
  return (text: string) => {
    const found = known.get(text) ?? elementsOf(text);
    known.set(text, found);
    return found;
  };
};

/** Where a control's press is written, as a file of the design. */
function placesOf(flat: Files, parse: (text: string) => Element[]) {
  const screens = new Map<string, Map<string, number>>();
  return (control: Control): { path: string; line?: number } => {
    const screen = /^screens\/(.+)\.html$/.exec(control.file)?.[1];
    if (screen === undefined) return writtenAt(flat, control.file, control.line);
    // A state's page has lines of its own: the element is found by its id in the screen's one file.
    const ids =
      screens.get(screen) ??
      new Map(parse(flat.get(control.file) ?? '').flatMap((e) => (e.id ? [[e.id, e.line] as const] : [])));
    screens.set(screen, ids);
    return writtenAt(flat, control.file, ids.get(control.id ?? ''));
  };
}

/** Reads each state's page with each content it is designed for, a state at a time. */
function* readStates(flat: Files, files: Files, parse: (text: string) => Element[]): Generator<void, Read> {
  const listed = JSON.parse(flat.get('states.json') ?? '{"screens":{}}') as {
    screens: Record<string, { profiles: string[] }>;
  };
  const screens = Object.keys(listed.screens).map((id) => ({
    id,
    states: folderStates(flat, id) ?? [],
    plain: startsPlain(flat, id),
  }));
  const model = modelOf(interactionsOf(files), screens);
  const schema = JSON.parse(files.get('content.schema.json') ?? '{}') as unknown;
  const controls = ({ screen, state, over = [] }: Spot) => {
    const { html: markup, data } = laidPage(flat, { screen, state, over }) ?? { html: '', data: [] };
    const found = (listed.screens[screen]?.profiles ?? []).flatMap((profile) => {
      const content = { fixture: contentOf(flat, { screen, profile, data }), schema };
      return controlsDrawn(flat, { screen, states: [state, ...over], markup, content }, parse);
    });
    return [...new Map(found.map((c) => [`${c.press}|${c.file}|${c.id}`, c])).values()];
  };
  const drawn = new Map<string, Control[]>();
  for (const { id: screen, states } of screens)
    for (const { id: state } of states) {
      drawn.set(keyOf({ screen, state }), controls({ screen, state }));
      yield;
    }
  return { flat, files, model, drawn, controls };
}

const spotsOf = ({ model }: Read): Spot[] =>
  [...model.screens].flatMap(([screen, { states }]) => [...states].map((state) => ({ screen, state })));

/** A state's presses no rule of it answers; one switched off with `null` is answered. */
function unanswered(read: Read): WayFinding[] {
  const at = placesOf(read.flat, parsedOnce());
  const found = new Map<string, WayFinding>();
  for (const spot of spotsOf(read)) {
    const rules = rulesIn(read.model, spot);
    for (const control of read.drawn.get(keyOf(spot)) ?? []) {
      if (rules.has(control.press)) continue;
      const place = at(control);
      const key = `${place.path}:${place.line}:${control.press}:${spot.screen}`;
      const known = found.get(key);
      if (known) known.states?.push(spot.state);
      else
        found.set(key, {
          kind: 'unanswered',
          ...place,
          message: `No interaction answers "${control.press}"`,
          screen: spot.screen,
          states: [spot.state],
        });
    }
  }
  return [...found.values()];
}

/** Where a rule is written: the design's, a screen's or one state's. */
interface Written {
  path: string;
  keys: string[];
  press: string;
  rule: Rule;
  screen?: string;
  state?: string;
}

function written({ model }: Read): Written[] {
  const out: Written[] = [];
  const add = (rules: Rules | undefined, at: Omit<Written, 'press' | 'rule'>) => {
    for (const [press, rule] of Object.entries(rules ?? {}))
      if (rule) out.push({ ...at, keys: [...at.keys, press], press, rule });
  };
  add(model.interactions.design, { path: ALL_FILE, keys: ['on'] });
  for (const [screen, file] of Object.entries(model.interactions.screens)) {
    const path = screenFile(screen);
    add(file.on, { path, keys: ['on'], screen });
    for (const [state, { on }] of Object.entries(file.states ?? {}))
      add(on, { path, keys: ['states', state, 'on'], screen, state });
  }
  return out;
}

/** The states a rule is the one that holds in. Each state's rules are put together once, for all. */
function holding(read: Read) {
  const held = spotsOf(read).map((spot) => ({ spot, rules: rulesIn(read.model, spot) }));
  return ({ press, rule }: Written) => held.flatMap(({ spot, rules }) => (rules.get(press) === rule ? [spot] : []));
}

/** The places a rule takes from a state, other than that state: what it lays over it is shown too. */
const leadsTo = (read: Read, rule: Rule, spot: Spot): string[] =>
  [rule.target ?? rule.add ?? [], Object.values(rule.or ?? {})].flat().flatMap((target) => {
    const to = target === BACK ? undefined : targetSpot(read.model, spot.screen, target);
    return to && keyOf(to) !== keyOf(spot) ? [keyOf(to)] : [];
  });

const unusedOf = ({ path, press, screen, state }: Written, at: number | undefined): WayFinding => ({
  kind: 'unused',
  path,
  ...(at !== undefined && { line: at }),
  message: `No control uses the interaction "${press}"`,
  ...(screen !== undefined && { screen }),
  ...(state !== undefined && { states: [state] }),
});

/** Rules nothing presses, and the places the others lead to. Nobody presses a `by` one. */
function rulesFound(read: Read) {
  const unused: WayFinding[] = [];
  const led = new Set<string>();
  const lines = new Map<string, ReturnType<typeof jsonLines>>();
  const holdsIn = holding(read);
  for (const one of written(read)) {
    const { press, rule, path } = one;
    const from = holdsIn(one).filter((spot) => rule.by || draws(read, spot, press));
    for (const spot of from) for (const place of leadsTo(read, rule, spot)) led.add(place);
    if (from.length > 0 || rule.by) continue;
    const line = lines.get(path) ?? jsonLines(read.files.get(path) ?? '');
    lines.set(path, line);
    unused.push(unusedOf(one, line(one.keys)));
  }
  return { unused, led };
}

/** States that no interaction leads to and that nothing starts at or is taken to. */
function unreached(read: Read, led: Set<string>, ways: { flows: Flow[]; actors: Actor[] }): Unreached[] {
  const entry = (JSON.parse(read.files.get('design.json') ?? '{}') as { entry?: string }).entry;
  const named = [
    entry ?? spotsOf(read)[0]?.screen,
    ...ways.flows.map((f) => f.start),
    ...ways.actors.flatMap((a) => [a.start, ...Object.values(a.instead ?? {})]),
  ];
  for (const place of named) {
    const spot = place === undefined ? undefined : spotOf(read.model, place);
    if (spot) led.add(keyOf(spot));
  }
  return spotsOf(read)
    .filter((spot) => !led.has(keyOf(spot)))
    .map(({ screen, state }) => {
      const path = `screens/${screen}/states.json`;
      const text = read.files.get(path) ?? '';
      const at = text.indexOf(`"${state}"`);
      return { path, ...(at >= 0 && { line: text.slice(0, at).split('\n').length }), screen, state };
    });
}

const stepOf = (flow: Flow, at: number) => {
  const step = flow.steps?.[at] ?? '';
  return typeof step === 'string' ? { press: step, result: undefined } : { press: step.do, result: step.result };
};

const whyNot: Record<string, string> = {
  off: 'it is switched off there',
  unanswered: 'no interaction answers it',
  'no place': 'it leads to no state of the design',
};

/** A flow gone through, a step also being one that a control of its state makes. */
function goneThrough(read: Read, flow: Flow, actor: Actor | undefined) {
  const found = walk(read.model, flow, actor);
  const { places } = found;
  const spot = (at: number) => places[at] as Spot;
  const nobody = places.slice(0, flow.steps?.length ?? 0).findIndex((place, at) => {
    const { press } = stepOf(flow, at);
    const rule = rulesIn(read.model, place).get(press);
    return !!rule && !rule.by && !draws(read, place, press);
  });
  const on = (at: number) => `${said(spot(at).screen)}, ${said(spot(at).state)}`;
  const step = (at: number, why: string) => `stops at step ${at + 1}, "${stepOf(flow, at).press}" on ${on(at)}: ${why}`;
  if (nobody >= 0)
    return { places: places.slice(0, nobody + 1), problem: step(nobody, 'no control there says it'), at: nobody };
  const { stopped } = found;
  if (stopped) {
    const { result } = stepOf(flow, stopped.at);
    const why = whyNot[stopped.why] ?? `it has no outcome "${result}"`;
    const problem = places.length === 0 ? 'starts at no state of the design' : step(stopped.at, why);
    return { places, problem, at: stopped.at };
  }
  if (found.arrived) return { places };
  const ends = said(flow.ends?.replace('.', ', ') ?? '');
  return { places, problem: `ends on ${on(places.length - 1)}, not on ${ends}`, at: undefined };
}

function flowsFound(read: Read, { flows, actors }: { flows: Flow[]; actors: Actor[] }) {
  const able = actors.filter((a) => spotOf(read.model, a.start));
  const line = jsonLines(read.files.get(FLOWS_FILE) ?? '{}');
  const findings: WayFinding[] = [];
  const paths = flows.map((flow, i) => {
    // As Play has it: the flow's actor, else the first once there are two to choose from.
    const actor = able.find((a) => a.id === flow.actor) ?? (able.length > 1 ? able[0] : undefined);
    const { places, problem, at } = goneThrough(read, flow, actor);
    if (problem) {
      const keys = ['flows', i, ...(at === undefined ? ['ends'] : ['steps', at])];
      const where = line(keys) ?? line(['flows', i, 'id']);
      findings.push({
        kind: 'flow',
        path: FLOWS_FILE,
        ...(where !== undefined && { line: where }),
        message: `Flow "${flow.name}" ${problem}`,
        ...(places[0] && { screen: (places.at(-1) as Spot).screen, states: [(places.at(-1) as Spot).state] }),
        flow: flow.id,
      });
    }
    return { id: flow.id, name: flow.name, path: places.map(keyOf), broken: problem !== undefined };
  });
  return { findings, paths };
}

/** As many interactions as the answer lists. */
const INTERACTIONS = 5000;
const STATES = 1000;

/** The interactions a person can make, and those that happen by themselves, each with the states it
    can start in: those that draw its control, the screen's first before the others. */
function made(read: Read): Ways['interactions'] {
  const found = new Map<string, Set<string>>();
  for (const [screen, { states, first }] of read.model.screens)
    for (const state of [first, ...states]) {
      const spot = { screen, state };
      for (const [press, rule] of rulesIn(read.model, spot)) {
        const name = rule && (rule.by || draws(read, spot, press)) && interactionAt(read.model, spot, press);
        if (name) found.set(name, (found.get(name) ?? new Set()).add(state));
      }
    }
  return [...found].slice(0, INTERACTIONS).map(([name, states]) => ({ name, states: [...states].slice(0, STATES) }));
}

/** What can and cannot be walked in a version's files; it pauses after each state. */
export function* waySteps(files: Files): Generator<void, Ways> {
  const flat = flatOf(files);
  const read = yield* readStates(flat, files, parsedOnce());
  const ways = { flows: flowsOf(flat) as Flow[], actors: actorsOf(flat) as Actor[] };
  const { unused, led } = rulesFound(read);
  const flows = flowsFound(read, ways);
  const findings = [...flows.findings, ...unanswered(read), ...unused];
  const untouched = unreached(read, led, ways);
  return {
    interactions: made(read),
    findings: findings.slice(0, MOST),
    unreached: untouched.slice(0, MOST),
    dropped: Math.max(0, findings.length - MOST) + Math.max(0, untouched.length - MOST),
    flows: flows.paths,
  };
}
