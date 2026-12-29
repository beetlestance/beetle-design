/* What looks different between two versions of one page, words included: elements measured in both
   frames, matched by file, id and copy, or by how they look where an element was only renamed (pairing.ts).
   Left out is what only follows from another element's change: one moved by a parent or a neighbour, and a text
   style taken from its parent. */
import { anchorKey, type Anchor, type Measured } from '../../../frame/protocol.js';
import { keyOf, near, paired } from './pairing.js';

export interface Difference {
  anchor: Anchor;
  /** A list's rows that differ. */
  rows: number;
  detail: string;
  /** Only the earlier version has it. */
  gone: boolean;
}

type Axis = 'x' | 'y';

/** One element in both versions, or in one of them. */
interface Delta {
  before: Measured | undefined;
  at: Measured;
  move: Record<Axis, number>;
  grew: Record<Axis, number>;
  styles: string[];
}

const INHERITED = new Set(['text colour', 'font size', 'font weight']);

/** A shadow's value is too long to read in a list, and words are a fingerprint, so only what
    happened to them is said. */
function styleChange(name: string, from: string | undefined, to: string | undefined): string {
  if (name === 'shadow' || name === 'words')
    return `${name} ${from === undefined ? 'added' : to === undefined ? 'removed' : 'changed'}`;
  return `${name} ${from ?? 'none'} → ${to ?? 'none'}`;
}

function styleChanges(before: Measured, after: Measured): string[] {
  const names = Object.keys({ ...before.styles, ...after.styles });
  return names
    .filter((name) => before.styles[name] !== after.styles[name])
    .map((name) => styleChange(name, before.styles[name], after.styles[name]));
}

const still = { x: 0, y: 0 };

function deltaOf(before: Measured | undefined, at: Measured): Delta {
  if (!before) return { before, at, move: still, grew: still, styles: [] };
  const by = (side: 'x' | 'y' | 'w' | 'h') => Math.round(at.rect[side] - before.rect[side]);
  return {
    before,
    at,
    move: { x: by('x'), y: by('y') },
    grew: { x: by('w'), y: by('h') },
    styles: styleChanges(before, at),
  };
}

/** Within a rounding of the range from 0 to `end`. */
const within = (v: number, end: number) => v >= Math.min(0, end) - 1 && v <= Math.max(0, end) + 1;

/** What stood just before an element in its parent, in either version. */
interface Place {
  parent: Delta | undefined;
  /** The nearest one before it that both versions have. */
  previous: Delta | undefined;
  /** The first of those before it that only the later version has, and only the earlier one. */
  added: Measured | undefined;
  removed: Measured | undefined;
}

/** Aligned to the start, the middle or the end of a parent, when either changed its size. */
const withParent = (axis: Axis, { move, grew }: Delta, parent: Delta | undefined) =>
  parent?.before ? within(move[axis] - parent.move[axis], parent.grew[axis] - grew[axis]) : near(move[axis]);

/** Moved as far as the element before it, or pushed by the size that one gained. */
function withPrevious(axis: Axis, { move }: Delta, previous: Delta | undefined): boolean {
  if (!previous) return false;
  const from = move[axis] - previous.move[axis];
  return near(from) || near(from - previous.grew[axis]);
}

/** Made room for what was added before it, or took the place of what was removed. */
function madeRoom(axis: Axis, delta: Delta, { parent, added, removed }: Place): boolean {
  if (!delta.before || (!added && !removed)) return false;
  const now = (added ?? delta.at).rect[axis];
  const then = (removed ?? delta.before).rect[axis];
  return near(now - then - (parent ? parent.move[axis] : 0));
}

/** Whether a change of place along one axis only follows from what is around the element. */
const follows = (axis: Axis, delta: Delta, place: Place) =>
  withParent(axis, delta, place.parent) || withPrevious(axis, delta, place.previous) || madeRoom(axis, delta, place);

/** For each element, the first of the run of elements before it, in its parent, that `lone` picks. */
function runs(list: Measured[], lone: (m: Measured) => boolean): Map<string, Measured> {
  const open = new Map<number | null, Measured>();
  const out = new Map<string, Measured>();
  for (const m of list) {
    const first = open.get(m.parent);
    if (lone(m)) open.set(m.parent, first ?? m);
    else {
      if (first) out.set(keyOf(m), first);
      open.delete(m.parent);
    }
  }
  return out;
}

const isInherited = (style: string) => [...INHERITED].some((name) => style.startsWith(`${name} `));

/** What is worth saying of one element: its own changes, without those that only follow. */
interface Said {
  at: Measured;
  styles: string[];
  grew: Record<Axis, number>;
  moved: Record<Axis, number>;
}

function saidOf(delta: Delta, place: Place): Said {
  const { at, grew, move } = delta;
  const styles = delta.styles.filter((s) => !(isInherited(s) && place.parent?.styles.includes(s)));
  const own = (axis: Axis) => (follows(axis, delta, place) ? 0 : move[axis]);
  return { at, styles, grew, moved: { x: own('x'), y: own('y') } };
}

const differs = ({ styles, grew, moved }: Said) =>
  styles.length > 0 || [grew.x, grew.y, moved.x, moved.y].some((v) => v !== 0);

function changed(before: Measured[], after: Measured[]): Said[] {
  const from = new Map(before.map((m) => [keyOf(m), m]));
  const to = new Set(after.map(keyOf));
  const added = runs(after, (m) => !from.has(keyOf(m)));
  const removed = runs(before, (m) => !to.has(keyOf(m)));
  const all = after.map((m) => deltaOf(from.get(keyOf(m)), m));
  const last = new Map<number | null, Delta>();
  return all.flatMap((delta) => {
    if (!delta.before) return [];
    const { parent } = delta.at;
    const key = keyOf(delta.at);
    const said = saidOf(delta, {
      parent: parent === null ? undefined : all[parent],
      previous: last.get(parent),
      added: added.get(key),
      removed: removed.get(key),
    });
    last.set(parent, delta);
    return differs(said) ? [said] : [];
  });
}

/** Those that `other` lacks, but not the insides of one it lacks. */
function onlyIn(list: Measured[], other: Measured[]): Measured[] {
  const has = new Set(other.map(keyOf));
  const lone = list.map((m) => !has.has(keyOf(m)));
  return list.filter((m, i) => lone[i] && !(m.parent !== null && lone[m.parent]));
}

const px = (v: number, less: string, more: string) => `${Math.abs(v)} px ${v < 0 ? less : more}`;
const sized = (v: number, less: string, more: string) => (v ? [px(v, less, more)] : []);

/** "moved 8 px down", or "moved 8 to 53 px down" for a list's rows. */
function moves(values: number[], less: string, more: string): string[] {
  const set = values.filter((v) => v !== 0);
  if (set.length === 0) return [];
  const [low, high] = [Math.min(...set), Math.max(...set)];
  if (low === high) return [`moved ${px(low, less, more)}`];
  if (low < 0 !== high < 0) return [`moved up to ${Math.max(-low, high)} px`];
  const [close, far] = low < 0 ? [high, low] : [low, high];
  return [`moved ${Math.abs(close)} to ${px(far, less, more)}`];
}

/** What is said of a list's rows is what the first of them that changed shows. */
function detailOf(rows: Said[]): string[] {
  const [first] = rows;
  if (!first) return [];
  const along = (axis: Axis) => rows.map((r) => r.moved[axis]);
  return [
    ...first.styles,
    ...sized(first.grew.y, 'shorter', 'taller'),
    ...sized(first.grew.x, 'narrower', 'wider'),
    ...moves(along('y'), 'up', 'down'),
    ...moves(along('x'), 'left', 'right'),
  ];
}

/** Of an element with copies in both versions, how many were added or removed; else which has it. */
function presence(added: number, removed: number, both: boolean): string[] {
  const rows = (n: number, what: string) => (n ? [`${n} ${n === 1 ? 'row' : 'rows'} ${what}`] : []);
  if (both) return [...rows(added, 'added'), ...rows(removed, 'removed')];
  return added ? ['only in the later version'] : removed ? ['only in the earlier version'] : [];
}

const count = (list: Measured[], key: string) => list.filter((m) => anchorKey(m) === key).length;

export function differences(earlier: Measured[], later: Measured[]): Difference[] {
  const [before, after] = paired(earlier, later);
  const rows = changed(before, after);
  const added = onlyIn(after, before);
  const removed = onlyIn(before, after);
  const [then, now] = [before, after].map((list) => new Set(list.map(anchorKey)));
  const anchors = new Map([...rows.map((r) => r.at), ...added, ...removed].map((m) => [anchorKey(m), m]));
  // In the page's order; what the later version lacks comes last.
  const order = new Map(after.map((m, i) => [anchorKey(m), i]));
  const place = (key: string) => order.get(key) ?? after.length;
  return [...anchors]
    .sort(([a], [b]) => place(a) - place(b))
    .map(([key, { file, id }]) => {
      const mine = rows.filter((r) => anchorKey(r.at) === key);
      const [more, fewer] = [count(added, key), count(removed, key)];
      const both = Boolean(then?.has(key) && now?.has(key));
      const detail = [...presence(more, fewer, both), ...detailOf(mine)].join(' · ');
      return { anchor: { file, id }, rows: mine.length || more || fewer, detail, gone: !now?.has(key) };
    });
}
