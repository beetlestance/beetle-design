/* The bottom bar of a design's views, in the zone the screenshot dock stands in. Unpinned, it hides
   until pointed at, focused or woken. */
import type { ReactNode } from 'react';
import { ViewDock, type DockGroups } from '../../components/ViewDock.js';
import { useTouchWake } from '../review/Dock.js';

export function DesignDock({
  groups,
  away = false,
  onWake,
  float,
}: {
  groups: DockGroups;
  away?: boolean;
  onWake?: () => void;
  /** What the chosen tool adds, floating above the bar (FloatingBar.tsx). */
  float?: ReactNode;
}) {
  const zone = useTouchWake(away, onWake);
  return (
    <div ref={zone} className={away ? 'rv-dock-zone is-away' : 'rv-dock-zone'}>
      <ViewDock groups={groups} />
      {float}
    </div>
  );
}
