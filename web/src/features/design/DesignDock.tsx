/* The bottom bar of a design's views, in the zone the screenshot dock stands in. */
import { ViewDock, type DockGroups } from '../../components/ViewDock.js';

export function DesignDock({ groups }: { groups: DockGroups }) {
  return (
    <div className="rv-dock-zone">
      <ViewDock groups={groups} />
    </div>
  );
}
