/* What a press on the page does: comment, inspect or play. The bar's last group, the same on every
   view that draws a page; what a view cannot do stays in its place and says why. */
import { useReadOnly } from '../app/account.js';
import type { IconName } from './Icon.js';
import { Segment } from './Segment.js';

export type Mode = 'comment' | 'inspect' | 'play';

const MODES: { id: Mode; label: string; icon: IconName; title: string }[] = [
  {
    id: 'comment',
    label: 'Comment',
    icon: 'commentMode',
    title: 'Comment (c): a press on the page starts a comment',
  },
  { id: 'inspect', label: 'Inspect', icon: 'inspect', title: 'Inspect (d): a press shows the part’s details' },
  { id: 'play', label: 'Play', icon: 'play', title: 'Play (r): the page works like the product' },
];

/** Why a mode cannot be chosen here: said on hover, and `name` to assistive technology. */
export interface Off {
  name: string;
  why: string;
}

export function Modes(props: {
  mode: Mode;
  onMode: (mode: Mode) => void;
  off?: Partial<Record<Mode, Off>> | undefined;
  /** Where a view can say more than the mode's own title, such as what Play will play. */
  titles?: Partial<Record<Mode, string>> | undefined;
}) {
  const { mode, onMode, off = {}, titles = {} } = props;
  // A Viewer writes nothing, so has no comment mode to choose.
  const readOnly = useReadOnly();
  return (
    <Segment
      label="A press on the page"
      mark="mode-mark"
      tray
      choices={MODES.filter((m) => !(readOnly && m.id === 'comment')).map((m) => ({
        key: m.id,
        label: off[m.id]?.name ?? m.label,
        short: m.label,
        icon: m.icon,
        title: titles[m.id] ?? m.title,
        why: off[m.id]?.why,
        pressed: m.id === mode,
        onPick: () => onMode(m.id),
      }))}
    />
  );
}

/** Screenshots cannot be inspected or played. */
export const PICTURES: Partial<Record<Mode, Off>> = {
  inspect: {
    name: 'Inspect: screenshots are pictures',
    why: 'Screenshots are pictures: only the design can be inspected',
  },
  play: { name: 'Play: screenshots are pictures', why: 'Screenshots are pictures: only the design can be played' },
};

/** Over screenshots, with why a press comments on none of them where it does not. */
export const picturesOff = (comment: Off | undefined) => (comment ? { ...PICTURES, comment } : PICTURES);
