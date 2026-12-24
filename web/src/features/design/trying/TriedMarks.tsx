/* What a tried value did, over the live page: the element whose content changed, dashed; what broke
   and what it touches, in the severity's colour. Each says its part in a label, and no label covers
   another. */
import { useLayoutEffect, useRef } from 'react';
import { anchorKey, type Anchor, type Rect } from '../../../../frame/protocol.js';

export interface TriedMark {
  anchor: Anchor;
  tone: 'changed' | 'error' | 'warning' | 'notice' | 'ok';
  label: string;
}

const GAP = 6;

interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

const covers = (a: Place, b: Place) =>
  a.left < b.left + b.width + 4 &&
  b.left < a.left + a.width + 4 &&
  a.top < b.top + b.height + 2 &&
  b.top < a.top + a.height + 2;

/** Above its box, else below it, else further down; never past the page's sides. */
function placeFor(box: HTMLElement, label: HTMLElement, width: number, taken: Place[]): Place {
  const size = { width: label.offsetWidth, height: label.offsetHeight };
  const left = Math.max(0, Math.min(box.offsetLeft, width - size.width));
  const under = box.offsetTop + box.offsetHeight + GAP;
  const down = size.height + 4;
  const tops = [box.offsetTop - size.height - GAP, under, under + down, under + 2 * down];
  const top = tops.find((y) => y >= 0 && !taken.some((t) => covers({ left, top: y, ...size }, t))) ?? under;
  return { left, top, ...size };
}

export function TriedMarks(props: { marks: TriedMark[]; rects: Record<string, Rect[]>; scale: number; width: number }) {
  const { marks, rects, scale, width } = props;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const taken: Place[] = [];
    for (const label of ref.current?.querySelectorAll<HTMLElement>('b') ?? []) {
      const place = placeFor(label.previousElementSibling as HTMLElement, label, width * scale, taken);
      label.style.left = `${place.left}px`;
      label.style.top = `${place.top}px`;
      taken.push(place);
    }
  });
  return (
    <div ref={ref} aria-hidden="true">
      {marks.map(({ anchor, tone, label }) => {
        // In a list, the value changed in its first row.
        const r = rects[anchorKey(anchor)]?.[0];
        if (!r) return null;
        const style = { left: r.x * scale, top: r.y * scale, width: r.w * scale, height: r.h * scale };
        return (
          <div key={`${anchorKey(anchor)} ${tone}`}>
            <span className={`dz-found is-sel is-${tone}`} style={style} />
            <b className="dz-triedname">{label}</b>
          </div>
        );
      })}
    </div>
  );
}
