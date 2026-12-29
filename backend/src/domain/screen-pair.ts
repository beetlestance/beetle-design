/* What differs between two versions of a design, screen by screen (screen-differs.ts), reading what
   the two share once. Screen by screen, so that the caller can let other work run between them. */
import { isContentFor } from '@beetle-design/contracts/folders';
import type { Files } from './handoff-parts.js';
import { looksOf, madeOf, newMemo, placedBy, readVersion, stateEntry, type Version } from './screen-differs.js';

export interface ScreenJudged {
  screen: string;
  /** Among the screens that differ: added, removed, or made of something else. */
  listed: boolean;
  /** A screen of the later states.json that may look different: what a reader sees of it in each. */
  looks?: { before: string | null; after: string } | undefined;
}

const identical = (a: Files, b: Files) => a.size === b.size && [...a].every(([path, text]) => b.get(path) === text);

/** What every screen is drawn with. */
const isShared = (path: string) =>
  ['design.json', 'tokens.json', 'content.schema.json'].includes(path) || /^(styles|fixtures)\//.test(path);

const sharedOf = (files: Files) => new Map([...files].filter(([path]) => isShared(path)));

const filed = (files: Files) => new Set([...files.keys()].flatMap((p) => /^screens\/(.+)\.html$/.exec(p)?.[1] ?? []));

const stated = ({ files, memo }: Version): string[] => {
  const text = files.get('states.json');
  const read = text === undefined ? null : (memo.json(text).value as { screens?: object } | null);
  return Object.keys(read?.screens ?? {});
};

interface Pair {
  then: Version;
  now: Version;
  /** What the screen shares with others is the same in both. */
  shared: (screen: string) => boolean;
}

/** Nothing the screen is made of changed, so it needs no looking at. */
function untouched({ then, now, shared }: Pair, screen: string): boolean {
  if (!shared(screen)) return false;
  const file = `screens/${screen}.html`;
  const same = (path: string) => then.files.get(path) === now.files.get(path);
  if (!same(file) || JSON.stringify(stateEntry(then, screen)) !== JSON.stringify(stateEntry(now, screen))) return false;
  return [...placedBy(now, screen).components].every(same);
}

/** The screen as a reader sees it in each, when it may differ. */
function looks({ then, now }: Pair, screen: string, had: boolean): ScreenJudged['looks'] {
  const after = looksOf(now, screen);
  const before = had ? looksOf(then, screen) : null;
  return before === after ? undefined : { before, after };
}

/** The screens of each: those with a file, and those states.json names. */
interface Sides {
  before: Set<string>;
  after: Set<string>;
  had: Set<string>;
  has: Set<string>;
}

/** Whether the screen is among those that differ; `seen` is how it looks where that is not the same. */
function isListed(pair: Pair, { before, after, had }: Sides, screen: string, seen: ScreenJudged['looks']): boolean {
  const { then, now } = pair;
  if (before.has(screen) !== after.has(screen)) return true;
  if (!before.has(screen)) return false;
  // What looks different is made of something else, where both leave out the same from the look.
  if (seen !== undefined && had.has(screen) && then.leads().rule === now.leads().rule) return true;
  return madeOf(then, screen) !== madeOf(now, screen);
}

function judged(pair: Pair, sides: Sides, screen: string): ScreenJudged {
  const { before, after, had, has } = sides;
  const asked = has.has(screen);
  // A screen new to states.json is looked at whatever its files say.
  if ((!asked || had.has(screen)) && untouched(pair, screen))
    return { screen, listed: before.has(screen) !== after.has(screen) };
  const seen = asked ? looks(pair, screen, had.has(screen)) : undefined;
  return { screen, listed: isListed(pair, sides, screen, seen), looks: seen };
}

/** Whether what a screen shares is the same in both; content only other screens read does not count. */
function sharing(then: Version, now: Version): Pair['shared'] {
  let changed: string[] | undefined;
  return (screen) => {
    changed ??= [...new Set([...sharedOf(then.files).keys(), ...sharedOf(now.files).keys()])].filter(
      (path) => then.files.get(path) !== now.files.get(path),
    );
    return !changed.some((path) => isContentFor(path, screen)) && then.leads().rule === now.leads().rule;
  };
}

/** The screens to judge, and the judging of each; none when the two are the same files. */
export function comparing(start: Files, latest: Files) {
  if (identical(start, latest))
    return { memo: newMemo(), screens: [], judge: (screen: string): ScreenJudged => ({ screen, listed: false }) };
  const memo = newMemo();
  const [then, now] = [readVersion(start, memo), readVersion(latest, memo)];
  const pair: Pair = {
    then,
    now,
    shared: sharing(then, now),
  };
  const sides: Sides = {
    before: filed(then.files),
    after: filed(now.files),
    had: new Set(stated(then)),
    has: new Set(stated(now)),
  };
  return {
    memo,
    screens: [...new Set([...sides.has, ...sides.before, ...sides.after])],
    judge: (screen: string) => judged(pair, sides, screen),
  };
}

/** `differingScreens` a screen at a time, so that the caller can let other work run between them. */
export function* differingSteps(start: Files, latest: Files): Generator<void, string[]> {
  const { screens, judge } = comparing(start, latest);
  const differ: string[] = [];
  for (const screen of screens) {
    if (judge(screen).listed) differ.push(screen);
    yield;
  }
  return differ.sort();
}

/** The screens that may look different in `latest`: added, removed, or using something that
    changed. A handoff's rule is wider: there any shared file counts. */
export function differingScreens(start: Files, latest: Files): string[] {
  const steps = differingSteps(start, latest);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
