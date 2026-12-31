/* The screens someone has open, known by what their page asks the renderer for. The work nobody waits
   for does these first: a comparison, the pass over missing checks, Matrix's pictures. */

/** How long after it last asked a page counts as open. */
const OPEN_MS = 10 * 60_000;
/** Of one project. */
const MOST = 20;

const asked = new Map<string, Map<string, number>>();

export function noteOpen(project: string, screen: string) {
  const screens = asked.get(project) ?? new Map<string, number>();
  asked.set(project, screens);
  // The last asked for is the last in the map.
  screens.delete(screen);
  screens.set(screen, Date.now());
  for (const [id, at] of screens) if (screens.size > MOST || Date.now() - at > OPEN_MS) screens.delete(id);
}

/** How late a screen was asked for, more for a later one; 0 where nobody has it open. */
export function openness(project: string, screen: string) {
  const at = asked.get(project)?.get(screen) ?? 0;
  return Date.now() - at > OPEN_MS ? 0 : at;
}

/** Every item once, in their order, but for those of an open screen: looked for anew before each. */
export function* openFirst<T>(project: string, items: Iterable<T>, screenOf: (item: T) => string): Generator<T> {
  const left = [...items];
  while (left.length > 0) {
    const how = left.map((item) => openness(project, screenOf(item)));
    // The first of the highest: the first of all where none is open.
    yield* left.splice(how.indexOf(Math.max(...how)), 1);
  }
}
