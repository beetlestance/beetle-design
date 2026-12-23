/* The dock of a design's Review and Matrix, on the screenshot dock's frame so it scrolls the same
   way in a narrow window. */
import type { ReactNode } from 'react';
import { useScrollFade } from '../../components/Segment.js';

export function DesignDock({ children }: { children: ReactNode }) {
  const scroll = useScrollFade();
  return (
    <div className="rv-dock-zone">
      <div className="rv-dock" role="group" aria-label="View">
        <div ref={scroll.ref} className="dock-scroll" data-fade={scroll.fade} onScroll={scroll.update}>
          {children}
        </div>
      </div>
    </div>
  );
}
