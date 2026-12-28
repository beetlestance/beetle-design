/* Design | Implementation: which side of the project is on screen. It stands before the views in
   the middle pill, on every view; where it cannot switch, the other side is off and says why. */
import { useContext } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { IconName } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { useSides, type Side, type Sides } from './context.js';
import { SidePressed, sideOf } from './pressed.js';
import { toDesign, toImplementation, type CasePlace, type DesignPlace, type SideView } from './links.js';

/** Where the page is, so the other side opens at the same place. */
export type Place = { view: SideView } & (
  { side: 'design'; at?: DesignPlace | undefined } | { side: 'implementation'; at?: CasePlace | undefined }
);

const SIDES: [Side, string, string, IconName][] = [
  ['design', 'Design', 'Design: the live pages', 'side-design'],
  ['implementation', 'Implementation', 'Implementation: the uploaded screenshots', 'side-impl'],
];

/** Why the other side cannot be opened, when it cannot. */
function whyOne({ both, pending, retry }: Sides, side: Side): string | undefined {
  if (both) return undefined;
  if (pending) return 'Looking for the other side';
  if (retry) return 'Could not find out whether this project has another side';
  return side === 'design' ? 'This project has no uploaded screenshots' : 'This project has no design';
}

export function SideToggle({ place }: { place: Place }) {
  const sides = useSides();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { view } = place;
  const why = whyOne(sides, place.side);
  const pressed = sideOf(useContext(SidePressed)) ?? place.side;
  const other =
    place.side === 'design'
      ? () => toImplementation(sides, view, params, place.at)
      : () => toDesign(sides, view, params, place.at);
  return (
    <>
      <div className="sd-toggle">
        <Segment
          label="Side"
          tray
          mark="side-mark"
          choices={SIDES.map(([key, label, title, icon]) => ({
            key,
            label,
            title,
            icon,
            pressed: key === pressed,
            why: key === place.side ? undefined : why,
            onPick: () => key !== place.side && void navigate(other()),
          }))}
        />
      </div>
      <span className="vsep sd-sep" aria-hidden="true" />
    </>
  );
}
