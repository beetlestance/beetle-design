/* The bottom bar's controls that every view shares: the side panel, zoom, and Compare where there
   is nothing to compare with. */
import { tip } from './HoverLabel.js';
import { Icon, type IconName } from './Icon.js';
import { Segment } from './Segment.js';
import { ShortLabel } from './ShortLabel.js';

/** Shows or hides the side panel. */
export function PanelButton({ shown, onToggle }: { shown: boolean | undefined; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label="Side panel"
      aria-pressed={shown}
      {...tip(shown ? 'Hide the side panel' : 'Show the side panel')}
      onClick={onToggle}
    >
      <Icon name="panel" />
      <ShortLabel text="Panel" />
    </button>
  );
}

export type Size = 'fit' | 'width' | 'actual';

export const SIZE_CHOICES: [Size, string, string, IconName | undefined][] = [
  ['fit', 'Fit', 'Fit (0): the whole board', 'fit'],
  ['width', 'Width', 'Width: fit to the width', 'width'],
  ['actual', '1:1', 'Actual size, 1:1 (Shift+0)', undefined],
];

/** Fit, Width and 1:1, then the scale the pictures are drawn at. While zoomed freely (`free`) none
    is pressed: a size snaps back. */
export function ZoomGroup(props: {
  size: Size;
  free: boolean;
  onPick: (size: Size) => void;
  /** "62 %". */
  percent: string | undefined;
}) {
  const { size, free, onPick, percent } = props;
  return (
    <>
      <Segment
        label="Size"
        tray
        choices={SIZE_CHOICES.map(([key, label, title, icon]) => ({
          key,
          label,
          title,
          ...(icon ? { icon } : { short: 'Actual' }),
          pressed: !free && size === key,
          onPick: () => onPick(key),
        }))}
      />
      {percent !== undefined && (
        <span
          className={free ? 'dz-dim is-free' : 'dz-dim'}
          role={free ? 'status' : undefined}
          data-tip="The scale of the picture"
        >
          <span className="sr-only">Zoom </span>
          {percent}
        </span>
      )}
    </>
  );
}

/** Compare where there is nothing to compare with: in its place, off, saying why. */
export function CompareOff({ why }: { why: string }) {
  return (
    <button
      type="button"
      className="icon-btn dock-compare"
      aria-label="Compare"
      aria-disabled="true"
      {...tip(`Compare: ${why}`)}
    >
      <Icon name="board" />
      <ShortLabel text="Compare" />
    </button>
  );
}
