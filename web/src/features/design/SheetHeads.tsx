/* A sheet's headings for a reader, where the page draws them (`componentBoard.ts`), what a heading
   says of a component that shows nothing, and the way to the component the link names or to the
   change chosen while comparing. */
import { useEffect, useRef, type Ref, type RefObject } from 'react';
import { anchorKey, type Rect } from '../../../frame/protocol.js';
import { labelOf, onPage, rootOfKind, sectionOf, type Group, type Staged } from './componentBoard.js';
import { titleOf } from './model.js';

/** The foot of the stage, under the bar. */
const BAR = 76;

/** Whether a heading is where it can be read. */
function seen(head: Element): boolean {
  const stage = head.closest('.dz-stage')?.getBoundingClientRect();
  const at = head.getBoundingClientRect();
  return !!stage && at.top >= stage.top && at.bottom <= stage.bottom - BAR;
}

/** Brings a component's heading into view once the sheet is drawn, and again when the link names
    another; `name` is undefined off a sheet. */
export function useScrollTo(name: string | undefined, drawn: boolean): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (name === undefined || !drawn) return undefined;
    let soon = 0;
    const look = () => {
      // A sheet drawn out of sight (FilledStage) is not scrolled to before it takes the stage.
      if (ref.current?.closest('[inert]')) return void (soon = requestAnimationFrame(look));
      const head = ref.current?.querySelector(`[data-component="${CSS.escape(name)}"]`);
      if (head && !seen(head)) head.scrollIntoView?.({ block: 'start' });
    };
    // After the headings have their places.
    soon = requestAnimationFrame(look);
    return () => cancelAnimationFrame(soon);
  }, [name, drawn]);
  return ref;
}

/** Brings the chosen change's outline into view; `of` names the choice, and is undefined where
    there is none to go to. Only the stage is scrolled, never what clips a drawing. */
export function useReveal(of: string | undefined, found: boolean): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (of === undefined || !found) return undefined;
    let soon = 0;
    // After a sheet has come to its component (useScrollTo).
    soon = requestAnimationFrame(() => {
      soon = requestAnimationFrame(() => {
        const box = ref.current?.querySelector('.dz-box');
        const stage = box?.closest('.dz-stage');
        if (!box || !stage) return;
        const [at, room] = [box.getBoundingClientRect(), stage.getBoundingClientRect()];
        const across = at.left >= room.left && at.right <= room.right;
        if (seen(box) && across) return;
        stage.scrollBy?.({
          top: at.top - room.top - Math.max(BAR, (room.height - at.height) / 2),
          left: across ? 0 : at.left - room.left - Math.max(0, (room.width - at.width) / 2),
        });
      });
    });
    return () => cancelAnimationFrame(soon);
  }, [of, found]);
  return ref;
}

/** Whether nothing of a drawn kind takes any room; false until the frame has said where it is. */
function blank(rects: Record<string, Rect[]>, k: number): boolean {
  const root = rects[anchorKey(rootOfKind(k))];
  if (!root) return false;
  const prefix = anchorKey(onPage(k, ''));
  const parts = Object.entries(rects).flatMap(([key, found]) => (key.startsWith(prefix) ? found : []));
  return ![...root, ...parts].some((r) => r.w > 0 && r.h > 0);
}

/** What a heading says after the name: that the component, or a kind of it, shows nothing. */
function saidOf(staged: Staged, rects: Record<string, Rect[]>, { from, count }: Group): string {
  if (count === 0) return ' · does not load';
  const kinds = Array.from({ length: count }, (_, i) => from + i);
  const empty = kinds.filter((k) => blank(rects, k));
  if (empty.length === 0) return '';
  if (empty.length === count) return ' · draws nothing';
  return ` · ${empty.map((k) => labelOf(staged, k)).join(', ')} ${empty.length === 1 ? 'draws' : 'draw'} nothing`;
}

export const notesOf = (staged: Staged, rects: Record<string, Rect[]>): string[] =>
  staged.groups.map((group) => saidOf(staged, rects, group));

export function SheetHeads(props: {
  staged: Staged;
  rects: Record<string, Rect[]>;
  notes: string[];
  scale: number;
  ref: Ref<HTMLDivElement>;
}) {
  const { staged, rects, notes, scale, ref } = props;
  if (staged.sheet === undefined) return null;
  return (
    <div className="cp-heads" ref={ref}>
      {staged.groups.map(({ name }, n) => {
        const at = rects[anchorKey(sectionOf(n))]?.[0];
        if (!at) return null;
        return (
          <h2 key={name} data-component={name} className="sr-only" style={{ left: at.x * scale, top: at.y * scale }}>
            {titleOf(name)}
            {notes[n]}
          </h2>
        );
      })}
    </div>
  );
}
