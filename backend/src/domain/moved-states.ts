/* Which states of a later version may be states of the earlier one at another place: new where they
   are, with a state gone from its own place that puts nearly all the same words on the page
   (state-words.ts). These are only candidates; a browser draws both and says whether they are the
   same. Pure. */
import type { Files } from './handoff-parts.js';
import { newMemo, placedBy, readVersion, stateEntry, type Version } from './screen-differs.js';
import { saidBy, type StateEntry } from './state-words.js';

export interface Place {
  screen: string;
  state: string;
}

export interface Moved extends Place {
  /** The states gone from their places that it could be. */
  from: Place[];
}

/** The closest this many are drawn. */
export const mostCandidates = 4;

/** Of the shorter page's words, this share at least is on the longer one. The rest is room for what
    a style hides, which the files do not tell: a closed dialog that came along to the new screen. */
const enough = 0.8;

interface Entry {
  profiles: string[];
  states: { id: string; start?: { open?: string } }[];
}

interface DesignJson {
  rtl?: boolean;
  skins: { id: string }[];
  viewports: { id: string; width: number; height: number }[];
}

/** Content profiles, themes, sizes and direction: a state moved between screens with other ones is
    not the same state. */
function shapeOf(version: Version, profiles: readonly string[]): string {
  const design = version.memo.json(version.files.get('design.json') ?? 'null').value as DesignJson | null;
  const sizes = design?.viewports.map((v) => `${v.id}:${v.width}x${v.height}`).sort();
  const skins = design?.skins.map((s) => s.id).sort();
  return JSON.stringify([[...profiles].sort(), skins, sizes, design?.rtl === true]);
}

function screensOf({ files, memo }: Version): [string, Entry][] {
  const json = memo.json(files.get('states.json') ?? 'null').value as { screens?: Record<string, Entry> } | null;
  return Object.entries(json?.screens ?? {});
}

/** The states of a version that the other one does not have at their place. */
function only(version: Version, other: Version): StateEntry[] {
  return screensOf(version).flatMap(([screen, { profiles, states }]) => {
    const there = stateEntry(other, screen) as Entry | undefined;
    const has = new Set(there?.states.map((s) => s.id));
    return states.flatMap(({ id, start }) => (has.has(id) ? [] : [{ screen, state: id, open: start?.open, profiles }]));
  });
}

/** How often each word of each content profile is said; a word is known by its number in `known`,
    which all the states of a comparison share. */
function counted(words: ReturnType<typeof saidBy>['words'], known: Map<string, number>): Map<number, number> {
  const count = new Map<number, number>();
  for (const [profile, said] of words)
    for (const word of said) {
      const key = `${profile} ${word}`;
      let id = known.get(key);
      if (id === undefined) known.set(key, (id = known.size));
      count.set(id, (count.get(id) ?? 0) + 1);
    }
  return count;
}

/** The parts of a state's name, with its screen's: what a moved state is often renamed from. */
const namesOf = ({ screen, state }: Place) => new Set([...screen.split('-'), ...state.split('-')]);

/** Each state with what it puts on the page. */
function describer(version: Version, known: Map<string, number>) {
  const sources = new Map<string, string[]>();
  const sourcesOf = (screen: string) => {
    let found = sources.get(screen);
    if (!found) {
      const { components } = placedBy(version, screen);
      const paths = [`screens/${screen}.html`, ...[...components].sort()];
      sources.set(screen, (found = paths.flatMap((path) => version.files.get(path) ?? [])));
    }
    return found;
  };
  return (entry: StateEntry) => {
    const place: Place = { screen: entry.screen, state: entry.state };
    const { words, opened } = saidBy(version, entry, sourcesOf(entry.screen));
    const count = counted(words, known);
    const total = [...count.values()].reduce((sum, n) => sum + n, 0);
    return { place, shape: shapeOf(version, entry.profiles), count, total, opened };
  };
}

type Described = ReturnType<ReturnType<typeof describer>>;

/** Each entry made something of, stopping after each: one screen may have hundreds of states. */
function* oneByOne<T>(entries: readonly StateEntry[], make: (entry: StateEntry) => T): Generator<undefined, T[]> {
  const out: T[] = [];
  for (const entry of entries) {
    out.push(make(entry));
    yield;
  }
  return out;
}

/** How close a state gone is to a new one; undefined when it cannot be it. */
function closeness(is: Described, was: Described): number[] | undefined {
  if (was.shape !== is.shape) return undefined;
  const needed = enough * Math.min(is.total, was.total);
  // Given up once the words the other lacks leave too few to be enough.
  let both = 0;
  let lacking = 0;
  for (const [word, n] of is.count) {
    const shared = Math.min(n, was.count.get(word) ?? 0);
    both += shared;
    lacking += n - shared;
    if (is.total - lacking < needed) return undefined;
  }
  const [names, old] = [namesOf({ screen: '', state: is.place.state }), namesOf(was.place)];
  const shared = [...names].filter((name) => old.has(name)).length;
  const alike = shared / (names.size + old.size - shared);
  // What it opens says most, then the name, then how much of the page is the same.
  return [was.opened === is.opened ? 1 : 0, alike, both / (is.total + was.total - both || 1)];
}

const closer = (a: number[], b: number[]) => a.reduce((found, n, i) => found || (b[i] ?? 0) - n, 0);

function candidates(is: Described, gone: readonly Described[]): Place[] {
  return gone
    .flatMap((was) => {
      const score = closeness(is, was);
      return score ? [{ place: was.place, score }] : [];
    })
    .sort((a, b) => closer(a.score, b.score))
    .slice(0, mostCandidates)
    .map((found) => found.place);
}

/** The moved states, in steps: whoever asks may let other work run between them. */
export function* movedSteps(before: Files, after: Files, memo = newMemo()): Generator<undefined, Moved[]> {
  const [then, now] = [readVersion(before, memo), readVersion(after, memo)];
  const left = only(then, now);
  const came = only(now, then);
  if (left.length === 0 || came.length === 0) return [];
  const known = new Map<string, number>();
  const gone = yield* oneByOne(left, describer(then, known));
  const describe = describer(now, known);
  const found = yield* oneByOne(came, (entry) => {
    const is = describe(entry);
    return { ...is.place, from: candidates(is, gone) };
  });
  return found.filter((moved) => moved.from.length > 0);
}

export function movedStates(before: Files, after: Files): Moved[] {
  const steps = movedSteps(before, after);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
