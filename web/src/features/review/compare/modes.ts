/* The dock's Comparison tray (comparison plan, step 4): Beside, Alone, Swipe, Difference and
   Both skins, in the drawn order. Not comparing, they compare the screenshot with its board; comparing, After with
   Before. Each choice's hover label names what it compares with, and a choice that cannot
   show the capture on screen is disabled with the reason. Nothing here stops comparing. */
import type { IconName } from '../../../components/Icon.js';
import type { Compare } from '../useViewPrefs.js';
import type { CompareMode } from './link.js';
import type { ChangeKind } from './matching.js';

export interface ModeOption {
  key: CompareMode;
  label: string;
  icon: IconName;
  /** The hover label: what the choice compares with, or why it is off. */
  title: string;
  disabled: boolean;
}

const ICONS: Record<CompareMode, IconName> = {
  beside: 'beside',
  alone: 'alone',
  swipe: 'swipe',
  diff: 'diff',
  skins: 'skins',
};
const NAMES: Record<CompareMode, string> = {
  beside: 'Beside',
  alone: 'Alone',
  swipe: 'Swipe',
  diff: 'Difference',
  skins: 'Both skins',
};
export const MODE_ORDER: CompareMode[] = ['beside', 'alone', 'swipe', 'diff', 'skins'];

/** The stored board comparison and the tray's keys name the same five choices. */
export const BOARD_PREF: Record<CompareMode, Compare> = {
  beside: 'board',
  alone: 'shot',
  swipe: 'swipe',
  diff: 'diff',
  skins: 'skins',
};
export const modeOfPref = (pref: Compare): CompareMode => MODE_ORDER.find((m) => BOARD_PREF[m] === pref) ?? 'beside';

const option = (key: CompareMode, why: string, title: string, label = NAMES[key]): ModeOption => ({
  key,
  label,
  icon: ICONS[key],
  title: why ? `${label}: ${why}` : `${label} (b): ${title}`,
  disabled: why !== '',
});

/** Not comparing: the screenshot against its board, alone, or beside its other skin. */
export function boardModes(hasBoard: boolean, hasOther: boolean): ModeOption[] {
  const noBoard = hasBoard ? '' : 'no board for this viewport';
  return [
    option('beside', noBoard, 'beside its board', 'With board'),
    option('alone', '', 'the screenshot alone'),
    option('swipe', noBoard, 'the board on the left of the handle, the screenshot on its right'),
    option('skins', hasOther ? '' : 'no other skin for this shot', 'beside the other skin'),
    option('diff', noBoard, 'the screenshot faint, pixels that differ from its board in red'),
  ];
}

/** Not comparing, a shot whose comparison failed in its run: the baseline (the shot) against this
    run's Actual, and Diff shows the run's own diff image when it has one. */
export function evidenceModes(hasDiff: boolean, skin: string): ModeOption[] {
  return [
    option('beside', '', 'the baseline and this run’s Actual'),
    option('alone', '', 'this run’s Actual, changed regions outlined'),
    option('swipe', '', 'the baseline against this run’s Actual'),
    option('skins', `this run’s comparison is for ${skin} only`, ''),
    option(
      'diff',
      '',
      hasDiff ? 'the diff image from this run' : 'this run’s Actual faint, pixels that differ from the baseline in red',
    ),
  ];
}

/** What a mode needs that a capture of this kind lacks, or '' when it can show it. */
function needs(mode: CompareMode, kind: ChangeKind, labels: { before: string; after: string }): string {
  const paired = kind === 'changed' || kind === 'unchanged';
  if ((mode === 'swipe' || mode === 'diff') && !paired) {
    const reason: Record<string, string> = {
      added: `there is no Before in ${labels.before}`,
      removed: `there is no After in ${labels.after}`,
      ambiguous: 'the captures in this slot cannot be paired',
    };
    return `needs both captures: ${reason[kind] ?? ''}`;
  }
  if (kind === 'removed' && mode !== 'beside') return `needs an After capture: there is none in ${labels.after}`;
  return '';
}

/** Comparing: After against Before `labels.before`. */
export function beforeModes(
  kind: ChangeKind,
  hasOther: boolean,
  labels: { before: string; after: string },
): ModeOption[] {
  const B = labels.before;
  const titles: Record<CompareMode, string> = {
    beside: `Before ${B} and After side by side`,
    alone: 'After only, changed regions outlined',
    swipe: `Before ${B} on the left of the handle, After on its right`,
    diff: `After faint, pixels that differ from Before ${B} in red`,
    skins: `After in both skins, still comparing with ${B}`,
  };
  return MODE_ORDER.map((key) => {
    const why = needs(key, kind, labels) || (key === 'skins' && !hasOther ? 'no other skin for this shot' : '');
    return option(key, why, titles[key]);
  });
}

/** The mode shown: the one wanted when it can show the capture, else Beside, else Alone. */
export function shownMode(options: ModeOption[], wanted: CompareMode): CompareMode {
  const can = (key: CompareMode) => options.some((o) => o.key === key && !o.disabled);
  if (can(wanted)) return wanted;
  return can('beside') ? 'beside' : 'alone';
}

/** The next mode that can show the capture, for `b`. */
export function nextMode(options: ModeOption[], from: CompareMode): CompareMode {
  const at = MODE_ORDER.indexOf(from);
  for (let step = 1; step <= MODE_ORDER.length; step++) {
    const key = MODE_ORDER[(at + step) % MODE_ORDER.length] as CompareMode;
    if (options.some((o) => o.key === key && !o.disabled)) return key;
  }
  return from;
}

/** The ways two live pages are compared: screenshots' but Both skins. */
export type LiveWay = Exclude<CompareMode, 'skins'>;

/** A design's tray: each choice's label says what it compares with; `noOverlay` says why the two
    pages cannot be laid one over the other. */
export function liveModes(titles: Record<LiveWay, string>, noOverlay = ''): ModeOption[] {
  return (['beside', 'alone', 'swipe', 'diff'] as const).map((key) =>
    option(key, key === 'swipe' || key === 'diff' ? noOverlay : '', titles[key]),
  );
}
