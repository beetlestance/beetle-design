/* The dock's Compare group on Review: the icon alone until something is compared, then the ways
   of comparing beside it. Compare with design comes first, then the version before, then the board
   or the other theme (Dock.tsx). */
import { commentOff, ShareRange } from './against/useWithDesign.js';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { ShortLabel } from '../../components/ShortLabel.js';
import { CompareWithDesign, whyNot } from './CaseSide.js';
import type { CompareMode } from './compare/link.js';
import type { useComparing } from './compare/useComparing.js';
import { StopComparing, type Tray } from './Dock.js';
import { useRevisionName } from './revisions.js';
import type { ScreenState } from './ReviewBody.js';

/** The comparison could not be fetched: its ways stay, off, until Retry brings it. */
function failedTray(options: Tray['options']): Tray {
  const why = 'the comparison could not be loaded';
  return {
    label: 'Comparison (b)',
    options: options.map((o) => ({ ...o, title: `${o.label}: ${why}`, disabled: true })),
    shown: 'beside',
    onPick: () => undefined,
  };
}

/** While comparing, the dock's tray compares with Before. */
function trayOf(compare: ReturnType<typeof useComparing>): Tray | undefined {
  const cmp = compare.active;
  if (cmp?.state === 'failed') return failedTray(cmp.options);
  if (!cmp || cmp.state !== 'ready') return undefined;
  return {
    label: `Comparison with Before ${cmp.labels.before} (b)`,
    options: cmp.options,
    shown: cmp.mode,
    onPick: (mode) => compare.link.setMode(mode as CompareMode),
  };
}

type Compared = ReturnType<typeof useComparing>;

/** Compares with the version before this one. */
function WithEarlier({ compare, after }: { compare: Compared; after: string }) {
  const name = useRevisionName(compare.project);
  const previous = compare.earlier.previous;
  if (!previous) return null;
  const said = `Compare with ${name(previous.id, previous.label)}`;
  return (
    <button
      type="button"
      className="icon-btn dock-compare"
      aria-label={said}
      aria-pressed={false}
      {...tip(said)}
      onClick={() => compare.link.setBefore(previous.id, after)}
    >
      <Icon name="board" />
      <ShortLabel text="Compare" />
    </button>
  );
}

/** What Compare starts while nothing is compared: the design where the screenshot has its page,
    else the version before. `off` is the design's button where it has a reason against. */
function offered({ sel, side, compare }: ScreenState, after: string) {
  const design = side && <CompareWithDesign side={side} sel={sel} on={false} />;
  if (side && whyNot(side, sel) === undefined) return { start: design };
  if (compare.earlier.previous) return { start: <WithEarlier compare={compare} after={after} /> };
  return { off: design };
}

/** What the dock's Compare group holds, the icon and the ways of comparing, and the slider of Swipe
    and Opacity that floats above the bar. */
export function comparingOf(state: ScreenState) {
  const { sel, side, compare, against } = state;
  if (side && against.on) {
    const overlaid = (against.mode === 'swipe' || against.mode === 'opacity') && sel.shot;
    return {
      commentOff: commentOff(state),
      tray: against.tray,
      lead: <CompareWithDesign side={side} sel={sel} on />,
      float: overlaid && <ShareRange against={against} />,
    };
  }
  const cmp = compare.active;
  if (!cmp) return offered(state, state.model.revision.id);
  return {
    tray: trayOf(compare),
    lead: <StopComparing before={cmp.labels.before} onStop={cmp.stop} />,
  };
}
