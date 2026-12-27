/* What a component's board takes from its own drawing: how much larger the names are written, the
   widest cell the kinds wrap round, and what the headings say. Each changes the drawing it was
   read from, so the two could take turns for ever. So for one setting each may go back only a few
   times; after that the sizes only grow and the words stay. */
import { useState } from 'react';

/** More than a page goes back while it is first measured, wrapped and has its pictures arrive. */
const BACKS = 4;

interface Followed<T> {
  value: T;
  backs: number;
}

export interface Steps {
  /** Names everything the board depends on but its own drawing. */
  of: string;
  /** The page's pixels to one that is seen, in tenths. */
  small: Followed<number>;
  /** The widest kind measured; 0 before. */
  cell: Followed<number>;
  notes: Followed<string[]>;
}

export interface Seen {
  of: string;
  /** The scale the page is drawn at. */
  scale: number;
  /** The scale follows the drawing, as at Fit. */
  fits: boolean;
  cell: number;
  notes: string[];
}

/** `value` after what was just seen. Growing is free, and each thing else is counted. */
function follow<T>(was: Followed<T>, value: T, grows: (next: T, last: T) => boolean): Followed<T> {
  if (Object.is(value, was.value)) return was;
  if (grows(value, was.value)) return { value, backs: was.backs };
  return was.backs < BACKS ? { value, backs: was.backs + 1 } : was;
}

const larger = (next: number, last: number) => next > last;

function stepped(was: Steps, { of, scale, fits, cell, notes }: Seen): Steps {
  const same = was.of === of;
  const from = <T>({ value, backs }: Followed<T>) => ({ value, backs: same ? backs : 0 });
  // In steps, so that the page is not drawn anew for every pixel of the stage.
  const needed = Math.ceil(10 / Math.min(1, scale)) / 10;
  const said = notes.join('\n') === was.notes.value.join('\n') ? was.notes.value : notes;
  const next: Steps = {
    of,
    // A scale of the reader's own choosing does not follow the drawing.
    small: fits ? follow(from(was.small), needed, larger) : { value: needed, backs: 0 },
    cell: follow(from(was.cell), cell, larger),
    notes: follow(from(was.notes), said, () => false),
  };
  const kept = (['small', 'cell', 'notes'] as const).every(
    (key) => next[key].value === was[key].value && next[key].backs === was[key].backs,
  );
  return same && kept ? was : next;
}

const none = <T>(value: T): Followed<T> => ({ value, backs: 0 });

/** What the board is drawn from, and `take` for what that drawing shows, called while rendering. */
export function useBoardSteps() {
  const [steps, setSteps] = useState<Steps>(() => ({
    of: '',
    small: none(1),
    cell: none(0),
    notes: none<string[]>([]),
  }));
  const take = (seen: Seen) => {
    const next = stepped(steps, seen);
    if (next !== steps) setSteps(next);
  };
  return { small: steps.small.value, cell: steps.cell.value, notes: steps.notes.value, take };
}
