/* The headings over a sheet's components, and the way to the one the link names. */
import { useEffect, useRef, type Ref, type RefObject } from 'react';
import { anchorKey, type Rect } from '../../../frame/protocol.js';
import { sectionOf, type Staged } from './componentBoard.js';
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
    // After the headings have their places.
    const soon = requestAnimationFrame(() => {
      const head = ref.current?.querySelector(`[data-component="${CSS.escape(name)}"]`);
      if (head && !seen(head)) head.scrollIntoView?.({ block: 'start' });
    });
    return () => cancelAnimationFrame(soon);
  }, [name, drawn]);
  return ref;
}

export function SheetHeads(props: {
  staged: Staged;
  rects: Record<string, Rect[]>;
  scale: number;
  ref: Ref<HTMLDivElement>;
}) {
  const { staged, rects, scale, ref } = props;
  if (staged.sheet === undefined) return null;
  return (
    <div className="cp-heads" ref={ref}>
      {staged.groups.map(({ name, count }, n) => {
        const at = rects[anchorKey(sectionOf(n))]?.[0];
        if (!at) return null;
        return (
          <h2 key={name} data-component={name} style={{ left: at.x * scale, top: at.y * scale }}>
            {titleOf(name)}
            {count === 0 && ' · does not load'}
          </h2>
        );
      })}
    </div>
  );
}
