/* Picks: the next version made from a different direction for each of several screens. A file only
   one screen uses comes from that screen's direction. A file screens share is taken from whichever
   picked direction changed it, unless two changed it differently. By whole file, as ever. Pure. */
import { flatOf, flatPath } from '@beetle-design/contracts/folders';
import { withChanges, type DirectionChange } from './direction.js';
import { differingScreens } from './screen-pair.js';
import { partsOf, type Files } from './handoff-parts.js';

/** One direction some screens were picked from. */
export interface Picked {
  id: string;
  name: string;
  /** The screens picked from it. */
  screens: ReadonlySet<string>;
  changes: readonly DirectionChange[];
  /** Its files now, as text. */
  files: Files;
}

/** A file taken from a picked direction; `shared` when more than one screen may use it. */
export interface Taken {
  from: Picked;
  change: DirectionChange;
  shared: boolean;
}

/** The screens that place a component, in any of the versions. */
function placing(path: string, versions: readonly Files[]): Set<string> {
  const users = new Set<string>();
  for (const files of versions.map(flatOf))
    for (const file of files.keys()) {
      const screen = /^screens\/(.+)\.html$/.exec(file)?.[1];
      if (screen !== undefined && partsOf(files, screen).components.has(path)) users.add(screen);
    }
  return users;
}

/** The one screen that uses a file; undefined when screens share it. */
function ownerOf(path: string, versions: readonly Files[]): string | undefined {
  const read = flatPath(path);
  const own = /^screens\/(.+)\.html$/.exec(read)?.[1];
  if (own !== undefined || !read.startsWith('components/')) return own;
  const users = placing(read, versions);
  return users.size === 1 ? [...users][0] : undefined;
}

/** What each picked direction gives the next version of `design`. */
export function takenFrom(design: Files, picked: readonly Picked[]): Taken[] {
  return picked.flatMap((from) =>
    from.changes.flatMap((change) => {
      const owner = ownerOf(change.path, [design, from.files]);
      if (owner !== undefined && !from.screens.has(owner)) return [];
      return [{ from, change, shared: owner === undefined }];
    }),
  );
}

/** The files that picked directions changed differently, each with the names of those that did. */
export function clashes(taken: readonly Taken[]): { path: string; names: string[] }[] {
  const byPath = new Map<string, Taken[]>();
  for (const t of taken) byPath.set(t.change.path, [...(byPath.get(t.change.path) ?? []), t]);
  return [...byPath]
    .filter(([, of]) => new Set(of.map((t) => t.change.sha256)).size > 1)
    .map(([path, of]) => ({ path, names: of.map((t) => t.from.name) }))
    .sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** `design` with the taken files over it. */
export function withTaken(design: Files, taken: readonly Taken[]): Map<string, string> {
  const texts = new Map(taken.map((t) => [t.change.path, t.from.files.get(t.change.path) ?? '']));
  return withChanges(
    design,
    taken.map((t) => t.change),
    (path) => texts.get(path) ?? '',
  );
}

/** Per direction, the shared files that also change screens nobody picked. */
export function alsoChanged(design: Files, picked: readonly Picked[], taken: readonly Taken[]) {
  const chosen = new Set(picked.flatMap((p) => [...p.screens]));
  return picked.flatMap(({ id }) => {
    const shared = taken.filter((t) => t.shared && t.from.id === id);
    const screens = differingScreens(design, withTaken(design, shared)).filter((screen) => !chosen.has(screen));
    if (!screens.length) return [];
    // The files that by themselves change one of those screens.
    const files = shared
      .filter((t) => differingScreens(design, withTaken(design, [t])).some((screen) => screens.includes(screen)))
      .map((t) => t.change.path);
    return [{ direction: id, files: files.length ? files : shared.map((t) => t.change.path), screens }];
  });
}
