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
  /** All of the above, and each viewport's size, as one text. */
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

/** The drawings a screen has in a version. */
function shapeOf(files: Files, screen: string): ScreenShape | undefined {
  const design = read<DesignJson>(files, 'design.json');
  const entry = read<StatesJson>(files, 'states.json')?.screens[screen];
  if (!design || !entry) return undefined;
  const states = entry.states.map((s) => s.id).sort();
  const profiles = [...entry.profiles].sort();
  const skins = design.skins.map((s) => s.id).sort();
  const sizes = design.viewports.map((v) => `${v.id}:${v.width}x${v.height}`).sort();
  const viewports = design.viewports.map((v) => v.id);
  const key = JSON.stringify([states, profiles, skins, sizes, design.rtl === true]);
  return { states, profiles, skins, viewports, key };
}

/** The comparisons that must all have found the screen drawn the same; undefined when it cannot
    be: it has other states, content, themes or sizes than it had. */
export function comparisonsFor(
  { before, after }: { before: Files; after: Files },
  screen: string,
  hashes: { before: string; after: string },
): string[] | undefined {
  const [was, is] = [shapeOf(before, screen), shapeOf(after, screen)];
  if (!was || !is || was.key !== is.key) return undefined;
  return is.states.flatMap((state) =>
    is.profiles.flatMap((profile) =>
      is.skins.flatMap((skin) =>
        is.viewports.map((viewport) => comparisonName({ ...hashes, screen, state, profile, skin, viewport })),
      ),
    ),
  );
}
