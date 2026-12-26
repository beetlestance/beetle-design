/* Design | Implementation: which side of the project is on screen. It stands before the views in
   the middle pill. */
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { IconName } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { useSides, type Side } from './context.js';
import { toDesign, toImplementation, type CasePlace, type DesignPlace, type SideView } from './links.js';

/** Where the page is, so the other side opens at the same place. */
export type Place = { view: SideView } & (
  { side: 'design'; at?: DesignPlace | undefined } | { side: 'implementation'; at?: CasePlace | undefined }
);

const SIDES: [Side, string, string, IconName][] = [
  ['design', 'Design', 'Design: the live pages', 'side-design'],
  ['implementation', 'Implementation', 'Implementation: the uploaded screenshots', 'side-impl'],
];

export function SideToggle({ place }: { place: Place }) {
  const sides = useSides();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  if (!sides.both) return null;
  const { view } = place;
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
          choices={SIDES.map(([key, label, title, icon]) => ({
            key,
            label,
            title,
            icon,
            pressed: key === place.side,
            onPick: () => key !== place.side && void navigate(other()),
          }))}
        />
      </div>
      <span className="vsep sd-sep" aria-hidden="true" />
    </>
  );
}
