/* Directions (D5): a named alternative to a design, held as the files it changed since the version it
   started from. Pure: what a direction's files are, which screens it changed, and how it is merged
   back by whole file. Nothing here merges inside a file. */
import { elementsOf } from './design-html.js';
import type { DesignProblem } from './design.js';
import { changedFor, partsOf, type Files } from './handoff-parts.js';

export const directionLimits = { open: 4, listedClosed: 200 } as const;

/** A file a direction changed: its blob now, or null when the direction deleted it. */
export interface DirectionChange {
  path: string;
  sha256: string | null;
}

/** The files that are not the same in `now` as in `start`, by any comparable value of a file. */
export function changedSince(start: ReadonlyMap<string, string>, now: ReadonlyMap<string, string>): DirectionChange[] {
  return [...new Set([...start.keys(), ...now.keys()])]
    .filter((path) => start.get(path) !== now.get(path))
    .sort()
    .map((path) => ({ path, sha256: now.get(path) ?? null }));
}

/** `start` with a direction's changes over it. */
export function withChanges<T>(
  start: ReadonlyMap<string, T>,
  changes: readonly DirectionChange[],
  file: (path: string, sha256: string) => T,
): Map<string, T> {
  const files = new Map(start);
  for (const { path, sha256 } of changes)
    if (sha256 === null) files.delete(path);
    else files.set(path, file(path, sha256));
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}

const screensIn = (files: Files) => [...files.keys()].flatMap((p) => /^screens\/(.+)\.html$/.exec(p)?.[1] ?? []);

/** The screens that look different in `now`: added, removed, or changed by the rule a handoff uses
    (the screen, the components it places, its states, and what every screen shares). */
export function differingScreens(start: Files, now: Files): string[] {
  const before = new Set(screensIn(start));
  const after = new Set(screensIn(now));
  return [...new Set([...before, ...after])].sort().filter((screen) => {
    if (!before.has(screen) || !after.has(screen)) return true;
    const components = new Set([...partsOf(start, screen).components, ...partsOf(now, screen).components]);
    return changedFor(screen, start, now, { components }).length > 0;
  });
}

/** The files both sides changed since the start, in different ways. */
export function mergeConflicts(
  start: ReadonlyMap<string, string>,
  design: ReadonlyMap<string, string>,
  changes: readonly DirectionChange[],
): string[] {
  return changes
    .filter(({ path, sha256 }) => {
      const theirs = design.get(path) ?? null;
      return theirs !== (start.get(path) ?? null) && theirs !== sha256;
    })
    .map(({ path }) => path);
}

/** Each `file name` pair where a `bd-use` names a component the files do not have. */
function missingComponents(files: Files): Set<string> {
  const missing = new Set<string>();
  for (const [path, text] of files)
    if (path.endsWith('.html'))
      for (const el of elementsOf(text)) {
        const name = el.tag === 'bd-use' ? (el.attrs.get('name') ?? '') : undefined;
        if (name !== undefined && !files.has(`components/${name}.html`)) missing.add(`${path} ${name}`);
      }
  return missing;
}

/** Components the merged files place but lack, although neither side did: one side removed what the
    other uses. The checks of a version's files do not look at this. */
export function brokenByMerge(merged: Files, design: Files, direction: Files): DesignProblem[] {
  const before = new Set([...missingComponents(design), ...missingComponents(direction)]);
  return [...missingComponents(merged)]
    .filter((pair) => !before.has(pair))
    .map((pair) => {
      const [path = '', name = ''] = pair.split(' ');
      return { path, message: `places component ${name}, which the merged design does not have` };
    });
}
