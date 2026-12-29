/* Elements that two versions name differently though they look the same: a new `data-id`, or a move
   into a component, gives an element another address. Before what differs is worked out, such a one
   takes its later name, and what only one version has and paints nothing, such as a new wrapper, is
   left out. In any doubt an element stays as it is, and so is listed. */
import { anchorKey, type Measured } from '../../../frame/protocol.js';

export const keyOf = (m: Measured) => `${anchorKey(m)} ${m.copy}`;

/** Within a rounding. */
export const near = (v: number) => Math.abs(v) <= 1;

const paintsNothing = (m: Measured) => m.bare && m.styles.words === undefined;

/** Styles that show only in words, or in what `like` holds by itself. */
const OF_WORDS = new Set(['text colour', 'font size', 'font weight']);

/** All that shows of an element, its box aside. How words are set counts only where it has some. */
function lookOf({ like, set, styles }: Measured): string {
  if (styles.words !== undefined) return JSON.stringify([like, set, styles]);
  return JSON.stringify([like, Object.entries(styles).filter(([name]) => !OF_WORDS.has(name))]);
}

const sameBox = (a: Measured, b: Measured) =>
  (['x', 'y', 'w', 'h'] as const).every((side) => near(a.rect[side] - b.rect[side]));

function byLook(list: Measured[]): Map<string, Measured[]> {
  const out = new Map<string, Measured[]>();
  for (const m of list) {
    const look = lookOf(m);
    const same = out.get(look);
    if (same) same.push(m);
    else out.set(look, [m]);
  }
  return out;
}

/** The one in the other version that looks like `m` where it stands; none when two do. */
function oneLike(m: Measured, others: Map<string, Measured[]>): Measured | undefined {
  const found = (others.get(lookOf(m)) ?? []).filter((other) => sameBox(m, other));
  return found.length === 1 ? found[0] : undefined;
}

/** For each element only the earlier version names so, the one only the later does that is it: each
    the other's one match. */
function matches(before: Measured[], after: Measured[]): Map<string, Measured> {
  const [then, now] = [before, after].map((list) => new Set(list.map(keyOf)));
  const lone = (list: Measured[], other: Set<string> | undefined) =>
    list.filter((m) => !other?.has(keyOf(m)) && !paintsNothing(m));
  const earlier = byLook(lone(before, now));
  const later = byLook(lone(after, then));
  const out = new Map<string, Measured>();
  for (const m of [...earlier.values()].flat()) {
    const match = oneLike(m, later);
    if (match && oneLike(match, earlier) === m) out.set(keyOf(m), match);
  }
  return out;
}

/** The list without those `drop` picks, each `parent` the nearest one kept around it. */
function without(list: Measured[], drop: (m: Measured, i: number) => boolean): Measured[] {
  const out: Measured[] = [];
  // Where each stands in the new list, or what was kept around one left out.
  const at: (number | null)[] = [];
  list.forEach((m, i) => {
    const parent = m.parent === null ? null : (at[m.parent] ?? null);
    const gone = drop(m, i);
    at[i] = gone ? parent : out.length;
    if (!gone) out.push({ ...m, parent });
  });
  return out;
}

/** The drawings that both versions show alike: what is in one has no look of its own to lose. */
function sameDrawings(before: Measured[], after: Measured[]): Set<string> {
  const now = new Map(after.filter((m) => m.whole).map((m) => [keyOf(m), m]));
  const same = (m: Measured, other: Measured) => sameBox(m, other) && lookOf(m) === lookOf(other);
  return new Set(
    before.flatMap((m) => {
      const other = m.whole ? now.get(keyOf(m)) : undefined;
      return other && same(m, other) ? [keyOf(m)] : [];
    }),
  );
}

/** The places in the list of those around any that `picked` picks. */
function around(list: Measured[], picked: (m: Measured) => boolean): Set<number> {
  const out = new Set<number>();
  for (const m of list)
    if (picked(m)) for (let at = m.parent; at !== null && !out.has(at); at = list[at]?.parent ?? null) out.add(at);
  return out;
}

/** Whether an element is inside one of these. */
function inside(list: Measured[], m: Measured, these: Set<string>): boolean {
  for (let at = m.parent; at !== null; at = list[at]?.parent ?? null) {
    const holder = list[at];
    if (holder && these.has(keyOf(holder))) return true;
  }
  return false;
}

/** What only one version has and is not worth a line: what paints nothing and either wraps what both
    have or holds nothing that shows, and what is in a drawing both show alike. A new part that paints
    nothing itself stays, to be the one line for what is in it. */
function unseen(list: Measured[], other: Set<string>, drawings: Set<string>) {
  const kept = (m: Measured) => other.has(keyOf(m));
  const wraps = around(list, kept);
  const holds = around(list, (m) => !paintsNothing(m));
  return (m: Measured, i: number) =>
    !kept(m) && ((paintsNothing(m) && (wraps.has(i) || !holds.has(i))) || inside(list, m, drawings));
}

export function paired(before: Measured[], after: Measured[]): [before: Measured[], after: Measured[]] {
  const found = matches(before, after);
  // A match takes the later name, box and styles: where they differ, nothing shows it.
  const renamed = before.map((m) => {
    const match = found.get(keyOf(m));
    return match
      ? { ...m, file: match.file, id: match.id, copy: match.copy, rect: match.rect, styles: match.styles }
      : m;
  });
  const [then, now] = [new Set(renamed.map(keyOf)), new Set(after.map(keyOf))];
  const drawings = sameDrawings(renamed, after);
  return [without(renamed, unseen(renamed, now, drawings)), without(after, unseen(after, then, drawings))];
}
