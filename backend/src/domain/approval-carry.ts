/* Whether a screen's approval can carry from the version it was made at to a later one that changed
   something it is made of: only if it is drawn the same, which browsers find out and keep
   (contracts/src/results.ts). Here: what has to have been found the same. Pure. */
import { comparisonName } from '@beetle-design/contracts';
import type { Files } from './handoff-parts.js';

interface ScreenShape {
  states: string[];
  profiles: string[];
  skins: string[];
  viewports: string[];
  /** Content profiles, themes, each viewport's size and direction, as one text. */
  key: string;
}

interface DesignJson {
  rtl?: boolean;
  skins: { id: string }[];
  viewports: { id: string; width: number; height: number }[];
}

interface StatesJson {
  screens: Record<string, { profiles: string[]; states: { id: string }[] } | undefined>;
}

const read = <T>(files: Files, path: string) => JSON.parse(files.get(path) ?? 'null') as T | null;

/* A version's files do not change, and every state asks about them. */
const parsed = new WeakMap<Files, { design: DesignJson | null; states: StatesJson | null }>();

function filesRead(files: Files) {
  const found = parsed.get(files) ?? {
    design: read<DesignJson>(files, 'design.json'),
    states: read<StatesJson>(files, 'states.json'),
  };
  parsed.set(files, found);
  return found;
}

/** The drawings a screen has in a version. */
function shapeOf(files: Files, screen: string): ScreenShape | undefined {
  const { design, states: all } = filesRead(files);
  const entry = all?.screens[screen];
  if (!design || !entry) return undefined;
  const states = entry.states.map((s) => s.id).sort();
  const profiles = [...entry.profiles].sort();
  const skins = design.skins.map((s) => s.id).sort();
  const sizes = design.viewports.map((v) => `${v.id}:${v.width}x${v.height}`).sort();
  const viewports = design.viewports.map((v) => v.id);
  const key = JSON.stringify([profiles, skins, sizes, design.rtl === true]);
  return { states, profiles, skins, viewports, key };
}

/** The comparisons that must all have found the screen's state drawn the same; undefined when it
    cannot be: the state is not in both, or the screen has other content, themes or sizes than it
    had. `from` is the place it had before, for one that moved. */
export function comparisonsFor(
  { before, after }: { before: Files; after: Files },
  { screen, state, from }: { screen: string; state: string; from?: { screen: string; state: string } },
  hashes: { before: string; after: string },
): string[] | undefined {
  const old = from ?? { screen, state };
  const [was, is] = [shapeOf(before, old.screen), shapeOf(after, screen)];
  if (!was || !is || was.key !== is.key) return undefined;
  if (!was.states.includes(old.state) || !is.states.includes(state)) return undefined;
  const moved = from && { was: from.state };
  return is.profiles.flatMap((profile) =>
    is.skins.flatMap((skin) =>
      is.viewports.map((viewport) => comparisonName({ ...hashes, ...moved, screen, state, profile, skin, viewport })),
    ),
  );
}

/** What the comparisons of one state it could be have found; `unknown` while one is missing and none
    said they differ. */
export type Found = 'same' | 'differs' | 'unknown';

/** Whether an approval carries to a moved state, from what was found of each state it could be. It
    does when one approved is drawn the same and every one not approved is drawn differently, and
    waits while that is not yet known. Otherwise there is none: nothing is approved that was not. */
export function movedCarry(could: readonly { approved: boolean; found: Found }[]): 'holds' | 'pending' | 'none' {
  const approved = could.filter((c) => c.approved);
  const others = could.filter((c) => !c.approved);
  if (others.some((c) => c.found === 'same') || approved.every((c) => c.found === 'differs')) return 'none';
  const settled = approved.some((c) => c.found === 'same') && others.every((c) => c.found === 'differs');
  return settled ? 'holds' : 'pending';
}
