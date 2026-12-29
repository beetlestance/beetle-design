/* What looks different on a board of components (componentBoard.ts) while comparing: the elements
   both versions' boards measured, as they are matched; and the line chosen (`sel` in the link). A
   kind is told by its component and variant, as its place on a board can differ between versions.
   The board's own cells and sections are left out, and each drawing is measured from its own
   corner, so that one component growing does not list those under it. */
import { useMemo, useState } from 'react';
import type { Anchor, Measured, Rect } from '../../../frame/protocol.js';
import { BOARD_FILE, labelOf, type Drawn, type Staged } from './componentBoard.js';
import { variantSaid } from './componentUses.js';
import type { ChangeItem } from './changes.js';
import { titleOf, type Design } from './model.js';
import { lineName } from './partName.js';
import { selOf } from './useChanges.js';
import type { Looks } from './useLooks.js';
import { useQueryChange } from './view.js';

const CELL = /^bdw(\d+)$/;
const IN_USE = /^bdk(\d+)\//;

/** Where an element stands on any board: the kind, and its place in the kind's drawing. */
type Place = [component: string, variant: string, inUse: boolean, file: string];

const placeOf = ({ file }: Anchor) => JSON.parse(file) as Place;

/** The kind an element is drawn in: its cell's or its use's, else that of what holds it. */
function kindAt(m: Measured, held: (number | undefined)[]) {
  const cell = m.file === BOARD_FILE ? CELL.exec(m.id) : null;
  const k = cell?.[1] ?? IN_USE.exec(m.id)?.[1];
  const around = m.parent === null ? undefined : held[m.parent];
  return { cell: cell !== null, k: k === undefined ? around : Number(k) };
}

/** One element as it is matched: `use` is its kind's part of the id, `corner` where its drawing
    starts. Other copies are counted over the whole board, so an id that two kinds share starts again. */
function matched(m: Measured, { component, variant }: Drawn, corner: Rect, copies: Map<string, number>) {
  const use = IN_USE.exec(m.id)?.[0] ?? '';
  const file = JSON.stringify([component, variant, use !== '', m.file] satisfies Place);
  const id = m.id.slice(use.length);
  // A use's own copies keep their numbers, a hidden one's too.
  const first = use ? 0 : (copies.get(`${file}#${id}`) ?? m.copy);
  copies.set(`${file}#${id}`, first);
  const rect = { ...m.rect, x: m.rect.x - corner.x, y: m.rect.y - corner.y };
  // An element of another kind is never taken for this one, though their drawings match.
  const like = JSON.stringify([component, variant, m.like]);
  return { ...m, file, id, copy: m.copy - first, like, rect };
}

/** A board's measured elements, named so that they match those of another version's board. */
export function inKinds({ kinds }: Staged, elements: Measured[]): Measured[] {
  const held: (number | undefined)[] = [];
  const placed: (number | null)[] = [];
  const corners = new Map<number, Rect>();
  const copies = new Map<string, number>();
  const out: Measured[] = [];
  elements.forEach((m, i) => {
    const { cell, k = -1 } = kindAt(m, held);
    held[i] = k;
    placed[i] = null;
    const drawn = kinds[k];
    if (cell || !drawn) return;
    const corner = corners.get(k) ?? m.rect;
    corners.set(k, corner);
    placed[i] = out.length;
    const parent = m.parent === null ? null : (placed[m.parent] ?? null);
    out.push({ ...matched(m, drawn, corner, copies), parent });
  });
  return out;
}

/** The element of one version's board that a line is about; none where it lacks the kind. */
export function onBoardOf({ kinds }: Staged, anchor: Anchor): Anchor | undefined {
  const [component, variant, inUse, file] = placeOf(anchor);
  const k = kinds.findIndex((kind) => kind.component === component && kind.variant === variant);
  return k < 0 ? undefined : { file, id: inUse ? `bdk${k}/${anchor.id}` : anchor.id };
}

/** What a board's line calls its element. */
export function boardName(design: Design | undefined, anchor: Anchor, profile: string): string {
  const [component, , , file] = placeOf(anchor);
  // What a use on the board draws is its component's element; the board itself is in no version.
  const at = file === BOARD_FILE ? `components/${component}.html` : file;
  return lineName(design, { file: at, id: anchor.id }, profile);
}

/** Each line with its kind said, and on a sheet its component, in the board's order. */
function namedOn(after: Staged, before: Staged | undefined, items: ChangeItem[]): ChangeItem[] {
  const last = after.groups.length;
  return items
    .map((item) => {
      const [component, variant] = placeOf(item.anchor as Anchor);
      const k = after.kinds.findIndex((kind) => kind.component === component && kind.variant === variant);
      // A kind that only the earlier version has is named as that board names it.
      const was = before?.kinds.findIndex((kind) => kind.component === component && kind.variant === variant) ?? -1;
      const label = k >= 0 ? labelOf(after, k) : before && labelOf(before, was);
      const n = after.groups.findIndex((group) => group.name === component);
      return {
        at: [n < 0 ? last : n, k < 0 ? after.kinds.length : k] as const,
        item: {
          ...item,
          detail: [label || variantSaid(variant), item.detail].filter(Boolean).join(' · '),
          ...(after.sheet === undefined ? {} : { group: titleOf(component) }),
        },
      };
    })
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1])
    .map(({ item }) => item);
}

interface Boards {
  before: Staged | 'absent' | undefined;
  after: Staged | 'absent' | undefined;
  looks: Looks;
  /** The component the link names. */
  name: string;
  /** What the list is of, in words. */
  combo: string;
}

/** The changes of a board as the Changes tab takes them, the one chosen and how to choose another.
    While the link names none it is the first line of the component it does name, else the first,
    which is outlined without leaving that component. */
export function useBoardChanges({ before, after, looks, name, combo }: Boards) {
  const items = useMemo(() => {
    if (!looks.items || typeof after !== 'object') return undefined;
    return namedOn(after, typeof before === 'object' ? before : undefined, looks.items);
  }, [looks.items, before, after]);
  const absent = before === 'absent' || after === 'absent';
  return {
    looks: { ...looks, items, failed: looks.failed || absent },
    files: undefined,
    combo,
    ...useChosen(items, name),
  };
}

const chosenAt = (items: ChangeItem[] | undefined, sel: string) =>
  items?.findIndex((item, i) => selOf(item, i) === sel) ?? -1;

/** The line chosen among them, and how to choose another. */
function useChosen(items: ChangeItem[] | undefined, name: string) {
  const [params, change] = useQueryChange();
  const [presses, setPresses] = useState(0);
  const own = items?.find((item) => placeOf(item.anchor as Anchor)[0] === name);
  const first = own ?? items?.[0];
  const sel = params.get('sel') ?? (first ? selOf(first, 0) : 'none');
  const index = chosenAt(items, sel);
  const select = (to: number) => {
    const item = items?.[to];
    if (!item) return;
    setPresses(presses + 1);
    change({ sel: selOf(item, to) });
  };
  return {
    index,
    selected: items?.[index],
    /** Names the choice to bring into view; a line pressed again is brought back. */
    reveal: params.has('sel') || own ? `${sel} ${presses}` : undefined,
    select,
    step: (by: 1 | -1) => select(index < 0 ? 0 : index + by),
  };
}
