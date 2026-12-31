/* What the parts of one run share, and how they ask for a page. Many pages are asked for at once;
   the bench decides how many are drawn. What is made of them is put together in the order one page
   after another would give. */
import { hashOf } from '../../../../frame/hash.js';
import { lookKey, type Condition, type LookFinding } from '../../../../frame/protocol.js';
import { drawingOf, type Design, type ScreenDef, type StateDef } from '../model.js';
import type { Eyes } from '../changed/eyes.js';
import type { Shows } from './attribute.js';
import type { Fixture } from './fixture.js';
import type { Observed, Page } from './observed.js';
import type { Place } from './places.js';
import type { Run } from './results.js';
import { withUses, type Round, type Use } from './rounds.js';
import { profileOf, type ScreenContent } from './screen.js';

/** One drawing, while it is on its page. */
export type Drawn = Pick<Eyes, 'rects' | 'look' | 'explain'>;

export interface Bench {
  /** Draws a page and asks `task` about it; the page is the task's until it ends. `original` is the
      state's id where the page has the design's own content. */
  page: <T>(
    ...drawing: [...Parameters<Eyes['load']>, original: string | undefined, task: (page: Drawn) => Promise<T>]
  ) => Promise<{ failure: string } | { answer: T }>;
  /** Whether a page has nothing to do. */
  spare: () => boolean;
}

export interface Control {
  stopped: () => boolean;
  update: (change: Partial<Run>) => void;
  bench: Bench;
}

/** A state with fields of its own, and the sets that fill them. */
export interface Looked {
  state: StateDef;
  rounds: Round[];
  /** The same without the interface's own words, for the conditions: a translation is one "if" and
      a condition another. */
  data: Round[];
}

export interface Going {
  design: Design;
  screen: ScreenDef;
  content: ScreenContent;
  readonly bench: Bench;
  control: Control;
  places: Place[];
  /** By state and place: what the page as designed has, so what is not news. */
  before: Map<string, Set<string>>;
  seen: Map<string, Observed>;
  /** Blamed in the round at hand, with only that page yet: told as still measuring (progress.ts). */
  measuring: Map<string, Observed>;
  /** When those are told next. */
  due?: ReturnType<typeof setTimeout> | undefined;
  /** What the looks find, by all a page is drawn from. */
  drawn: Map<string, Promise<Set<string>>>;
  /** Looks asked for, by state, place and the values on the page. */
  looks: Map<string, Promise<Set<string>>>;
  /** Those asked before they were wanted. Waited for before the run ends. */
  early: Promise<unknown>[];
  /** Fields the page showed at some size. */
  shown: Set<string>;
}

export class Stopped extends Error {}

/** Waits for all of them, so that nothing is left drawing when one of them fails. */
export async function together<T>(tasks: readonly Promise<T>[]): Promise<T[]> {
  const done = await Promise.allSettled(tasks);
  return done.map((one) => {
    if (one.status === 'rejected') throw one.reason;
    return one.value;
  });
}

interface At {
  state: StateDef;
  place: Place;
  fixture?: Fixture;
}

/** The design's own parts: the same on every page of a run. */
const OF_DESIGN = new Set(['tokens', 'css', 'schema', 'components']);

/** What a page is drawn from, and a key that two pages share when nothing they are given differs. */
function drawingAt(going: Going, { state, place, fixture }: At) {
  if (going.control.stopped()) throw new Stopped();
  const { design, screen } = going;
  const skin = design.file.skins[0]?.id ?? '';
  const drawing = drawingOf(design, { screen, state, profile: profileOf(screen), skin, fixture });
  if (!drawing.ok) return drawing;
  const conditions: Condition[] = place.conditions;
  const payload = { ...drawing.payload, conditions };
  const own = Object.entries(payload).filter(([name]) => !OF_DESIGN.has(name));
  return { ok: true as const, payload, key: hashOf(JSON.stringify([place.width, place.height, own])) };
}

/** Draws a state at a place and asks about it; the reason where it does not load. What the page's
    look finds is kept, so that the same page is not drawn to be looked at again. */
export async function onPage<T>(
  going: Going,
  at: At,
  task: (page: Drawn) => Promise<T>,
): Promise<{ failure: string } | { answer: T }> {
  const drawing = drawingAt(going, at);
  if (!drawing.ok) return { failure: drawing.reason };
  const { payload, key } = drawing;
  const original = at.fixture === undefined ? at.state.id : undefined;
  return going.bench.page(payload, at.place, original, (page) =>
    task({
      rects: (anchors) => page.rects(anchors),
      explain: (wanted) => page.explain(wanted),
      look: async () => {
        const found = await page.look();
        going.drawn.set(key, Promise.resolve(new Set(found.map(lookKey))));
        return found;
      },
    }),
  );
}

export const atPlace = (state: StateDef, place: Place | string) =>
  `${state.id}|${typeof place === 'string' ? place : place.id}`;

/** The problems of a page with these values on it. */
export function lookAt(going: Going, state: StateDef, place: Place, fixture: Fixture): Promise<Set<string>> {
  const drawing = drawingAt(going, { state, place, fixture });
  if (!drawing.ok) return Promise.resolve(new Set());
  let found = going.drawn.get(drawing.key);
  if (!found) {
    found = onPage(going, { state, place, fixture }, (page) => page.look()).then(
      (drawn) => new Set('answer' in drawn ? drawn.answer.map(lookKey) : []),
    );
    going.drawn.set(drawing.key, found);
  }
  return found;
}

/** The problems of a page with only these values on it, looked at once. */
export function showing(going: Going, state: StateDef, place: Place, wanted: string): Shows {
  const keyOf = (uses: readonly Use[]) => `${atPlace(state, place)}|${JSON.stringify(uses)}`;
  const look = (uses: readonly Use[]) => {
    const key = keyOf(uses);
    let found = going.looks.get(key);
    if (!found) {
      found = lookAt(going, state, place, withUses(going.content.in(state.id), uses));
      going.looks.set(key, found);
    }
    return found;
  };
  const shows: Shows = async (uses) => (await look(uses)).has(wanted);
  // A page that fails is told to whoever asks for it in earnest.
  shows.ahead = (uses) => {
    if (going.bench.spare() && !going.looks.has(keyOf(uses))) going.early.push(look(uses).catch(() => undefined));
  };
  return shows;
}

/** Which of these fields, of this state and not shown yet, have elements, and where. */
function unshown(going: Going, state: StateDef, names: Iterable<string>) {
  const { content, shown } = going;
  const wanted = [...new Set(names)].filter((name) => !shown.has(name) && content.states.get(name)?.id === state.id);
  const chains = wanted.map((name) => ({ name, at: content.at.get(name) ?? [] }));
  return { chains, anchors: chains.flatMap((c) => c.at.flatMap((chain) => chain.slice(0, 1))) };
}

export interface Seen {
  found: LookFinding[];
  rects: Awaited<ReturnType<Drawn['rects']>>;
}

/** Looks at a page, and finds where it has the fields not shown so far. */
export async function lookOn(going: Going, page: Drawn, state: StateDef, names: Iterable<string>): Promise<Seen> {
  const found = await page.look();
  const { anchors } = unshown(going, state, names);
  return { found, rects: anchors.length === 0 ? {} : await page.rects(anchors) };
}

/** Notes which of these fields have elements on a page looked at. */
export function noteShown(going: Going, state: StateDef, names: Iterable<string>, rects: Seen['rects']) {
  const { chains, anchors } = unshown(going, state, names);
  if (anchors.length === 0) return;
  for (const { name, at } of chains) {
    const visible = at.some(([a]) => !a || (rects[`${a.file}#${a.id}`] ?? []).some((r) => r.w > 0 && r.h > 0));
    if (visible) going.shown.add(name);
  }
}

export const observedOf = (found: LookFinding, state: StateDef, place: Place) => ({
  ...{ id: lookKey(found), rule: found.rule, level: found.level, anchors: found.anchors, row: found.row },
  part: found.part,
  ...{ state: state.id, places: [place.id], worst: [] },
  ...{ seenIn: new Map<string, readonly Use[]>(), pages: new Map<string, Page | null>() },
  ...{ cause: undefined, fix: undefined, explained: false },
});
