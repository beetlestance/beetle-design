/* What looks different between two versions of one page: elements measured in both frames, matched
   by file, id and copy. Left out is what only follows from another element's change: one moved by
   a parent or a neighbour, and a text style taken from its parent. */
import { anchorKey, type Anchor, type Measured } from '../../../frame/protocol.js';

export interface Difference {
  anchor: Anchor;
  /** A list's rows that differ. */
  rows: number;
  detail: string;
}

interface Delta {
  at: Measured;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  styles: string[];
  added: boolean;
}

const INHERITED = new Set(['text colour', 'font size', 'font weight']);
const keyOf = (m: Measured) => `${anchorKey(m)} ${m.copy}`;

/** A shadow's value is too long to read in a list, so only what happened to it is said. */
function styleChange(name: string, from: string | undefined, to: string | undefined): string {
  if (name === 'shadow') return `shadow ${from === undefined ? 'added' : to === undefined ? 'removed' : 'changed'}`;
  return `${name} ${from ?? 'none'} → ${to ?? 'none'}`;
}

function styleChanges(before: Measured, after: Measured): string[] {
  const names = Object.keys({ ...before.styles, ...after.styles });
  return names
    .filter((name) => before.styles[name] !== after.styles[name])
    .map((name) => styleChange(name, before.styles[name], after.styles[name]));
}

function deltaOf(before: Measured | undefined, at: Measured): Delta {
  if (!before) return { at, dx: 0, dy: 0, dw: 0, dh: 0, styles: [], added: true };
  const by = (side: 'x' | 'y' | 'w' | 'h') => Math.round(at.rect[side] - before.rect[side]);
  const size = { dw: by('w'), dh: by('h') };
  return { at, dx: by('x'), dy: by('y'), ...size, styles: styleChanges(before, at), added: false };
}

/** Whether a change of place along one axis follows from `by`: it moved as far, or the size it
    changed pushed what comes after it. */
const follows = (move: number, moved: number, grew: number) => move === moved || move === moved + grew;

/** Moved only because the parent moved or resized around it, or the element before it did. */
function carried(delta: Delta, parent: Delta | undefined, previous: Delta | undefined): boolean {
  const by = (other: Delta | undefined) =>
    other !== undefined && follows(delta.dx, other.dx, other.dw) && follows(delta.dy, other.dy, other.dh);
  // Centred or stretched inside a parent that changed its size.
  const within = parent !== undefined && !parent.added && (parent.dw !== 0 || parent.dh !== 0);
  return by(parent) || by(previous) || (within && delta.dw === 0 && delta.dh === 0);
}

const px = (v: number, less: string, more: string) => `${Math.abs(v)} px ${v < 0 ? less : more}`;

/** "moved 8 px down", or "moved 8 to 53 px down" for a list's rows. */
function moves(values: number[], less: string, more: string): string[] {
  const set = values.filter((v) => v !== 0);
  if (set.length === 0) return [];
  const [low, high] = [Math.min(...set), Math.max(...set)];
  if (low === high) return [`moved ${px(low, less, more)}`];
  if (low < 0 !== high < 0) return [`moved up to ${Math.max(-low, high)} px`];
  const [near, far] = low < 0 ? [high, low] : [low, high];
  return [`moved ${Math.abs(near)} to ${px(far, less, more)}`];
}

function detailOf(rows: Delta[], moved: Set<Delta>, parent: Delta | undefined): string {
  const [first] = rows;
  if (!first) return '';
  if (first.added) return 'only in the later version';
  const places = rows.filter((r) => moved.has(r));
  return [
    ...ownStyles(first, parent),
    ...(first.dh ? [px(first.dh, 'shorter', 'taller')] : []),
    ...(first.dw ? [px(first.dw, 'narrower', 'wider')] : []),
    ...moves(
      places.map((r) => r.dy),
      'up',
      'down',
    ),
    ...moves(
      places.map((r) => r.dx),
      'left',
      'right',
    ),
  ].join(' · ');
}

const isInherited = (style: string) => [...INHERITED].some((name) => style.startsWith(`${name} `));

/** Its style changes but those its parent hands down. */
const ownStyles = ({ styles }: Delta, parent: Delta | undefined) =>
  styles.filter((s) => !(isInherited(s) && parent?.styles.includes(s)));

/** The deltas worth saying, in the page's order, and which of them moved by themselves. */
function deltas(before: Measured[], after: Measured[]) {
  const from = new Map(before.map((m) => [keyOf(m), m]));
  const all = after.map((m) => deltaOf(from.get(keyOf(m)), m));
  const last = new Map<number | null, Delta>();
  const moved = new Set<Delta>();
  for (const delta of all) {
    const parent = delta.at.parent === null ? undefined : all[delta.at.parent];
    const previous = last.get(delta.at.parent);
    last.set(delta.at.parent, delta);
    if ((delta.dx || delta.dy) && !carried(delta, parent, previous)) moved.add(delta);
  }
  const own = all.filter((delta) => {
    const parent = delta.at.parent === null ? undefined : all[delta.at.parent];
    if (delta.added) return !parent?.added;
    return moved.has(delta) || delta.dw !== 0 || delta.dh !== 0 || ownStyles(delta, parent).length > 0;
  });
  return { all, own, moved };
}

function gone(before: Measured[], after: Measured[]): Difference[] {
  const left = new Set(after.map(anchorKey));
  const missing = before.filter((m) => !left.has(anchorKey(m)));
  const keys = new Set(missing.map(anchorKey));
  return missing
    .filter((m) => m.copy === 0 && !(m.parent !== null && keys.has(anchorKey(before[m.parent] as Measured))))
    .map(({ file, id }) => ({ anchor: { file, id }, rows: 1, detail: 'only in the earlier version' }));
}

export function differences(before: Measured[], after: Measured[]): Difference[] {
  const { all, own, moved } = deltas(before, after);
  const byElement = new Map<string, Delta[]>();
  for (const delta of own) {
    const key = anchorKey(delta.at);
    byElement.set(key, [...(byElement.get(key) ?? []), delta]);
  }
  const found = [...byElement.values()].map((rows): Difference => {
    const { file, id, parent } = (rows[0] as Delta).at;
    const holder = parent === null ? undefined : all[parent];
    return { anchor: { file, id }, rows: rows.length, detail: detailOf(rows, moved, holder) };
  });
  return [...found, ...gone(before, after)];
}
