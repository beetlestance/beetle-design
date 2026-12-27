/* A finding's details opened from its box on the screenshot: below the box, or above it when there
   is no room below, always inside the stage: between the top bar and the dock, and clear of the
   panels.
   Escape, the close button or a click elsewhere closes it. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { FindingDetails } from './FindingDetails.js';
import type { Finding, ReviewModel } from './model.js';
import { clearOfPanels } from './useBesideChosen.js';
import { bandOf, placeBeside, type Edges, type Size } from './place.js';

const GAP = 10;

/** Where the details go for a box at `r`, given their size and the room there is: below it, else
    above, else as low as the room allows. */
function placeDetails(r: Edges, size: Size, band: Edges): CSSProperties {
  const spot = placeBeside(r, size, band, { sides: ['below', 'above'], gap: GAP }) ?? {
    top: Math.max(band.top, Math.min(r.bottom + GAP, band.bottom - size.height)),
    left: Math.max(band.left, Math.min(r.left, band.right - size.width)),
  };
  return { ...spot, maxWidth: band.right - band.left, maxHeight: band.bottom - band.top };
}

export function BoxDetails(props: { model: ReviewModel; finding: Finding; box: HTMLElement; onClose: () => void }) {
  const { model, finding, box, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const place = useCallback(() => {
    const card = ref.current;
    if (!card) return;
    const view = { width: window.innerWidth, height: window.innerHeight };
    const band = clearOfPanels(bandOf(view), view);
    const size = { width: card.offsetWidth, height: Math.min(card.scrollHeight, band.bottom - band.top) };
    setStyle(placeDetails(box.getBoundingClientRect(), size, band));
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
    // A panel that opens or closes gives the picture another size.
    const sized = new ResizeObserver(place);
    sized.observe(box);
    document.addEventListener('scroll', place, true);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('resize', place);
      sized.disconnect();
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
