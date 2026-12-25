/* The dock's last group on Review: the icon, the ways of comparing and what the comparison says.
   Compare with design comes first; else the comparison with Before; else the way into the design. */
import { OpacityRange } from './against/useWithDesign.js';
import { CompareWithDesign } from './CaseSide.js';
import type { CompareMode } from './compare/link.js';
import { CompareChip } from './compare/CompareStatus.js';
import type { useComparing } from './compare/useComparing.js';
import { StopComparing, type Tray } from './Dock.js';
import type { ScreenState } from './ReviewBody.js';

/** While comparing, the dock's tray compares with Before. */
function trayOf(compare: ReturnType<typeof useComparing>): Tray | undefined {
  const cmp = compare.active;
  if (!cmp || cmp.state !== 'ready') return undefined;
  return {
    label: `Comparison with Before ${cmp.labels.before} (b)`,
    options: cmp.options,
    shown: cmp.mode,
    onPick: (mode) => compare.link.setMode(mode as CompareMode),
  };
}

/** What the dock's last group holds: the icon, the ways of comparing and what the comparison says. */
export function comparingOf({ sel, side, compare, against }: ScreenState, removed: boolean) {
  if (side && against.on) {
    const fading = against.mode === 'opacity' && sel.shot;
    return {
      tray: against.tray,
      lead: <CompareWithDesign side={side} sel={sel} on />,
      status: fading && <OpacityRange value={against.opacity} onChange={against.setOpacity} />,
    };
  }
  const cmp = compare.active;
  if (!cmp) return { lead: side && <CompareWithDesign side={side} sel={sel} on={false} /> };
  return {
    tray: trayOf(compare),
    lead: <StopComparing before={cmp.labels.before} onStop={cmp.stop} />,
    status: cmp.state === 'ready' && <CompareChip cmp={cmp} removed={removed} />,
  };
}
