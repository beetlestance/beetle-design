/* A finding's details opened from its box on the screenshot: below the box, or above it when there
   is no room below, always inside the band between the top bar and the dock so neither covers it.
   Escape, the close button or a click elsewhere closes it. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { FindingDetails } from './FindingDetails.js';
import type { Finding, ReviewModel } from './model.js';

/** The band the details may use: under the top bar's pills, above the dock, as the stage's padding. */
const TOP = 76;
const BOTTOM = 84;
const SIDE = 16;
const GAP = 10;

/** Where the details go for a box at `r`, given their size and the window's. */
export function placeDetails(
  r: { left: number; top: number; bottom: number },
  size: { width: number; height: number },
  view: { width: number; height: number },
): CSSProperties {
  const bottom = view.height - BOTTOM;
  const below = r.bottom + GAP;
  const above = r.top - GAP - size.height;
  const top =
    below + size.height <= bottom ? below : above >= TOP ? above : Math.max(TOP, Math.min(below, bottom - size.height));
  const left = Math.max(SIDE, Math.min(r.left, view.width - size.width - SIDE));
  return { top, left, maxHeight: bottom - TOP };
}

export function BoxDetails(props: { model: ReviewModel; finding: Finding; box: HTMLElement; onClose: () => void }) {
  const { model, finding, box, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const place = useCallback(() => {
    const card = ref.current;
    if (!card) return;
    const size = { width: card.offsetWidth, height: Math.min(card.scrollHeight, window.innerHeight - TOP - BOTTOM) };
    setStyle(placeDetails(box.getBoundingClientRect(), size, { width: window.innerWidth, height: window.innerHeight }));
  }, [box]);
  useLayoutEffect(place, [place, finding]);
  // Keyboard users land in the details; Escape takes them back to the box.
  useEffect(() => ref.current?.focus({ preventScroll: true }), [finding]);
  useEffect(() => {
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !box.contains(target)) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      box.focus();
      onClose();
    };
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
    };
  }, [box, place, onClose]);
  return createPortal(
    <div ref={ref} className="fd-pop" role="dialog" aria-label={`Finding ${finding.rule}`} style={style} tabIndex={-1}>
      <FindingDetails model={model} finding={finding} where={false} onClose={onClose} />
    </div>,
    document.body,
  );
}
